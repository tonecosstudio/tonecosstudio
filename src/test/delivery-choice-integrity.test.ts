import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Decisão (SITE-ENOENT-TRIO-DESENHO, mantida pelo SITE-ENOENT-QUARTETO-DESENHO,
// 2026-12-15): os `it`s que liam src/services/delivery/cycle-service.ts e
// src/services/delivery/delivery-cycle-mutations-service.ts foram aposentados
// junto das leituras dos dois arquivos. Os serviços foram removidos
// deliberadamente pela onda B3 (eef57a5b), com os testes próprios deles, como
// cluster vivo só por teste e sem nenhum consumidor vivo no app; a integridade
// que as asserções removidas vigiavam no cliente vive hoje no servidor — nesta
// migration e nas RPCs — e é afirmada sobre o SQL real pela suíte de RLS. Não
// restaurar os serviços nem reapontar os testes: não há dono vivo daquelas
// asserções. Os 3 testes abaixo leem só a migration, que segue no HEAD.
//
// APOSENTADORIA FINAL (correção do estágio 11, 2026-12-15): a própria
// migration 20260916154052_reconcile_delivery_choice_integrity.sql
// saiu da pasta ativa no ALINHA-2 (081ea73) para
// supabase/migrations-archive/geracao-anterior-2026/ — os 3 testes
// restantes foram aposentados com ela. A integridade de escolha de
// entrega era garantia da geração de ciclos/entregas aposentada e
// morreu com ela; não há objeto vivo equivalente na linhagem ativa.
// O teste abaixo guarda o fato: a migration NÃO volta à pasta ativa
// sem revisão desta decisão.

const ROOT = process.cwd();
const ACTIVE_MIGRATIONS = join(ROOT, "supabase", "migrations");
const ARCHIVED_MIGRATION = join(
  ROOT,
  "supabase",
  "migrations-archive",
  "geracao-anterior-2026",
  "20260916154052_reconcile_delivery_choice_integrity.sql",
);

describe("delivery choice integrity", () => {
  it("keeps the retired delivery-choice migration out of the active lineage", () => {
    const active = readdirSync(ACTIVE_MIGRATIONS);
    expect(
      active.some((f) => f.includes("reconcile_delivery_choice_integrity")),
    ).toBe(false);
    expect(existsSync(ARCHIVED_MIGRATION)).toBe(true);
  });
});
