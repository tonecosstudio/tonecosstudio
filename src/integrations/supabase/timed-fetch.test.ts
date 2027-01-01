import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { commercialQuoteErrorText } from "@/pages/commercial/commercial-quote-error-text";
import {
  createTimedFetch,
  requestTimeoutMs,
  TIMEOUT_MESSAGE,
} from "./timed-fetch";

const REST = "https://x.supabase.co/rest/v1/rpc/submit_catalog_quote_request";

describe("limite de tempo das chamadas", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("desiste da conexão parada e cancela o pedido", async () => {
    let signal: AbortSignal | null | undefined;
    const stuck = vi.fn((_url: unknown, init?: RequestInit) => {
      signal = init?.signal;
      return new Promise<Response>(() => {});
    });
    const result = createTimedFetch(stuck as typeof fetch)(REST);
    const check = expect(result).rejects.toThrow(TIMEOUT_MESSAGE);
    await vi.advanceTimersByTimeAsync(19_999);
    expect(signal?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await check;
    expect(signal?.aborted).toBe(true);
  });

  it("devolve a resposta normal e mantém os dados da chamada", async () => {
    const response = new Response("ok");
    const base = vi.fn().mockResolvedValue(response);
    await expect(
      createTimedFetch(base)(REST, { method: "POST", body: "{}" }),
    ).resolves.toBe(response);
    expect(base).toHaveBeenCalledWith(
      REST,
      expect.objectContaining({ method: "POST", body: "{}" }),
    );
  });

  it("respeita o cancelamento de quem chamou", async () => {
    const caller = new AbortController();
    let signal: AbortSignal | null | undefined;
    const base = vi.fn((_url: unknown, init?: RequestInit) => {
      signal = init?.signal;
      return Promise.resolve(new Response("ok"));
    });
    await createTimedFetch(base as typeof fetch)(REST, {
      signal: caller.signal,
    });
    caller.abort();
    expect(signal?.aborted).toBe(true);
  });

  it("dá mais tempo a arquivos e funções", () => {
    expect(requestTimeoutMs("https://x.co/storage/v1/object/a")).toBe(120_000);
    expect(requestTimeoutMs("https://x.co/functions/v1/tonart-payments")).toBe(
      60_000,
    );
    expect(requestTimeoutMs(REST)).toBe(20_000);
  });

  it("explica ao cliente o que fazer", () => {
    expect(
      commercialQuoteErrorText({ message: `TypeError: ${TIMEOUT_MESSAGE}` }),
    ).toMatch(/Minha conta/);
  });
});
