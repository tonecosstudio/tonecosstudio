import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { Store } from "../host/store.js";
import { Downloader } from "../host/downloader.js";

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tg-collector-downloader-"));
  const store = new Store(path.join(dir, "state"));
  t.after(() => {
    store.close();
    try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 12, retryDelay: 150 }); }
    catch (error) { if (!["EPERM", "EBUSY", "EACCES"].includes(error.code)) throw error; }
  });
  return { dir, store };
}

function telegramPhoto(id, caption) {
  return {
    id,
    message: caption,
    media: {
      className: "MessageMediaDocument",
      document: {
        mimeType: "image/jpeg",
        attributes: [{ className: "DocumentAttributeFilename", fileName: "poster.jpg" }]
      }
    }
  };
}

test("download converte para WebP e duas ocorrências iguais compartilham um único arquivo", async t => {
  const { dir, store } = fixture(t);
  const root = path.join(dir, "Telegram Posts");
  const source = store.addSource({
    link: "https://t.me/example",
    peerId: "-100200",
    peerRef: "example",
    topicId: "",
    chatTitle: "Grupo",
    topicTitle: "",
    sourceType: "chat",
    folderName: "Grupo",
    backfill: true
  });

  const messages = new Map([
    [101, telegramPhoto(101, "Poster A")],
    [102, telegramPhoto(102, "Poster B")]
  ]);
  const jpeg = await sharp({
    create: { width: 120, height: 80, channels: 3, background: "#1765a0" }
  }).jpeg({ quality: 88 }).toBuffer();

  const telegram = {
    getMessage: async (_source, id) => messages.get(id) || null,
    client: {
      downloadMedia: async (_message, options) => {
        fs.writeFileSync(options.outputFile, jpeg, { flag: "wx" });
        return options.outputFile;
      }
    }
  };
  const logs = [];
  const downloader = new Downloader({
    store,
    telegram,
    getDownloadRoot: () => root,
    emitLog: (level, message) => logs.push({ level, message }),
    concurrency: 1
  });

  const queued = await downloader.enqueueMessages(source, [...messages.values()]);
  assert.equal(queued, 2);
  const pending = store.pendingMedia(null, 10);
  assert.equal(pending.length, 2);

  for (const row of pending) await downloader.downloadOne(row);

  const rows = pending.map(row => store.getMediaForCuration(row.id));
  assert.equal(rows[0].status, "downloaded");
  assert.equal(rows[1].status, "downloaded");
  assert.equal(rows[0].mime_type, "image/webp");
  assert.equal(rows[1].mime_type, "image/webp");
  assert.equal(rows[0].source_mime_type, "image/jpeg");
  assert.equal(rows[1].source_mime_type, "image/jpeg");
  assert.equal(rows[0].file_path, rows[1].file_path);
  assert.equal(path.extname(rows[0].file_path), ".webp");
  assert.equal(fs.existsSync(rows[0].file_path), true);
  assert.equal(fs.existsSync(rows[0].file_path.replace(/\.webp$/i, ".webp.source.part")), false);

  const files = [];
  for (const entry of fs.readdirSync(root, { recursive: true, withFileTypes: true })) {
    if (entry.isFile()) files.push(entry.name);
  }
  assert.equal(files.filter(name => name.toLowerCase().endsWith(".webp")).length, 1);
  assert.equal(files.some(name => name.toLowerCase().endsWith(".jpg")), false);
  assert.equal(files.some(name => name.includes(".source.part")), false);
  assert.equal(store.listMediaBySha(rows[0].sha256).length, 2);
  assert.ok(logs.some(log => log.level === "success"));
});
test("falha de conversão preserva a origem temporária e retry não baixa novamente", async t => {
  const { dir, store } = fixture(t);
  const root = path.join(dir, "Telegram Posts");
  const source = store.addSource({
    link: "https://t.me/example",
    peerId: "-100201",
    peerRef: "example",
    topicId: "",
    chatTitle: "Grupo",
    topicTitle: "",
    sourceType: "chat",
    folderName: "Grupo",
    backfill: true
  });
  const message = telegramPhoto(201, "Imagem com formato inválido");
  let downloadCalls = 0;
  const logs = [];
  const downloader = new Downloader({
    store,
    telegram: {
      getMessage: async () => message,
      client: {
        downloadMedia: async (_message, options) => {
          downloadCalls += 1;
          fs.writeFileSync(options.outputFile, Buffer.from("conteudo invalido para codec"), { flag: "wx" });
          return options.outputFile;
        }
      }
    },
    getDownloadRoot: () => root,
    emitLog: (level, text) => logs.push({ level, text }),
    concurrency: 1
  });

  await downloader.enqueueMessages(source, [message]);
  const row = store.pendingMedia(null, 1)[0];
  const sourceTemp = row.file_path + ".source.part";

  await downloader.downloadOne(row);
  assert.equal(fs.existsSync(sourceTemp), true);
  assert.equal(store.getMediaForCuration(row.id).status, "failed");

  await downloader.downloadOne(row);
  assert.equal(downloadCalls, 1);
  assert.equal(fs.existsSync(sourceTemp), true);
  assert.equal(fs.existsSync(row.file_path), false);
  assert.ok(logs.some(log => String(log.text || log.message || "").includes("preservada para tentar novamente")));
});