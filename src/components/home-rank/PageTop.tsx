import type { ReactNode } from "react";
import { rankInfo } from "./ranks";
import type { RankLetter } from "@/services/collector/rank-points";

/** Abertura das páginas internas, com uma peça real em pé na borda da faixa. */
export function PageTop({
  title,
  figure,
  className = "",
  children,
}: {
  title: string;
  /** Rank cuja peça aparece recortada. */
  figure?: RankLetter;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <section className={`hr-page-top ${className}`}>
      <div className="hr-wrap">
        <div>
          <h1>{title}</h1>
          {children}
        </div>
        {figure && <img src={rankInfo(figure).cutout.src} alt="" />}
      </div>
    </section>
  );
}
