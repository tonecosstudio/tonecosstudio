import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { safeSegment } from "./core.js";

export function cloudDuplicateReference(duplicateState, canonicalOccurrenceId, requestedDuplicateOf = null) {
  return duplicateState === "same_asset" ? (canonicalOccurrenceId || requestedDuplicateOf || null) : null;
}

const RETRYABLE_RENAME_CODES = new Set(["EBUSY", "EPERM", "EACCES"]);

export async function renameWithRetry(from, to, { attempts = 12, baseDelayMs = 250, rename = fs.renameSync, sleep = ms => new Promise(resolve => setTimeout(resolve, ms)) } = {}) {
  const maxAttempts = Math.max(1, Math.min(12, Number(attempts) || 1));
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    try {
      rename(from, to);
      return;
    } catch (error) {
      if (!RETRYABLE_RENAME_CODES.has(error?.code) || attempt + 1 >= maxAttempts) throw error;
      await sleep(Math.min(Math.max(1, Number(baseDelayMs) || 1) * (2 ** attempt), 3000));
    }
  }
}

async function fileHash(filePath) {
  return await new Promise((resolve, reject) => {
    const hash = createHash("sha256");
    const stream = fs.createReadStream(filePath);
    stream.on("data", chunk => hash.update(chunk));
    stream.once("error", reject);
    stream.once("end", () => resolve(hash.digest("hex")));
  });
}

function ensureInside(root, target) {
  const absoluteRoot = path.resolve(root);
  const absoluteTarget = path.resolve(target);
  const relative = path.relative(absoluteRoot, absoluteTarget);
  if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error("O destino de curadoria precisa ficar dentro da pasta principal de downloads.");
  }
  return absoluteTarget;
}

function curatedDirectory(root, row, fields) {
  let segments;
  if (fields.curatedFolder) {
    segments = String(fields.curatedFolder).split(/[\\/]+/).filter(Boolean);
    if (!segments.length || segments.some(part => part === "." || part === "..")) {
      throw new Error("Caminho lógico de curadoria inválido.");
    }
    segments = segments.map(part => safeSegment(part, "A classificar", 80));
  } else {
    segments = [
      safeSegment(fields.studio, "A classificar", 80),
      safeSegment(fields.franchise, "A classificar", 80),
      safeSegment(fields.characterName || row.post_title || ("Post " + row.first_message_id), "A classificar", 80)
    ];
  }
  const directory = ensureInside(root, path.join(root, ...segments));
  return { directory, relative: segments.join("/") };
}

function uniqueDestination(directory, baseName, extension, sha256) {
  let target = path.join(directory, baseName + extension);
  if (!fs.existsSync(target)) return target;
  return target;
}

function audit(store, row, action, beforeState, afterState, details = {}) {
  store.recordAuditEvent({
    entityType: "media",
    entityId: row.id,
    action,
    beforeState,
    afterState,
    details
  });
}

let localCurationQueue = Promise.resolve();

// File moves and their SQLite path updates must be single-flight on Windows.
export function applyLocalCuration(options) {
  const run = () => applyLocalCurationUnlocked(options);
  const result = localCurationQueue.then(run, run);
  localCurationQueue = result.catch(() => {});
  return result;
}

