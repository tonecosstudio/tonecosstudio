/** Grava em `dist/_headers` os mesmos cabeçalhos que a Vercel aplica. */
import { readFileSync, writeFileSync } from "node:fs";
import { headersFile } from "../../cloudflare/site-headers.mjs";

const root = new URL("../../", import.meta.url);
const { headers } = JSON.parse(readFileSync(new URL("vercel.json", root), "utf8"));
writeFileSync(new URL("dist/_headers", root), headersFile(headers));
console.log(`dist/_headers: ${headers.length} regras`);
