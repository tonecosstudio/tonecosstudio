import { EventEmitter } from "node:events";
import { TelegramClient } from "teleproto";
import { NewMessage } from "teleproto/events";
import { StringSession } from "teleproto/sessions";
import { parseTelegramLink, safeSegment, safeErrorMessage, topicRootId } from "./core.js";

function numeric(value) {
  const n = Number(value?.toString?.() ?? value);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}


function delay(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }

export class TelegramService extends EventEmitter {
  constructor({ store, readSecrets, writeSecrets, emitLog }) {
    super();
    this.store = store;
    this.readSecrets = readSecrets;
    this.writeSecrets = writeSecrets;
    this.emitLog = emitLog;
    this.secrets = {};
    this.client = null;
    this.authTask = null;
    this.pendingPrompt = null;
    this.pendingPromptResolve = null;
    this.authError = "";
    this.stage = "disconnected";
    this.account = null;
    this.monitoring = false;
    this.peerCache = new Map();
    this.syncing = new Set();
    this.updateHandler = null;
    this.updatesBound = false;
    this.messageHandler = async () => {};
    this.scanTimer = null;
    this.debounceTimers = new Map();
    this.floodWaitUntil = 0; this.backfillTask = null;
    this.scanInProgress = false;
  }

  setMessageHandler(handler) {
    this.messageHandler = typeof handler === 'function' ? handler : async () => {};
  }

  async loadSecrets() {
    this.secrets = await this.readSecrets();
    return this.secrets;
  }

  async saveSecrets() {
    await this.writeSecrets(this.secrets);
  }

  status() {
    return {
      stage: this.stage,
      authenticated: Boolean(this.account),
      monitoring: this.monitoring,
      account: this.account
        ? { id: String(this.account.id ?? ""), username: this.account.username ?? "", name: [this.account.firstName, this.account.lastName].filter(Boolean).join(" ") }
        : null,
      prompt: this.pendingPrompt,
      error: this.authError
    };
  }

  requestPrompt(field, metadata = {}) {
    return new Promise(resolve => {
      this.pendingPrompt = { field, ...metadata, requestedAt: new Date().toISOString() };
      this.pendingPromptResolve = resolve;
      this.stage = "awaiting_" + field;
      this.emit("state", this.status());
    });
  }

  submitPrompt(value) {
    if (!this.pendingPrompt || !this.pendingPromptResolve) {
      throw new Error("O Telegram não está aguardando um código ou dado de login.");
    }
    const field = this.pendingPrompt.field;
    const resolve = this.pendingPromptResolve;
    this.pendingPrompt = null;
    this.pendingPromptResolve = null;
    this.authError = "";
    this.stage = "authenticating";
    resolve(String(value ?? "").trim());
    this.emit("state", this.status());
    return field;
  }

