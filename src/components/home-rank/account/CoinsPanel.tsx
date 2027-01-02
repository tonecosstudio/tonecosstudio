import { useState } from "react";
import { Link } from "react-router-dom";
import { PUBLIC_ROUTES } from "@/config/routes";
import type { AccountData } from "@/hooks/useAccountData";
import type { TonecosCoinEntry } from "@/services/coins/tonecos-coins-service";
import {
  cashbackForRank,
  coinsOnSingleOrders,
} from "@/services/collector/rank-points";
import { formatMoney } from "../ranks";
import { Block, formatDate, LoadError } from "./parts";

const coins = (value: number) => value.toLocaleString("pt-BR");

export function CoinEntries({
  entries,
}: {
  entries: readonly TonecosCoinEntry[];
}) {
  if (entries.length === 0) {
    return (
      <p className="hr-note">
        Nenhum movimento ainda. Seus Coins aparecem aqui.
      </p>
    );
  }
  return (
    <ul className="ac-entries">
      {entries.map((entry) => (
        <li key={entry.id}>
          <span>
            <b>{entry.reason}</b>
            {formatDate(entry.createdAt)}
          </span>
          <strong data-out={entry.delta < 0}>
            {entry.delta > 0 ? "+" : "−"}
            {coins(Math.abs(entry.delta))}
          </strong>
        </li>
      ))}
    </ul>
  );
}

export function CoinsPanel({ data }: { data: AccountData }) {
  const { account, coinsRules, rank } = data;
  const [kind, setKind] = useState<"all" | "in" | "out">("all");
  const [price, setPrice] = useState("500");
  const real = account.data;
  if (account.isError)
    return (
      <LoadError what="Seu extrato" retry={() => void account.refetch()} />
    );
  if (!real)
    return (
      <div
        className="ac-skeleton"
        role="status"
        aria-label="Carregando Coins"
      />
    );

  const singles = coinsOnSingleOrders(coinsRules);
  const value = Number(price);
  const usable =
    coinsRules && value > 0
      ? Math.min(
          real.coinsBalance,
          Math.floor((value * coinsRules.usageCapPercent) / 100),
        )
      : null;
  const entries = real.coinEntries.filter(
    (entry) =>
      kind === "all" || (kind === "in" ? entry.delta > 0 : entry.delta < 0),
  );
  return (
    <>
      <section className="ac-wallet">
        <div>
          <span>{singles ? "Saldo para usar" : "Coins guardados"}</span>
          <strong>{coins(real.coinsBalance)}</strong>
          <p>
            {singles
              ? `Equivale a ${formatMoney(real.coinsBalance)} de desconto.`
              : "O uso ainda não abriu. Avisamos por aqui quando abrir."}
          </p>
          {real.coinsNextExpiryAt && (
            <p className="ac-wallet-expiry">
              Próximo vencimento em {formatDate(real.coinsNextExpiryAt)}
            </p>
          )}
        </div>
        <dl>
          <div>
            <dt>Já ganhou</dt>
            <dd>{coins(real.coinsTotalEarned)}</dd>
          </div>
          <div>
            <dt>Já usou</dt>
            <dd>{coins(real.coinsTotalSpent)}</dd>
          </div>
          <div>
            <dt>Venceram</dt>
            <dd>{coins(real.coinsTotalExpired)}</dd>
          </div>
        </dl>
      </section>
      <div className="ac-pair ac-pair-wide">
        <Block
          title="Extrato"
          action={
            <div className="hr-chips" role="group" aria-label="Filtrar extrato">
              {(
                [
                  ["all", "Tudo"],
                  ["in", "Entradas"],
                  ["out", "Usos"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={kind === key}
                  onClick={() => setKind(key)}
                >
                  {label}
                </button>
              ))}
            </div>
          }
        >
          <CoinEntries entries={entries} />
          {real.coinEntriesHasMore && (
            <p className="hr-note">Mostrando os 20 movimentos mais recentes.</p>
          )}
        </Block>
        {singles ? (
          <Block title="Quanto dá para usar?">
            <div className="hr-panel ac-flat">
              <label>
                Valor da próxima peça, em reais
                <input
                  type="number"
                  min="1"
                  inputMode="numeric"
                  value={price}
                  onChange={(event) => setPrice(event.target.value)}
                />
              </label>
              <dl className="hr-summary" aria-live="polite">
                <div>
                  <dt>Você pode abater</dt>
                  <dd>
                    {usable === null ? "A confirmar" : formatMoney(usable)}
                  </dd>
                </div>
                <div>
                  <dt>Sairia por</dt>
                  <dd>
                    {usable === null
                      ? "A confirmar"
                      : formatMoney(value - usable)}
                  </dd>
                </div>
              </dl>
              <p className="hr-note">
                {coinsRules
                  ? `Coins pagam até ${coinsRules.usageCapPercent}% da peça. No rank ${rank}, cada pedido avulso devolve ${cashbackForRank(rank, coinsRules)}% do que você paga em dinheiro.`
                  : "O limite de uso é confirmado no orçamento."}
              </p>
              <p className="hr-note">
                A entrada e as coleções são pagas em dinheiro. Cashback e bônus
                valem por 12 meses, e os mais antigos saem primeiro.
              </p>
            </div>
          </Block>
        ) : (
          <Block title="Como ganhar Coins">
            <div className="hr-panel ac-flat">
              <p>
                {coinsRules && coinsRules.planBonusPerPiece > 0
                  ? `Cada peça de coleção que você recebe soma ${coinsRules.planBonusPerPiece} Coins ao seu saldo.`
                  : "Os Coins são o bônus de quem assina uma coleção."}
              </p>
              <p className="hr-note">
                Pedidos avulsos não dão nem aceitam Coins. Eles valem por 12
                meses, e os mais antigos saem primeiro.
              </p>
              <Link className="hr-link" to={PUBLIC_ROUTES.homeRankCollections}>
                Ver coleções
              </Link>
            </div>
          </Block>
        )}
      </div>
    </>
  );
}
