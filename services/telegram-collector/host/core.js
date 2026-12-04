const INVALID_PATH_CHARS = /[<>:"\/\\|?*\u0000-\u001f]/g;
const RESERVED_NAMES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i;

export function parseTelegramLink(input) {
  const raw = String(input ?? "").trim();
  if (!raw) throw new Error("Cole o link de um grupo, canal, mensagem ou tópico.");

  let url;
  try {
    url = new URL(raw.includes("://") ? raw : `https://${raw}`);
  } catch {
    throw new Error("O link informado não é uma URL válida.");
  }

  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  if (host !== "t.me" && host !== "telegram.me") {
    throw new Error("Use um link t.me ou telegram.me.");
  }

  const parts = url.pathname.split("/").filter(Boolean);
  if (!parts.length || parts[0] === "joinchat" || parts[0].startsWith("+")) {
    throw new Error("Links de convite não identificam um grupo já acessível. Abra o grupo no Telegram e copie o link da conversa ou do tópico.");
  }

  let peerRef;
  let anchorMessageId = null;
  let explicitTopicId = null;

  if (parts[0] === "c") {
    if (!/^\d+$/.test(parts[1] ?? "")) {
      throw new Error("O ID do grupo privado no link é inválido.");
    }
    peerRef = `-100${parts[1]}`;
    if (parts.length >= 4 && /^\d+$/.test(parts[2]) && /^\d+$/.test(parts[3])) {
      explicitTopicId = Number(parts[2]);
      anchorMessageId = Number(parts[3]);
    } else if (parts.length >= 3 && /^\d+$/.test(parts[2])) {
      anchorMessageId = Number(parts[2]);
    }
  } else {
    const index = parts[0] === "s" ? 1 : 0;
    peerRef = parts[index];
    const messagePart = parts[index + 1];
    if (messagePart && /^\d+$/.test(messagePart)) {
      anchorMessageId = Number(messagePart);
    }
  }

  if (!peerRef) throw new Error("Não consegui identificar o grupo no link.");
  for (const value of [anchorMessageId, explicitTopicId]) {
    if (value !== null && (!Number.isSafeInteger(value) || value <= 0)) {
      throw new Error("O link contém um identificador de mensagem ou tópico inválido.");
    }
  }
  return { original: raw, peerRef, anchorMessageId, explicitTopicId };
}

export function safeSegment(value, fallback = "Sem título", maxLength = 88) {
  let result = String(value ?? "")
    .normalize("NFC")
    .replace(INVALID_PATH_CHARS, " ")
    .replace(/\s+/g, " ")
    .replace(/[. ]+$/g, "")
    .trim()
    .slice(0, maxLength)
    .replace(/[. ]+$/g, "")
    .trim();

  if (!result || result === "." || result === "..") result = fallback;
  if (RESERVED_NAMES.test(result)) result = `_${result}`;
  return result;
}

function kind(value) {
  return String(value?.className ?? value?._ ?? value?.constructor?.name ?? "");
}

function toNumericId(value) {
  const number = Number(value?.toString?.() ?? value);
  return Number.isSafeInteger(number) && number > 0 ? number : null;
}

export function topicRootId(message) {
  const reply = message?.replyTo ?? message?.reply_to;
  const top = reply?.replyToTopId ?? reply?.reply_to_top_id;
  const topNumber = toNumericId(top);
  if (topNumber) return topNumber;

  const action = kind(message?.action).toLowerCase();
  if (action.includes("messagactiontopiccreate") || action.includes("messageactiontopiccreate")) {
    return toNumericId(message.id);
  }
  if (message?.action?.title && (action.includes("topic") || message?.forumTopicCreated)) {
    return toNumericId(message.id);
  }
  return null;
}

export function imageInfo(message, { includeGifs = false } = {}) {
  const media = message?.media;
  if (!media) return null;
  const mediaKind = kind(media).toLowerCase();

  if (mediaKind.includes("messagemediaphoto") || media?.photo) {
    return { mime: "image/jpeg", ext: ".jpg" };
  }

  const doc = media.document;
  if (!doc || (!mediaKind.includes("messagemediadocument") && !media?.document)) {
    return null;
  }

  const mime = String(doc.mimeType ?? doc.mime_type ?? message?.file?.mimeType ?? "").toLowerCase();
  if (!mime.startsWith("image/")) return null;

  const attributes = Array.isArray(doc.attributes) ? doc.attributes : [];
  if (attributes.some(attribute => {
    const name = kind(attribute).toLowerCase();
    return name.includes("sticker") || name.includes("video");
  })) return null;

  if (!includeGifs && mime === "image/gif") return null;

  const extensions = {
    "image/jpeg": ".jpg",
    "image/jpg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "image/gif": ".gif",
    "image/avif": ".avif",
    "image/heic": ".heic",
    "image/tiff": ".tiff",
    "image/bmp": ".bmp"
  };
  const filename = attributes.find(attribute => kind(attribute).toLowerCase().includes("filename"));
  const filenameExt = String(filename?.fileName ?? filename?.file_name ?? "").match(/\.[a-z0-9]{2,8}$/i)?.[0]?.toLowerCase();
  return { mime, ext: extensions[mime] ?? filenameExt ?? ".img" };
}

export function groupMessages(messages) {
  const groups = new Map();
  for (const message of messages ?? []) {
    const groupedId = message?.groupedId ?? message?.grouped_id;
    const key = groupedId === undefined || groupedId === null
      ? `message:${message.id}`
      : `album:${String(groupedId)}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(message);
  }

  return [...groups.entries()].map(([postKey, items]) => {
    items.sort((a, b) => Number(a.id) - Number(b.id));
    const firstMessageId = Math.min(...items.map(item => Number(item.id)));
    const caption = items.map(item => String(item.message ?? "").trim()).find(Boolean) ?? "";
    return { postKey, items, firstMessageId, caption };
  }).sort((a, b) => a.firstMessageId - b.firstMessageId);
}

export function postFolderName(caption, firstMessageId) {
  const title = safeSegment(caption, "Postagem", 80);
  return `${title} [${firstMessageId}]`;
}

export function safeErrorMessage(error) {
  return String(error?.message ?? error ?? "Erro desconhecido")
    .replace(/api_hash\s*[:=]\s*\S+/gi, "api_hash=[oculto]")
    .replace(/phoneCode\s*[:=]\s*\S+/gi, "phoneCode=[oculto]")
    .replace(/password\s*[:=]\s*\S+/gi, "password=[oculta]")
    .replace(/[A-Za-z0-9_-]{300,}/g, "[credencial omitida]")
    .slice(0, 500);
}
