import { afterAll, afterEach, describe, expect, it } from "vitest";

import {
  checkRateLimit,
  cleanup,
  clearAllRateLimits,
} from "./rate-limiter";

describe("rate-limiter", () => {
  afterEach(() => {
    clearAllRateLimits();
  });

  afterAll(() => {
    cleanup();
  });

  it("blocks a key after the configured request limit", () => {
    const config = { maxRequests: 2, windowMs: 60_000 };

    expect(checkRateLimit("user:1:upload", config).allowed).toBe(true);
    expect(checkRateLimit("user:1:upload", config).allowed).toBe(true);

    const blocked = checkRateLimit("user:1:upload", config);

    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.retryAfter).toBeGreaterThan(0);
  });

  it("keeps subject-specific hook limits isolated", () => {
    // Reescrito sobre a API viva: o helper useRateLimit (removido na Onda B4,
    // 95d08cc) montava a chave `user:<subject>:<action>` e delegava a
    // checkRateLimit — a garantia de isolamento por sujeito se prova aqui
    // diretamente com as mesmas chaves.
    const config = { maxRequests: 1, windowMs: 60_000 };
    const firstUserKey = "user:user-a:profile-update";
    const secondUserKey = "user:user-b:profile-update";

    expect(checkRateLimit(firstUserKey, config).allowed).toBe(true);
    expect(checkRateLimit(firstUserKey, config).allowed).toBe(false);
    expect(checkRateLimit(secondUserKey, config).allowed).toBe(true);
  });

  // APOSENTADO (Onda B4, 95d08cc): o teste "reports active key stats from
  // the store" cobria getRateLimiterStats, helper de observabilidade sem
  // chamador de produção, removido na B4 e sem equivalente na API viva.
  // A garantia (contagem de chaves do store) não tem superfície pública
  // hoje; o comportamento do store segue provado pelos testes de
  // checkRateLimit/resetRateLimit/clearAllRateLimits acima e no
  // auth-session-service.test.ts.
});
