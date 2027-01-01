import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CARD_RULES_QUERY, useCardRules } from "@/hooks/useCardRules";
import { useCollections } from "@/hooks/useCollections";
import { useCollectionPlans } from "@/hooks/useCollectionPlans";
import { isDeskExample } from "@/services/admin/desk/example-mode";
import { parseMoney } from "@/services/admin/desk/order-lanes";
import {
  collectorErrorText,
  saveSiteSettings,
} from "@/services/collector/collector-service";
import {
  CARD_PRESETS,
  CARD_RULES_KEY,
  cardOptions,
  cardRulesProblem,
  EMPTY_CARD_RULES,
  MAX_INSTALLMENTS,
  type CardRules,
} from "@/services/pricing/card-price";
import { Block } from "../account/parts";
import { formatMoney } from "../ranks";
import { Fail } from "./parts";

const COUNTS = Array.from(
  { length: MAX_INSTALLMENTS },
  (_, index) => index + 1,
);
const text = (value: number | undefined) =>
  value === undefined ? "" : String(value).replace(".", ",");
const rate = (value: string) => Number(value.replace(",", "."));

function Rates({
  rules,
  onChange,
}: {
  rules: CardRules;
  onChange: (rules: CardRules) => void;
}) {
  const queryClient = useQueryClient();
  const [rates, setRates] = useState<Record<number, string>>(() =>
    Object.fromEntries(
      COUNTS.map((count) => [count, text(rules.rates[count])]),
    ),
  );
  const [fixed, setFixed] = useState(text(rules.fixed));
  const [visible, setVisible] = useState(rules.visible);
  const [note, setNote] = useState("");
  const [state, setState] = useState<{
    busy?: boolean;
    error?: string;
    saved?: boolean;
  }>({});
  const build = (
    nextRates = rates,
    nextFixed = fixed,
    nextVisible = visible,
  ): CardRules => ({
    visible: nextVisible,
    fixed: nextFixed.trim() === "" ? 0 : rate(nextFixed),
    rates: Object.fromEntries(
      COUNTS.filter((count) => (nextRates[count] ?? "").trim() !== "").map(
        (count) => [count, rate(nextRates[count])],
      ),
    ),
  });
  const update = (nextRates: Record<number, string>, nextFixed = fixed) => {
    setRates(nextRates);
    setFixed(nextFixed);
    setState({});
    const next = build(nextRates, nextFixed);
    if (cardRulesProblem({ ...next, visible: false }) === null) onChange(next);
  };
  const save = async (event: FormEvent) => {
    event.preventDefault();
    const next = build();
    const problem = cardRulesProblem(next);
    if (problem || state.busy) return setState({ error: problem ?? undefined });
    setState({ busy: true });
    try {
      if (!isDeskExample())
        await saveSiteSettings({ [CARD_RULES_KEY]: JSON.stringify(next) });
      queryClient.setQueryData(CARD_RULES_QUERY, next);
      setState({ saved: true });
    } catch (reason) {
      setState({ error: collectorErrorText(reason) });
    }
  };
  return (
    <form className="hr-panel" onSubmit={save}>
      <div
        className="hr-chips"
        role="group"
        aria-label="Preencher com as taxas de uma operadora"
      >
        {CARD_PRESETS.map((preset) => (
          <button
            key={preset.name}
            type="button"
            onClick={() => {
              setNote(preset.note);
              update(
                Object.fromEntries(
                  COUNTS.map((count) => [count, text(preset.rates[count])]),
                ),
                text(preset.fixed),
              );
            }}
          >
            Usar {preset.name}
          </button>
        ))}
      </div>
      <p className="hr-note">
        {note ||
          "Escolha uma operadora para preencher ou digite as taxas da sua conta."}{" "}
        Confira as taxas no painel da operadora antes de salvar.
      </p>
      <div className="ad-rates">
        {COUNTS.map((count) => (
          <label key={count}>
            {count === 1 ? "À vista" : `${count}x`}
            <span>
              <input
                inputMode="decimal"
                placeholder="Não oferecer"
                value={rates[count] ?? ""}
                onChange={(event) =>
                  update({ ...rates, [count]: event.target.value })
                }
              />
              %
            </span>
          </label>
        ))}
        <label>
          Fixo por venda
          <span>
            <input
              inputMode="decimal"
              value={fixed}
              onChange={(event) => update(rates, event.target.value)}
            />
            R$
          </span>
        </label>
      </div>
      <label className="hr-check">
        <input
          type="checkbox"
          checked={visible}
          onChange={(event) => {
            setVisible(event.target.checked);
            setState({});
          }}
        />
        <span>
          <b>Mostrar o cartão no site</b>O cliente vê as parcelas e o total em
          coleções e pedidos
        </span>
      </label>
      <Fail text={state.error ?? ""} />
      {state.saved && (
        <p className="hr-ok" role="status">
          Taxas salvas.
        </p>
      )}
      <button
        type="submit"
        className="hr-button ad-start"
        disabled={state.busy}
      >
        {state.busy ? "Salvando…" : "Salvar taxas"}
      </button>
    </form>
  );
}

