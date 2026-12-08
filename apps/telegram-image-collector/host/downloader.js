import fs from "node:fs";
import path from "node:path";
import { groupMessages, imageInfo, postFolderName, safeSegment } from "./core.js";
import { encodeToWebp, hashFile, validateWebp, WEBP_CONVERSION_VERSION } from "./webp.js";
import { createHash } from "node:crypto";

function canonicalWebpPath(filePath) {
  const parsed = path.parse(filePath);
  return path.join(parsed.dir, parsed.name + ".webp");
}

function digestBuffer(buffer) {
  return { size: buffer.length, sha256: createHash("sha256").update(buffer).digest("hex") };
}

export class Downloader {
  constructor({ store, telegram, getDownloadRoot, emitLog, concurrency = 2 }) {
    this.store = store; this.telegram = telegram; this.getDownloadRoot = getDownloadRoot; this.emitLog = emitLog;
    this.concurrency = Math.max(1, Math.min(5, concurrency));
    this.running = false; this.stopping = false; this.current = 0;
  }

  async enqueueMessages(source, messages) {
    const posts = groupMessages(messages);
    let queued = 0;
    for (const postData of posts) {
      const images = postData.items.map(message => ({ message, info: imageInfo(message) })).filter(item => item.info);
      if (!images.length) continue;
      const root = this.getDownloadRoot();
      const sourceFolder = path.join(root, source.folder_name);
      const postFolder = path.join(sourceFolder, postFolderName(postData.caption, postData.firstMessageId));
      const savedPost = this.store.savePost(source, { postKey: postData.postKey, firstMessageId: postData.firstMessageId, title: postData.caption || "Postagem" }, postFolder);
      fs.mkdirSync(postFolder, { recursive: true });
      for (const item of images) {
        const messageId = Number(item.message.id);
        const modelName = safeSegment(postData.caption, "Postagem", 32);
        const filePath = path.join(postFolder, modelName + " [" + messageId + "].webp");
        const result = this.store.saveMediaPending(source, savedPost, { messageId, mime: "image/webp", sourceMime: item.info.mime }, filePath);
        if (result.status !== "downloaded") queued += 1;
      }
    }
    if (queued > 0) this.emitLog(queued + " mídia(s) nova(s) adicionada(s) à fila WebP: " + source.chat_title + (source.topic_title ? " / " + source.topic_title : "") + ".");
    return queued;
  }

  start() {
    if (this.running) return;
    this.running = true; this.stopping = false;
    this.drain().catch(error => this.emitLog("error", "Fila interrompida: " + error.message));
  }

  stop() { this.stopping = true; }

  async drain() {
    while (this.running && !this.stopping) {
      const rows = this.store.pendingMedia(null, 50);
      if (!rows.length) { await new Promise(resolve => setTimeout(resolve, 1200)); continue; }
      for (let index = 0; index < rows.length; index += this.concurrency) {
        if (this.stopping) break;
        await Promise.all(rows.slice(index, index + this.concurrency).map(row => this.downloadOne(row)));
      }
    }
    this.running = false;
  }

