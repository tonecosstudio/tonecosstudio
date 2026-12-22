import { describe, expect, it } from "vitest";

import {
  ADMIN_ROUTES,
  PUBLIC_ROUTES,
  adminPaymentDetailsPath,
  adminUserDetailsSectionPath,
  adminUserDetailsPath,
  catalogCharacterModelsPath,
  catalogModelDetailsPath,
  collectionCharacterDetailsPath,
  collectionDetailsPath,
  isNovaHomeRoute,
  isSafeInAppPath,
  loginReturnToPath,
  paymentDetailsPath,
  profileSectionPath,
  resolveTonecosCustomerReturnPath,
  tonecosLoginReturnPath,
  resolveProfileRouteSectionId,
  subscribeCollectionPath,
} from "./routes";

describe("route helpers", () => {
  it("builds encoded app paths from route templates", () => {
    expect(paymentDetailsPath("pay 1")).toBe("/perfil/pagamentos/pay%201");
    expect(adminPaymentDetailsPath("pay/1")).toBe("/admin/pagamentos/pay%2F1");
    // adminCyclesPath foi removida na Onda B4 (95d08cc); a rota viva é a
    // constante ADMIN_ROUTES.creditsCycles e a query é montada pelo chamador.
    expect(`${ADMIN_ROUTES.creditsCycles}?month=5&year=2026`).toBe(
      "/admin/creditos/ciclos?month=5&year=2026",
    );
    expect(adminUserDetailsPath("user/1")).toBe("/admin/users/user%2F1");
    expect(adminUserDetailsSectionPath("user/1", "address")).toBe(
      "/admin/users/user%2F1/address",
    );
    expect(collectionDetailsPath("my collection")).toBe(
      "/colecoes/my%20collection",
    );
    expect(collectionCharacterDetailsPath("my collection", "char/1")).toBe(
      "/colecoes/my%20collection/char%2F1",
    );
    expect(catalogModelDetailsPath("model/1")).toBe("/modelos/model%2F1");
    // Nível 2 da vitrine agrupada (2026-12-21): a página do personagem é
    // endereçada pelo slug do modelo representante.
    expect(catalogCharacterModelsPath("2b-10871")).toBe(
      "/modelos/personagem/2b-10871",
    );
    expect(catalogCharacterModelsPath("model/1")).toBe(
      "/modelos/personagem/model%2F1",
    );
    expect(
      catalogModelDetailsPath(
        "43e97b32-c0af-4b88-a49d-1d454f077b46",
        "Androide 18",
      ),
    ).toBe("/modelos/androide-18-43e97b32-c0af-4b88-a49d-1d454f077b46");
    // Os builders catalogCharacterPath/catalogUniverse*Path foram
    // removidos na Onda B4 (95d08cc) — estavam mascarados nesta suíte
    // porque o bloco morria antes, em adminCyclesPath. O contrato vivo é
    // o template em PUBLIC_ROUTES (consumido pelo router em App.tsx);
    // as formas finais esperadas se compõem dele aqui.
    expect(
      PUBLIC_ROUTES.catalogCharacter.replace(":slug", "freeza-dragon-ball"),
    ).toBe("/universo/personagem/freeza-dragon-ball");
    expect(PUBLIC_ROUTES.catalogUniverseTheme.replace(":themeKey", "anime")).toBe(
      "/universo/anime",
    );
    expect(
      PUBLIC_ROUTES.catalogUniverseFranchise
        .replace(":themeKey", "anime")
        .replace(":franchiseKey", "dragon-ball"),
    ).toBe("/universo/anime/dragon-ball");
    expect(
      PUBLIC_ROUTES.catalogUniverseCharacter
        .replace(":themeKey", "anime")
        .replace(":franchiseKey", "dragon-ball")
        .replace(":characterSlug", "freeza"),
    ).toBe("/universo/anime/dragon-ball/freeza");
    expect(subscribeCollectionPath("my collection")).toBe(
      "/colecoes/my%20collection/assinar",
    );
    expect(loginReturnToPath("/perfil/pagamentos?status=pending")).toBe(
      "/login?next=%2Fperfil%2Fpagamentos%3Fstatus%3Dpending",
    );
    expect(loginReturnToPath("https://evil.example")).toBe("/login?next=%2F");
    expect(loginReturnToPath("//evil.example")).toBe("/login?next=%2F");
  });

  // APOSENTADO (Onda B4, 95d08cc): "extracts model ids from friendly
  // universe detail params" cobria resolveCatalogModelIdFromParam, apagada
  // na B4 sem equivalente nem chamador de produção. A garantia de ida
  // (montar o param slug-id) segue provada em "builds encoded app paths"
  // via catalogModelDetailsPath; a extração inversa não existe mais no app.

  it("keeps profile section routing canonical in Portuguese", () => {
    expect(profileSectionPath("info")).toBe("/perfil/conta");
    expect(profileSectionPath("payment")).toBe("/perfil/pagamentos");
    // resolveProfileSectionId é privada (Onda B4); a exportada canônica
    // para o sentido segmento-PT -> id é resolveProfileRouteSectionId, que
    // responde identicamente às quatro asserções abaixo. O sentido inverso
    // (id -> caminho) segue provado via profileSectionPath acima.
    expect(resolveProfileRouteSectionId("pagamentos")).toBe("payment");
    expect(resolveProfileRouteSectionId("pagamentos")).toBe("payment");
    expect(resolveProfileRouteSectionId("payment")).toBeNull();
    expect(resolveProfileRouteSectionId("payments")).toBeNull();
    expect(resolveProfileRouteSectionId("orders")).toBeNull();
  });

  it("returns customers to the exact recovered account section after login", () => {
    expect(resolveTonecosCustomerReturnPath("/perfil/dados-pessoais")).toBe(
      "/perfil/dados-pessoais",
    );
    expect(resolveTonecosCustomerReturnPath("/perfil/endereco")).toBe(
      "/perfil/endereco",
    );
    expect(tonecosLoginReturnPath("/perfil/pedidos")).toBe(
      "/login?next=%2Fperfil%2Fpedidos",
    );
    expect(resolveTonecosCustomerReturnPath("/admin")).toBe("/perfil");
    expect(resolveTonecosCustomerReturnPath("//evil.example")).toBe("/perfil");
    expect(resolveTonecosCustomerReturnPath("/perfil/../../admin")).toBe(
      "/perfil",
    );
    expect(
      resolveTonecosCustomerReturnPath("/perfil/endereco?redirect=/admin"),
    ).toBe("/perfil");
  });

  it("preserves only an exact quote link through customer authentication", () => {
    const quotePath =
      "/meus-orcamentos?quote=22222222-2222-4222-8222-222222222222";
    expect(resolveTonecosCustomerReturnPath(quotePath)).toBe(quotePath);
    expect(tonecosLoginReturnPath(quotePath)).toBe(
      "/login?next=" + encodeURIComponent(quotePath),
    );
    for (const invalid of [
      "/meus-orcamentos?quote=../../../admin",
      quotePath + "&next=/admin",
      quotePath + "#trick",
      "/meus-orcamentos?quote=",
      "/meus-orcamentos?quote=22222222",
    ]) {
      expect(resolveTonecosCustomerReturnPath(invalid)).toBe("/perfil");
    }
  });

  it("marks the nova home routes as concept-chrome routes", () => {
    for (const path of [
      "/",
      "/minha-conta",
      "/nova-home",
      "/nova-home/minha-conta",
    ]) {
      expect(isNovaHomeRoute(path)).toBe(true);
    }
    expect(isNovaHomeRoute("/minha-conta/")).toBe(true);
    for (const path of [
      "/landing",
      "/modelos",
      "/catalogo",
      "/sobre",
      "/admin",
    ]) {
      expect(isNovaHomeRoute(path)).toBe(false);
    }
  });

  it("accepts only bounded internal action paths", () => {
    expect(isSafeInAppPath("/perfil/pagamentos?status=pending")).toBe(true);
    expect(isSafeInAppPath("//evil.example")).toBe(false);
    expect(isSafeInAppPath("https://evil.example")).toBe(false);
    expect(isSafeInAppPath("/ok\nLocation: https://evil.example")).toBe(false);
    expect(isSafeInAppPath(`/${"a".repeat(2048)}`)).toBe(false);
  });
});
