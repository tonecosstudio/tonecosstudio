import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const REPO_ROOT = process.cwd();

function read(relativePath: string): string {
  return fs.readFileSync(path.join(REPO_ROOT, relativePath), "utf8");
}

describe("character choice deadline architecture", () => {
  // APOSENTADOS (correção do estágio 11, 2026-12-15): os testes da
  // janela pré-escolha e do estado de lembretes liam as migrations
  // 20260831061000_canonical_character_choice_window.sql e
  // 20260831062000_choice_request_reminder_state.sql — ambas foram
  // para o arquivo da geração aposentada no ALINHA-2 (081ea73); a
  // garantia (trigger/janela no banco) morreu com essa geração. Os
  // testes das edge functions abaixo seguem: os arquivos são vivos.

  it("sends reminders from pending production choice requests", () => {
    const source = read(
      "supabase/functions/cron-send-character-choice-reminders/index.ts",
    );

    expect(source).toContain('.from("production_queue")');
    expect(source).toContain('.eq("current_stage", "awaiting_choice")');
    expect(source).toContain('.eq("choice_status", "pending")');
    expect(source).toContain("choice_reminders_sent");
    expect(source).not.toContain('.from("character_choices")');
  });

  it("expires the canonical production request without hardcoding a seven-day promise", () => {
    const source = read(
      "supabase/functions/cron-expire-character-choices/index.ts",
    );

    expect(source).toContain('.from("production_queue")');
    expect(source).toContain('choice_status: "expired"');
    expect(source).toContain('"choice_expired"');
    expect(source).not.toContain("prazo de 7 dias");
    expect(source).not.toContain("7-day deadline");
  });
});
