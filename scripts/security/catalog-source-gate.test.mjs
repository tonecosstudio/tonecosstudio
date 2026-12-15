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

test("pre-build: só a string exata \"supabase\" passa", () => {
  assert.equal(evaluateSourceValue("supabase").ok, true);
  assert.equal(evaluateSourceValue(undefined).ok, false);
  assert.equal(evaluateSourceValue("").ok, false);
  assert.equal(evaluateSourceValue("worker").ok, false);
  assert.equal(evaluateSourceValue("Supabase").ok, false);
  assert.equal(evaluateSourceValue("supabase ").ok, false);
});

test("pre-build: fixtures de ambiente (sem a variável reprova, com ela aprova)", () => {
  const sem = parseEnvFile(fixture("env-production-sem-fonte.env"));
  const com = parseEnvFile(fixture("env-production-com-fonte.env"));
  assert.equal(evaluateSourceValue(sem.VITE_CATALOG_SOURCE).ok, false);
  assert.equal(evaluateSourceValue(com.VITE_CATALOG_SOURCE).ok, true);
});

test("bundle: fixture worker-mode reprova (nenhum marcador supabase)", () => {
  const scan = scanBundleTexts([
    { name: "worker-bundle.fixture.js", text: fixture("worker-bundle.fixture.js") },
  ]);
  assert.equal(scan.ok, false);
  assert.deepEqual(scan.missing.sort(), ["/rest/v1/rpc/", "public_catalog_page"]);
});

test("bundle: texto com o transporte supabase aprova; metade do marcador reprova", () => {
  const supabaseText =
    'if(a==="api/catalog")return{fn:"public_catalog_page",args:{}};fetch(`${u}/rest/v1/rpc/${fn}`)';
  assert.equal(scanBundleTexts([{ name: "x.js", text: supabaseText }]).ok, true);
  assert.equal(
    scanBundleTexts([{ name: "x.js", text: 'fn:"public_catalog_page"' }]).ok,
    false,
  );
  assert.equal(
    scanBundleTexts([{ name: "x.js", text: "u/rest/v1/rpc/public_catalog_model" }]).ok,
    false,
  );
});
