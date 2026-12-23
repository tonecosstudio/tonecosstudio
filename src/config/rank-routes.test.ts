import { describe, expect, it } from "vitest";
import {
  afterLogin,
  isRankPath,
  LEGACY_REDIRECTS,
  legacyTarget,
  RANK_ROUTES,
} from "./rank-routes";

const ID = "22222222-2222-4222-8222-222222222222";

describe("endereços da loja", () => {
  it("cada página tem um endereço único", () => {
    const values = Object.values(RANK_ROUTES);
    expect(new Set(values).size).toBe(values.length);
  });
  it("mantém os que o Google e os clientes já conheciam", () => {
    const r = RANK_ROUTES;
    expect([
      r.homeRank,
      r.homeRankCatalog,
      r.homeRankModel,
      r.homeRankCharacter,
      r.homeRankCategory,
      r.homeRankCollections,
      r.homeRankContact,
      r.homeRankTerms,
      r.homeRankPrivacy,
      r.homeRankAccount,
      r.homeRankAccess,
      r.homeRankRecovery,
    ]).toEqual([
      "/",
      "/modelos",
      "/modelos/:slug",
      "/modelos/personagem/:slug",
      "/universo/:category",
      "/colecoes",
      "/contato",
      "/termos",
      "/privacidade",
      "/minha-conta",
      "/login",
      "/recuperar-senha",
    ]);
  });
  it("converte os links gravados no banco", () => {
    expect(legacyTarget(`/home-rank/conta/pedidos/${ID}`)).toBe(
      `/minha-conta/pedidos/${ID}`,
    );
    expect(legacyTarget("/home-rank/colecoes/akatsuki?de=aviso#topo")).toBe(
      "/colecoes/akatsuki?de=aviso#topo",
    );
    expect(legacyTarget("/minha-conta/avisos")).toBeNull();
  });
  it("não toma o painel de ferramentas", () => {
    expect(isRankPath("/admin/orcamentos")).toBe(false);
    expect(isRankPath("/painel/pedidos")).toBe(true);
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
      expect(isRankPath(path), `${from} -> ${to}`).toBe(true);
      expect(legacyTarget(to), `${from} -> ${to}`).toBeNull();
    }
  });
});

describe("depois do login", () => {
  it("volta para a página pedida", () => {
    expect(afterLogin("/home-rank/admin/catalogo")).toBe("/painel/catalogo");
    expect(afterLogin("/assinar?colecao=akatsuki")).toBe(
      "/assinar?colecao=akatsuki",
    );
    expect(afterLogin("/perfil/pedidos")).toBe("/minha-conta/pedidos");
    expect(afterLogin("/admin/orcamentos?quote=1")).toBe(
      "/admin/orcamentos?quote=1",
    );
  });
  it("recusa destino de fora ou que não existe", () => {
    for (const value of [
      null,
      "",
      "https://mal.example",
      "//mal.example",
      "/\\mal.example",
      "/login",
      "/administrar",
      "/nada/disso/aqui",
    ])
      expect(afterLogin(value)).toBe("/minha-conta");
  });
});
