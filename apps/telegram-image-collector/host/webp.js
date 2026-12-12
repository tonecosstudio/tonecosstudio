import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

export const WEBP_CONVERSION_VERSION = "webp-v1";

const MIME_BY_FORMAT = {
  jpeg: "image/jpeg", jpg: "image/jpeg", png: "image/png", webp: "image/webp",
  gif: "image/gif", avif: "image/avif", heif: "image/heif", tiff: "image/tiff", bmp: "image/bmp"
};

export async function hashFile(filePath) {
  const hash = (await import("node:crypto")).createHash("sha256");
  let size = 0;
  for await (const chunk of fs.createReadStream(filePath)) { size += chunk.length; hash.update(chunk); }
  return { size, sha256: hash.digest("hex") };
}

export async function inspectImage(filePath) {
  const metadata = await sharp(filePath, { animated: true, failOn: "error" }).metadata();
  if (!metadata.format || !Number(metadata.width) || !Number(metadata.height)) throw new Error("O arquivo não contém uma imagem válida com dimensões identificáveis.");
  return metadata;
}

export async function validateWebp(filePath) {
  const metadata = await inspectImage(filePath);
  if (metadata.format !== "webp") throw new Error("Formato canônico inválido: esperado WebP, recebido " + metadata.format + ".");
  const stat = fs.statSync(filePath);
  if (!stat.isFile() || stat.size < 12) throw new Error("O WebP gerado está vazio ou incompleto.");
  return { metadata, size: stat.size };
}

export async function encodeToWebp(sourcePath, { quality = 92 } = {}) {
  if (!Number.isInteger(quality) || quality < 80 || quality > 100) throw new Error("A qualidade WebP deve ficar entre 80 e 100.");
  const sourceMetadata = await inspectImage(sourcePath);
  const sourceStat = fs.statSync(sourcePath);
  if (!sourceStat.isFile() || sourceStat.size < 8) throw new Error("A imagem de origem está vazia ou incompleta.");
  let buffer;
  if (sourceMetadata.format === "webp") {
    buffer = fs.readFileSync(sourcePath);
  } else {
    const lossless = sourceMetadata.format === "png" || sourceMetadata.hasAlpha === true;
    const animated = Number(sourceMetadata.pages || 1) > 1;
    const options = lossless ? { lossless: true, effort: 4, smartSubsample: true } : { quality, effort: 4, smartSubsample: true };
    buffer = await sharp(sourcePath, { animated, failOn: "error" }).rotate().webp(options).toBuffer();
  }
  const metadata = await sharp(buffer, { animated: true, failOn: "error" }).metadata();
  if (metadata.format !== "webp" || !metadata.width || !metadata.height || buffer.length < 12) throw new Error("A conversão não produziu um WebP válido.");
  return { buffer, sourceFormat: sourceMetadata.format, sourceMimeType: MIME_BY_FORMAT[sourceMetadata.format] || "application/octet-stream", sourceSize: sourceStat.size, width: metadata.width, height: metadata.height, pages: Number(metadata.pages || 1), outputSize: buffer.length, conversionVersion: WEBP_CONVERSION_VERSION, copiedWithoutReencoding: sourceMetadata.format === "webp" };
}

export async function convertToWebp(sourcePath, outputPath, options = {}) {
  const result = await encodeToWebp(sourcePath, options);
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, result.buffer, { flag: "wx" });
  const { buffer, ...metadata } = result;
  return metadata;
}