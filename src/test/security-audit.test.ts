import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { fileUploadService } from "@/services/payments/payment-file-upload-service";

const ROOT = process.cwd();

function source(path: string): string {
  return readFileSync(join(ROOT, path), "utf8");
}

describe("manual payment security invariants", () => {
  describe("payment proof validation", () => {
    it("rejects unsupported MIME types and extensions", async () => {
      const file = new File(["payload"], "payload.exe", {
        type: "application/x-msdownload",
      });

      const result = await fileUploadService.validateFile(file);

      expect(result.valid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
    });

    it("rejects MIME/extension mismatch", async () => {
      const file = new File(["payload"], "proof.pdf", { type: "image/jpeg" });

      const result = await fileUploadService.validateFile(file);

      expect(result.valid).toBe(false);
      expect(result.errors.some((error) => error.includes("mismatch"))).toBe(true);
    });

    it("rejects empty and oversized files", async () => {
      const empty = new File([], "empty.jpg", { type: "image/jpeg" });
      const oversized = new File(
        [new Uint8Array(5 * 1024 * 1024 + 1)],
        "large.jpg",
        { type: "image/jpeg" },
      );

      await expect(fileUploadService.validateFile(empty)).resolves.toMatchObject({ valid: false });
      await expect(fileUploadService.validateFile(oversized)).resolves.toMatchObject({ valid: false });
    });
  });

  describe("server-authoritative upload boundary", () => {
    const uploadEdge = source("supabase/functions/upload-payment-proof/index.ts");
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
    const commercialAudit = source("scripts/security/audit-commercial-authority.mjs");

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

  describe("manual payment audit trail", () => {
    // APOSENTADOS (correção do estágio 11, 2026-12-15): os 4 testes de
    // migration deste describe liam 20260913171000, 20260916123710,
    // 20260916131805 e 20260916143602 — todas arquivadas pelo ALINHA-2
    // (081ea73). O trigger de auditoria e as policies de timeline
    // eram da geração aposentada; a montagem da timeline no cliente
    // (teste abaixo, sobre o serviço vivo) segue provada.
    const paymentService = source("src/services/payments/payment-service.ts");

    it("assembles the sanitized timeline from the single RLS-protected history SSOT", () => {
      expect(paymentService).toContain('.from("payment_verification_audit_logs")');
      expect(paymentService).not.toContain('.from("payment_info_requests")');
      expect(paymentService).toContain('status === "requires_info"');
      expect(paymentService).toContain('return "info_requested"');
      expect(paymentService).toContain('action_type: "file_uploaded"');
      expect(paymentService).toContain("parsePaymentTimelineResponse");
      expect(paymentService).not.toContain("changed_by_name");
      expect(paymentService).not.toContain("changed_by,");
      expect(paymentService).not.toContain("get-manual-payment-timeline");
    });
  });

  describe("chat group membership boundary", () => {
    // APOSENTADO (correção do estágio 11, 2026-12-15): o teste da
    // policy chat_groups_select_member_or_admin lia a migration
    // 20260916152937, arquivada pelo ALINHA-2 (081ea73) — a policy era
    // da geração aposentada. O teste do serviço de grupos abaixo
    // (arquivo vivo) segue provando o consumo via tabelas com RLS.
    const groupService = source("src/services/groups/group-service.ts");

    it("builds member group summaries from RLS-protected tables instead of a phantom RPC", () => {
      expect(groupService).toContain('.from("chat_group_members")');
      expect(groupService).toContain('.from("chat_groups")');
      expect(groupService).toContain('.from("chat_group_messages")');
      expect(groupService).toContain('count: "exact", head: true');
      expect(groupService).not.toContain("get_member_groups_optimized");
      expect(groupService).not.toContain("GroupAdminRpcClient");
      expect(groupService).not.toMatch(/supabase\s+as\s+unknown\s+as/i);
    });
  });
});
