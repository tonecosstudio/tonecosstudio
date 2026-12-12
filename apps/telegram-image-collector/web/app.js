const TOKEN = document.querySelector('meta[name="app-token"]').content;
const API = "/api";
const $ = selector => document.querySelector(selector);
let state = null;
let pollBusy = false;
let lastSuccessfulRefresh = 0;
let lastHeartbeat = 0;
let heartbeatBusy = false;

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

async function request(path, body, timeoutMs = 0) {
  const response = await fetch(API + path, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      "x-app-token": TOKEN,
      ...(body === undefined ? {} : { "content-type": "application/json" })
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
    ...(timeoutMs ? { signal: AbortSignal.timeout(timeoutMs) } : {})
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
  const backfillSources = sources.filter(source => source.backfill);
  const auditedSources = backfillSources.filter(source => source.backfill_complete);
  $("#source-count").textContent = sources.length.toLocaleString("pt-BR") + (sources.length === 1 ? " fonte" : " fontes");
  $("#source-audit-status").textContent = auditedSources.length.toLocaleString("pt-BR") + "/" + backfillSources.length.toLocaleString("pt-BR") + " históricos conferidos";
  const body = $("#sources-body");
  if (!sources.length) {
    body.innerHTML = '<tr><td colspan="7" class="empty-cell">Nenhuma fonte adicionada. Conecte sua conta e cole um link de grupo ou tópico.</td></tr>';
    return;
  }

  body.innerHTML = sources.map(source => `
    <tr>
      <td><strong>${escapeHtml(source.folder_name)}</strong><small>${escapeHtml(source.chat_title)}${source.topic_title ? " / " + escapeHtml(source.topic_title) : ""}</small></td>
      <td><span class="type-pill">${source.source_type === "topic" ? "Tópico" : "Grupo"}</span></td>
      <td><span class="type-pill">${source.backfill_complete ? "Conferido" : source.backfill ? "Em auditoria" : "Só novos posts"}</span></td>
      <td>${Number(source.downloaded_count || 0).toLocaleString("pt-BR")}</td>
      <td>${Number(source.pending_count || 0).toLocaleString("pt-BR")}</td>
      <td><button class="state-switch ${source.active ? "on" : ""}" data-action="toggle" data-id="${escapeHtml(source.id)}" data-active="${source.active ? "true" : "false"}">${source.active ? "Ativa" : "Pausada"}</button></td>
      <td><div class="row-actions"><button class="icon-button" title="Abrir pasta curada desta fonte" data-action="open-folder" data-id="${escapeHtml(source.id)}">Abrir pasta</button><button class="icon-button" title="Desativar fonte" data-action="remove" data-id="${escapeHtml(source.id)}">Desativar</button></div></td>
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

function updateRefreshStatus() {
  const element = $("#live-refresh-status");
  if (!element) return;
  const now = Date.now();
  const heartbeatAge = lastHeartbeat ? Math.max(0, Math.floor((now - lastHeartbeat) / 1000)) : null;
  const stateAge = lastSuccessfulRefresh ? Math.max(0, Math.floor((now - lastSuccessfulRefresh) / 1000)) : null;
  if (heartbeatAge === null || heartbeatAge > 6) {
    element.textContent = heartbeatAge === null ? "Aguardando heartbeat do host…" : "Host sem resposta · última confirmação há " + heartbeatAge + " s";
    element.classList.add("stale");
    return;
  }
  if (stateAge === null) {
    element.textContent = "Host responde · aguardando dados do painel";
    element.classList.add("stale");
    return;
  }
  if (stateAge > 12) {
    element.textContent = "Host responde · dados atrasados há " + stateAge + " s · heartbeat há " + heartbeatAge + " s";
    element.classList.add("stale");
  } else {
    element.textContent = "Host ativo · painel há " + stateAge + " s · heartbeat há " + heartbeatAge + " s";
    element.classList.remove("stale");
  }
  element.title = "Último heartbeat: " + new Date(lastHeartbeat).toLocaleString("pt-BR") + " · último painel: " + new Date(lastSuccessfulRefresh).toLocaleString("pt-BR");
}

function renderState(data) {
  state = data;
  lastSuccessfulRefresh = Date.now();
  updateRefreshStatus();
  $("#connection-label").textContent = "Host local ativo";
  $("#connection-dot").classList.add("online");
  renderTelegram(data.telegram);
  renderSources(data.sources);
  renderLogs(data.logs);
  renderCloud(data.cloud);
  $("#stat-sources").textContent = Number(data.summary?.sources || 0).toLocaleString("pt-BR");
  $("#stat-downloaded").textContent = Number(data.summary?.downloaded || 0).toLocaleString("pt-BR");
  const webp = data.summary?.webp || {};
  $("#stat-webp").textContent = Number(webp.converted || 0).toLocaleString("pt-BR");
  $("#stat-webp-detail").textContent = Number(webp.pending || 0).toLocaleString("pt-BR") + " aguardando conversão";
  $("#stat-downloading").textContent = Number(data.summary?.downloading || 0).toLocaleString("pt-BR");
  $("#stat-pending").textContent = Number(data.summary?.pending || 0).toLocaleString("pt-BR");
  $("#stat-failed").textContent = Number(data.summary?.failed || 0).toLocaleString("pt-BR");
  if (document.activeElement !== $("#download-folder")) $("#download-folder").value = data.downloadRoot || "";
}

async function heartbeat() {
  if (heartbeatBusy) return;
  heartbeatBusy = true;
  try {
    await request("/heartbeat", undefined, 5000);
    lastHeartbeat = Date.now();
    $("#connection-label").textContent = "Host local ativo";
    $("#connection-dot").classList.add("online");
    updateRefreshStatus();
  } catch {
    if (!lastHeartbeat || Date.now() - lastHeartbeat > 6000) {
      $("#connection-label").textContent = "Host local indisponível";
      $("#connection-dot").classList.remove("online");
    }
    updateRefreshStatus();
  } finally {
    heartbeatBusy = false;
  }
}

async function refresh() {
  if (pollBusy) return;
  pollBusy = true;
  try {
    renderState(await request("/state", undefined, 15000));
    if (state?.cloud?.connected && galleryLastRefresh === 0) {
      const gallerySection = $("#gallery");
      if (window.location.hash === "#gallery" || (gallerySection && gallerySection.getBoundingClientRect().bottom > 0)) {
        loadGallery(true).catch(error => toast("Galeria: " + error.message));
      }
    }
    if (state?.cloud?.connected && document.visibilityState === "visible" && Date.now() - galleryLastRefresh > 15000) {
      const gallery = $("#gallery");
      const rect = gallery.getBoundingClientRect();
      if (rect.bottom > 0 && rect.top < window.innerHeight) loadGallery(true).catch(() => {});
    }
  } catch {
    const hostAlive = Boolean(lastHeartbeat && Date.now() - lastHeartbeat <= 6000);
    $("#connection-label").textContent = hostAlive ? "Host local ativo · dados atrasados" : "Host local indisponível";
    $("#connection-dot").classList.toggle("online", hostAlive);
    updateRefreshStatus();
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
    if (button.dataset.action === "open-folder") {
      await request("/sources/" + id + "/open-folder", {});
      toast("Pasta da fonte aberta no Explorer.");
      return;
    } else if (button.dataset.action === "toggle") {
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

function syncNavigationView() {
  const hash = window.location.hash || "#overview";
  document.body.classList.toggle("gallery-focus", hash === "#gallery");
  document.querySelectorAll(".nav-link").forEach(link => {
    link.classList.toggle("active", link.hash === hash);
  });
}
document.querySelectorAll(".nav-link").forEach(link => {
  link.addEventListener("click", () => {
    document.body.classList.toggle("gallery-focus", link.hash === "#gallery");
    document.querySelectorAll(".nav-link").forEach(item => item.classList.toggle("active", item === link));
  });
});
window.addEventListener("hashchange", syncNavigationView);
syncNavigationView();
heartbeat();
refresh();
setInterval(heartbeat, 1800);
setInterval(refresh, 5000);
setInterval(updateRefreshStatus, 1000);

var galleryItems = [];
var galleryTaxonomy = [];
var galleryTaxonomyPartial = false;
var galleryTaxonomyWarningShown = false;
var galleryStudio = null;
var galleryFranchise = null;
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
  badge.textContent = connected ? "Conectada" : "Desconectada";
  $("#cloud-login-form").hidden = connected;
  $("#cloud-logout-button").hidden = !connected;
  $("#cloud-sync-button").disabled = !connected;
  $("#cloud-refresh-button").disabled = !connected;
  $("#cloud-restore-button").disabled = !connected;
  $("#cloud-restore-button").textContent = cloud.restore_enabled ? "Pausar restauração" : "Restaurar da nuvem para este computador";
  const restore = cloud.restore_progress || {};
  $("#cloud-restore-progress").textContent = cloud.restore_running
    ? Number(restore.restored || 0).toLocaleString("pt-BR") + " / " + Number(restore.total || 0).toLocaleString("pt-BR") + " registros restaurados"
    : restore.complete ? "Conclu ? " + Number(restore.restored || 0).toLocaleString("pt-BR") + " registros"
    : Number(restore.restored || 0) ? "Pausada - " + Number(restore.restored || 0).toLocaleString("pt-BR") + " registros" : "Ainda n iniciada";

  const dashboard = cloud.cloud || {};
  const local = cloud.local_queue || {};
  $("#cloud-stored").textContent = Number(dashboard.stored_assets || 0).toLocaleString("pt-BR");
  $("#cloud-occurrences").textContent = Number(dashboard.occurrences || 0).toLocaleString("pt-BR");
  $("#cloud-queued").textContent = Number(local.queued || 0).toLocaleString("pt-BR");
  $("#cloud-unclassified").textContent = Number(dashboard.unclassified || 0).toLocaleString("pt-BR");
  $("#cloud-meter-fill").style.width = Math.min(100, Math.max(0, Number(cloud.storage_budget_percent || 0))) + "%";
  $("#cloud-storage-label").textContent = connected
    ? formatBytes(cloud.storage_used_bytes) + " armazenados (sem limite interno; cota do Supabase)"
    : "Conecte a conta administrativa para consultar o armazenamento";
  $("#cloud-sync-label").textContent = !connected ? "Sincronização indisponível"
    : cloud.sync_paused ? "Pausada por limite de armazenamento"
    : cloud.sync_running ? "Enviando arquivos em fila"
    : cloud.sync_enabled ? "Ativa · aguardando novos arquivos"
    : "Sincronização parada";
  $("#cloud-sync-button").textContent = cloud.sync_enabled && !cloud.sync_paused
    ? "Pausar sincronização"
    : (cloud.sync_paused ? "Tentar retomar" : "Iniciar sincronização");
  const cloudError = String(cloud.last_error || "");
  const dashboardWarning = $("#cloud-dashboard-warning");
  const dashboardError = /dashboa|dashboard|painel/i.test(cloudError);
  dashboardWarning.hidden = !connected || !dashboardError;
  dashboardWarning.textContent = dashboardError ? "Consulta do painel Supabase falhou temporariamente; os uploads continuam pela fila local. " + cloudError : "";
  if (cloudError && connected && !dashboardError) {
    $("#cloud-sync-label").title = cloudError;
    $("#cloud-sync-label").textContent += " · atenção: " + cloudError;
  } else $("#cloud-sync-label").removeAttribute("title");

  const localQueue = cloud.local_queue || {};
  const lastActivity = cloud.cloud?.last_activity_at ? new Date(cloud.cloud.last_activity_at).toLocaleTimeString("pt-BR") : "sem atividade";
  $("#cloud-sync-detail").textContent = "Sincronizados " + Number(localQueue.synced || 0).toLocaleString("pt-BR") + " · fila " + Number(localQueue.pending || 0).toLocaleString("pt-BR") + " · ativos " + Number(localQueue.syncing || 0).toLocaleString("pt-BR") + " · falhas " + Number(localQueue.failed || 0).toLocaleString("pt-BR") + " · última atividade " + lastActivity;
  const remote = cloud.cloud || {};
  $("#cloud-sync-detail").textContent += " · Supabase: " + Number(remote.pending_uploads || 0).toLocaleString("pt-BR") + " uploads pendentes · " + Number(remote.failed_uploads || 0).toLocaleString("pt-BR") + " falhas remotas · " + Number(remote.duplicate_occurrences || 0).toLocaleString("pt-BR") + " ocorrências repetidas";
  const count = Number(dashboard.occurrences || 0);
  $("#gallery-count").textContent = connected ? count.toLocaleString("pt-BR") + " registros" : "Conecte a biblioteca";
}

async function loadGalleryTaxonomy() {
  const params = new URLSearchParams();
  const status = $("#gallery-status").value;
  if (status) params.set("status", status);
  galleryTaxonomyPartial = false;
  try {
    const result = await request("/cloud/gallery/taxonomy" + (params.size ? "?" + params.toString() : ""), undefined, 45000);
    galleryTaxonomy = result.taxonomy?.studios || [];
    return;
  } catch (taxonomyError) {
    const fallbackParams = new URLSearchParams({ limit: "48" });
    if (galleryStudio) fallbackParams.set("studio", galleryStudio);
    if (status) fallbackParams.set("status", status);
    const result = await request("/cloud/gallery?" + fallbackParams.toString());
    const studios = new Map();
    for (const item of result.items || []) {
      const studioName = item.studio || "Sem Studio";
      const franchiseName = item.franchise || "Sem franquia";
      if (!studios.has(studioName)) studios.set(studioName, { name: studioName, models: 0, records: 0, franchise_count: 0, franchises: [], _posts: new Set(), _franchises: new Map() });
      const studio = studios.get(studioName);
      const postKey = item.post_title || item.message_id || item.id;
      studio._posts.add(String(postKey));
      studio.records += 1;
      if (!studio._franchises.has(franchiseName)) studio._franchises.set(franchiseName, { name: franchiseName, models: 0, records: 0, _posts: new Set() });
      const franchise = studio._franchises.get(franchiseName);
      franchise._posts.add(String(postKey));
      franchise.records += 1;
    }
    galleryTaxonomy = [...studios.values()].map(studio => {
      studio.models = studio._posts.size;
      studio.franchises = [...studio._franchises.values()].map(franchise => ({ name: franchise.name, models: franchise._posts.size, records: franchise.records }));
      studio.franchise_count = studio.franchises.length;
      delete studio._posts; delete studio._franchises;
      return studio;
    });
    galleryTaxonomyPartial = true;
    if (!galleryTaxonomyWarningShown) {
      toast("Navegação carregada com amostra parcial; a consulta de taxonomia falhou temporariamente.");
      galleryTaxonomyWarningShown = true;
    }
  }
}

function renderGalleryBreadcrumb() {
  const breadcrumb = $("#gallery-breadcrumb");
  if ($("#gallery-search").value.trim()) {
    breadcrumb.innerHTML = '<span class="crumb-current">Resultados da busca</span>';
    return;
  }
  if (!galleryStudio) {
    breadcrumb.innerHTML = '<span class="crumb-current">Todos os Studios</span>';
  } else if (!galleryFranchise) {
    breadcrumb.innerHTML = '<button type="button" data-action="back-studios">Studios</button><span>&gt;</span><span class="crumb-current">' + escapeHtml(galleryStudio) + '</span>';
  } else {
    breadcrumb.innerHTML = '<button type="button" data-action="back-studios">Studios</button><span>&gt;</span><button type="button" data-action="back-franchises">' + escapeHtml(galleryStudio) + '</button><span>›</span><span class="crumb-current">' + escapeHtml(galleryFranchise) + '</span>';
  }
}

function renderGalleryTaxonomy() {
  const host = $("#gallery-taxonomy");
  if (!host) return;
  const selectedStudio = galleryStudio ? galleryTaxonomy.find(item => item.name === galleryStudio) : null;
  const entries = selectedStudio?.franchises || galleryTaxonomy;
  const label = selectedStudio ? "Franquias deste Studio" : "Explorar Studios";
  const buttons = entries.map(entry => {
    const isFranchise = Boolean(selectedStudio);
    const count = isFranchise ? Number(entry.records || 0) : Number(entry.models || 0);
    const selected = isFranchise && galleryFranchise === entry.name;
    return '<button type="button" class="taxonomy-chip' + (selected ? ' is-selected' : '') + '" data-action="' + (isFranchise ? 'open-franchise' : 'open-studio') + '" data-' + (isFranchise ? 'franchise' : 'studio') + '="' + escapeHtml(entry.name) + '"><span class="taxonomy-chip-name">' + escapeHtml(entry.name) + '</span><span class="taxonomy-chip-count">' + count.toLocaleString("pt-BR") + '</span></button>';
  }).join("");
  host.innerHTML = '<div class="taxonomy-heading"><span>' + label + '</span><span>' + (galleryTaxonomyPartial ? 'Amostra parcial' : entries.length.toLocaleString("pt-BR") + ' opções') + '</span></div><div class="taxonomy-chip-list">' + buttons + '</div>';
}

function galleryDisplayMeta(item) {
  const post = String(item.post_title || "");
  const lines = post.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const clean = value => String(value || "").replace(/^[^\p{L}\p{N}]+/u, "").replace(/\s+/g, " ").trim();
  const titleLine = clean(lines[0] || "");
  const titleParts = titleLine.split(/\s+-\s+/);
  const studioLine = lines.find(line => /studio|est\u00fadio/i.test(line));
  const studioMatch = studioLine ? studioLine.match(/:\s*(.+)$/) : null;
  const filename = clean(item.file_name || "").replace(/\.webp$/i, "").replace(/\s*\[\d+\]\s*$/, "");
  return {
    name: item.character_name || clean(titleParts[0]) || filename || "Modelo sem nome",
    studio: item.studio || (studioMatch ? clean(studioMatch[1]) : ""),
    franchise: item.franchise || clean(titleParts.slice(1).join(" - ")) || ""
  };
}
function renderGallery() {
  const grid = $("#gallery-grid");
  renderGalleryBreadcrumb();
  renderGalleryTaxonomy();
  if (!galleryItems.length) {
    grid.innerHTML = '<div class="gallery-empty"><strong>Nenhuma imagem nesta seleção</strong><span>Escolha outro Studio/franquia ou limpe os filtros para ver o acervo.</span></div>';
  } else {
    grid.innerHTML = galleryItems.map(item => {
      const meta = galleryDisplayMeta(item);
      const name = meta.name;
      const image = item.preview_url
        ? '<button type="button" class="gallery-image-button" data-action="preview" data-id="' + escapeHtml(item.id) + '" aria-label="Ampliar ' + escapeHtml(name) + '"><img loading="lazy" decoding="async" src="' + escapeHtml(item.preview_url) + '" alt="' + escapeHtml(name) + '"><span class="gallery-image-overlay">Ampliar imagem</span></button>'
        : '<div class="gallery-image-button gallery-preview-missing"><span>Prévia indisponível</span></div>';
      const status = item.classification_status === "unclassified" ? "Não classificada" : (item.classification_status || "Sem classificação");
      return '<article class="gallery-card gallery-record">' + image
        + '<div class="gallery-card-body"><div class="gallery-card-title">' + escapeHtml(name) + '</div>'
        + '<div class="gallery-card-subtitle">' + escapeHtml(meta.studio || "Studio não informado") + ' <span aria-hidden="true">·</span> ' + escapeHtml(meta.franchise || "Franquia não identificada") + '</div>'
        + '<div class="gallery-card-meta"><span class="gallery-status">' + escapeHtml(status) + '</span><span>' + formatBytes(item.file_size) + '</span></div>'
        + '<div class="gallery-card-actions"><button class="button button-quiet" type="button" data-action="curate" data-id="' + escapeHtml(item.id) + '">Classificar</button></div></div></article>';
    }).join("");
  }
  $("#gallery-more").hidden = !galleryCursor;
  $("#gallery-page-info").textContent = galleryItems.length.toLocaleString("pt-BR") + " imagens · 24 por página";
}async function loadGallery(reset = true) {
  if (galleryBusy) return;
  if (!state?.cloud?.connected) {
    $("#gallery-grid").innerHTML = '<div class="gallery-empty">Conecte a biblioteca para carregar as imagens do catálogo.</div>';
    return;
  }
  galleryBusy = true;
  const moreButton = $("#gallery-more");
  moreButton.disabled = true;
  try {
    const search = $("#gallery-search").value.trim();
    const status = $("#gallery-status").value;
    if (reset) {
      galleryItems = [];
      galleryCursor = null;
      var taxonomyTask = !search ? loadGalleryTaxonomy().catch(error => { galleryTaxonomy = []; toast("Taxonomia: " + error.message); }) : Promise.resolve();
    }
    const params = new URLSearchParams({ limit: "24" });
    if (!reset && galleryCursor) {
      params.set("cursor_created_at", galleryCursor.created_at);
      params.set("cursor_id", galleryCursor.id);
    }
    const studio = galleryStudio || $("#gallery-studio").value.trim();
    const franchise = galleryFranchise || $("#gallery-franchise").value.trim();
    if (search) params.set("q", search);
    if (status) params.set("status", status);
    if (studio) params.set("studio", studio);
    if (franchise) params.set("franchise", franchise);
    const result = await request("/cloud/gallery?" + params.toString());
    if (reset) galleryItems = [...(result.items || [])];
    else galleryItems.push(...(result.items || []));
    galleryCursor = result.next_cursor || null;
    renderGallery();
    if (reset && !search) {
      await taxonomyTask;
      renderGalleryTaxonomy();
    }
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

$("#cloud-login-form").addEventListener("submit", async event => {
  event.preventDefault();
  const button = $("#cloud-login-button");
  button.disabled = true;
  button.textContent = "Autenticando…";
  try {
    await request("/cloud/login", {
      email: $("#cloud-email").value.trim(),
      password: $("#cloud-password").value
    });
    $("#cloud-password").value = "";
    toast("Biblioteca Supabase conectada. A fila local começou a sincronizar.");
    await refresh();
    await loadGallery(true);
  } catch (error) {
    toast(error.message);
  } finally {
    button.disabled = false;
    button.textContent = "Conectar biblioteca";
  }
});

$("#cloud-logout-button").addEventListener("click", async () => {
  try {
    await request("/cloud/logout", {});
    galleryItems = [];
    galleryCursor = null;
    renderGallery();
    await refresh();
    toast("Biblioteca Supabase desconectada neste computador.");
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
    toast(shouldStart ? "Restaura da biblioteca iniciada." : "Restaura pausada; o checkpoint foi preservado.");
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
  galleryStudio = $("#gallery-studio").value.trim() || null;
  galleryFranchise = $("#gallery-franchise").value.trim() || null;
  galleryCursor = null;
  await loadGallery(true);
});
$("#gallery-more").addEventListener("click", async () => {
  await loadGallery(false);
});

$("#gallery-breadcrumb").addEventListener("click", async event => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  if (button.dataset.action === "back-studios") {
    galleryStudio = null; galleryFranchise = null;
    $("#gallery-studio").value = ""; $("#gallery-franchise").value = "";
  } else if (button.dataset.action === "back-franchises") {
    galleryFranchise = null; $("#gallery-franchise").value = "";
  }
  await loadGallery(true);
});

$("#gallery-grid").addEventListener("click", async event => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  if (button.dataset.action === "preview") {
    const item = galleryItems.find(entry => entry.id === button.dataset.id);
    if (item?.preview_url) {
      $("#gallery-preview-image").src = item.preview_url;
      $("#gallery-preview-image").alt = item.character_name || item.file_name || "Imagem do catálogo";
      $("#gallery-preview-caption").textContent = [item.character_name, item.studio, item.franchise].filter(Boolean).join(" · ");
      $("#gallery-preview-dialog").showModal();
    }
    return;
  }
  if (button.dataset.action === "open-studio") {
    galleryStudio = button.dataset.studio; galleryFranchise = null;
    $("#gallery-studio").value = galleryStudio; $("#gallery-franchise").value = "";
    await loadGallery(true); return;
  }
  if (button.dataset.action === "open-franchise") {
    galleryFranchise = button.dataset.franchise;
    $("#gallery-franchise").value = galleryFranchise;
    await loadGallery(true); return;
  }
  if (button.dataset.action === "curate") {
    const item = galleryItems.find(entry => entry.id === button.dataset.id);
    if (item) openCuration(item);
  }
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
    toast(result.cloud_sync_pending ? "Curadoria local concluída; atualização da nuvem ficou na fila." : "Curadoria salva, organizada e registrada no histórico.");
  } catch (error) { toast(error.message); }
});

$("#gallery-preview-close").addEventListener("click", () => $("#gallery-preview-dialog").close());
$("#curation-close").addEventListener("click", () => $("#curation-dialog").close());
$("#curation-cancel").addEventListener("click", () => $("#curation-dialog").close());