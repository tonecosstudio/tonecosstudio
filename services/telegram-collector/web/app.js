const TOKEN = document.querySelector('meta[name="app-token"]').content;
const API = "/api";
const $ = selector => document.querySelector(selector);
let state = null;
let pollBusy = false;

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function toast(message) {
  const element = $("#toast");
  element.textContent = message;
  element.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => element.classList.remove("show"), 3200);
}

async function request(path, body) {
  const response = await fetch(API + path, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      "x-app-token": TOKEN,
      ...(body === undefined ? {} : { "content-type": "application/json" })
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store"
  });
  const result = await response.json().catch(() => ({}));
  if (response.status === 401) {
    const reloadKey = "telegram-image-collector-token-refresh";
    if (!sessionStorage.getItem(reloadKey)) {
      sessionStorage.setItem(reloadKey, "1");
      window.location.reload();
    }
    throw new Error("A sessão local mudou. A página está sendo atualizada; tente novamente.");
  }
  if (!response.ok || result.ok === false) throw new Error(result.error || `Falha HTTP ${response.status}`);
  sessionStorage.removeItem("telegram-image-collector-token-refresh");
  return result;
}

function renderTelegram(telegram) {
  const online = Boolean(telegram?.authenticated);
  $("#account-badge").className = "badge " + (online ? "badge-live" : "badge-muted");
  $("#account-badge").textContent = online ? "Conectado" : "Não conectado";

  $("#account-view").hidden = online || Boolean(telegram?.prompt);
  $("#account-connected").hidden = !online;
  $("#auth-prompt").hidden = online || !telegram?.prompt;
  $("#auth-error").hidden = !telegram?.error;
  $("#auth-error").textContent = telegram?.error || "";

  if (online) {
    $("#account-name").textContent = telegram.account?.name || "Conta Telegram";
    $("#account-username").textContent = telegram.account?.username ? "@" + telegram.account.username : "Sessão autenticada";
  }

  const prompt = telegram?.prompt;
  if (prompt) {
    const labels = {
      phone: ["Número de telefone", "Informe o telefone com código do país, por exemplo +55…", "Telefone", "tel"],
      code: ["Código do Telegram", "Digite o código enviado pelo Telegram. Se chegar no aplicativo, use esse código.", "Código de acesso", "text"],
      password: ["Senha de duas etapas", prompt.hint ? "Dica configurada: " + prompt.hint : "Digite sua senha de verificação em duas etapas.", "Senha", "password"],
      email: ["E-mail de recuperação", "O Telegram solicitou o e-mail associado à conta.", "E-mail", "email"],
      email_code: ["Código do e-mail", "Digite o código enviado para o e-mail de recuperação.", "Código do e-mail", "text"],
      captcha: ["Verificação adicional", "O Telegram solicitou uma verificação reCAPTCHA. Informe o token de verificação obtido pelo fluxo oficial.", "Token de verificação", "text"]
    };
    const info = labels[prompt.field] || ["Autenticação", "Informe o dado solicitado pelo Telegram.", "Valor", "text"];
    $("#auth-title").textContent = info[0];
    $("#auth-description").textContent = info[1];
    $("#auth-label").textContent = info[2];
    $("#auth-value").type = info[3];
    $("#auth-value").autocomplete = prompt.field === "password" ? "current-password" : "off";
    $("#auth-value").placeholder = info[2];
  }

  const busy = ["connecting", "authenticating"].includes(telegram?.stage);
  $("#api-form button").disabled = busy || online;
  $("#api-id").disabled = busy || online;
  $("#api-hash").disabled = busy || online;
  $("#add-source-button").disabled = !online;
  $("#monitor-button").disabled = !online;
  $("#monitor-button").textContent = telegram?.monitoring ? "Pausar monitoramento" : "Iniciar monitoramento";
}