  async beginLogin({ apiId, apiHash } = {}) {
    if (apiId !== undefined || apiHash !== undefined) {
      const id = Number(apiId);
      const hash = String(apiHash ?? "").trim();
      if (!Number.isSafeInteger(id) || id <= 0) throw new Error("api_id deve ser um número inteiro positivo.");
      if (!/^[a-f0-9]{32}$/i.test(hash)) throw new Error("api_hash deve ter 32 caracteres hexadecimais.");
      this.secrets.apiId = id;
      this.secrets.apiHash = hash;
      await this.saveSecrets();
    }

    if (!this.secrets.apiId || !this.secrets.apiHash) {
      this.stage = "missing_api";
      throw new Error("Informe api_id e api_hash primeiro.");
    }

    if (this.client) {
      this.stopMonitoring();
      try { await this.client.disconnect(); } catch {}
    }

    this.updatesBound = false;
    this.updateHandler = null;
    this.client = new TelegramClient(
      new StringSession(this.secrets.session ?? ""),
      Number(this.secrets.apiId),
      this.secrets.apiHash,
      {
        connectionRetries: 5,
        autoReconnect: true,
        reconnectRetries: 10,
        retryDelay: 1500,
        maxConcurrentDownloads: 4,
        catchUp: true
      }
    );
    this.account = null;
    this.authError = "";
    this.stage = "connecting";
    this.emit("state", this.status());

    const ask = (field, metadata = {}) => this.requestPrompt(field, metadata);
    this.authTask = this.client.start({
      phoneNumber: () => ask("phone"),
      phoneCode: (_phone, info) => ask("code", { delivery: info?.type ?? "Telegram" }),
      password: hint => ask("password", { hint: hint ?? "" }),
      emailAddress: () => ask("email"),
      emailVerification: async () => ({ type: "code", code: await ask("email_code") }),
      reCaptchaCallback: siteKey => ask("captcha", { siteKey }),
      onError: error => {
        this.authError = safeErrorMessage(error);
        this.emit("state", this.status());
        // teleproto retries recoverable steps when onError returns false.
        return false;
      }
    }).then(async () => {
      this.account = await this.client.getMe();
      this.secrets.session = this.client.session.save();
      await this.saveSecrets();
      this.stage = "authenticated";
      this.emit("state", this.status());
      this.emitLog("success", "Conta Telegram autenticada com sucesso.");
      await this.warmPeerCache();
      await this.startMonitoring();
    }).catch(error => {
      this.stage = "error";
      this.authError = safeErrorMessage(error);
      this.emit("state", this.status());
      this.emitLog("error", "Autenticação Telegram: " + this.authError);
    });

    // Return control to the browser; login callbacks continue asynchronously.
    return this.status();
  }

  async resumeSavedLogin() {
    await this.loadSecrets();
    if (!this.secrets.apiId || !this.secrets.apiHash) {
      this.stage = "missing_api";
      return this.status();
    }
    return this.beginLogin();
  }

  async logout() {
    this.stopMonitoring();
    const client = this.client;
    this.client = null;
    this.account = null;
    this.pendingPrompt = null;
    this.pendingPromptResolve = null;
    if (client) {
      try { await client.logOut(); } catch { try { await client.disconnect(); } catch {} }
    }
    this.secrets.session = "";
    await this.saveSecrets();
    this.stage = "disconnected";
    this.emit("state", this.status());
  }

  async resolveEntity(peerRef) {
    if (!this.client) throw new Error("Conecte sua conta Telegram antes de adicionar fontes.");
    const ref = String(peerRef).trim();

    if (!/^-?\d+$/.test(ref)) {
      return await this.client.getEntity(ref);
    }

    // Private t.me/c links expose the channel ID but not its access_hash.
    // Resolve it from the authenticated account's own dialog list.
    for await (const dialog of this.client.iterDialogs({})) {
      const entity = dialog.entity;
      const markedId = String(await this.client.getPeerId(entity, true));
      if (markedId === ref) return entity;
    }
    throw new Error("Não encontrei esse grupo na lista de conversas da conta autenticada. Confirme que você é membro e que ele aparece no Telegram Desktop.");
  }

