import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Store } from "../host/store.js";

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tg-collector-test-"));
  const store = new Store(dir);
  t.after(() => {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  return store;
}

test("registra uma fonte sem criar duplicata ao adicionar o mesmo grupo/tópico", t => {
  const store = fixture(t);
  const input = {
    link: "https://t.me/c/1/100",
    peerId: "-1001",
    peerRef: "-1001",
    topicId: 100,
    chatTitle: "Grupo",
    topicTitle: "Tópico",
    sourceType: "topic",
    folderName: "Grupo - Tópico",
    backfill: true
  };
  const first = store.addSource(input);
  const second = store.addSource({ ...input, link: "https://t.me/c/1/100" });
  assert.equal(first.id, second.id);
  assert.equal(store.listSources().length, 1);
});

test("não repete o registo da mesma mensagem e conserva o estado baixado", t => {
  const store = fixture(t);
  const source = store.addSource({
    link: "https://t.me/example",
    peerId: "-1002",
    peerRef: "example",
    topicId: null,
    chatTitle: "Grupo",
    topicTitle: "",
    sourceType: "chat",
    folderName: "Grupo",
    backfill: true
  });
  const post = store.savePost(source, {
    postKey: "message:123",
    firstMessageId: 123,
    title: "Teste"
  }, "C:\\Downloads\\Grupo\\Teste [123]");
  const media = { messageId: 123, mime: "image/jpeg" };
  const first = store.saveMediaPending(source, post, media, "C:\\Downloads\\Grupo\\Teste [123]\\000000123.jpg");
  const second = store.saveMediaPending(source, post, media, "C:\\Downloads\\Grupo\\Teste [123]\\000000123.jpg");
  assert.equal(first.id, second.id);
  store.markDownloading(first.id);
  store.markDownloaded(first.id, "abc123", 4096);
  const third = store.saveMediaPending(source, post, media, "C:\\Downloads\\Grupo\\Teste [123]\\000000123.jpg");
  assert.equal(third.status, "downloaded");
  assert.equal(store.summary().downloaded, 1);
});

test("desativar uma fonte preserva arquivos e ledger de deduplicação", t => {
  const store = fixture(t);
  const source = store.addSource({
    link: "https://t.me/example",
    peerId: "-1003",
    peerRef: "example",
    topicId: "",
    chatTitle: "Grupo",
    topicTitle: "",
    sourceType: "chat",
    folderName: "Grupo",
    backfill: false
  });
  store.removeSource(source.id);
  assert.equal(store.listSources()[0].active, false);
  assert.equal(store.listSources().length, 1);
});