  async downloadOne(row) {
    const source = this.store.getSource(row.source_id);
    if (!source?.active) return;
    const target = canonicalWebpPath(row.file_path);
    const sourceTemp = target + ".source.part";

    try {
      this.store.markDownloading(row.id);
      this.store.setMediaFilePath(row.id, target);
      fs.mkdirSync(path.dirname(target), { recursive: true });

      // Recover a complete WebP committed before a process restart.
      if (fs.existsSync(target)) {
        let targetValid = false;
        try {
          await validateWebp(target);
          targetValid = true;
        } catch {
          try { fs.rmSync(target, { force: true, maxRetries: 8, retryDelay: 100 }); } catch {}
        }
        if (targetValid) {
          const digest = await hashFile(target);
          let sourceDigest = null;
          let sourceSize = null;
          if (fs.existsSync(sourceTemp) && fs.statSync(sourceTemp).size >= 8) {
            const sourceDetails = await hashFile(sourceTemp);
            sourceDigest = sourceDetails.sha256;
            sourceSize = sourceDetails.size;
          }
          this.store.markDownloaded(row.id, digest.sha256, digest.size, {
            filePath: target,
            mimeType: "image/webp",
            sourceMimeType: row.source_mime_type || row.mime_type,
            sourceSha256: sourceDigest,
            sourceSize,
            conversionVersion: WEBP_CONVERSION_VERSION
          });
          try { fs.rmSync(sourceTemp, { force: true, maxRetries: 8, retryDelay: 100 }); } catch (cleanupError) {
            this.emitLog("warning", "WebP recuperado; limpeza do temporário será repetida: " + cleanupError.message);
          }
          this.emitLog("success", "WebP recuperado após reinício: " + path.basename(target) + ".");
          return;
        }
      }

      let info;
      let sourceStat;
      let sourceDigest;
      if (fs.existsSync(sourceTemp) && fs.statSync(sourceTemp).size >= 8) {
        // Reuse the prior Telegram transfer if conversion failed on an earlier attempt.
        sourceStat = fs.statSync(sourceTemp);
        info = { mime: row.source_mime_type || row.mime_type || "application/octet-stream" };
        this.emitLog("info", "Retomando conversão do arquivo temporário preservado: " + path.basename(sourceTemp) + ".");
      } else {
        if (fs.existsSync(sourceTemp)) {
          try { fs.rmSync(sourceTemp, { force: true, maxRetries: 8, retryDelay: 100 }); } catch {}
        }
        const message = await this.telegram.getMessage(source, Number(row.message_id));
        if (!message) throw new Error("A mensagem não está mais disponível no Telegram.");
        info = imageInfo(message);
        if (!info) throw new Error("A mensagem não contém uma imagem permitida.");
        await this.telegram.client.downloadMedia(message, { outputFile: sourceTemp });
        if (!fs.existsSync(sourceTemp)) throw new Error("O Telegram não retornou um arquivo.");
        sourceStat = fs.statSync(sourceTemp);
        if (!sourceStat.isFile() || sourceStat.size < 8) throw new Error("A imagem baixada está vazia ou incompleta.");
      }

      sourceDigest = await hashFile(sourceTemp);
      const conversion = await encodeToWebp(sourceTemp);
      const outputDigest = digestBuffer(conversion.buffer);
      const existing = this.store.findExistingSha(outputDigest.sha256, row.id);
      let canonicalPath = null;
      if (existing?.file_path && fs.existsSync(existing.file_path)) {
        const existingDigest = await hashFile(existing.file_path);
        if (existingDigest.sha256 === outputDigest.sha256 && existingDigest.size === outputDigest.size) {
          canonicalPath = path.resolve(existing.file_path);
        }
      }

      let destination = canonicalPath || target;
      if (!canonicalPath && fs.existsSync(destination)) {
        const existingTarget = await hashFile(destination);
        if (existingTarget.sha256 !== outputDigest.sha256 || existingTarget.size !== outputDigest.size) {
          destination = path.join(path.dirname(target), path.parse(target).name + " [" + outputDigest.sha256.slice(0, 8) + "].webp");
        }
      }
      if (!canonicalPath && fs.existsSync(destination)) {
        const existingTarget = await hashFile(destination);
        if (existingTarget.sha256 !== outputDigest.sha256 || existingTarget.size !== outputDigest.size) {
          throw new Error("Colisão de caminho WebP; arquivo existente foi preservado.");
        }
      } else if (!canonicalPath) {
        fs.writeFileSync(destination, conversion.buffer, { flag: "wx" });
      }

      await validateWebp(destination);
      const finalDigest = await hashFile(destination);
      if (finalDigest.sha256 !== outputDigest.sha256 || finalDigest.size !== outputDigest.size) {
        throw new Error("A validação final do WebP divergiu.");
      }

      this.store.markDownloaded(row.id, finalDigest.sha256, finalDigest.size, {
        filePath: destination,
        mimeType: "image/webp",
        sourceMimeType: info.mime || conversion.sourceMimeType,
        sourceSha256: sourceDigest.sha256,
        sourceSize: sourceStat.size,
        conversionVersion: WEBP_CONVERSION_VERSION
      });
      this.store.updateMediaPathsBySha(finalDigest.sha256, destination);
      this.store.markDuplicatesBySha(finalDigest.sha256, existing?.id || row.id);
      try { fs.rmSync(sourceTemp, { force: true, maxRetries: 8, retryDelay: 100 }); } catch (cleanupError) {
        this.emitLog("warning", "WebP salvo; a limpeza do temporário será repetida: " + cleanupError.message);
      }
      this.emitLog("success", "Imagem convertida e salva em WebP: " + path.basename(path.dirname(destination)) + " / " + path.basename(destination) + ".");
    } catch (error) {
      let preservedSource = false;
      try { preservedSource = fs.existsSync(sourceTemp) && fs.statSync(sourceTemp).size >= 8; } catch {}
      this.store.markFailed(row.id, error.message, 90);
      if (preservedSource) {
        this.emitLog("warning", "A origem temporária foi preservada para tentar novamente sem baixar outra vez: " + path.basename(sourceTemp) + ".");
      }
      this.emitLog("error", "Falha na imagem " + row.message_id + ": " + error.message);
    }
  }
}