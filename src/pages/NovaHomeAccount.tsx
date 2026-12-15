import { useEffect, useState } from "react";
import { Page } from "@/components/layouts/Page";
import {
  useCoinsRules,
  levelForPiecesReceived,
  nextLevelForPiecesReceived,
} from "@/hooks/useCoinsRules";
import { PUBLIC_ROUTES, TONECOS_COMMERCIAL_ROUTES } from "@/config/routes";
import { getExampleAccount } from "@/services/account/tonart-account-example";
import {
  coinEntryToView,
  exampleAccountToView,
  realAccountToView,
  realOrderToView,
  type AccountView,
  type AccountViewCoinEntry,
  type AccountViewOrder,
} from "@/services/account/tonart-account-view";
import {
  COIN_ENTRIES_PAGE_SIZE,
  loadMoreRealAccountCoinEntries,
  loadMoreRealAccountOrders,
} from "@/services/account/tonart-real-account";
import { useRealTonecosAccount } from "@/hooks/useRealTonecosAccount";
import { useArcadeSounds } from "@/components/nova-home/useArcadeSounds";
import { NovaHomeAccountOverview } from "@/components/nova-home/NovaHomeAccountOverview";
import { NovaHomeAccountOrders } from "@/components/nova-home/NovaHomeAccountOrders";
import { NovaHomeAccountCoins } from "@/components/nova-home/NovaHomeAccountCoins";
import { NovaHomeAccountLevels } from "@/components/nova-home/NovaHomeAccountLevels";
import { NovaHomeAccountData } from "@/components/nova-home/NovaHomeAccountData";
import { NovaHomeHeader } from "@/components/nova-home/NovaHomeHeader";
import { NovaHomeFooter } from "@/components/nova-home/NovaHomeFooter";

const focus =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[hsl(var(--gold-accent))]";

type AccountTabId = "visao-geral" | "pedidos" | "coins" | "niveis" | "dados";

const TABS: Array<{ id: AccountTabId; label: string }> = [
  { id: "visao-geral", label: "Visão geral" },
  { id: "pedidos", label: "Pedidos e produção" },
  { id: "coins", label: "Coins" },
  { id: "niveis", label: "Níveis" },
  { id: "dados", label: "Meus dados" },
];

/**
 * Minha Conta da Nova Home — página do concept (`/minha-conta`, com o
 * legado `/nova-home/minha-conta` redirecionando para cá), na home
 * principal (`/`).
 *
 * Conta REAL quando há sessão no canal comercial: identidade, perfil,
 * saldo e extrato de Coins e pedidos vêm dos serviços comerciais
 * (`tonart-real-account`); sem sessão ou fora do canal comercial, a
 * página mostra a conta de EXEMPLO (nível Guardião, 11/12 peças rumo ao
 * Lenda, 164 Coins, pedido Zoro em produção e coleção Akatsuki 4/12),
 * sempre marcada como exemplo. Peças recebidas sem fonte verificada
 * ficam "a confirmar", nunca inventadas; a coleção Akatsuki vem de
 * `listMyCollectionProgress` e fica "a confirmar" sem coleção
 * configurada no admin. Sem as abas
 * Orçamentos/Pagamentos/Avisos/Suporte, que não vieram no concept.
 * Regras de Coins/entrada vêm dos serviços comerciais (banco primeiro,
 * fallback local com aviso); os dados da conta de exemplo vivem no
 * manifesto versionado `tonart-account-example.json`.
 *
 * Paginação real: a carga inicial traz a 1ª página de pedidos e do
 * extrato; "Ver mais pedidos" / "Ver mais movimentações" buscam as
 * páginas seguintes pelos serviços da conta (mesmo pipeline da carga
 * inicial) e somam aos cartões — pedidos novos entram antes das
 * entregas de coleção, que fecham a lista. O botão some ao alcançar o
 * total de orçamentos; no extrato, some quando um lote vem menor que
 * o tamanho da página (o serviço não expõe total). Na aba Coins da
 * conta real, o link "Ver a carteira completa" leva à carteira
 * (`/moedas`); no exemplo, nada disso aparece.
 *
 * `chrome="shell"`: na entrada comercial, a página não renderiza o
 * header/footer do concept — o shell comercial já tem a própria
 * navegação. Nas entradas pública e padrão, `chrome="concept"`.
 */
