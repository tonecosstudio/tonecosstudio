/**
 * Limite de tempo das chamadas ao banco. Sem ele, uma conexão parada deixa a
 * tela em "Enviando…" para sempre e ainda prende as chamadas que vêm atrás.
 */
export const TIMEOUT_MESSAGE = "Failed to fetch: request timeout";

/** Arquivos e funções que falam com outros serviços precisam de mais tempo. */
export function requestTimeoutMs(url: string): number {
  const service = new URL(url).pathname.split("/")[1];
  if (service === "storage") return 120_000;
  if (service === "functions") return 60_000;
  return 20_000;
}

const urlOf = (input: RequestInfo | URL) =>
  typeof input === "string"
    ? input
    : input instanceof URL
      ? input.href
      : input.url;

export function createTimedFetch(baseFetch: typeof fetch): typeof fetch {
  return async (input, init) => {
    const controller = new AbortController();
    const outer =
      init?.signal ?? (input instanceof Request ? input.signal : null);
    if (outer?.aborted) controller.abort(outer.reason);
    else
      outer?.addEventListener("abort", () => controller.abort(outer.reason), {
        once: true,
      });

    // O relógio segue depois do cabeçalho: a resposta também pode parar no meio.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(
        () => {
          const reason = new TypeError(TIMEOUT_MESSAGE);
          controller.abort(reason);
          reject(reason);
        },
        requestTimeoutMs(urlOf(input)),
      );
    });
    try {
      return await Promise.race([
        baseFetch(input, { ...init, signal: controller.signal }),
        late,
      ]);
    } catch (error) {
      clearTimeout(timer);
      throw error;
    }
  };
}
