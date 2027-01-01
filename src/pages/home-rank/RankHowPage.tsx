import { DEPOSIT_POLICY } from "@/config/deposit-policy";
import { Link } from "react-router-dom";
import {
  Hammer,
  PackageCheck,
  Paintbrush,
  Printer,
  ScanSearch,
  Truck,
  type LucideIcon,
} from "lucide-react";
import { CardPrice } from "@/components/home-rank/CardPrice";
import { PageTop } from "@/components/home-rank/PageTop";
import { openQuickSearch } from "@/components/home-rank/QuickSearch";
import { RankChrome } from "@/components/home-rank/RankChrome";
import { formatMoney } from "@/components/home-rank/ranks";
import { SizeTool } from "@/components/home-rank/SizeTool";
import { PRODUCTION_TIME } from "@/config/production-time";
import { PUBLIC_ROUTES } from "@/config/routes";
import { useDepositTiers } from "@/hooks/useDepositTiers";
import { depositForPrice } from "@/services/pricing/deposit-tiers";

/** As mesmas etapas que aparecem no pedido, dentro da conta. */
const STAGES: ReadonlyArray<{ name: string; text: string; icon: LucideIcon }> =
  [
    {
      name: "Preparação",
      text: "O modelo é conferido e ajustado para o tamanho que você escolheu.",
      icon: Hammer,
    },
    {
      name: "Impressão",
      text: "A peça é impressa em partes, que depois são limpas e montadas.",
      icon: Printer,
    },
    {
      name: "Pintura",
      text: "Base, sombras, luzes e olhos, tudo no pincel.",
      icon: Paintbrush,
    },
    {
      name: "Revisão",
      text: "Conferimos encaixes e acabamento antes de embalar.",
      icon: ScanSearch,
    },
    {
      name: "Envio",
      text: "Com o restante pago, ela segue embalada e o rastreio aparece no pedido.",
      icon: Truck,
    },
    {
      name: "Entregue",
      text: "A peça entra na sua estante e soma pontos no seu rank.",
      icon: PackageCheck,
    },
  ];
const EXAMPLE = 420;

/** Do pedido à estante: preço, pagamento, produção e tamanho. */
export default function RankHowPage() {
  const tiers = useDepositTiers();
  const deposit = tiers ? depositForPrice(EXAMPLE, tiers) : null;
  return (
    <RankChrome
      rank="C"
      title="Como funciona"
      description="Como pedir, pagar e acompanhar uma estatueta da TONART Studio, do orçamento à entrega."
    >
      <PageTop title="Do seu pedido até a sua estante" figure="C">
        <p>
          Cada peça é feita depois que você pede. Veja o que acontece em cada
          parte e quando você paga.
        </p>
      </PageTop>
      <section className="hr-section" aria-labelledby="hr-how-order">
        <div className="hr-wrap hr-how-pay">
          <div>
            <h2 id="hr-how-order">Pedir não custa nada</h2>
            <p className="hr-lead">
              Escolha no catálogo ou mande o nome do personagem. Respondemos com
              valor e prazo, e você decide.
            </p>
            <p className="hr-note">{PRODUCTION_TIME.full}</p>
            <div className="hr-actions">
              <Link className="hr-button" to={PUBLIC_ROUTES.homeRankQuote}>
                Pedir orçamento
              </Link>
              <button
                type="button"
                className="hr-link"
                onClick={openQuickSearch}
              >
                Procurar um personagem
              </button>
            </div>
          </div>
          {tiers && deposit !== null && (
            <div className="hr-panel">
              <h3>Você paga em dois momentos</h3>
              <table className="hr-how-table">
                <thead>
                  <tr>
                    <th scope="col">Valor da peça</th>
                    <th scope="col">Entrada no Pix</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th scope="row">Até {formatMoney(tiers.tier1MaxPrice)}</th>
                    <td>{formatMoney(tiers.tier1Amount)}</td>
                  </tr>
                  <tr>
                    <th scope="row">Até {formatMoney(tiers.tier2MaxPrice)}</th>
                    <td>{formatMoney(tiers.tier2Amount)}</td>
                  </tr>
                  <tr>
                    <th scope="row">Acima disso</th>
                    <td>{formatMoney(tiers.tier3Amount)}</td>
                  </tr>
                </tbody>
              </table>
              <p>
                Uma peça de {formatMoney(EXAMPLE)}: {formatMoney(deposit)} para
                reservar e {formatMoney(EXAMPLE - deposit)} quando ela ficar
                pronta. O frete é confirmado no orçamento.
              </p>
              <CardPrice price={EXAMPLE - deposit} />
              <p className="hr-note">{DEPOSIT_POLICY.short}</p>
            </div>
          )}
        </div>
      </section>
      <section
        className="hr-section hr-how-bench"
        aria-labelledby="hr-how-stages"
      >
        <div className="hr-wrap">
          <h2 id="hr-how-stages">O que acontece depois da entrada</h2>
          <p className="hr-lead">
            São as mesmas etapas que aparecem no seu pedido. Avisamos na conta
            quando ela chega na pintura, quando sai para entrega e quando chega.
          </p>
          <ol>
            {STAGES.map(({ name, text, icon: Icon }) => (
              <li key={name}>
                <Icon size={30} strokeWidth={2.25} aria-hidden="true" />
                <h3>{name}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>
      <SizeTool />
      <section className="hr-section" aria-labelledby="hr-how-more">
        <div className="hr-wrap hr-how-more">
          <h2 id="hr-how-more">E depois da primeira peça?</h2>
          <ul>
            <li data-rank="B">
              <Link to={`${PUBLIC_ROUTES.homeRank}#ranks`}>
                <strong>Suba de rank</strong>
                <span>
                  Cada peça recebida soma pontos no seu card de colecionador.
                </span>
              </Link>
            </li>
            <li data-rank="A">
              <Link to={PUBLIC_ROUTES.homeRankCollections}>
                <strong>Assine uma coleção</strong>
                <span>Um personagem por mês, com preço fixo.</span>
              </Link>
            </li>
            <li data-rank="D">
              <Link to={PUBLIC_ROUTES.homeRankContact}>
                <strong>Ficou com dúvida?</strong>
                <span>Veja as perguntas mais comuns ou fale com a gente.</span>
              </Link>
            </li>
          </ul>
        </div>
      </section>
    </RankChrome>
  );
}
