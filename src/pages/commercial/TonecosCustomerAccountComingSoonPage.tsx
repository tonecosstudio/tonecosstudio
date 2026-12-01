import { Link } from "react-router-dom";
import { PUBLIC_ROUTES } from "@/config/routes";
import { CommercialPage, actionClass, secondaryClass } from "./CommercialPage";

export default function TonecosCustomerAccountComingSoonPage() {
  return (
    <CommercialPage
      title="Área do cliente em preparação"
      intro="Em breve, a TONART terá uma área do cliente para reunir informações e acompanhar o atendimento."
    >
      <section className="max-w-3xl border border-white/15 bg-white/[0.02] p-5 sm:p-7">
        <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[hsl(var(--gold-accent))]">
          Em breve
        </p>
        <h2 className="mt-3 text-xl font-semibold text-white">
          Um espaço para acompanhar sua jornada com a TONART
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-white/65">
          Estamos preparando a nova área de conta da TONART. Em breve, você
          poderá reunir seus dados de contato, consultar solicitações de
          orçamento e acompanhar atualizações do atendimento em um único lugar.
        </p>
        <p className="mt-3 text-sm leading-relaxed text-white/65">
          Enquanto essa área não é lançada, você já pode escolher modelos e
          solicitar um orçamento por e-mail, sem criar cadastro. A equipe
          confirmará disponibilidade, valores e prazos diretamente com você.
        </p>
      </section>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link className={actionClass} to={PUBLIC_ROUTES.quoteRequest}>
          Solicitar orçamento
        </Link>
        <Link className={secondaryClass} to={PUBLIC_ROUTES.contact}>
          Falar com a TONART
        </Link>
      </div>
    </CommercialPage>
  );
}
