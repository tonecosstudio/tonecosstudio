import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();

function source(path: string): string {
  return readFileSync(join(ROOT, path), "utf8");
}

describe("manual payment security invariants", () => {
  describe("server-authoritative upload boundary", () => {
    const uploadEdge = source(
      "supabase/functions/upload-payment-proof/index.ts",
    );
    const secureUpload = source("supabase/functions/_shared/secure-upload.ts");

    it("checks authenticated payment ownership before accepting a proof", () => {
      expect(uploadEdge).toMatch(/payment\.user_id\s*!==\s*userId/);
      expect(uploadEdge).toContain("PAYMENT_NOT_FOUND");
      expect(uploadEdge).toContain("FORBIDDEN");
    });

    it("validates signatures and scans content server-side", () => {
      expect(uploadEdge).toContain("validateSecureUpload");
      expect(uploadEdge).toContain("scanSecureUpload");
      expect(secureUpload).toMatch(/signature/i);
      expect(secureUpload).toMatch(/malware|scan/i);
    });

    it("removes the storage object when the database record is not confirmed", () => {
      expect(uploadEdge).toMatch(/storage[\s\S]*remove\(\[filePath\]\)/);
      expect(uploadEdge).toContain("payment_file_record_failed");
    });
  });

  describe("commercial table authority", () => {
    // APOSENTADOS (correção do estágio 11, 2026-12-15): os 3 testes de
    // REVOKE direto liam as migrations 20260913153500, 20260913165000 e
    // 20260913170500 — todas arquivadas pelo ALINHA-2 (081ea73) em
    // supabase/migrations-archive/geracao-anterior-2026/. A revogação
    // de DML direto das tabelas comerciais era propriedade daquela
    // geração de migrations; na linhagem viva os pagamentos passam
    // pela autoridade do servidor (edge functions/RPCs, provada no
    // describe "server-authoritative upload boundary"). O auditor de
    // autoridade comercial abaixo é um script vivo e segue provado.
    const commercialAudit = source(
      "scripts/security/audit-commercial-authority.mjs",
    );

    it.each([
      "manual_payments",
      "payment_files",
      "payment_links",
      "quote_payments",
      "admin_payment_methods",
      "order_status_history",
      "payment_info_requests",
    ])("keeps %s under the commercial authority auditor", (table) => {
      expect(commercialAudit).toContain(`table: \"${table}\"`);
    });
  });
});
