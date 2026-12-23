import { describe, expect, it } from "vitest";
import { afterLogin, currentRankPath, isRankPath, LEGACY_REDIRECTS, legacyTarget, rankRoutes } from "./rank-routes";

const ID = "22222222-2222-4222-8222-222222222222";

describe("endereços da nova identidade", () => {
  it("cada página tem um endereço único, antes e depois da troca", () => {
    for (const live of [false, true]) {
      const values = Object.values(rankRoutes(live));
      expect(new Set(values).size).toBe(values.length);
    }
    expect(Object.keys(rankRoutes(true)).sort()).toEqual(Object.keys(rankRoutes(false)).sort());
  });
  it("mantém os endereços que o Google e os clientes já conhecem", () => {
    const live = rankRoutes(true);
    expect([live.homeRank, live.homeRankCatalog, live.homeRankModel, live.homeRankCharacter, live.homeRankCategory, live.homeRankCollections, live.homeRankContact, live.homeRankTerms, live.homeRankPrivacy, live.homeRankAccount, live.homeRankAccess, live.homeRankRecovery]).toEqual(
      ["/", "/modelos", "/modelos/:slug", "/modelos/personagem/:slug", "/universo/:category", "/colecoes", "/contato", "/termos", "/privacidade", "/minha-conta", "/login", "/recuperar-senha"],
    );
  });
  it("converte os links gravados no banco", () => {
    expect(currentRankPath(`/home-rank/conta/pedidos/${ID}`, true)).toBe(`/minha-conta/pedidos/${ID}`);
    expect(currentRankPath("/home-rank/colecoes/akatsuki?de=aviso#topo", true)).toBe("/colecoes/akatsuki?de=aviso#topo");
    expect(currentRankPath("/home-rank/conta/colecoes", false)).toBe("/home-rank/conta/colecoes");
    expect(currentRankPath("/qualquer", true)).toBeNull();
  });
  it("não toma o painel antigo", () => {
    expect(isRankPath("/admin/orcamentos", true)).toBe(false);
    expect(isRankPath("/painel/pedidos", true)).toBe(true);
    expect(legacyTarget("/admin/producao")).toBeNull();
  });
});

describe("endereços antigos", () => {
  it.each([
    ["/landing", "/"],
    ["/catalogo?q=goku", "/modelos?q=goku"],
    ["/catalogo/antigos", "/modelos"],
    ["/universo", "/modelos"],
    ["/universo/games/god-of-war/kratos", "/universo/games/god-of-war"],
    ["/universo/personagem/homem-aranha", "/modelos?q=homem+aranha"],
    ["/colecoes/akatsuki/assinar", "/assinar?colecao=akatsuki"],
    ["/colecoes/akatsuki/itachi", "/colecoes/akatsuki"],
    ["/perfil/endereco", "/minha-conta/dados"],
    ["/perfil/pagamentos/9", "/minha-conta/pedidos"],
    ["/perfil/qualquer", "/minha-conta"],
    [`/meus-orcamentos?quote=${ID}`, `/minha-conta/pedidos/${ID}`],
    ["/meus-orcamentos?quote=../../admin", "/minha-conta/pedidos"],
    ["/home-rank", "/"],
    ["/home-rank/catalogo/bane", "/modelos/bane"],
  ])("%s leva a %s", (from, to) => expect(legacyTarget(from)).toBe(to));

  it("nenhum desvio aponta para outro desvio nem para página inexistente", () => {
    for (const [pattern] of LEGACY_REDIRECTS) {
      const from = pattern.replace("*", "x").replace(/:\w+/g, "exemplo");
      const to = legacyTarget(from)!;
      const path = to.split("?")[0];
      expect(isRankPath(path, true), `${from} -> ${to}`).toBe(true);
      expect(legacyTarget(to), `${from} -> ${to}`).toBeNull();
    }
  });
});

describe("depois do login", () => {
  it("volta para a página pedida", () => {
    expect(afterLogin("/home-rank/admin/catalogo", false)).toBe("/home-rank/admin/catalogo");
    expect(afterLogin("/assinar?colecao=akatsuki", true)).toBe("/assinar?colecao=akatsuki");
    expect(afterLogin("/perfil/pedidos", true)).toBe("/minha-conta/pedidos");
    expect(afterLogin("/admin/orcamentos?quote=1", true)).toBe("/admin/orcamentos?quote=1");
  });
  it("recusa destino de fora ou que não existe", () => {
    for (const value of [null, "", "https://mal.example", "//mal.example", "/\\mal.example", "/login", "/administrar", "/nada/disso/aqui"]) expect(afterLogin(value, true)).toBe("/minha-conta");
  });
});
