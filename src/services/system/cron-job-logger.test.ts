import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";

// APOSENTADORIA (correção do estágio 11, 2026-12-15): esta suíte
// afirmava o schema cron_job_logs (tabela, RLS, RPCs de lifecycle
// start/complete/fail_cron_job_log e cleanup) sobre a migration dona
// 20260528110000_cron_job_logging_infrastructure.sql. O ALINHA-2
// (081ea73) moveu essa migration para
// supabase/migrations-archive/geracao-anterior-2026/ — o schema era da
// geração aposentada e a garantia morreu com ele: nenhuma migration
// da linhagem ativa cria cron_job_logs e não há equivalente vivo no
// cliente. Os 4 testes originais foram aposentados; o teste abaixo
// guarda o fato (a infraestrutura de log de cron NÃO volta à pasta
// ativa sem revisão desta decisão).

const MIGRATIONS_DIR = path.resolve(process.cwd(), "supabase", "migrations");
const ARCHIVED_OWNER = path.resolve(
  process.cwd(),
  "supabase",
  "migrations-archive",
  "geracao-anterior-2026",
  "20260528110000_cron_job_logging_infrastructure.sql",
);

describe("Cron Job Logging Infrastructure", () => {
  it("keeps the retired cron_job_logs schema out of the active lineage", () => {
    const activeSql = readdirSync(MIGRATIONS_DIR)
      .filter((fileName) => fileName.endsWith(".sql"))
      .map((fileName) =>
        readFileSync(path.join(MIGRATIONS_DIR, fileName), "utf8"),
      )
      .join("\n")
      .toLowerCase();
    expect(activeSql).not.toContain("create table if not exists public.cron_job_logs");
    expect(activeSql).not.toContain("cron_job_logs");
    expect(existsSync(ARCHIVED_OWNER)).toBe(true);
  });
});
