const INSTAGRAM_URL = "https://www.instagram.com/tonecosstudios/";

const focus =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[hsl(var(--gold-accent))]";

const condensed = "'Oswald', 'Inter', sans-serif";

/**
 * Rodapé da Nova Home — o rodapé do concept, fiel ao space: logo TON ART,
 * a frase da loja e o link do Instagram. Ele SUBSTITUI o rodapé global do
 * site nas rotas /nova-home* (a PublicSiteApp não renderiza
 * ArcadeFooterView ali): o rodapé global diz "Atendimento em preparação.
 * Esta prévia não recebe solicitações.", o que contradiz os CTAs da página
 * ("Chamar no Instagram", "Pedir a minha").
 */
export function NovaHomeFooter() {
  return (
    <footer className="border-t-[3px] border-[#f5b90d] bg-[#050403] px-5 py-[34px] sm:px-8">
      <div className="mx-auto flex max-w-6xl flex-wrap items-start justify-between gap-[22px]">
        <div>
          <span
            className="block text-[30px] font-bold leading-none tracking-[0.14em] text-[#f7f1de]"
            style={{ fontFamily: condensed }}
          >
            TON<span className="text-[#f5b90d]">ART</span>
          </span>
          <p className="mt-3 max-w-[34em] text-[16px] leading-[1.55] text-[#b3a888]">
            Estatuetas artesanais sob encomenda da Tonecos Studios. Feito à mão
            no Brasil, desde 2017.
          </p>
        </div>
        <a
          href={INSTAGRAM_URL}
          target="_blank"
          rel="noreferrer"
          style={{ fontFamily: condensed }}
          className={`inline-block py-3 text-[13px] font-bold uppercase tracking-[0.1em] text-[#ffd94d] hover:text-[#f5b90d] ${focus}`}
        >
          Instagram → @tonecosstudios
        </a>
      </div>
    </footer>
  );
}
