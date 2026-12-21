/** Testes do portão da fonte do catálogo — rodar com `node --test`. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  evaluateSourceValue,
  parseEnvFile,
  scanBundleTexts,
} from "./catalog-source-gate.mjs";

const fixture = (name) =>
  readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");

test("pre-build: só a string exata \"worker\" passa (fonte governante pós-4B)", () => {
  assert.equal(evaluateSourceValue("worker").ok, true);
  assert.equal(evaluateSourceValue(undefined).ok, false);
  assert.equal(evaluateSourceValue("").ok, false);
  assert.equal(evaluateSourceValue("supabase").ok, false);
  assert.equal(evaluateSourceValue("Worker").ok, false);
  assert.equal(evaluateSourceValue("worker ").ok, false);
});

test("pre-build: fixtures de ambiente (sem a variável reprova, com ela aprova)", () => {
  const sem = parseEnvFile(fixture("env-production-sem-fonte.env"));
  const com = parseEnvFile(fixture("env-production-com-fonte.env"));
  assert.equal(evaluateSourceValue(sem.VITE_CATALOG_SOURCE).ok, false);
  assert.equal(evaluateSourceValue(com.VITE_CATALOG_SOURCE).ok, true);
});

test("bundle: fixture worker-mode aprova (gateway presente, transporte supabase ausente)", () => {
  const scan = scanBundleTexts([
    { name: "worker-bundle.fixture.js", text: fixture("worker-bundle.fixture.js") },
  ]);
  assert.equal(scan.ok, true);
  assert.deepEqual(scan.missing, []);
  assert.deepEqual(scan.forbidden, []);
});

test("bundle: texto com o transporte supabase reprova; cada marcador proibido sozinho reprova", () => {
  const supabaseText =
    'if(a==="api/catalog")return{fn:"public_catalog_page",args:{}};fetch(`${u}/rest/v1/rpc/${fn}`);e("catalog_request_failed_"+s)';
  assert.equal(scanBundleTexts([{ name: "x.js", text: supabaseText }]).ok, false);
  const soPage =
    'read("api/catalog");throw new Error("catalog_request_failed_500");fn:"public_catalog_page"';
  assert.equal(scanBundleTexts([{ name: "x.js", text: soPage }]).ok, false);
  const soRpc =
    'read("api/catalog");throw new Error("catalog_request_failed_500");u+"/rest/v1/rpc/"+fn';
  assert.equal(scanBundleTexts([{ name: "x.js", text: soRpc }]).ok, false);
});

test("bundle: sem as strings do gateway reprova (bundle que nem é o do catálogo)", () => {
  assert.equal(
    scanBundleTexts([{ name: "x.js", text: 'read("api/catalog")' }]).ok,
    false,
  );
  assert.equal(
    scanBundleTexts([{ name: "x.js", text: 'throw new Error("catalog_request_failed_404")' }]).ok,
    false,
  );
  assert.equal(scanBundleTexts([{ name: "x.js", text: "const a=1;" }]).ok, false);
});
