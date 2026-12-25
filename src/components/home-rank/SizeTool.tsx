import { useState, type CSSProperties } from "react";
import {
  formatCm,
  PIECE_CM,
  rememberedSize,
  rememberSize,
  SIZES,
  validPieceCm,
  type SizeChoice,
} from "./piece-size";

/** Lata comum de 350 ml, para dar noção de tamanho. */
const CAN = { height: 12.2, width: 6.6 };
const MIN_SHELF = 10;
const MAX_SHELF = 120;

/** Personagem em pé, sem base: é exatamente o que a escala mede. */
function StandingFigure() {
  return (
    <svg viewBox="0 0 64 180">
      <path
        fill="var(--ink)"
        d="M32 0c7 0 11 5 11 12 0 6-2 11-5 14v5c2 3 7 4 12 6 6 2 9 7 10 14l4 34c1 6 0 9-1 13l-3 10c-1 4-6 4-6-1l1-13-6-31-2-8c0 8-1 15-2 22 3 8 4 17 3 27l-3 28c0 5 1 9 0 15l-3 22c0 3 1 5 4 7 2 2 1 4-2 4h-9c-2 0-3-2-3-4l1-35-1-41-1-6-1 6-1 41 1 35c0 2-1 4-3 4h-9c-3 0-4-2-2-4 3-2 4-4 4-7l-3-22c-1-6 0-10 0-15l-3-28c-1-10 0-19 3-27-1-7-2-14-2-22l-2 8-6 31 1 13c0 5-5 5-6 1l-3-10c-1-4-2-7-1-13l4-34c1-7 4-12 10-14 5-2 10-3 12-6v-5c-3-3-5-8-5-14C21 5 25 0 32 0z"
      />
    </svg>
  );
}

const SCALES = SIZES.flatMap((item) => ("height" in item ? [item] : []));

/** Abre na altura cadastrada da estatueta; sem ela, na última escolha. */
function firstChoice(pieceCm?: number | null): SizeChoice {
  if (pieceCm) return { value: "altura", cm: String(Math.round(pieceCm)) };
  const saved = rememberedSize();
  if (saved.value === "altura") return saved;
  const scale = SCALES.find((item) => item.value === saved.value) ?? SCALES[0];
  return { value: scale.value, cm: "20" };
}

/**
 * Explica a diferença entre pedir por escala (personagem em pé) e por altura
 * (estatueta inteira) e testa o vão da estante.
 */
export function SizeTool({ pieceCm }: { pieceCm?: number | null }) {
  const [choice, setChoice] = useState(() => firstChoice(pieceCm));
  const [shelf, setShelf] = useState("");
  const scale = SCALES.find((item) => item.value === choice.value);
  const height = scale ? scale.height : validPieceCm(choice.cm);
  const space = Number(shelf);
  const valid = height !== null && space >= MIN_SHELF && space <= MAX_SHELF;
  const spare = Math.round(space - (height ?? 0));
  const ceiling = Math.max(42, (height ?? 0) * 1.15, valid ? space + 4 : 0);

  const choose = (next: SizeChoice) => {
    setChoice(next);
    rememberSize(next);
  };

  return (
    <section className="hr-section hr-white" aria-labelledby="hr-size">
      <div className="hr-wrap hr-size">
        <div>
          <h2 id="hr-size">Que tamanho você quer?</h2>
          <p className="hr-lead">
            Peça por escala ou diga a altura em centímetros.
            {pieceCm
              ? ` A estatueta deste modelo tem ${formatCm(pieceCm)} de altura.`
              : ""}
          </p>
          <div className="hr-chips" role="group" aria-label="Tamanho">
            {SCALES.map((item) => (
              <button
                key={item.value}
                type="button"
                aria-pressed={item.value === choice.value}
                onClick={() => choose({ ...choice, value: item.value })}
              >
                Escala {item.value}
              </button>
            ))}
            <button
              type="button"
              aria-pressed={!scale}
              onClick={() => choose({ ...choice, value: "altura" })}
            >
              Por altura
            </button>
          </div>
          {!scale && (
            <label>
              Altura da estatueta, em cm
              <input
                type="number"
                inputMode="numeric"
                min={PIECE_CM.min}
                max={PIECE_CM.max}
                value={choice.cm}
                onChange={(event) =>
                  choose({ value: "altura", cm: event.target.value })
                }
              />
            </label>
          )}
          <p className="hr-fit" aria-live="polite">
            {height === null
              ? `Digite uma altura de ${PIECE_CM.min} a ${PIECE_CM.max} cm.`
              : scale
                ? `Na escala ${scale.value}, o personagem em pé tem cerca de ${formatCm(height)}.`
                : `Estatueta com ${formatCm(height)} no total.`}
          </p>
          <p className="hr-note">
            {scale
              ? `A escala compara com o tamanho real: ${scale.value} quer dizer ${scale.value.slice(2)} vezes menor. Ela mede só o personagem em pé, com 1,80 m neste exemplo. A estatueta pode ficar maior, com base e armas, ou menor, se ele estiver sentado ou agachado.`
              : "A altura conta a estatueta inteira, da base ao ponto mais alto. Por isso o personagem costuma ficar um pouco menor que ela."}
          </p>
          <label>
            Altura do vão da estante, em cm (opcional)
            <input
              type="number"
              inputMode="numeric"
              min={MIN_SHELF}
              max={MAX_SHELF}
              placeholder="Ex.: 40"
              value={shelf}
              onChange={(event) => setShelf(event.target.value)}
            />
          </label>
          {valid && (
            <p
              className="hr-fit"
              data-fit={spare >= 0 ? "yes" : "no"}
              aria-live="polite"
            >
              {spare >= 0
                ? `${scale ? "Pela média, cabe" : "Cabe"}, com ${spare === 0 ? "a medida justa" : `uns ${formatCm(spare)} de folga`}.`
                : `${scale ? "Pela média, não cabe" : "Não cabe"}: passa uns ${formatCm(-spare)} do vão.`}
            </p>
          )}
        </div>
        <div
          className="hr-scene"
          style={{ "--ceiling": ceiling } as CSSProperties}
          aria-hidden="true"
        >
          {valid && (
            <div
              className="hr-scene-shelf"
              data-fit={spare >= 0}
              style={{ "--cm": space } as CSSProperties}
            >
              <span>Vão de {space} cm</span>
            </div>
          )}
          {height !== null && (
            <figure style={{ "--cm": height } as CSSProperties}>
              {scale ? (
                <StandingFigure />
              ) : (
                <span className="hr-scene-piece">
                  <StandingFigure />
                </span>
              )}
              <figcaption>{formatCm(height)}</figcaption>
            </figure>
          )}
          <figure style={{ "--cm": CAN.height } as CSSProperties}>
            <svg viewBox={`0 0 ${CAN.width} ${CAN.height}`}>
              <path d="M.8 0h5l.8 1v10.2l-.7 1H.7l-.7-1V1z" fill="#5a6788" />
              <path d="M0 3.4h6.6v5H0z" fill="#fff" opacity=".85" />
            </svg>
            <figcaption>Lata</figcaption>
          </figure>
        </div>
      </div>
    </section>
  );
}
