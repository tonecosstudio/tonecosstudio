import {
  getLocalFallbackAkatsukiPlans,
  type AkatsukiPlanId,
} from "@/services/commercial/tonart-commercial-fallback";
import { calculateDepositForPrice } from "@/services/pricing/pricing-settings-service";
import { useCollectionPlans } from "@/hooks/useCollectionPlans";
import { usePricingSettings } from "@/hooks/usePricingSettings";
import { resolveNovaHomePricing } from "./novaHomePricing";
import type { useArcadeSounds } from "./useArcadeSounds";
import { Gold, NovaHomeSectionTitle } from "./NovaHomeSectionTitle";

const INSTAGRAM_URL = "https://www.instagram.com/tonecosstudios/";

const currency = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

const focus =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[hsl(var(--gold-accent))]";

const PLAN_LABELS: Record<AkatsukiPlanId, string> = {
  avulso: "Avulso",
  trimestral: "Trimestral",
  semestral: "Semestral ★",
  completa: "Completa",
};

const PLAN_CTAS: Record<AkatsukiPlanId, string> = {
  avulso: "Pedir avulso",
  trimestral: "Entrar na coleção",
  semestral: "Entrar na coleção",
  completa: "Fechar a coleção",
};

/**
 * Coleção Akatsuki 1/10 — planos da vitrine.
 *
 * Preços e bônus vêm do serviço de planos de coleção (SSOT): o banco
 * (`subscription_plans`, editável em Admin → Planos) governa quando o
 * conjunto vendável está ativo; o manifesto comercial local é o espelho
 * enquanto o comércio está dormente (avulso R$ 300, trimestral R$ 750,
 * semestral R$ 1.350, completa R$ 2.400; bônus 30/60/120 Coins). O
 * avulso não tem bônus de plano — vale o cashback de 5% do pedido. A
 * entrada do avulso é a faixa escalonada do serviço de preços (R$ 50
 * para a peça de R$ 300). Curadoria da Tonecos: a loja escolhe tema,
 * personagens e escala.
 */
export function NovaHomeAkatsuki({
  sounds,
}: {
  sounds: ReturnType<typeof useArcadeSounds>;
}) {
  const plansQuery = useCollectionPlans();
  // Enquanto a leitura oficial não volta, o espelho local segura a
  // vitrine (são os valores decididos, nunca estimativa). Se a leitura
  // falhar fechado (dado corrompido no banco), a seção não publica
  // número nenhum — mostra a indisponibilidade.
  const plans = plansQuery.data?.plans ?? getLocalFallbackAkatsukiPlans();
  const pricing = usePricingSettings();
  const effectivePricing = resolveNovaHomePricing(pricing);

  return (
    <section
      id="colecoes"
      aria-label="Coleção Akatsuki"
      className="scroll-mt-24 px-5 py-14 sm:px-8 sm:py-20"
    >
      <div className="mx-auto max-w-6xl">
        <NovaHomeSectionTitle
          tag="// Collection mode"
          title={
            <>
              Coleção <Gold>Akatsuki</Gold>:
              <br />
              12 personagens, preço travado
            </>
          }
          intro="A curadoria é nossa — tema, personagens e escala escolhidos pela TONART. Você entra na coleção e garante cada peça por um valor por peça menor que o avulso, sem entrada por peça. Preços da escala 1/10:"
        />
        {plansQuery.isError ? (
          <p className="border-2 border-[#3a2f14] bg-[#14110a] px-5 py-6 text-[16px] leading-[1.55] text-[#b3a888]">
            Os valores da coleção estão indisponíveis no momento. Fale com a
            loja no{" "}
            <a
              href={INSTAGRAM_URL}
              target="_blank"
              rel="noreferrer"
              className={`font-bold text-[#ffd94d] underline ${focus}`}
            >
              Instagram
            </a>{" "}
            para os preços atuais.
          </p>
        ) : (
          <div className="grid items-stretch gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {plans.map((plan) => {
              const featured = plan.plan === "semestral";
              const entry =
                plan.plan === "avulso" && effectivePricing
                  ? calculateDepositForPrice(plan.price, effectivePricing)
                  : null;
              const bullets =
                plan.plan === "avulso"
                  ? [
                      "Você escolhe o personagem",
                      entry !== null
                        ? `Entrada fixa de ${currency.format(entry)} via Pix`
                        : "Entrada fixa via Pix",
                      "Cashback de 5% em Coins",
                    ]
                  : plan.plan === "trimestral"
                    ? [
                        "Preço por peça travado",
                        "Pacote à vista, sem entrada por peça",
                        `Bônus de ${plan.bonusCoins} TONART Coins`,
                      ]
                    : plan.plan === "semestral"
                      ? [
                          "Preço por peça travado",
                          "Pacote à vista, sem entrada por peça",
                          `Bônus de ${plan.bonusCoins} TONART Coins`,
                          "Meio caminho do emblema da coleção",
                        ]
                      : [
                          "A Akatsuki inteira na prateleira",
                          "Pacote à vista, sem entrada por peça",
                          `Bônus de ${plan.bonusCoins} TONART Coins`,
                          "Emblema Akatsuki Completa",
                        ];
              return (
                <article
                  key={plan.plan}
                  className={`flex flex-col border-2 px-5 py-6 ${
                    featured
                      ? "border-[#f5b90d] bg-[#1a160d] shadow-[8px_8px_0_rgba(245,185,13,0.16)]"
                      : "border-[#3a2f14] bg-[#14110a]"
                  }`}
                >
                  <p className="text-[13px] font-bold uppercase leading-[1.6] tracking-[0.16em] text-[#ffd94d]">
                    {PLAN_LABELS[plan.plan]}
                  </p>
                  <p className="mt-3 text-[40px] font-bold leading-none text-[#f7f1de]">
                    {currency.format(plan.price)}
                  </p>
                  <p className="mt-1 text-[15px] text-[#b3a888]">
                    {plan.pieces === 1
                      ? "por peça • 1 personagem"
                      : `${plan.pieces} peças • ${currency.format(plan.pricePerPiece)} por peça`}
                  </p>
                  <ul className="mb-6 mt-4 text-[16px] leading-[1.55] text-[#b3a888]">
                    {bullets.map((bullet) => (
                      <li
                        key={bullet}
                        className="relative border-b border-dashed border-[#26200f] py-2 pl-5 last:border-b-0"
                      >
                        <span
                          aria-hidden="true"
                          className="absolute left-[2px] text-[#f5b90d]"
                        >
                          ▸
                        </span>
                        {bullet}
                      </li>
                    ))}
                  </ul>
                  <a
                    href={INSTAGRAM_URL}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => sounds.play("coin")}
                    className={`mt-auto inline-flex min-h-12 items-center justify-center px-5 text-sm font-bold uppercase tracking-[0.08em] ${focus} ${
                      featured
                        ? "bg-[#f5b90d] text-[#191204] shadow-[0_5px_0_#b97e04] hover:bg-[#ffd94d]"
                        : "border-2 border-[#f5b90d] bg-transparent text-[#ffd94d] hover:bg-[rgba(245,185,13,0.12)]"
                    }`}
                  >
                    {PLAN_CTAS[plan.plan]}
                  </a>
                </article>
              );
            })}
          </div>
        )}
        <p className="mt-5 text-[15px] leading-[1.55] text-[#7d735c]">
          Cada escala tem sua própria faixa de preços — os valores acima valem
          para a escala 1/10. Outras coleções e escalas são anunciadas no
          Instagram da loja.
        </p>
      </div>
    </section>
  );
}
