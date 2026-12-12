import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
const pathJoin = (...parts) => path.join(...parts);
import {
  parseTelegramLink,
  safeSegment,
  imageInfo,
  groupMessages,
  postFolderName,
  topicRootId,
  sourceFolderPath,
  parseTelegramPostMetadata,
  canonicalFranchiseName,
  commonDirectory
} from "../host/core.js";

test("interpreta link privado de mensagem e extrai o ID do grupo", () => {
  const parsed = parseTelegramLink("https://t.me/c/9876543210/6440");
  assert.equal(parsed.peerRef, "-1009876543210");
  assert.equal(parsed.anchorMessageId, 6440);
  assert.equal(parsed.explicitTopicId, null);
});

test("interpreta link privado com tópico e mensagem", () => {
  const parsed = parseTelegramLink("https://t.me/c/9876543210/6000/6440");
  assert.equal(parsed.peerRef, "-1009876543210");
  assert.equal(parsed.explicitTopicId, 6000);
  assert.equal(parsed.anchorMessageId, 6440);
});

test("rejeita convites e domínios que não são do Telegram", () => {
  assert.throws(() => parseTelegramLink("https://t.me/+AbCdEf"));
  assert.throws(() => parseTelegramLink("https://example.com/telegram"));
});

test("sanitiza nomes de pasta para Windows sem apagar nomes válidos", () => {
  assert.equal(safeSegment("  Homem-Aranha: No Aranhaverso?  "), "Homem-Aranha No Aranhaverso");
  assert.equal(safeSegment("CON"), "_CON");
  assert.equal(safeSegment(""), "Sem título");
});

test("aceita fotos e documentos MIME de imagem, mas ignora vídeo, áudio e sticker", () => {
  assert.equal(imageInfo({ id: 1, media: { className: "MessageMediaPhoto", photo: {} } }).ext, ".jpg");
  assert.equal(imageInfo({
    id: 2,
    media: { className: "MessageMediaDocument", document: { mimeType: "image/webp", attributes: [] } }
  }).ext, ".webp");
  assert.equal(imageInfo({
    id: 3,
    media: { className: "MessageMediaDocument", document: { mimeType: "video/mp4", attributes: [] } }
  }), null);
  assert.equal(imageInfo({
    id: 4,
    media: { className: "MessageMediaDocument", document: { mimeType: "image/webp", attributes: [{ className: "DocumentAttributeSticker" }] } }
  }), null);
  assert.equal(imageInfo({
    id: 5,
    media: { className: "MessageMediaDocument", document: { mimeType: "image/gif", attributes: [] } }
  }), null);
});

test("reúne as partes de um álbum na mesma postagem e preserva a legenda", () => {
  const groups = groupMessages([
    { id: 102, groupedId: "album-1", message: "" },
    { id: 101, groupedId: "album-1", message: "Nova coleção" },
    { id: 103, message: "Outra foto" }
  ]);
  assert.equal(groups.length, 2);
  assert.equal(groups[0].firstMessageId, 101);
  assert.equal(groups[0].caption, "Nova coleção");
  assert.equal(groups[0].items.length, 2);
  assert.equal(postFolderName(groups[0].caption, groups[0].firstMessageId), "Nova coleção [101]");
});

test("identifica a raiz do tópico por replyToTopId ou mensagem de criação", () => {
  assert.equal(topicRootId({ id: 50, replyTo: { replyToTopId: 44 } }), 44);
  assert.equal(topicRootId({ id: 77, action: { className: "MessageActionTopicCreate" } }), 77);
});

test("resolve a pasta da fonte dentro da raiz e bloqueia traversal", () => {
  const root = process.platform === "win32" ? "C:\\Downloads\\Telegram Posts" : "/tmp/Telegram Posts";
  assert.equal(sourceFolderPath(root, "Studio Topic"), pathJoin(root, "Studio Topic"));
  assert.throws(() => sourceFolderPath(root, "..\\outside"), /Nome de pasta/);
  assert.throws(() => sourceFolderPath(root, "../outside"), /Nome de pasta/);
});

test("parses Studio and model metadata from explicit Telegram caption without vision inference", () => {
  const bullet = String.fromCodePoint(0x25AA, 0xFE0F);
  const hollowBullet = String.fromCodePoint(0x25AB, 0xFE0F);
  const parsed = parseTelegramPostMetadata({
    topicTitle: "Merge Project Figures | Nostalgic Studios",
    postTitle: [" Garurumon - Digimon".replace(/^ /, bullet + " "), hollowBullet + " Estúdio: Merge Project Figures", "", "#Merge_Project_Figures #Garurumon"].join("\r\n")
  });
  assert.equal(parsed.studio, "Merge Project Figures");
  assert.equal(parsed.franchise, "Digimon");
  assert.equal(parsed.characterName, "Garurumon");
  assert.equal(parsed.classificationStatus, "classified");
  assert.equal(parsed.curatedFolder, "Merge Project Figures/Digimon/Garurumon");
});

test("canonical metadata normalizes legacy franchise spelling before constructing the SSOT path", () => {
  const parsed = parseTelegramPostMetadata({
    topicTitle: "Merge Project Figures",
    postTitle: "Obelisk the Tormentor - Yugioh"
  });
  assert.equal(parsed.franchise, "Yu-Gi-Oh!");
  assert.equal(parsed.curatedFolder, "Merge Project Figures/Yu-Gi-Oh!/Obelisk the Tormentor");
});

test("canonicalizes common franchise spelling variants before building folders", () => {
  assert.equal(canonicalFranchiseName("Yugioh"), "Yu-Gi-Oh!");
  assert.equal(canonicalFranchiseName("Yu Gi Oh"), "Yu-Gi-Oh!");
  assert.equal(canonicalFranchiseName("Yu-Gi-Oh!"), "Yu-Gi-Oh!");
  assert.equal(canonicalFranchiseName("Pokemon"), "Pokémon");
  assert.equal(canonicalFranchiseName("Dragon Ball"), "Dragon Ball");
  assert.equal(canonicalFranchiseName("New Franchise"), "New Franchise");
});

test("uses the first topic segment as the Studio fallback when caption omits it", () => {
  const parsed = parseTelegramPostMetadata({
    topicTitle: "Merge Project Figures | Nostalgic Studios",
    postTitle: "Harry Potter"
  });
  assert.equal(parsed.studio, "Merge Project Figures");
  assert.equal(parsed.characterName, "Harry Potter");
  assert.equal(parsed.classificationStatus, "classified");
});

test("common directory stays inside the download root and opens the shared Studio folder", () => {
  const root = process.platform === "win32" ? "C:\\Downloads\\Telegram Posts" : "/tmp/Telegram Posts";
  const first = path.join(root, "Studio A", "Franchise 1", "Model 1", "1.webp");
  const second = path.join(root, "Studio A", "Franchise 2", "Model 2", "2.webp");
  assert.equal(commonDirectory(root, [first, second]), path.join(root, "Studio A"));
  assert.equal(commonDirectory(root, [first, path.join(root, "Studio B", "2.webp")]), root);
  assert.throws(() => commonDirectory(root, [path.join(root, "..", "outside.webp")]), /fora da raiz/);
});