  async addSource({ link, backfill = true }) {
    if (!this.account || !this.client) throw new Error("Entre na sua conta Telegram antes de adicionar grupos ou tópicos.");

    const parsed = parseTelegramLink(link);
    const entity = await this.resolveEntity(parsed.peerRef);
    const peerId = String(await this.client.getPeerId(entity, true));
    const inputPeer = await this.client.getInputEntity(entity);
    const chatTitle = String(entity.title ?? entity.username ?? "Grupo Telegram");

    let anchor = null;
    let topicId = parsed.explicitTopicId;
    if (parsed.anchorMessageId) {
      const found = await this.client.getMessages(entity, { ids: [parsed.anchorMessageId] });
      anchor = Array.isArray(found) ? found[0] : found?.[0];
      if (!anchor) throw new Error("A mensagem indicada no link não foi encontrada. Confirme se a conta tem acesso ao histórico.");
      if (!topicId) topicId = topicRootId(anchor);
    }

    const isForum = Boolean(entity.forum ?? entity.isForum);
    if (parsed.anchorMessageId && isForum && !topicId) {
      throw new Error("O Telegram abriu a mensagem, mas não informou a qual tópico ela pertence. Cole o link da mensagem dentro do tópico ou o link do próprio tópico; não será adicionada a sala inteira por engano.");
    }

    let topicTitle = "";
    if (topicId) {
      let rootMessage = anchor && Number(anchor.id) === topicId ? anchor : null;
      if (!rootMessage) {
        const rootResult = await this.client.getMessages(entity, { ids: [topicId] });
        rootMessage = Array.isArray(rootResult) ? rootResult[0] : rootResult?.[0];
      }
      topicTitle = String(
        rootMessage?.action?.title ??
        rootMessage?.title ??
        rootMessage?.forumTopic?.title ??
        ""
      ).trim();
      if (!topicTitle && rootMessage?.message) {
        topicTitle = String(rootMessage.message).trim().slice(0, 80);
      }
      if (!topicTitle) topicTitle = `Tópico ${topicId}`;
    }

    const sourceType = topicId ? "topic" : "chat";
    const folderBase = topicId ? `${chatTitle} - ${topicTitle}` : chatTitle;
    const existingSources = this.store.listSources();
    const sameSource = existingSources.find(item =>
      String(item.peer_id) === peerId &&
      String(item.topic_id ?? "") === String(topicId ?? "")
    );
    const defaultFolderName = safeSegment(folderBase, "Fonte Telegram");
    const folderCollision = !sameSource && existingSources.some(item =>
      String(item.folder_name ?? "").toLocaleLowerCase("en-US") === defaultFolderName.toLocaleLowerCase("en-US")
    );
    const peerTag = peerId.replace(/[^0-9]/g, "");
    const uniqueSuffix = `${peerTag}${topicId ? "-" + topicId : ""}`;
    const folderName = sameSource?.folder_name || (
      folderCollision
        ? `${safeSegment(folderBase, "Fonte Telegram", 55)} [${uniqueSuffix}]`
        : defaultFolderName
    );

    const source = this.store.addSource({
      link: parsed.original,
      peerId,
      peerRef: parsed.peerRef,
      topicId,
      chatTitle,
      topicTitle,
      sourceType,
      folderName,
      backfill: Boolean(backfill)
    });

    this.peerCache.set(source.id, { entity, inputPeer });
    this.emit("sources", this.store.listSources());
    this.emitLog("success", `Fonte adicionada: ${chatTitle}${topicTitle ? " / " + topicTitle : ""}.`);

    if (this.monitoring) {
      await this.syncSource(source).catch(error => this.emitLog("error", `Sincronização inicial: ${safeErrorMessage(error)}`));
    }
    return source;
  }

  async warmPeerCache() {
    if (!this.client) return;
    const sources = this.store.listSources().filter(source => source.active);
    const peers = new Map();
    for (const source of sources) {
      if (!peers.has(source.peer_id)) peers.set(source.peer_id, []);
      peers.get(source.peer_id).push(source);
    }

    // Resolve each Telegram chat once, then share its entity/input peer across
    // all topic sources. A forum with hundreds of topics is still one peer.
    for (const [peerId, peerSources] of peers) {
      const cached = peerSources.map(source => this.peerCache.get(source.id)).find(Boolean);
      if (cached) {
        for (const source of peerSources) this.peerCache.set(source.id, cached);
        continue;
      }
      try {
        const entity = await this.resolveEntity(peerSources[0].peer_ref || peerId);
        const inputPeer = await this.client.getInputEntity(entity);
        const actualId = String(await this.client.getPeerId(entity, true));
        if (actualId !== peerId) throw new Error("O identificador do grupo n\u00e3o corresponde \u00e0 fonte salva.");
        const peer = { entity, inputPeer };
        for (const source of peerSources) this.peerCache.set(source.id, peer);
      } catch (error) {
        this.emitLog("error", `N\u00e3o foi poss\u00edvel resolver ${peerSources[0].chat_title}: ${safeErrorMessage(error)}`);
      }
    }
  }

