import { AtSign, Mail } from "lucide-react";
import {
  ArcadeCard,
  ArcadeCTA,
  ArcadeHero,
  ArcadeSectionTitle,
} from "@/components/arcade/ArcadeLayout";
import { FloatingParticles } from "@/components/arcade/ArcadeEffects";
import { Page } from "@/components/layouts/Page";
import { PUBLIC_ROUTES } from "@/config/routes";
import { CONTACT } from "@/config/constants";
import { buildSafeMailtoHref } from "@/lib/security/safe-open";

// Canais oficiais da loja, os mesmos publicados na home (NovaHome).
const INSTAGRAM_URL = "https://www.instagram.com/tonecosstudios/";
const DIRECT_URL = "https://ig.me/m/tonecosstudios";

export default function ContactArcade() {
  const emailHref = buildSafeMailtoHref(CONTACT.CONTACT_EMAIL);

  return (
    <Page
      title="Contato"
      description="Entre em contato conosco. Canal direto para duvidas e solicitacoes."
    >
      <ArcadeHero
        badge="Canal Aberto"
        title="CONTATO"
        subtitle=">> FALE COM A TONART."
      />

      <section className="max-w-2xl mx-auto px-4 md:px-6 pb-16 relative z-10">
        <ArcadeSectionTitle>Canais oficiais</ArcadeSectionTitle>

        <ArcadeCard hover={false}>
          <div className="p-6 md:p-8 relative overflow-hidden">
            <FloatingParticles />

            <div className="relative z-10 space-y-4 text-center" role="status">
              <h2 className="text-lg font-medium text-[hsl(0,0%,94%)]">
                FALE COM A TONART
              </h2>
              <p className="text-sm text-[hsl(0,0%,65%)]">
                Pedidos, duvidas sobre modelos e orcamentos acontecem pelos
                canais oficiais da loja. Chame no Instagram ou escreva por
                e-mail.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <a
                  href={DIRECT_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center justify-center border border-[hsl(var(--gold-accent))] px-5 font-mono text-xs uppercase tracking-[0.1em] text-[hsl(var(--gold-accent))]"
                >
                  CHAMAR NO INSTAGRAM
                </a>
                {emailHref ? (
                  <a
                    href={emailHref}
                    className="inline-flex min-h-11 items-center justify-center border border-[hsl(0,0%,25%)] px-5 font-mono text-xs uppercase tracking-[0.1em] text-[hsl(0,0%,85%)]"
                  >
                    ENVIAR E-MAIL
                  </a>
                ) : null}
              </div>
            </div>
          </div>
        </ArcadeCard>

        <div
          className={
            CONTACT.CONTACT_EMAIL
              ? "grid sm:grid-cols-2 gap-4 mt-6"
              : "grid gap-4 mt-6"
          }
        >
          <ArcadeCard>
            <div className="p-5 text-center">
              <AtSign className="w-5 h-5 text-[hsl(var(--gold-accent))] mx-auto mb-3" />
              <h3 className="font-mono text-xs text-[hsl(0,0%,80%)] tracking-wider mb-1">
                Instagram
              </h3>
              <p className="font-mono text-[10px] text-[hsl(0,0%,40%)] tracking-wider">
                <a
                  href={INSTAGRAM_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline"
                >
                  @tonecosstudios
                </a>
              </p>
            </div>
          </ArcadeCard>
          {CONTACT.CONTACT_EMAIL ? (
            <ArcadeCard>
              <div className="p-5 text-center">
                <Mail className="w-5 h-5 text-[hsl(var(--gold-accent))] mx-auto mb-3" />
                <h3 className="font-mono text-xs text-[hsl(0,0%,80%)] tracking-wider mb-1">
                  Email Direto
                </h3>
                <p className="font-mono text-[10px] text-[hsl(0,0%,40%)] tracking-wider">
                  {CONTACT.CONTACT_EMAIL}
                </p>
              </div>
            </ArcadeCard>
          ) : null}
        </div>
      </section>

      <ArcadeCTA
        badge="Explore"
        title="VOLTAR AO ARSENAL"
        description="Confira o universo publicado e fale com a equipe."
        primaryAction={{ label: "VER UNIVERSO", href: PUBLIC_ROUTES.catalog }}
        secondaryAction={undefined}
      />
    </Page>
  );
}
