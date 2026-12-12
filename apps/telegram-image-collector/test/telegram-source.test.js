import test from "node:test";
import assert from "node:assert/strict";
import { TelegramService } from "../host/telegram.js";

function makeService({ entity, messages }) {
  let added = null;
  const savedSources = [];
  const markedEntity = {
    ...entity,
    markedId: entity.markedId ?? "-1009876543210"
  };
  const store = {
    addSource(data) {
      added = data;
      const peerId = String(data.peerId);
      const topicId = String(data.topicId ?? "");
      let saved = savedSources.find(item => item.peer_id === peerId && item.topic_id === topicId);
      if (!saved) {
        saved = {
          id: `123e4567-e89b-42d3-a456-4266141740${savedSources.length}`,
          peer_id: peerId,
          topic_id: topicId
        };
        savedSources.push(saved);
      }
      Object.assign(saved, {
        link: data.link,
        peer_ref: data.peerRef,
        chat_title: data.chatTitle,
        topic_title: data.topicTitle,
        source_type: data.sourceType,
        folder_name: data.folderName,
        active: true
      });
      return { ...saved, ...data };
    },
    listSources() {
      return savedSources.map(item => ({ ...item }));
    }
  };
  const client = {
    async *iterDialogs() {
      yield { entity: markedEntity };
    },
    async getPeerId(value) {
      return String(value?.markedId ?? markedEntity.markedId);
    },
    async getInputEntity(value) {
      return { peer: value };
    },
    async getMessages(_entity, { ids }) {
      return ids.map(id => messages.byId[id] ?? null);
    }
  };
  const service = new TelegramService({
    store,
    readSecrets: async () => ({}),
    writeSecrets: async () => {},
    emitLog: () => {}
  });
  service.client = client;
  service.account = { id: 1 };
  return { service, getAdded: () => added, getSources: () => store.listSources() };
}

test("adiciona fonte pelo link e extrai ID e título do tópico automaticamente", async () => {
  const { service, getAdded } = makeService({
    entity: { title: "Grupo privado", forum: true },
    messages: {
      byId: {
        6440: { id: 6440, replyTo: { replyToTopId: 6400 }, message: "imagem do post" },
        6400: { id: 6400, action: { title: "Merge project" } }
      }
    }
  });

  const source = await service.addSource({
    link: "https://t.me/c/9876543210/6440",
    backfill: true
  });

  const added = getAdded();
  assert.equal(source.source_type ?? added.sourceType, "topic");
  assert.equal(added.topicId, 6400);
  assert.equal(added.topicTitle, "Merge project");
  assert.equal(added.folderName, "Grupo privado - Merge project");
});

test("não transforma link de mensagem sem tópico em coleta de fórum inteiro", async () => {
  const { service, getAdded } = makeService({
    entity: { title: "Grupo de projetos", forum: true },
    messages: {
      byId: {
        6440: { id: 6440, message: "mensagem sem identificação de tópico" }
      }
    }
  });

  await assert.rejects(
    service.addSource({ link: "https://t.me/c/9876543210/6440" }),
    /não informou a qual tópico ela pertence/i
  );
  assert.equal(getAdded(), null);
});

test("link de mensagem em grupo comum identifica o grupo sem pedir nome manual", async () => {
  const { service, getAdded } = makeService({
    entity: { title: "Grupo de imagens", forum: false },
    messages: {
      byId: {
        6440: { id: 6440, message: "mensagem do grupo" }
      }
    }
  });

  await service.addSource({ link: "https://t.me/c/9876543210/6440" });
  assert.equal(getAdded().sourceType, "chat");
  assert.equal(getAdded().topicTitle, "");
  assert.equal(getAdded().folderName, "Grupo de imagens");
});

test("mantém a pasta existente e isola tópicos diferentes com o mesmo título", async () => {
  const { service, getSources } = makeService({
    entity: { title: "Grupo privado", forum: true },
    messages: {
      byId: {
        6440: { id: 6440, replyTo: { replyToTopId: 6400 }, message: "post inicial" },
        6400: { id: 6400, action: { title: "Merge project" } },
        6442: { id: 6442, message: "post do segundo tópico" },
        6401: { id: 6401, action: { title: "Merge project" } }
      }
    }
  });

  const firstLink = "https://t.me/c/9876543210/6440";
  const first = await service.addSource({ link: firstLink, backfill: true });
  const originalFolder = first.folder_name ?? first.folderName;

  const duplicate = await service.addSource({ link: firstLink, backfill: true });
  assert.equal(getSources().length, 1);
  assert.equal(duplicate.folder_name ?? duplicate.folderName, originalFolder);

  const second = await service.addSource({
    link: "https://t.me/c/9876543210/6401/6442",
    backfill: true
  });
  const secondFolder = second.folder_name ?? second.folderName;

  assert.equal(getSources().length, 2);
  assert.notEqual(secondFolder, originalFolder);
  assert.match(secondFolder, /\[1009876543210-6401\]$/);
});


