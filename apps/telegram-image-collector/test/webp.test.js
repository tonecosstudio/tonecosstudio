import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { convertToWebp, hashFile, validateWebp } from "../host/webp.js";

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tg-collector-webp-"));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 12, retryDelay: 250 }); } catch (error) { if (!["EPERM","EBUSY","EACCES"].includes(error.code)) throw error; } });
  return dir;
}

test("converte JPEG em WebP, preserva dimensões e produz hash verificável", async t => {
  const dir = fixture(t);
  const source = path.join(dir, "source.jpg");
  const output = path.join(dir, "output.webp");
  await sharp({ create: { width: 320, height: 200, channels: 3, background: "#d24a37" } })
    .jpeg({ quality: 90 }).toFile(source);

  const conversion = await convertToWebp(source, output);
  const validation = await validateWebp(output);
  const digest = await hashFile(output);

  assert.equal(conversion.sourceMimeType, "image/jpeg");
  assert.equal(validation.metadata.format, "webp");
  assert.equal(validation.metadata.width, 320);
  assert.equal(validation.metadata.height, 200);
  assert.equal(digest.size, conversion.outputSize);
  assert.match(digest.sha256, /^[0-9a-f]{64}$/);
});

test("converte PNG com transparência em WebP sem perdas", async t => {
  const dir = fixture(t);
  const source = path.join(dir, "alpha.png");
  const output = path.join(dir, "alpha.webp");
  await sharp({
    create: { width: 40, height: 30, channels: 4, background: { r: 220, g: 80, b: 30, alpha: 0.4 } }
  }).png().toFile(source);

  await convertToWebp(source, output);
  const decoded = await sharp(output).raw().toBuffer({ resolveWithObject: true });
  assert.equal(decoded.info.width, 40);
  assert.equal(decoded.info.height, 30);
  assert.equal(decoded.info.channels, 4);
  assert.ok(decoded.data.some((value, index) => index % 4 === 3 && value < 255));
});