function renderSources(sources = []) {
  $("#source-count").textContent = sources.length + (sources.length === 1 ? " fonte" : " fontes");
  const body = $("#sources-body");
  if (!sources.length) {
    body.innerHTML = '<tr><td colspan="6" class="empty-cell">Nenhuma fonte adicionada. Conecte sua conta e cole um link de grupo ou tópico.</td></tr>';
    return;
  }

  body.innerHTML = sources.map(source => `
    <tr>
      <td><strong>${escapeHtml(source.folder_name)}</strong><small>${escapeHtml(source.chat_title)}${source.topic_title ? " / " + escapeHtml(source.topic_title) : ""}</small></td>
      <td><span class="type-pill">${source.source_type === "topic" ? "Tópico" : "Grupo"}</span></td>
      <td>${Number(source.downloaded_count || 0).toLocaleString("pt-BR")}</td>
      <td>${Number(source.pending_count || 0).toLocaleString("pt-BR")}</td>
      <td><button class="state-switch ${source.active ? "on" : ""}" data-action="toggle" data-id="${escapeHtml(source.id)}" data-active="${source.active ? "true" : "false"}">${source.active ? "Ativa" : "Pausada"}</button></td>
      <td><div class="row-actions"><button class="icon-button" title="Desativar fonte" data-action="remove" data-id="${escapeHtml(source.id)}">Desativar</button></div></td>
    </tr>
  `).join("");
}

function renderLogs(logs = []) {
  const list = $("#activity-list");
  if (!logs.length) {
    list.innerHTML = '<div class="empty-cell">Aguardando atividade…</div>';
    return;
  }
  list.innerHTML = logs.slice(-80).reverse().map(item => {
    const date = new Date(item.created_at);
    const time = Number.isNaN(date.getTime()) ? "" : date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    return `<div class="activity-item"><time>${time}</time><span class="level ${escapeHtml(item.level)}">${escapeHtml(item.level.toUpperCase())}</span><p>${escapeHtml(item.message)}</p></div>`;
  }).join("");
}

function renderState(data) {
  state = data;
  $("#connection-label").textContent = "Host local ativo";
  $("#connection-dot").classList.add("online");
  renderTelegram(data.telegram);
  renderSources(data.sources);
  renderLogs(data.logs);
  renderCloud(data.cloud);
  $("#stat-sources").textContent = Number(data.summary?.sources || 0).toLocaleString("pt-BR");
  $("#stat-downloaded").textContent = Number(data.summary?.downloaded || 0).toLocaleString("pt-BR");
  $("#stat-pending").textContent = Number(data.summary?.pending || 0).toLocaleString("pt-BR");
  $("#stat-failed").textContent = Number(data.summary?.failed || 0).toLocaleString("pt-BR");
  if (document.activeElement !== $("#download-folder")) $("#download-folder").value = data.downloadRoot || "";
}

async function refresh() {
  if (pollBusy) return;
  pollBusy = true;
  try {
    renderState(await request("/state"));
    if (state?.cloud?.connected && document.visibilityState === "visible" && Date.now() - galleryLastRefresh > 15000) {
      const gallery = $("#gallery");
      const rect = gallery.getBoundingClientRect();
      if (rect.bottom > 0 && rect.top < window.innerHeight) loadGallery(true, true).catch(() => {});
    }
  } catch (error) {
    $("#connection-label").textContent = "Host local indisponível";
    $("#connection-dot").classList.remove("online");
  } finally {
    pollBusy = false;
  }
}

$("#api-form").addEventListener("submit", async event => {
  event.preventDefault();
  try {
    await request("/telegram/config", {
      apiId: $("#api-id").value.trim(),
      apiHash: $("#api-hash").value.trim()
    });
    $("#api-hash").value = "";
    toast("API salva com proteção do Windows. Continue a autenticação.");
    await refresh();
  } catch (error) {
    toast(error.message);
  }
});

$("#auth-form").addEventListener("submit", async event => {
  event.preventDefault();
  const value = $("#auth-value").value;
  try {
    await request("/telegram/login/submit", { value });
    await refresh();
  } catch (error) {
    toast(error.message);
  }
});

$("#logout-button").addEventListener("click", async () => {
  if (!confirm("Desconectar e encerrar a sessão salva neste computador?")) return;
  try {
    await request("/telegram/logout", {});
    toast("Conta desconectada.");
    await refresh();
  } catch (error) { toast(error.message); }
});

$("#source-form").addEventListener("submit", async event => {
  event.preventDefault();
  const button = $("#add-source-button");
  button.disabled = true;
  button.textContent = "Validando link…";
  try {
    const result = await request("/sources", {
      link: $("#source-link").value.trim(),
      backfill: $("#source-backfill").checked
    });
    $("#source-link").value = "";
    toast("Fonte adicionada. O host iniciará a coleta conforme as opções.");
    await refresh();
  } catch (error) {
    toast(error.message);
  } finally {
    button.textContent = "Adicionar fonte";
    button.disabled = !state?.telegram?.authenticated;
  }
});