  async getMessage(source, messageId) {
    let peer = this.peerCache.get(source.id);
    if (!peer) {
      const entity = await this.resolveEntity(source.peer_ref || source.peer_id);
      peer = { entity, inputPeer: await this.client.getInputEntity(entity) };
      this.peerCache.set(source.id, peer);
    }
    const result = await this.client.getMessages(peer.entity, { ids: [messageId] });
    return Array.isArray(result) ? result[0] : result?.[0];
  }

  async collectMessages(source, { baselineOnly = false, historyCursor, batchLimit = 500 } = {}) {
    const cached = this.peerCache.get(source.id);
    if (!cached) throw new Error("Acesso ao grupo não resolvido nesta sessão.");

    const afterId = Number(source.last_message_id) || 0;
    const options = source.source_type === "topic"
      ? { replyTo: Number(source.topic_id) }
      : {};

    // Historical audit is bounded and resumable: reverse iteration starts
    // immediately after the last durably handled message ID.
    if (historyCursor !== undefined) {
      options.reverse = true;
      options.limit = batchLimit;
      if (Number(historyCursor) > 0) options.minId = Number(historyCursor);
    } else if (baselineOnly) {
      options.limit = 1;
    } else {
      options.reverse = true;
      if (source.backfill_complete && afterId > 0) options.minId = afterId;
    }

    const collected = [];
    let highest = afterId;
    for await (const message of this.client.iterMessages(cached.entity, options)) {
      collected.push(message);
      highest = Math.max(highest, Number(message.id) || 0);
    }

    return { messages: collected, highest };
  }
  async syncSource(source) {
    if (!source?.active || !this.client || !this.account) return;
    if (this.syncing.has(source.id)) return;
    this.syncing.add(source.id);
    try {
      const isBaseline = !source.backfill_complete && !source.backfill;
      const result = await this.collectMessages(source, { baselineOnly: isBaseline });
      if (!isBaseline && result.messages.length) {
        await this.messageHandler(source, result.messages);
      }
      this.store.updateLastMessage(source.id, result.highest, true);
      if (result.messages.length) {
        this.emitLog("info", `Verificação concluída: ${result.messages.length} mensagem(ns) examinada(s) em ${source.chat_title}.`);
      }
    } finally {
      this.syncing.delete(source.id);
    }
  }

  scheduleSync(source) {
    // Historical topics are exclusively advanced by the persistent audit
    // queue; live reconciliation must not launch another full-history scan.
    if (source?.backfill && !source.backfill_complete) return;
    const previous = this.debounceTimers.get(source.id);
    if (previous) clearTimeout(previous);
    const timer = setTimeout(() => {
      this.debounceTimers.delete(source.id);
      this.syncSource(source).catch(error => this.emitLog("error", `Atualização ${source.chat_title}: ${safeErrorMessage(error)}`));
    }, 1800);
    this.debounceTimers.set(source.id, timer);
  }

  async handleLiveUpdate(message, markedPeerId) {
    const messageId = Number(message?.id) || 0;
    if (!messageId) return;
    const topicId = topicRootId(message);
    const sources = this.store.listSources().filter(source => source.active && source.peer_id === String(markedPeerId));
    for (const source of sources) {
      if (source.source_type === "topic" && (!topicId || String(topicId) !== String(source.topic_id))) continue;
      try {
        await this.messageHandler(source, [message]);
        this.store.updateLastMessage(source.id, messageId, false);
      } catch (error) {
        this.emitLog("error", `Atualiza\u00e7\u00e3o ao vivo ${source.topic_title || source.chat_title}: ${safeErrorMessage(error)}`);
      }
    }
  }