test("atualiza\u00e7\u00e3o ao vivo entrega mensagem apenas ao t\u00f3pico correspondente e \u00e0 fonte de grupo", async () => {
  const sources = [
    { id: "topic-6400", peer_id: "-1009876543210", topic_id: "6400", source_type: "topic", active: true },
    { id: "topic-6401", peer_id: "-1009876543210", topic_id: "6401", source_type: "topic", active: true },
    { id: "group-all", peer_id: "-1009876543210", topic_id: "", source_type: "chat", active: true }
  ];
  const updated = [];
  const store = {
    listSources: () => sources,
    updateLastMessage: (id, messageId, complete) => updated.push([id, messageId, complete])
  };
  const service = new TelegramService({
    store,
    readSecrets: async () => ({}),
    writeSecrets: async () => {},
    emitLog: () => {}
  });
  let updateHandler = null;
  const delivered = [];
  service.client = {
    addEventHandler(handler) { updateHandler = handler; },
    async getPeerId() { return "-1009876543210"; }
  };
  service.account = { id: 1 };
  service.warmPeerCache = async () => {};
  service.reconcileActiveSources = async () => {};
  service.setMessageHandler(async (source, messages) => delivered.push([source.id, messages[0].id]));

  await service.startMonitoring();
  updateHandler({
    message: {
      id: 9001,
      peerId: { channelId: 9876543210 },
      replyTo: { replyToTopId: 6401 }
    }
  });
  await new Promise(resolve => setImmediate(resolve));
  await new Promise(resolve => setImmediate(resolve));
  service.stopMonitoring();

  assert.deepEqual(delivered.sort(), [["group-all", 9001], ["topic-6401", 9001]]);
  assert.deepEqual(updated.sort(), [["group-all", 9001, false], ["topic-6401", 9001, false]]);
});


test("cache de entidades resolve o mesmo grupo uma vez para centenas de t\u00f3picos", async () => {
  const sources = Array.from({ length: 221 }, (_, index) => ({
    id: `topic-${index}`, peer_id: "-1009876543210", peer_ref: "-1009876543210",
    chat_title: "Patreon Plus VIP", topic_id: String(index + 1), source_type: "topic", active: true
  }));
  const store = { listSources: () => sources };
  const service = new TelegramService({ store, readSecrets: async () => ({}), writeSecrets: async () => {}, emitLog: () => {} });
  const entity = { title: "Patreon Plus VIP", markedId: "-1009876543210" };
  let dialogWalks = 0;
  let inputResolves = 0;
  service.client = {
    async *iterDialogs() { dialogWalks++; yield { entity }; },
    async getPeerId(value) { return value.markedId; },
    async getInputEntity(value) { inputResolves++; return { peer: value }; }
  };
  await service.warmPeerCache();
  assert.equal(dialogWalks, 1);
  assert.equal(inputResolves, 1);
  assert.equal(service.peerCache.size, 221);
  assert.equal(service.peerCache.get("topic-0"), service.peerCache.get("topic-220"));
});

test("reconcilia\u00e7\u00e3o consulta o grupo uma vez e distribui mensagens por t\u00f3pico", async () => {
  const sources = [
    { id: "topic-6400", peer_id: "-1009876543210", topic_id: "6400", source_type: "topic", active: true, last_message_id: 8000 },
    { id: "topic-6401", peer_id: "-1009876543210", topic_id: "6401", source_type: "topic", active: true, last_message_id: 8000 }
  ];
  const updates = [];
  const settings = new Map();
  const store = {
    listSources: () => sources,
    updateLastMessage: (id, last, complete) => updates.push([id, last, complete]),
    getSetting: (key, fallback = "") => settings.get(key) ?? fallback,
    setSetting: (key, value) => settings.set(key, String(value))
  };
  const service = new TelegramService({ store, readSecrets: async () => ({}), writeSecrets: async () => {}, emitLog: () => {} });
  service.monitoring = true;
  service.peerCache.set("topic-6400", { entity: { title: "group" }, inputPeer: {} });
  service.peerCache.set("topic-6401", service.peerCache.get("topic-6400"));
  let scans = 0;
  service.client = {
    async *iterMessages(_entity, options) {
      scans++;
      assert.equal(options.minId, 8000);
      yield { id: 8001, replyTo: { replyToTopId: 6400 } };
      yield { id: 8002, replyTo: { replyToTopId: 6401 } };
    }
  };
  const delivered = [];
  service.setMessageHandler(async (source, messages) => delivered.push([source.id, messages.map(message => message.id)]));
  await service.reconcileActiveSources();
  assert.equal(scans, 1);
  assert.deepEqual(delivered, [["topic-6400", [8001]], ["topic-6401", [8002]]]);
  assert.deepEqual(updates, [["topic-6400", 8001, false], ["topic-6401", 8002, false]]);
  assert.equal(settings.get("telegram-reconcile-cursor:-1009876543210"), "8002");
});