$("#sources-body").addEventListener("click", async event => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  const id = button.dataset.id;
  try {
    if (button.dataset.action === "toggle") {
      await request(`/sources/${id}/active`, { active: button.dataset.active !== "true" });
    } else if (button.dataset.action === "remove") {
      await request(`/sources/${id}/remove`, {});
    }
    await refresh();
  } catch (error) { toast(error.message); }
});

$("#monitor-button").addEventListener("click", async () => {
  try {
    const endpoint = state?.telegram?.monitoring ? "/monitor/stop" : "/monitor/start";
    await request(endpoint, {});
    await refresh();
    toast(endpoint.endsWith("start") ? "Monitoramento iniciado." : "Monitoramento pausado.");
  } catch (error) { toast(error.message); }
});

$("#folder-form").addEventListener("submit", async event => {
  event.preventDefault();
  try {
    const result = await request("/settings/download-folder", { path: $("#download-folder").value.trim() });
    $("#download-folder").value = result.downloadRoot;
    toast("Pasta de destino atualizada.");
  } catch (error) { toast(error.message); }
});

$("#open-folder").addEventListener("click", async () => {
  try { await request("/settings/open-folder", {}); }
  catch (error) { toast(error.message); }
});

document.querySelectorAll(".nav-link").forEach(link => {
  link.addEventListener("click", () => {
    document.querySelectorAll(".nav-link").forEach(item => item.classList.remove("active"));
    link.classList.add("active");
  });
});

refresh();
setInterval(refresh, 1800);

var galleryItems = [];
var galleryCursor = null;
var galleryBusy = false;
var galleryLastRefresh = 0;
var activeGalleryItem = null;

function formatBytes(value) {
  const bytes = Math.max(0, Number(value) || 0);
  if (bytes < 1024) return bytes + " B";
  const units = ["KB", "MB", "GB", "TB"];
  let amount = bytes;
  let index = -1;
  do { amount /= 1024; index += 1; } while (amount >= 1024 && index < units.length - 1);
  return amount.toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + " " + units[index];
}

function renderCloud(cloud = {}) {
  const connected = Boolean(cloud.connected);
  const badge = $("#cloud-badge");
  badge.className = "badge " + (connected ? "badge-live" : "badge-muted");
  badge.textContent = connected ? "Identidade MCP autorizada" : "Aguardando identidade";
  $("#cloud-agent-identity").textContent = connected
    ? (cloud.identity || "Identidade de máquina TONART ativa")
    : (cloud.last_error || "Aguardando provisionamento seguro pelo GPT/OrdaX MCP.");
  $("#cloud-logout-button").hidden = !connected;
  $("#cloud-logout-button").textContent = "Pausar neste computador";
  $("#cloud-sync-button").disabled = !connected;
  $("#cloud-refresh-button").disabled = !connected;
  $("#cloud-restore-button").disabled = !connected;
  $("#cloud-restore-button").textContent = cloud.restore_enabled ? "Pausar restaura??o" : "Restaurar da nuvem para este computador";
  const restore = cloud.restore_progress || {};
  $("#cloud-restore-progress").textContent = cloud.restore_running
    ? Number(restore.restored || 0).toLocaleString("pt-BR") + " / " + Number(restore.total || 0).toLocaleString("pt-BR") + " registros restaurados"
    : restore.complete ? "Conclu?da ? " + Number(restore.restored || 0).toLocaleString("pt-BR") + " registros"
    : Number(restore.restored || 0) ? "Pausada ? " + Number(restore.restored || 0).toLocaleString("pt-BR") + " registros" : "Ainda n?o iniciada";

  const dashboard = cloud.cloud || {};
  const local = cloud.local_queue || {};
  $("#cloud-stored").textContent = Number(dashboard.stored_assets || 0).toLocaleString("pt-BR");
  $("#cloud-queued").textContent = Number(local.queued || 0).toLocaleString("pt-BR");
  $("#cloud-unclassified").textContent = Number(dashboard.unclassified || 0).toLocaleString("pt-BR");
  $("#cloud-meter-fill").style.width = Math.min(100, Math.max(0, Number(cloud.storage_budget_percent || 0))) + "%";
  $("#cloud-storage-label").textContent = connected
    ? formatBytes(cloud.storage_used_bytes) + " / " + formatBytes(cloud.storage_budget_bytes) + " (orçamento local)"
    : "Aguardando identidade de máquina gerenciada pelo GPT/OrdaX MCP";
  $("#cloud-sync-label").textContent = !connected ? "Sincronização indisponível"
    : cloud.sync_paused ? "Pausada por limite de armazenamento"
    : cloud.sync_running ? "Enviando arquivos em fila"
    : cloud.sync_enabled ? "Ativa · aguardando novos arquivos"
    : "Sincronização parada";
  $("#cloud-sync-button").textContent = cloud.sync_enabled && !cloud.sync_paused
    ? "Pausar sincronização"
    : (cloud.sync_paused ? "Tentar retomar" : "Iniciar sincronização");
  if (cloud.last_error && connected) $("#cloud-sync-label").title = cloud.last_error;
  else $("#cloud-sync-label").removeAttribute("title");

  const count = Number(dashboard.occurrences || 0);
  $("#gallery-count").textContent = connected ? count.toLocaleString("pt-BR") + " registros" : "Conecte a biblioteca";
}