  async reconcileActiveSources() {
    if (!this.monitoring || !this.client || this.scanInProgress || Date.now() < this.floodWaitUntil) return;
    this.scanInProgress = true;
    try {
      const active = this.store.listSources().filter(source => source.active);
      const groups = new Map();
      for (const source of active) {
        if (!groups.has(source.peer_id)) groups.set(source.peer_id, []);
        groups.get(source.peer_id).push(source);
      }

      // Reconcile once per Telegram peer, not once per topic. Route the returned
      // messages to each matching topic and advance that topic's own cursor.
      for (const [peerId, sources] of groups) {
        const peer = this.peerCache.get(sources[0].id);
        if (!peer) continue;
        const cursorKey = `telegram-reconcile-cursor:${peerId}`;
        const persistedCursor = Number(this.store.getSetting(cursorKey, 0)) || 0;
        const baselineCursor = Math.max(...sources.map(source => Number(source.last_message_id) || 0));
        const groupCursor = persistedCursor > 0 ? persistedCursor : baselineCursor;
        if (groupCursor <= 0) continue; // imported/new sources need an explicit baseline first
        const messages = [];
        for await (const message of this.client.iterMessages(peer.entity, { reverse: true, minId: groupCursor, limit: 100 })) {
          if (Number(message?.id) > groupCursor) messages.push(message);
        }
        if (!messages.length) {
          if (persistedCursor < groupCursor) this.store.setSetting(cursorKey, String(groupCursor));
          continue;
        }

        for (const source of sources) {
          const afterId = Number(source.last_message_id) || 0;
          const matching = source.source_type === "topic"
            ? messages.filter(message => Number(message.id) > afterId && String(topicRootId(message) ?? "") === String(source.topic_id))
            : messages.filter(message => Number(message.id) > afterId);
          if (!matching.length) continue;
          await this.messageHandler(source, matching);
          const highest = matching.reduce((max, message) => Math.max(max, Number(message.id) || 0), afterId);
          this.store.updateLastMessage(source.id, highest, false);
        }
        const highestGroupMessage = messages.reduce((max, message) => Math.max(max, Number(message.id) || 0), groupCursor);
        this.store.setSetting(cursorKey, String(highestGroupMessage));
        this.emitLog("info", `Reconcilia\u00e7\u00e3o agrupada: ${messages.length} mensagem(ns) examinada(s) em ${sources[0].chat_title}.`);
      }
    } catch (error) {
      const message = safeErrorMessage(error);
      const seconds = Number(error?.seconds ?? error?.value ?? message.match(/FLOOD_WAIT[_ ]?(\d+)|wait\s+(?:of\s+)?(\d+)\s+seconds/i)?.slice(1).find(Boolean)) || 0;
      if (seconds > 0) {
        this.floodWaitUntil = Date.now() + (seconds + 5) * 1000;
        this.emitLog("warning", `Telegram pediu pausa de ${seconds}s; a reconcilia\u00e7\u00e3o ficar\u00e1 suspensa at\u00e9 o prazo passar.`);
      } else {
        this.emitLog("warning", `Reconcilia\u00e7\u00e3o Telegram: ${message}`);
      }
    } finally {
      this.scanInProgress = false;
    }
  }

  async startMonitoring() {
    if (!this.client || !this.account || this.monitoring) return;
    this.monitoring = true;
    await this.warmPeerCache();

    const updateHandler = update => {
      const message = update?.message;
      if (!message?.peerId) return;
      Promise.resolve(this.client.getPeerId(message.peerId, true)).then(markedId =>
        this.handleLiveUpdate(message, markedId)
      ).catch(error => this.emitLog("warning", "N\u00e3o foi poss\u00edvel processar atualiza\u00e7\u00e3o ao vivo: " + safeErrorMessage(error)));
    };

    if (!this.updatesBound) {
      this.client.addEventHandler(updateHandler, new NewMessage({}));
      this.updateHandler = updateHandler;
      this.updatesBound = true;
    }
    this.emit("state", this.status());
    this.emitLog("success", "Monitoramento ativo. Atualiza\u00e7\u00f5es ao vivo e reconcilia\u00e7\u00e3o agrupada por grupo Telegram.");

    // Live updates and incremental reconciliation handle new messages.
    // A persisted topic-by-topic audit fills historical gaps.
    this.scanTimer = setInterval(() => {
      this.reconcileActiveSources().catch(error => this.emitLog("warning", "Reconcilia\u00e7\u00e3o: " + safeErrorMessage(error)));
    }, 60000);
    this.reconcileActiveSources().then(() => this.startBackfillAudit()).catch(error => this.emitLog("warning", "Initial Telegram reconciliation: " + safeErrorMessage(error)));
  }