test("auditoria persistente reabre marcadores legados e percorre o historico completo do topico", async () => {
  const source = {
    id: "topic-audit", peer_id: "-1009876543210", topic_id: "6401",
    source_type: "topic", topic_title: "Audit studio", chat_title: "Forum",
    folder_name: "Audit studio", active: true, backfill: true,
    backfill_complete: true, last_message_id: 100
  };
  const settings = new Map();
  const updates = [];
  const completed = [];
  const store = {
    listSources: () => [source],
    getSetting: (key, fallback = "") => settings.get(key) ?? fallback,
    setSetting: (key, value) => settings.set(key, String(value)),
    setBackfillComplete: (_id, complete) => { source.backfill_complete = complete; completed.push(complete); },
    updateLastMessage: (_id, last, complete) => {
      source.last_message_id = Math.max(source.last_message_id, last);
      if (complete) source.backfill_complete = true;
      updates.push([last, complete]);
    }
  };
  const service = new TelegramService({ store, readSecrets: async () => ({}), writeSecrets: async () => {}, emitLog: () => {} });
  service.monitoring = true;
  service.account = { id: 1 };
  service.peerCache.set(source.id, { entity: {} });
  service.client = {
    async *iterMessages(_entity, options) {
      assert.equal(options.replyTo, 6401);
      assert.equal(options.reverse, true);
      assert.equal(options.minId, undefined);
      assert.equal(options.limit, 500);
      yield { id: 101, replyTo: { replyToTopId: 6401 } };
    }
  };
  const delivered = [];
  service.setMessageHandler(async (_source, messages) => delivered.push(...messages.map(message => message.id)));
  await service.startBackfillAudit();
  await service.backfillTask;
  assert.deepEqual(delivered, [101]);
  assert.deepEqual(updates, []);
  assert.deepEqual(completed, [false, true]);
  assert.equal(source.backfill_complete, true);
  assert.equal(settings.get("telegram-topic-backfill-audit-v1"), "complete");
  assert.equal(settings.get("telegram-topic-backfill-cursor:topic-audit"), "");
});

test("auditoria historica salva cursor e processa topico grande em lotes retomaveis", async () => {
  const source = {
    id: "topic-batched", peer_id: "-1009876543210", topic_id: "6401",
    source_type: "topic", topic_title: "Large studio", chat_title: "Forum",
    active: true, backfill: true, backfill_complete: false, last_message_id: 9000
  };
  const settings = new Map();
  const store = {
    listSources: () => [source],
    getSetting: (key, fallback = "") => settings.get(key) ?? fallback,
    setSetting: (key, value) => settings.set(key, String(value)),
    setBackfillComplete: (_id, complete) => { source.backfill_complete = complete; }
  };
  const service = new TelegramService({ store, readSecrets: async () => ({}), writeSecrets: async () => {}, emitLog: () => {} });
  service.monitoring = true;
  service.account = { id: 1 };
  service.peerCache.set(source.id, { entity: {} });
  const optionsSeen = [];
  service.client = {
    async *iterMessages(_entity, options) {
      optionsSeen.push({ minId: options.minId, limit: options.limit });
      if (options.minId === undefined) {
        for (let id = 1; id <= 500; id++) yield { id, replyTo: { replyToTopId: 6401 } };
      } else {
        assert.equal(options.minId, 500);
        yield { id: 501, replyTo: { replyToTopId: 6401 } };
      }
    }
  };
  const batchSizes = [];
  service.setMessageHandler(async (_source, messages) => batchSizes.push(messages.length));
  await service.startBackfillAudit();
  await service.backfillTask;
  assert.deepEqual(batchSizes, [500, 1]);
  assert.deepEqual(optionsSeen, [{ minId: undefined, limit: 500 }, { minId: 500, limit: 500 }]);
  assert.equal(source.backfill_complete, true);
  assert.equal(settings.get("telegram-topic-backfill-cursor:topic-batched"), "");
});