function renderGallery() {
  const grid = $("#gallery-grid");
  if (!galleryItems.length) {
    grid.innerHTML = '<div class="gallery-empty">Nenhum registro encontrado para este filtro.</div>';
  } else {
    grid.innerHTML = galleryItems.map(item => {
      const image = item.image_url
        ? '<img src="' + escapeHtml(item.image_url) + '" alt="' + escapeHtml(item.file_name) + '" loading="lazy" decoding="async">'
        : '<div class="gallery-card-placeholder">Prévia ainda não sincronizada</div>';
      const labels = [
        item.studio,
        item.franchise,
        item.character_name,
        item.classification_status === "unclassified" ? "Não classificada" : item.classification_status,
        item.duplicate_state && item.duplicate_state !== "none" ? "Duplicação: " + item.duplicate_state : null
      ].filter(Boolean).map(value => '<span class="gallery-tag">' + escapeHtml(value) + '</span>').join("");
      return '<article class="gallery-card">'
        + '<div class="gallery-card-media">' + image + '</div>'
        + '<div class="gallery-card-body">'
        + '<div class="gallery-card-title">' + escapeHtml(item.file_name || "Imagem") + '</div>'
        + '<div class="gallery-card-subtitle">' + escapeHtml(item.source_title || "") + '</div>'
        + '<div class="gallery-card-subtitle">' + escapeHtml(item.post_title || "") + ' · #' + escapeHtml(item.message_id || "") + '</div>'
        + '<div class="gallery-tags">' + labels + '</div>'
        + '</div>'
        + '<div class="gallery-card-actions"><button class="button button-quiet" type="button" data-action="curate" data-id="' + escapeHtml(item.id) + '">Classificar / editar</button></div>'
        + '</article>';
    }).join("");
  }
  $("#gallery-more").hidden = !galleryCursor;
  $("#gallery-page-info").textContent = galleryItems.length.toLocaleString("pt-BR") + " registros carregados · 24 por página";
}

async function loadGallery(reset = true, preserveTail = false) {
  if (galleryBusy) return;
  if (!state?.cloud?.connected) {
    $("#gallery-grid").innerHTML = '<div class="gallery-empty">A galeria será liberada depois que o GPT/OrdaX MCP provisionar a identidade desta máquina.</div>';
    return;
  }
  galleryBusy = true;
  const moreButton = $("#gallery-more");
  moreButton.disabled = true;
  try {
    const params = new URLSearchParams({ limit: "24" });
    if (!reset && galleryCursor) {
      params.set("cursor_created_at", galleryCursor.created_at);
      params.set("cursor_id", galleryCursor.id);
    }
    const search = $("#gallery-search").value.trim();
    const status = $("#gallery-status").value;
    const studio = $("#gallery-studio").value.trim();
    const franchise = $("#gallery-franchise").value.trim();
    if (search) params.set("q", search);
    if (status) params.set("status", status);
    if (studio) params.set("studio", studio);
    if (franchise) params.set("franchise", franchise);

    const previousTail = preserveTail ? galleryItems.slice(24) : [];
    const previousCursor = galleryCursor;
    const result = await request("/cloud/gallery?" + params.toString());
    if (reset) {
      const refreshed = [...(result.items || [])];
      const present = new Set(refreshed.map(item => item.id));
      for (const item of previousTail) if (!present.has(item.id)) refreshed.push(item);
      galleryItems = refreshed;
    } else {
      galleryItems.push(...(result.items || []));
    }
    galleryCursor = preserveTail && previousTail.length && previousCursor ? previousCursor : (result.next_cursor || null);
    renderGallery();
    galleryLastRefresh = Date.now();
  } catch (error) {
    toast("Galeria: " + error.message);
  } finally {
    galleryBusy = false;
    moreButton.disabled = false;
  }
}

