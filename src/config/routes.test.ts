import { describe, expect, it } from "vitest";
import {
  adminPaymentDetailsPath,
  catalogModelDetailsPath,
  isHomeRankRoute,
  isSafeInAppPath,
  resolveTonecosCustomerReturnPath,
  tonecosLoginReturnPath,
  tonecosRecoveryPath,
} from "./routes";

const ID = "22222222-2222-4222-8222-222222222222";

describe("rotas", () => {
  it("codifica o que entra no endereço", () => {
    expect(adminPaymentDetailsPath("pay/1")).toBe("/admin/pagamentos/pay%2F1");
    expect(catalogModelDetailsPath("model/1")).toBe("/modelos/model%2F1");
    expect(
      catalogModelDetailsPath(
        "43e97b32-c0af-4b88-a49d-1d454f077b46",
        "Androide 18",
      ),
    ).toBe("/modelos/androide-18-43e97b32-c0af-4b88-a49d-1d454f077b46");
  });

  it("volta do e-mail para a página do cliente, inclusive por link antigo", () => {
    expect(resolveTonecosCustomerReturnPath("/minha-conta/pedidos")).toBe(
      "/minha-conta/pedidos",
    );
    expect(resolveTonecosCustomerReturnPath("/perfil/pedidos")).toBe(
      "/minha-conta/pedidos",
    );
    expect(
      resolveTonecosCustomerReturnPath(`/meus-orcamentos?quote=${ID}`),
    ).toBe(`/minha-conta/pedidos/${ID}`);
    expect(tonecosLoginReturnPath("/minha-conta/pedidos")).toBe(
      "/login?next=%2Fminha-conta%2Fpedidos",
    );
    expect(tonecosLoginReturnPath(null)).toBe("/login");
    expect(tonecosRecoveryPath(null, true)).toBe(
      "/recuperar-senha?action=update",
    );
    expect(tonecosRecoveryPath("/minha-conta/coins")).toBe(
      "/recuperar-senha?next=%2Fminha-conta%2Fcoins",
    );
  });

  it.each([
    "/admin",
    "/admin/orcamentos",
    "/painel",
    "/painel/pedidos",
    "//evil.example",
    "https://evil.example",
    "/perfil/../../admin",
    "/nao-existe",
  ])("um link de e-mail não leva a %s", (path) =>
    expect(resolveTonecosCustomerReturnPath(path)).toBe("/minha-conta"),
  );

  it("só as ferramentas em /admin usam a moldura anterior", () => {
    expect(
      ["/", "/painel/pedidos", "/nao-existe", "/admin/colecionadores"].every(
        isHomeRankRoute,
      ),
    ).toBe(true);
    expect(["/admin", "/admin/orcamentos"].some(isHomeRankRoute)).toBe(false);
    expect(isHomeRankRoute("/administrar")).toBe(true);
  });

  it("aceita só caminho interno e curto", () => {
    expect(isSafeInAppPath("/minha-conta/avisos?x=1")).toBe(true);
    expect(isSafeInAppPath("//evil.example")).toBe(false);
    expect(isSafeInAppPath("https://evil.example")).toBe(false);
    expect(isSafeInAppPath("/ok\nLocation: https://evil.example")).toBe(false);
    expect(isSafeInAppPath(`/${"a".repeat(2048)}`)).toBe(false);
  });
});