export default function NovaHomeAccount({
  chrome = "concept",
}: {
  chrome?: "concept" | "shell";
} = {}) {
  const sounds = useArcadeSounds();
  const coins = useCoinsRules();
  const realAccount = useRealTonecosAccount();
  const [tab, setTab] = useState<AccountTabId>("visao-geral");

  // Enquanto a conta real carrega, a página mostra o exemplo — sem
  // tela de espera e sem dado real pela metade.
  const real =
    realAccount.data?.status === "real" ? realAccount.data.account : null;
  const account = real
    ? realAccountToView(real)
    : exampleAccountToView(getExampleAccount());
  const rules = coins.data?.rules;
  const source = coins.data?.source;
  const piecesReceived = account.piecesReceived;
  const level =
    rules && piecesReceived !== null
      ? levelForPiecesReceived(piecesReceived, rules)
      : undefined;
  const nextLevel =
    rules && piecesReceived !== null
      ? nextLevelForPiecesReceived(piecesReceived, rules)
      : undefined;

  const selectTab = (next: AccountTabId) => {
    setTab(next);
    sounds.play("blip");
  };

  // Paginação (conta real): páginas seguintes de pedidos e do extrato,
  // convertidas pela mesma view da carga inicial. Os extras pertencem
  // à conta carregada — trocou a conta (login/logout), recomeçam.
  const [extraOrders, setExtraOrders] = useState<AccountViewOrder[]>([]);
  const [extraCoinEntries, setExtraCoinEntries] = useState<
    AccountViewCoinEntry[]
  >([]);
  const [loadingMoreOrders, setLoadingMoreOrders] = useState(false);
  const [loadingMoreEntries, setLoadingMoreEntries] = useState(false);
  const [entriesExhausted, setEntriesExhausted] = useState(false);
  const accountKey = `${account.mode}:${account.email ?? ""}`;
  useEffect(() => {
    setExtraOrders([]);
    setExtraCoinEntries([]);
    setEntriesExhausted(false);
  }, [accountKey]);

  const baseQuoteOrders = account.orders.filter(
    (order) => order.kind === "quote",
  );
  const deliveryOrders = account.orders.filter(
    (order) => order.kind === "collection_delivery",
  );
  const pagedAccount: AccountView = {
    ...account,
    orders: [...baseQuoteOrders, ...extraOrders, ...deliveryOrders],
    coinEntries: [...account.coinEntries, ...extraCoinEntries],
  };
  const hasMoreOrders =
    account.mode === "real" &&
    baseQuoteOrders.length + extraOrders.length < account.ordersTotal;
  const hasMoreEntries =
    account.mode === "real" && account.coinEntriesHasMore && !entriesExhausted;

  const loadMoreOrders = async () => {
    if (loadingMoreOrders) return;
    setLoadingMoreOrders(true);
    try {
      const more = await loadMoreRealAccountOrders(
        baseQuoteOrders.length + extraOrders.length,
      );
      setExtraOrders((current) => [...current, ...more.map(realOrderToView)]);
    } catch {
      // Sem a próxima página agora: o botão continua para tentar de novo.
    } finally {
      setLoadingMoreOrders(false);
    }
  };

  const loadMoreEntries = async () => {
    if (loadingMoreEntries) return;
    setLoadingMoreEntries(true);
    try {
      const more = await loadMoreRealAccountCoinEntries(
        account.coinEntries.length + extraCoinEntries.length,
      );
      // Lote menor que a página = o extrato acabou (não há total).
      if (more.length < COIN_ENTRIES_PAGE_SIZE) setEntriesExhausted(true);
      setExtraCoinEntries((current) => [
        ...current,
        ...more.map(coinEntryToView),
      ]);
    } catch {
      // Idem pedidos: o botão continua para tentar de novo.
    } finally {
      setLoadingMoreEntries(false);
    }
  };

  return (
    <Page
      title="Minha Conta — TONART"
      description="Minha conta TONART: nível de colecionador, Coins, pedidos em produção, coleção Akatsuki e meus dados."
      keywords={["tonart", "minha conta", "coins", "colecionador", "akatsuki"]}
    >
      {chrome === "concept" && (
        <NovaHomeHeader sounds={sounds} sectionBase={PUBLIC_ROUTES.home} />
      )}

      <section className="px-5 py-14 sm:px-8 sm:py-20">
        <div className="mx-auto max-w-6xl">
          <a
            href={PUBLIC_ROUTES.home}
            onClick={() => sounds.play("blip")}
            className={`inline-flex min-h-11 items-center text-[13px] font-bold uppercase tracking-[0.12em] text-[#ffd94d] hover:text-[#f5b90d] ${focus}`}
          >
            ◂ Voltar para a nova home
          </a>

          <div className="mb-10 mt-6 max-w-[720px]">
            <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-[#ff8a1e]">
              {account.mode === "real"
                ? "// Minha conta"
                : "// Minha conta — exemplo"}
            </p>
            <h1
              className="mt-4 text-[clamp(17px,2.7vw,28px)] uppercase leading-[1.6] text-[#f7f1de]"
              style={{ fontFamily: "'Press Start 2P', monospace" }}
            >
              Minha{" "}
              <span className="text-[#f5b90d] [text-shadow:3px_3px_0_#4a3403]">
                conta
              </span>
            </h1>
            <p className="mt-3 text-[18px] leading-[1.55] text-[#b3a888]">
              Seu nível de colecionador, seus Coins, seus pedidos em produção e
              a sua coleção — tudo num só lugar.
            </p>
            {account.mode === "real" && account.displayName && (
              <p className="mt-3 text-[18px] font-bold leading-[1.55] text-[#ffd94d]">
                Olá, {account.displayName}.
              </p>
            )}
            {account.mode === "real" ? (
              <p className="mt-4 border-2 border-[#f5b90d] bg-[rgba(245,185,13,0.08)] px-4 py-3 text-[14.5px] font-bold leading-[1.55] text-[#ffd94d]">
                Sua conta — estes são os dados da sua conta TONART.{" "}
                <a
                  href={TONECOS_COMMERCIAL_ROUTES.account}
                  className={`underline hover:text-[#f5b90d] ${focus}`}
                >
                  Ver conta completa ▸
                </a>
              </p>
            ) : (
              <p className="mt-4 border-2 border-[#f5b90d] bg-[rgba(245,185,13,0.08)] px-4 py-3 text-[14.5px] font-bold leading-[1.55] text-[#ffd94d]">
                Conta de exemplo: os dados abaixo são fictícios, só para mostrar
                a página. Nenhum dado real de cliente, sem login e sem Supabase
                por enquanto.
                {realAccount.data?.status === "logged-out" && (
                  <>
                    {" "}
                    <a
                      href={TONECOS_COMMERCIAL_ROUTES.login}
                      className={`underline hover:text-[#f5b90d] ${focus}`}
                    >
                      Entre na sua conta
                    </a>{" "}
                    para ver seus dados reais.
                  </>
                )}
                {realAccount.data?.status === "unavailable" && (
                  <>
                    {" "}
                    A conta real não está disponível neste canal público — ela
                    vive no canal comercial.
                  </>
                )}
                {realAccount.data?.status === "error" && (
                  <> Não foi possível carregar sua conta real agora.</>
                )}
              </p>
            )}
          </div>

          <div className="mb-8 grid gap-4 border-2 border-[#f5b90d] bg-[#14110a] px-5 py-5 shadow-[8px_8px_0_rgba(245,185,13,0.14)] sm:grid-cols-3">
            <div>
              <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-[#ff8a1e]">
                Nível
              </p>
              <p className="mt-2 text-[22px] font-bold uppercase leading-[1.3] text-[#f7f1de]">
                {level ? level.name : "A confirmar"}
              </p>
              <p className="mt-1 text-[14px] leading-[1.5] text-[#b3a888]">
                {piecesReceived === null
                  ? "Peças recebidas a confirmar — o nível aparece aqui quando o estúdio confirmar."
                  : nextLevel
                    ? `${piecesReceived} de ${nextLevel.minPieces} peças rumo ao ${nextLevel.name} — falta ${nextLevel.minPieces - piecesReceived} peça${nextLevel.minPieces - piecesReceived === 1 ? "" : "s"}.`
                    : level
                      ? `${level.name} alcançado — nível máximo.`
                      : "Nível a confirmar — o nível aparece aqui quando as regras forem carregadas."}
              </p>
            </div>
            <div>
              <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-[#ff8a1e]">
                Saldo de Coins
              </p>
              <p className="mt-2 text-[22px] font-bold uppercase leading-[1.3] text-[#f7f1de]">
                {account.coinsBalance.toLocaleString("pt-BR")} Coins
              </p>
              <p className="mt-1 text-[14px] leading-[1.5] text-[#b3a888]">
                1 Coin = R$ 1 de desconto.
                {account.coinsNextExpiryAt && (
                  <>
                    {" "}
                    Bônus vencem a partir de{" "}
                    {new Date(
                      account.coinsNextExpiryAt,
                    ).toLocaleDateString("pt-BR")}
                    .
                  </>
                )}
              </p>
            </div>
            <div>
              <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-[#ff8a1e]">
                Cashback
              </p>
              <p className="mt-2 text-[22px] font-bold uppercase leading-[1.3] text-[#f7f1de]">
                {level ? `${level.cashbackPercent}%` : "a confirmar"}{" "}
                por pedido
              </p>
              <p className="mt-1 text-[14px] leading-[1.5] text-[#b3a888]">
                A partir de 3 peças recebidas.
              </p>
            </div>
          </div>

          <div
            role="tablist"
            aria-label="Seções da minha conta"
            className="mb-8 flex flex-wrap gap-2"
          >
            {TABS.map((item) => {
              const active = item.id === tab;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-controls={`nova-conta-${item.id}`}
                  id={`nova-conta-tab-${item.id}`}
                  onClick={() => selectTab(item.id)}
                  className={`min-h-11 border-2 px-4 text-[13px] font-bold uppercase tracking-[0.08em] ${focus} ${
                    active
                      ? "border-[#f5b90d] bg-[#f5b90d] text-[#191204] shadow-[0_3px_0_#b97e04]"
                      : "border-[#3a2f14] bg-[#14110a] text-[#f7f1de] hover:border-[#f5b90d] hover:text-[#ffd94d]"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <div
            role="tabpanel"
            id={`nova-conta-${tab}`}
            aria-labelledby={`nova-conta-tab-${tab}`}
          >
            {tab === "visao-geral" && (
              <NovaHomeAccountOverview
                account={account}
                rules={rules}
                source={source}
                onGoToCoins={() => selectTab("coins")}
                onGoToLevels={() => selectTab("niveis")}
              />
            )}
            {tab === "pedidos" && (
              <>
                <NovaHomeAccountOrders account={pagedAccount} />
                {hasMoreOrders && (
                  <div className="mt-4">
                    <button
                      type="button"
                      onClick={() => void loadMoreOrders()}
                      disabled={loadingMoreOrders}
                      className={`min-h-11 border-2 border-[#3a2f14] bg-[#14110a] px-4 text-[13px] font-bold uppercase tracking-[0.08em] text-[#f7f1de] hover:border-[#f5b90d] hover:text-[#ffd94d] disabled:cursor-wait disabled:opacity-60 ${focus}`}
                    >
                      {loadingMoreOrders
                        ? "Carregando…"
                        : "Ver mais pedidos"}
                    </button>
                  </div>
                )}
              </>
            )}
            {tab === "coins" && (
              <>
                <NovaHomeAccountCoins
                  account={pagedAccount}
                  rules={rules}
                  source={source}
                />
                {account.mode === "real" && (
                  <p className="mt-4">
                    <a
                      href={TONECOS_COMMERCIAL_ROUTES.coins}
                      className={`inline-flex min-h-11 items-center text-[13px] font-bold uppercase tracking-[0.12em] text-[#ffd94d] hover:text-[#f5b90d] ${focus}`}
                    >
                      Ver a carteira completa ▸
                    </a>
                  </p>
                )}
                {hasMoreEntries && (
                  <div className="mt-4">
                    <button
                      type="button"
                      onClick={() => void loadMoreEntries()}
                      disabled={loadingMoreEntries}
                      className={`min-h-11 border-2 border-[#3a2f14] bg-[#14110a] px-4 text-[13px] font-bold uppercase tracking-[0.08em] text-[#f7f1de] hover:border-[#f5b90d] hover:text-[#ffd94d] disabled:cursor-wait disabled:opacity-60 ${focus}`}
                    >
                      {loadingMoreEntries
                        ? "Carregando…"
                        : "Ver mais movimentações"}
                    </button>
                  </div>
                )}
              </>
            )}
            {tab === "niveis" && (
              <NovaHomeAccountLevels
                rules={rules}
                source={source}
                piecesReceived={piecesReceived}
                akatsukiOwned={account.akatsukiOwned}
                akatsukiTotal={account.akatsukiTotal}
              />
            )}
            {tab === "dados" && (
              <NovaHomeAccountData
                profile={
                  account.mode === "real"
                    ? {
                        fullName: account.displayName,
                        email: account.email,
                      }
                    : undefined
                }
              />
            )}
          </div>
        </div>
      </section>

      {chrome === "concept" && <NovaHomeFooter />}
    </Page>
  );
}
