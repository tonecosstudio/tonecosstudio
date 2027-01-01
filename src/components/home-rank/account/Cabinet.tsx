import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Plus } from "lucide-react";
import { PUBLIC_ROUTES } from "@/config/routes";
import type { ShelfPiece } from "@/hooks/useAccountData";
import { formatMoney, formatPoints } from "../ranks";
import { formatDate, Picture } from "./parts";

const ORIGIN: Record<ShelfPiece["origin"], string> = {
  before_site: "Comprada antes do site",
  order: "Pedido pelo site",
  collection: "Peça de coleção",
};

/** Vitrine iluminada: cada peça em uma prateleira, com plaqueta e ficha. */
export function Cabinet({
  pieces,
  owner,
}: {
  pieces: readonly ShelfPiece[];
  owner: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState<ShelfPiece | null>(null);
  return (
    <>
      <ul className="ac-cabinet">
        {pieces.map((piece) => (
          <li key={piece.id}>
            <button
              type="button"
              onClick={() => {
                setOpen(piece);
                dialog.current?.showModal();
              }}
            >
              <Picture src={piece.image} name={piece.title} />
              <strong>{piece.title}</strong>
              <span>+{formatPoints(piece.points)}</span>
            </button>
          </li>
        ))}
        <li className="ac-cabinet-add">
          <Link to={PUBLIC_ROUTES.homeRankPieces}>
            <span className="ac-picture">
              <Plus size={36} aria-hidden="true" />
            </span>
            <strong>Registrar peça</strong>
            <span>Soma pontos</span>
          </Link>
        </li>
        {/* Completam a última prateleira; na linha seguinte ficam sem altura. */}
        {Array.from({ length: 8 }, (_, index) => (
          <li key={index} className="ac-cabinet-empty" aria-hidden="true" />
        ))}
      </ul>
      <dialog
        ref={dialog}
        className="ac-dialog"
        aria-labelledby="ac-piece-title"
        onClick={(event) => {
          if (event.target === event.currentTarget) dialog.current?.close();
        }}
      >
        {open && (
          <div>
            <Picture src={open.image} name={open.title} />
            <div>
              <h2 id="ac-piece-title">{open.title}</h2>
              <p>Na estante de {owner || "colecionador TONART Studio"}</p>
              <dl className="hr-summary">
                <div>
                  <dt>Recebida</dt>
                  <dd>
                    {open.receivedOn
                      ? formatDate(open.receivedOn)
                      : "Data não informada"}
                  </dd>
                </div>
                <div>
                  <dt>Valor</dt>
                  <dd>
                    {open.priceBrl === null
                      ? "Não informado"
                      : formatMoney(open.priceBrl)}
                  </dd>
                </div>
                <div>
                  <dt>Pontos</dt>
                  <dd>{formatPoints(open.points)}</dd>
                </div>
                <div>
                  <dt>Origem</dt>
                  <dd>{ORIGIN[open.origin]}</dd>
                </div>
              </dl>
              <button
                type="button"
                className="hr-button"
                onClick={() => dialog.current?.close()}
              >
                Fechar
              </button>
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}