/** Do preço no Pix para o cartão, com a mesma conta que o cliente vê. */
export function CalculatorDesk() {
  const saved = useCardRules();
  const plans = useCollectionPlans().data?.plans ?? [];
  const collections = useCollections().data ?? [];
  const [draft, setDraft] = useState<CardRules | null>(null);
  const [price, setPrice] = useState("300");
  const [payer, setPayer] = useState<"customer" | "store">("customer");
  const [copied, setCopied] = useState<"done" | "failed" | null>(null);
  if (saved.isPending)
    return (
      <div
        className="ac-skeleton"
        role="status"
        aria-label="Carregando taxas"
      />
    );
  const rules = draft ?? saved.data ?? EMPTY_CARD_RULES;
  const value = parseMoney(price);
  const options = value === null ? [] : cardOptions(value, rules, payer);
  const quick = new Map<number, string>();
  for (const { name, prices } of collections)
    if (prices?.["1"]) quick.set(prices["1"], `Avulsa de ${name}`);
  for (const plan of plans)
    if (!quick.has(plan.price))
      quick.set(
        plan.price,
        plan.pieces === 1 ? "Peça avulsa" : `${plan.pieces} peças`,
      );
  const message = [
    `Pix: ${formatMoney(value ?? 0)}`,
    ...options.map((option) =>
      option.installments === 1
        ? `Cartão à vista: ${formatMoney(option.total)}`
        : `Cartão em ${option.installments}x de ${formatMoney(option.installment)} (total ${formatMoney(option.total)})`,
    ),
    "Frete à parte.",
  ].join("\n");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied("done");
    } catch {
      setCopied("failed");
    }
  };
  return (
    <>
      <Block title="Quanto cobrar">
        <div className="hr-panel ad-calc">
          <label>
            Preço no Pix (R$)
            <input
              inputMode="decimal"
              value={price}
              aria-invalid={value === null}
              onChange={(event) => {
                setPrice(event.target.value);
                setCopied(null);
              }}
            />
          </label>
          {value === null && (
            <p className="hr-error">Escreva o valor assim: 1.234,56</p>
          )}
          {quick.size > 0 && (
            <div
              className="hr-chips"
              role="group"
              aria-label="Preços das coleções"
            >
              {[...quick].map(([amount, label]) => (
                <button
                  key={label}
                  type="button"
                  aria-pressed={value === amount}
                  onClick={() => setPrice(text(amount))}
                >
                  {label}, {formatMoney(amount)}
                </button>
              ))}
            </div>
          )}
          <div className="hr-modes" role="group" aria-label="Quem paga a taxa">
            <button
              type="button"
              aria-pressed={payer === "customer"}
              onClick={() => setPayer("customer")}
            >
              Cliente paga a taxa
            </button>
            <button
              type="button"
              aria-pressed={payer === "store"}
              onClick={() => setPayer("store")}
            >
              TONART Studio paga a taxa
            </button>
          </div>
          {options.length === 0 ? (
            <p className="hr-note">Preencha as taxas para ver as parcelas.</p>
          ) : (
            <>
              <div className="ad-calc-table">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Parcelas</th>
                      <th scope="col">Cliente paga</th>
                      <th scope="col">Taxa</th>
                      <th scope="col">Você recebe</th>
                    </tr>
                  </thead>
                  <tbody>
                    {options.map((option) => (
                      <tr key={option.installments}>
                        <th scope="row">
                          {option.installments === 1
                            ? "À vista"
                            : `${option.installments}x de ${formatMoney(option.installment)}`}
                        </th>
                        <td>{formatMoney(option.total)}</td>
                        <td>{formatMoney(option.fee)}</td>
                        <td>{formatMoney(option.net)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="hr-note">
                No link de pagamento, cobre o valor de “Cliente paga” e escolha
                parcelamento sem juros. Assim a operadora não soma outra taxa
                por cima.
              </p>
              {payer === "customer" && (
                <button
                  type="button"
                  className="hr-button ad-start"
                  onClick={() => void copy()}
                >
                  <span aria-live="polite">
                    {copied === "done"
                      ? "Copiado"
                      : copied === "failed"
                        ? "Não deu para copiar"
                        : "Copiar opções para o cliente"}
                  </span>
                </button>
              )}
            </>
          )}
        </div>
      </Block>
      <Block title="Taxas do cartão">
        <Rates rules={saved.data ?? EMPTY_CARD_RULES} onChange={setDraft} />
      </Block>
    </>
  );
}
