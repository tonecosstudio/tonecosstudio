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


test("atualização em tempo real agenda apenas o tópico correspondente e a fonte de grupo", async () => {
  const sources = [
    { id: "topic-6400", peer_id: "-1009876543210", topic_id: "6400", source_type: "topic", active: true },
    { id: "topic-6401", peer_id: "-1009876543210", topic_id: "6401", source_type: "topic", active: true },
    { id: "group-all", peer_id: "-1009876543210", topic_id: "", source_type: "chat", active: true }
  ];
  const store = { listSources: () => sources };
  const service = new TelegramService({
    store,
    readSecrets: async () => ({}),
    writeSecrets: async () => {},
    emitLog: () => {}
  });

  let updateHandler = null;
  const scheduled = [];
  service.client = {
    addEventHandler(handler) { updateHandler = handler; },
    async getPeerId() { return "-1009876543210"; }
  };
  service.account = { id: 1 };
  service.warmPeerCache = async () => {};
  service.syncSource = async () => {};
  service.scheduleSync = source => scheduled.push(source.id);

  await service.startMonitoring();
  scheduled.length = 0;
  updateHandler({
    message: {
      peerId: { channelId: 9876543210 },
      replyTo: { replyToTopId: 6401 }
    }
  });
  await new Promise(resolve => setImmediate(resolve));
  service.stopMonitoring();

  assert.deepEqual(scheduled.sort(), ["group-all", "topic-6401"]);
});
