import type { SystemSettings } from "@/hooks/useSystemSettings";
import { Page } from "@/components/layouts/Page";
import {
  ArcadeHero,
  ArcadeCard,
  ArcadeSectionTitle,
  ArcadeCTA,
} from "@/components/arcade/ArcadeLayout";
import { FileText, Shield, AlertTriangle, Scale, type LucideIcon } from "lucide-react";
import { PUBLIC_ROUTES } from "@/config/routes";
import { CONTACT } from "@/config/constants";
import { isLegalCatalogOnly, termsSections, type LegalIcon } from "@/config/legal-content";
import { TONART_LEGAL_DOCUMENT_VERSIONS } from "@/config/legal-document-versions";

const ICONS: Partial<Record<LegalIcon, LucideIcon>> = {
  "file-text": FileText,
  shield: Shield,
  "alert-triangle": AlertTriangle,
  scale: Scale,
};

export function TermsArcadeView({ settings }: { settings?: SystemSettings }) {
  const publicMvp = isLegalCatalogOnly();

  const sections = termsSections();

  return (
    <Page
      title="Termos de Uso"
      description="Termos e condições de uso do TONART Studio"
      keywords={["termos", "condições", "uso", "legal"]}
    >
      <ArcadeHero
        badge="TONART STUDIO"
        title="TERMOS DE USO"
        subtitle={publicMvp ? "Informações sobre o uso do catálogo" : `Versão ${TONART_LEGAL_DOCUMENT_VERSIONS.terms} · Condições de uso do TONART Studio`}
        compact
      />

      <section className="mx-auto max-w-4xl px-4 pb-16 sm:px-6">
        <ArcadeSectionTitle>{publicMvp ? "Regras do catálogo" : "Cláusulas"}</ArcadeSectionTitle>

        <div className="space-y-4">
          {sections.map((s) => {
            const Icon = ICONS[s.icon];
            return (
            <ArcadeCard key={s.num}>
              <div className={`p-4 sm:p-6 ${s.highlight ? "border-l-2 border-l-[hsl(45,100%,50%)]" : ""}`}>
                <div className="flex items-start gap-3 sm:gap-4">
                  <div className="flex-shrink-0 w-10 h-10 flex items-center justify-center border border-[hsl(var(--gold-accent)/0.3)] bg-[hsl(var(--gold-accent)/0.05)]">
                    <span className="font-mono text-xs text-[hsl(var(--gold-accent))] font-bold">{s.num}</span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-2">
                      <span className="text-[hsl(var(--gold-accent)/0.6)]">{Icon && <Icon className="w-4 h-4" />}</span>
                      <h3 className="font-mono text-sm text-[hsl(0,0%,90%)] uppercase tracking-wider font-bold">
                        {s.title}
                      </h3>
                    </div>
                    <p className="text-[hsl(0,0%,50%)] font-mono text-xs leading-relaxed tracking-wide">
                      {s.content}
                    </p>
                  </div>
                </div>
              </div>
            </ArcadeCard>
            );
          })}
        </div>

        {/* Contato */}
        <div className="mt-10">
          <ArcadeCard>
            <div className="p-4 text-center sm:p-6">
              <p className="text-[hsl(0,0%,40%)] font-mono text-[10px] tracking-wider uppercase mb-2">
                Contato Legal
              </p>
              <p className="text-[hsl(var(--gold-accent))] font-mono text-sm">
                {settings?.contact_email || CONTACT.CONTACT_EMAIL}
              </p>
              <p className="text-[hsl(0,0%,25%)] font-mono text-[9px] mt-3">
                © {new Date().getFullYear()} {settings?.company_name || "TONART Studio"}
              </p>
            </div>
          </ArcadeCard>
        </div>
      </section>

      <ArcadeCTA
        badge="Voltar"
        title="EXPLORAR UNIVERSO"
        description="Explore referências digitais do acervo."
        primaryAction={{ label: "VER UNIVERSO", href: PUBLIC_ROUTES.catalog }}
        secondaryAction={{ label: "INÍCIO", href: PUBLIC_ROUTES.home }}
      />
    </Page>
  );
}
