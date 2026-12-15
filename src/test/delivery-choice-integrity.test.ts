import { readFileSync } from "node:fs";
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

const ROOT = process.cwd();

function source(path: string): string {
  return readFileSync(join(ROOT, path), "utf8").replace(/\r\n/g, "\n");
}

describe("delivery choice integrity", () => {
  const migration = source(
    "supabase/migrations/20260916154052_reconcile_delivery_choice_integrity.sql",
  );

  it("keeps delivery-character choices inside the active delivery collection", () => {
    expect(migration).toContain("CHARACTER_NOT_AVAILABLE_IN_DELIVERY_COLLECTION");
    expect(migration).toContain("c.is_active IS TRUE");
    expect(migration).toMatch(/cc\.collection_id\s*=\s*v_delivery\.collection_id/i);
    expect(migration).toMatch(/cc\.character_id\s*=\s*p_character_id/i);
    expect(migration).toContain("collection_character_id = v_collection_character_id");
  });

  it("clears stale character references when the collection changes", () => {
    expect(migration).toMatch(/character_id\s*=\s*CASE/i);
    expect(migration).toMatch(/collection_character_id\s*=\s*CASE/i);
    expect(migration).toContain("v_previous_collection_id IS DISTINCT FROM p_new_collection_id");
  });

  it("keeps automatic maintenance fail-closed and clears stale character choices", () => {
    expect(migration).toMatch(/c\.is_active\s+IS\s+TRUE/i);
    expect(migration).toMatch(/c\.status::text\s*=\s*'active'/i);
    expect(migration).toMatch(/character_id\s*=\s*NULL/i);
    expect(migration).toMatch(/collection_character_id\s*=\s*NULL/i);
    expect(migration).not.toMatch(/COALESCE\(c\.is_active,\s*true\)/i);
  });
});