function openCuration(item) {
  activeGalleryItem = item;
  $("#curation-id").value = item.id;
  $("#curation-local-id").value = item.local_id || "";
  $("#curation-file-name").value = item.file_name || "";
  $("#curation-studio").value = item.studio || "";
  $("#curation-franchise").value = item.franchise || "";
  $("#curation-character").value = item.character_name || "";
  $("#curation-status").value = item.classification_status || "unclassified";
  $("#curation-folder").value = item.curated_folder || "";
  $("#curation-duplicate").value = item.duplicate_state || "none";
  $("#curation-duplicate-of").value = item.duplicate_of || "";
  $("#curation-note").value = "";
  $("#curation-dialog").showModal();
}

$("#cloud-logout-button").addEventListener("click", async () => {
  try {
    await request("/cloud/logout", {});
    galleryItems = [];
    galleryCursor = null;
    renderGallery();
    await refresh();
    toast("Envio e restauração pausados. A identidade do computador foi preservada.");
  } catch (error) { toast(error.message); }
});

$("#cloud-sync-button").addEventListener("click", async () => {
  const cloud = state?.cloud || {};
  const shouldStart = !cloud.sync_enabled || cloud.sync_paused;
  try {
    await request(shouldStart ? "/cloud/sync/start" : "/cloud/sync/stop", {});
    await refresh();
    toast(shouldStart ? "Sincronização iniciada." : "Sincronização pausada.");
  } catch (error) { toast(error.message); }
});

$("#cloud-restore-button").addEventListener("click", async () => {
  const shouldStart = !state?.cloud?.restore_enabled;
  try {
    await request(shouldStart ? "/cloud/restore/start" : "/cloud/restore/stop", {});
    await refresh();
    toast(shouldStart ? "Restaura??o da biblioteca iniciada." : "Restaura??o pausada; o checkpoint foi preservado.");
  } catch (error) { toast(error.message); }
});

$("#cloud-refresh-button").addEventListener("click", async () => {
  try {
    await request("/cloud/refresh", {});
    await refresh();
    await loadGallery(true);
    toast("Estado e galeria atualizados.");
  } catch (error) { toast(error.message); }
});

$("#gallery-filter-form").addEventListener("submit", async event => {
  event.preventDefault();
  galleryCursor = null;
  await loadGallery(true);
});

$("#gallery-more").addEventListener("click", async () => {
  await loadGallery(false);
});

$("#gallery-grid").addEventListener("click", event => {
  const button = event.target.closest('button[data-action="curate"]');
  if (!button) return;
  const item = galleryItems.find(entry => entry.id === button.dataset.id);
  if (item) openCuration(item);
});

$("#curation-form").addEventListener("submit", async event => {
  event.preventDefault();
  const payload = {
    id: $("#curation-id").value,
    localId: $("#curation-local-id").value,
    fileName: $("#curation-file-name").value.trim(),
    studio: $("#curation-studio").value.trim(),
    franchise: $("#curation-franchise").value.trim(),
    characterName: $("#curation-character").value.trim(),
    classificationStatus: $("#curation-status").value,
    curatedFolder: $("#curation-folder").value.trim(),
    duplicateState: $("#curation-duplicate").value,
    duplicateOf: $("#curation-duplicate-of").value.trim() || null,
    note: $("#curation-note").value.trim()
  };
  try {
    await request("/cloud/curate", payload);
    $("#curation-dialog").close();
    await loadGallery(true);
    await refresh();
    toast(result.cloud_sync_pending ? "Curadoria local conclu?da; atualiza??o da nuvem ficou na fila." : "Curadoria salva, organizada e registrada no hist?rico.");
  } catch (error) { toast(error.message); }
});

$("#curation-close").addEventListener("click", () => $("#curation-dialog").close());
$("#curation-cancel").addEventListener("click", () => $("#curation-dialog").close());