async function applyLocalCurationUnlocked({
  store,
  downloadRoot,
  localId,
  fields,
  emitLog = () => {}
}) {
  const row = store.getMediaForCuration(localId);
  if (!row) throw new Error("A imagem local desta ocorrência não foi encontrada.");
  if (row.status !== "downloaded") throw new Error("Só é possível organizar imagens cujo download foi concluído.");

  const originalPath = path.resolve(row.file_path);
  if (!fs.existsSync(originalPath)) throw new Error("O arquivo local não existe. A curadoria não alterou o registro.");
  const verifiedHash = await fileHash(originalPath);
  if (!row.sha256 || verifiedHash !== row.sha256) {
    throw new Error("SHA-256 local divergente. O app bloqueou renomeação, deduplicação e exclusão.");
  }

  const root = path.resolve(downloadRoot);
  fs.mkdirSync(root, { recursive: true });
  const { directory, relative } = curatedDirectory(root, row, fields);
  fs.mkdirSync(directory, { recursive: true });

  const extension = path.extname(originalPath).toLowerCase();
  const inputName = path.basename(String(fields.fileName || originalPath), path.extname(String(fields.fileName || originalPath)));
  const base = safeSegment(inputName || fields.characterName || row.post_title, "Imagem", 100);
  const suffix = " [" + row.message_id + "]";
  const finalBase = base.endsWith(suffix) ? base : base + suffix;
  let targetPath = ensureInside(root, uniqueDestination(directory, finalBase, extension, row.sha256));

  const sameHashRows = store.listMediaBySha(row.sha256);
  const canonicalRow = sameHashRows[0] || { id: row.id, file_path: row.file_path };
  const canonicalDetails = store.getMediaForCuration(canonicalRow.id) || row;
  const canonicalOldPath = path.resolve(canonicalRow.file_path || originalPath);
  const shouldMoveCanonical = canonicalRow.id === row.id ||
    canonicalDetails.classification_status === "unclassified";
  let targetAlreadyHasAsset = false;
  const actions = [];
  let movedFrom = null;

  try {
    if (shouldMoveCanonical && canonicalOldPath !== targetPath) {
      if (fs.existsSync(targetPath)) {
        const targetHash = await fileHash(targetPath);
        if (targetHash !== row.sha256) {
          targetPath = ensureInside(root,
            path.join(directory, base + " [" + row.message_id + "-" + row.sha256.slice(0, 8) + "]" + extension)
          );
        } else {
          targetAlreadyHasAsset = true;
        }
      }

      if (canonicalOldPath !== targetPath && fs.existsSync(canonicalOldPath) && !targetAlreadyHasAsset) {
        fs.mkdirSync(path.dirname(targetPath), { recursive: true });
        await renameWithRetry(canonicalOldPath, targetPath);
        movedFrom = canonicalOldPath;
        actions.push({ action: "move", from: canonicalOldPath, to: targetPath });
      }
    } else if (fs.existsSync(canonicalOldPath)) {
      const canonicalHash = await fileHash(canonicalOldPath);
      if (canonicalHash !== row.sha256) throw new Error("O arquivo canônico de mesma hash não passou na verificação.");
      targetPath = canonicalOldPath;
    }

    const beforeState = {
      filePath: row.file_path,
      fileName: path.basename(row.file_path),
      studio: row.studio,
      franchise: row.franchise,
      characterName: row.character_name,
      classificationStatus: row.classification_status,
      curatedFolder: row.curated_folder,
      duplicateState: row.duplicate_state
    };
    const duplicateState = sameHashRows.length > 1
      ? (canonicalRow.id === row.id ? "none" : "same_asset")
      : (fields.duplicateState || "none");
    const duplicateOf = duplicateState === "same_asset" ? canonicalRow.id : null;
    const normalizedFields = {
      ...fields,
      fileName: path.basename(targetPath),
      curatedFolder: relative,
      duplicateState,
      duplicateOf
    };

    // SQLite metadata and audit commit together. The physical file move is reversible until commit.
    store.db.exec("BEGIN IMMEDIATE");
    try {
      store.updateMediaPathsBySha(row.sha256, targetPath);
      if (sameHashRows.length > 1) store.markDuplicatesBySha(row.sha256, canonicalRow.id);
      store.saveLocalCuration(row.id, normalizedFields);
      for (const duplicate of sameHashRows) {
        if (duplicate.id === canonicalRow.id) continue;
        store.recordAuditEvent({
          entityType: "media",
          entityId: duplicate.id,
          action: "duplicate_linked_to_canonical_asset",
          beforeState: { filePath: duplicate.file_path },
          afterState: { filePath: targetPath, duplicateOf: canonicalRow.id },
          details: { sha256: row.sha256, canonicalMediaId: canonicalRow.id }
        });
      }
      audit(store, row, "curated_and_organized", beforeState, {
        filePath: targetPath,
        fileName: path.basename(targetPath),
        studio: fields.studio || null,
        franchise: fields.franchise || null,
        characterName: fields.characterName || null,
        classificationStatus: fields.classificationStatus || "classified",
        curatedFolder: relative,
        duplicateState
      }, { sha256: row.sha256, duplicateCount: Math.max(0, sameHashRows.length - 1), actions });
      store.db.exec("COMMIT");
    } catch (error) {
      store.db.exec("ROLLBACK");
      if (movedFrom && fs.existsSync(targetPath) && !fs.existsSync(movedFrom)) {
        fs.mkdirSync(path.dirname(movedFrom), { recursive: true });
        await renameWithRetry(targetPath, movedFrom);
      }
      throw error;
    }

    // Only remove redundant copies after every occurrence now points at the verified canonical path.
    const removed = [];
    const seenPaths = new Set([targetPath.toLowerCase()]);
    for (const duplicate of sameHashRows) {
      const candidate = path.resolve(duplicate.file_path);
      const normalized = candidate.toLowerCase();
      if (seenPaths.has(normalized)) continue;
      seenPaths.add(normalized);
      if (!fs.existsSync(candidate)) continue;
      const candidateHash = await fileHash(candidate);
      if (candidateHash !== row.sha256) {
        store.recordAuditEvent({
          entityType: "media",
          entityId: duplicate.id,
          action: "duplicate_delete_skipped_hash_mismatch",
          beforeState: { filePath: candidate },
          afterState: { filePath: candidate },
          details: { expectedSha256: row.sha256, actualSha256: candidateHash }
        });
        continue;
      }
      try {
        fs.unlinkSync(candidate);
      } catch (error) {
        store.recordAuditEvent({
          entityType: "asset", entityId: row.sha256,
          action: "exact_duplicate_delete_failed",
          beforeState: { filePath: candidate }, afterState: { canonicalPath: targetPath },
          details: { sha256: row.sha256, error: String(error.message).slice(0, 300) }
        });
        continue;
      }
      removed.push(candidate);
      store.recordAuditEvent({
        entityType: "asset",
        entityId: row.sha256,
        action: "exact_duplicate_file_removed",
        beforeState: { filePath: candidate },
        afterState: { canonicalPath: targetPath },
        details: { sha256: row.sha256, linkedOccurrenceCount: sameHashRows.length }
      });
    }

    const result = {
      local_id: row.id,
      file_path: targetPath,
      curated_folder: relative,
      canonical_media_id: canonicalRow.id,
      canonical_occurrence_id: canonicalDetails.cloud_occurrence_id || null,
      duplicate_state: sameHashRows.length > 1 && canonicalRow.id !== row.id ? "same_asset" : (fields.duplicateState || "none"),
      exact_duplicate_files_removed: removed.length,
      removed_paths: removed,
      linked_occurrences: sameHashRows.length,
      sha256: row.sha256
    };
    emitLog("success", "Curadoria local concluída: " + path.basename(targetPath) +
      (removed.length ? "; " + removed.length + " cópia(s) idêntica(s) removida(s)." : "."));
    return result;
  } catch (error) {
    emitLog("error", "Curadoria local não foi concluída para " + row.id + ": " + error.message);
    throw error;
  }
}
