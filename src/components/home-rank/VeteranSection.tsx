import { Link } from "react-router-dom";
import { MAKER_NAME } from "@/config/brand";
import { PUBLIC_ROUTES } from "@/config/routes";
import { rankAccountsOpen } from "./access";

/** Posição, em % da foto, de cada peça marcada no exemplo. */
const MARKS = [
  [13, 38],
  [27, 54],
  [44, 70],
  [59, 50],
  [71, 66],
  [88, 52],
] as const;

/** Chamada para quem já comprava antes do site existir. */
export function VeteranSection() {
  return (
    <section
      id="ja-sou-cliente"
      className="hr-section"
      aria-labelledby="hr-veteran"
    >
      <div className="hr-wrap hr-veteran">
        <figure>
          <div>
            <img
              src="/home-rank/estante.webp"
              alt={`Estante de um cliente com várias peças da ${MAKER_NAME}`}
              loading="lazy"
            />
            {MARKS.map(([left, top]) => (
              <i
                key={left}
                aria-hidden="true"
                style={{ left: `${left}%`, top: `${top}%` }}
              >
                ✓
              </i>
            ))}
          </div>
          <figcaption>Exemplo com a estante de um cliente</figcaption>
        </figure>
        <div>
          <h2 id="hr-veteran">
            Já comprava da {MAKER_NAME}? Seu rank não começa do zero
          </h2>
          <p className="hr-lead">
            As peças da {MAKER_NAME} contam na TONART Studio. Diga quais você
            tem e o contato que usava para comprar. Nós conferimos e colocamos
            no seu card.
          </p>
          <p className="hr-note">
            Não lembra a data ou o valor? Tudo bem, não precisa.
          </p>
          <Link
            className="hr-button"
            to={
              rankAccountsOpen()
                ? PUBLIC_ROUTES.homeRankPieces
                : PUBLIC_ROUTES.homeRankContact
            }
          >
            Registrar minhas peças
          </Link>
        </div>
      </div>
    </section>
  );
}
