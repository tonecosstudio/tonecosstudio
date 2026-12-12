import type { ReactNode } from "react";

/**
 * Título de seção da Nova Home — fiel ao concept: micro-rótulo em
 * maiúsculas, título em Press Start 2P (dourado com sombra de pixel) e
 * introdução em texto limpo. Só o título usa a fonte pixel; o resto é
 * fonte limpa em negrito.
 */
export function NovaHomeSectionTitle({
  tag,
  title,
  intro,
}: {
  tag: string;
  title: ReactNode;
  intro?: string;
}) {
  return (
    <div className="mb-10 max-w-[720px]">
      <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-[#ff8a1e]">
        {tag}
      </p>
      <h2
        className="mt-4 text-[clamp(17px,2.7vw,28px)] uppercase leading-[1.6] text-[#f7f1de]"
        style={{ fontFamily: "'Press Start 2P', monospace" }}
      >
        {title}
      </h2>
      {intro ? (
        <p className="mt-3 text-[18px] leading-[1.55] text-[#b3a888]">
          {intro}
        </p>
      ) : null}
    </div>
  );
}

/** Trecho dourado de um título de seção (com sombra de pixel). */
export function Gold({ children }: { children: ReactNode }) {
  return (
    <span className="text-[#f5b90d] [text-shadow:3px_3px_0_#4a3403]">
      {children}
    </span>
  );
}