  async startBackfillAudit() {
    if (!this.monitoring || !this.client || !this.account || this.backfillTask) return;
    if (!this.store.setBackfillComplete || !this.store.getSetting || !this.store.setSetting) return;
    const key = "telegram-topic-backfill-audit-v1";
    const state = String(this.store.getSetting(key, ""));
    const sources = this.store.listSources().filter(source => source.active && source.backfill);
    if (state !== "queued" && state !== "complete") {
      for (const source of sources) this.store.setBackfillComplete(source.id, false);
      this.store.setSetting(key, "queued");
      this.emitLog("warning", "Full Telegram history audit queued for " + sources.length + " topics; existing files are preserved and media enqueue is deduplicated.");
    } else if (state === "complete" && sources.some(source => !source.backfill_complete)) {
      this.store.setSetting(key, "queued");
    }
    if (String(this.store.getSetting(key, "")) !== "queued") return;
    this.backfillTask = this.runBackfillAudit(key).finally(() => { this.backfillTask = null; });
  }

  async runBackfillAudit(key) {
    while (this.monitoring && this.client && this.account) {
      const source = this.store.listSources().find(item => item.active && item.backfill && !item.backfill_complete);
      if (!source) {
        this.store.setSetting(key, "complete");
        this.emitLog("success", "Full history audit complete for all active topics with backfill enabled.");
        return;
      }
      try {
        const label = source.topic_title || source.chat_title;
        if (this.syncing.has(source.id)) {
          await delay(1000);
          continue;
        }
        this.syncing.add(source.id);
        try {
          const cursorKey = "telegram-topic-backfill-cursor:" + source.id;
          const cursor = Math.max(0, Number(this.store.getSetting(cursorKey, "0")) || 0);
          const batchLimit = 500;
          this.emitLog("info", "History audit batch scanning: " + label + " from message " + cursor + ".");
          const result = await this.collectMessages(source, { historyCursor: cursor, batchLimit });
          if (result.messages.length) await this.messageHandler(source, result.messages);
          const nextCursor = result.messages.reduce((highest, message) => Math.max(highest, Number(message.id) || 0), cursor);
          if (nextCursor > cursor) this.store.setSetting(cursorKey, String(nextCursor));
          if (result.messages.length < batchLimit) {
            this.store.setBackfillComplete(source.id, true);
            this.store.setSetting(cursorKey, "");
            this.emitLog("success", "History audit topic complete: " + label + " (cursor " + nextCursor + ").");
          } else {
            this.emitLog("info", "History audit batch saved: " + label + " (" + result.messages.length + " messages; cursor " + nextCursor + ").");
          }
        } finally {
          this.syncing.delete(source.id);
        }
        await delay(1500);
      } catch (error) {
        const message = safeErrorMessage(error);
        const seconds = Number(error?.seconds ?? error?.value) || 0;
        const waitMs = seconds > 0 ? (seconds + 5) * 1000 : 60000;
        this.emitLog("warning", "History scan paused at " + (source.topic_title || source.chat_title) + ": " + message + "; retry in " + Math.ceil(waitMs / 1000) + "s.");
        await delay(waitMs);
      }
    }
  }

  stopMonitoring() {
    this.monitoring = false;
    if (this.scanTimer) clearInterval(this.scanTimer);
    this.scanTimer = null;
    for (const timer of this.debounceTimers.values()) clearTimeout(timer);
    this.debounceTimers.clear();
    this.emit("state", this.status());
    this.emitLog("warning", "Monitoramento pausado. O login continua conectado.");
  }

  async setSourceActive(id, active) {
    this.store.setSourceActive(id, active);
    this.emit("sources", this.store.listSources());
    if (active && this.monitoring) {
      await this.warmPeerCache();
      // Let the shared peer reconciliation pick up this source without issuing
      // a separate Telegram request for every activated topic.
      await this.reconcileActiveSources();
    }
  }
}
