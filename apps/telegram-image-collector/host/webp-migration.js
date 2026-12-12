import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { encodeToWebp, hashFile, validateWebp, WEBP_CONVERSION_VERSION } from "./webp.js";

function webpTarget(sourcePath, sha256 = null) {
  const parsed = path.parse(sourcePath);
  const suffix = sha256 ? " [" + sha256.slice(0, 8) + "]" : "";
  return path.join(parsed.dir, parsed.name + suffix + ".webp");
}

function digestBuffer(buffer) {
  return { size: buffer.length, sha256: createHash("sha256").update(buffer).digest("hex") };
}

export async function migrateDownloadedMediaToWebp(store, emitLog = () => {}, { pageSize = 50 } = {}) {
  let afterRowId = 0;
  let scanned = 0, converted = 0, deduplicated = 0, failed = 0;
  let sourceBytes = 0, webpBytes = 0;

  while (true) {
    const rows = store.listUnconvertedMedia(pageSize, afterRowId);
    if (!rows.length) break;
    for (const row of rows) {
      afterRowId = Number(row.internal_rowid);
      scanned += 1;
      const sourcePath = path.resolve(String(row.file_path || ""));
      let createdPath = null;
      try {
        if (!sourcePath || !fs.existsSync(sourcePath) || !fs.statSync(sourcePath).isFile()) throw new Error("Arquivo local ausente; nenhuma linha do banco foi alterada.");
        if (row.cloud_status === "synced" || row.cloud_asset_id || row.cloud_occurrence_id) throw new Error("Ocorrência já sincronizada; exige migração de versão remota antes de alterar o arquivo.");
        const sourceDigest = await hashFile(sourcePath);
        const conversion = await encodeToWebp(sourcePath);
        const outputDigest = digestBuffer(conversion.buffer);
        const existing = store.findExistingSha(outputDigest.sha256, row.id);
        let destination = webpTarget(sourcePath);
        let sharedExisting = false;

        if (existing?.file_path && fs.existsSync(existing.file_path)) {
          const canonicalPath = path.resolve(existing.file_path);
          const canonicalDigest = await hashFile(canonicalPath);
          if (canonicalDigest.sha256 === outputDigest.sha256 && canonicalDigest.size === outputDigest.size) { destination = canonicalPath; sharedExisting = true; }
        }

        if (!sharedExisting) {
          if (fs.existsSync(destination)) {
            const current = await hashFile(destination);
            if (current.sha256 !== outputDigest.sha256 || current.size !== outputDigest.size) destination = webpTarget(sourcePath, outputDigest.sha256);
          }
          if (fs.existsSync(destination)) {
            const current = await hashFile(destination);
            if (current.sha256 !== outputDigest.sha256 || current.size !== outputDigest.size) throw new Error("Colisão de nome WebP com conteúdo diferente; arquivo original preservado.");
          } else {
            fs.writeFileSync(destination, conversion.buffer, { flag: "wx" });
            createdPath = destination;
          }
        }

        const verified = await validateWebp(destination);
        const finalDigest = await hashFile(destination);
        if (finalDigest.sha256 !== outputDigest.sha256 || finalDigest.size !== outputDigest.size) throw new Error("A validação final do WebP divergiu; o original foi preservado.");

        store.updateMediaConversion(row.id, {
          filePath: destination, sha256: finalDigest.sha256, fileSize: finalDigest.size,
          sourceMimeType: row.source_mime_type || row.mime_type || conversion.sourceMimeType,
          sourceSha256: sourceDigest.sha256, sourceSize: sourceDigest.size, conversionVersion: WEBP_CONVERSION_VERSION
        });
        const canonical = existing && sharedExisting ? existing : { id: row.id };
        store.updateMediaPathsBySha(finalDigest.sha256, destination);
        store.markDuplicatesBySha(finalDigest.sha256, canonical.id);
        store.recordAuditEvent({
          entityType: "media", entityId: row.id, action: "converted_to_webp",
          beforeState: { filePath: sourcePath, mimeType: row.mime_type, sha256: row.sha256, size: row.file_size },
          afterState: { filePath: destination, mimeType: "image/webp", sha256: finalDigest.sha256, size: finalDigest.size },
          details: { sourceMimeType: row.source_mime_type || row.mime_type, sourceSha256: sourceDigest.sha256, sourceBytes: sourceDigest.size, outputBytes: finalDigest.size, conversionVersion: WEBP_CONVERSION_VERSION, sharedExistingAsset: sharedExisting, width: verified.metadata.width, height: verified.metadata.height }
        });

        if (sourcePath !== destination && fs.existsSync(sourcePath)) {
          const currentSource = await hashFile(sourcePath);
          if (currentSource.sha256 !== sourceDigest.sha256) throw new Error("A origem mudou durante a conversão; o original foi preservado para revisão.");
          fs.unlinkSync(sourcePath);
        }
        converted += 1;
        if (sharedExisting) deduplicated += 1;
        sourceBytes += sourceDigest.size;
        webpBytes += finalDigest.size;
        emitLog("success", "WebP validado: " + path.basename(destination) + " (" + finalDigest.size + " bytes).");
      } catch (error) {
        if (createdPath && fs.existsSync(createdPath)) { try { fs.rmSync(createdPath, { force: true, maxRetries: 8, retryDelay: 100 }); } catch {} }
        failed += 1;
        store.recordAuditEvent({ entityType: "media", entityId: row.id, action: "webp_conversion_failed", beforeState: { filePath: sourcePath }, afterState: { filePath: sourcePath }, details: { error: String(error.message || error).slice(0, 400) } });
        emitLog("warning", "Conversão WebP não concluída para " + path.basename(sourcePath) + ": " + String(error.message || error).slice(0, 180));
      }
    }
  }
  return { ok: failed === 0, scanned, converted, deduplicated, failed, source_bytes: sourceBytes, webp_bytes: webpBytes, bytes_saved: sourceBytes - webpBytes, complete: failed === 0 && store.listUnconvertedMedia(1, 0).length === 0 };
}