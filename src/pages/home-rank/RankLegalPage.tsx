import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { PageTop } from "@/components/home-rank/PageTop";
import { RankChrome } from "@/components/home-rank/RankChrome";
import { CONTACT } from "@/config/constants";
import {
  isLegalCatalogOnly,
  privacySections,
  termsSections,
} from "@/config/legal-content";
import { TONART_LEGAL_DOCUMENT_VERSIONS } from "@/config/legal-document-versions";
import { PUBLIC_ROUTES } from "@/config/routes";

const PAGES = {
  terms: {
    title: "Termos de uso",
    intro: "O que vale quando você usa o site e pede um orçamento.",
    description: "Termos e condições de uso da TONART Studio.",
    figure: "D",
    sections: termsSections,
    contact: () => CONTACT.CONTACT_EMAIL,
    other: {
      to: PUBLIC_ROUTES.homeRankPrivacy,
      label: "Ler a política de privacidade",
    },
  },
  privacy: {
    title: "Privacidade",
    intro: "Que dados seus usamos, para quê e como pedir mudanças.",
    description:
      "Política de privacidade e proteção de dados da TONART Studio.",
    figure: "C",
    sections: privacySections,
    contact: () => CONTACT.PRIVACY_EMAIL || CONTACT.CONTACT_EMAIL,
    other: { to: PUBLIC_ROUTES.homeRankTerms, label: "Ler os termos de uso" },
  },
} as const;

/** Termos e Privacidade: mesma redação do site atual, com índice ao lado. */
export default function RankLegalPage({ kind }: { kind: keyof typeof PAGES }) {
  const page = PAGES[kind];
  const sections = page.sections();
  const version = new Date(
    `${TONART_LEGAL_DOCUMENT_VERSIONS[kind]}T12:00:00`,
  ).toLocaleDateString("pt-BR", {
    dateStyle: "long",
  });
  const [current, setCurrent] = useState(sections[0].num);
  useEffect(() => {
    const seen = new IntersectionObserver(
      (entries) => {
        const entry = entries.find((item) => item.isIntersecting);
        if (entry) setCurrent(entry.target.id.replace("parte-", ""));
      },
      { rootMargin: "-20% 0px -65%" },
    );
    document
      .querySelectorAll(".hr-legal article")
      .forEach((node) => seen.observe(node));
    return () => seen.disconnect();
  }, []);
  const email = page.contact();

  return (
    <RankChrome
      rank={page.figure}
      title={page.title}
      description={page.description}
    >
      <PageTop title={page.title} figure={page.figure}>
        <p>{page.intro}</p>
        {!isLegalCatalogOnly() && (
          <p className="hr-version">Versão de {version}</p>
        )}
      </PageTop>
      <section className="hr-section" aria-label={page.title}>
        <div className="hr-wrap hr-legal">
          <nav aria-label="Nesta página">
            <ol>
              {sections.map((item) => (
                <li key={item.num}>
                  <a
                    href={`#parte-${item.num}`}
                    aria-current={item.num === current ? "true" : undefined}
                  >
                    {item.title}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
          <div>
            {sections.map((item) => (
              <article
                key={item.num}
                id={`parte-${item.num}`}
                data-highlight={item.highlight}
              >
                <b aria-hidden="true">{Number(item.num)}</b>
                <div>
                  <h2>{item.title}</h2>
                  <p>{item.content}</p>
                </div>
              </article>
            ))}
            <div className="hr-legal-end">
              <p>
                Ficou com dúvida?{" "}
                {email ? (
                  <a className="hr-link" href={`mailto:${email}`}>
                    {email}
                  </a>
                ) : (
                  <Link className="hr-link" to={PUBLIC_ROUTES.homeRankContact}>
                    Fale com a gente
                  </Link>
                )}
              </p>
              <Link className="hr-link" to={page.other.to}>
                {page.other.label}
              </Link>
            </div>
          </div>
        </div>
      </section>
    </RankChrome>
  );
}
