import { useState, type CSSProperties } from "react";
import { rankInfo } from "./ranks";
import { rememberedScale, rememberScale, SCALES, type ScaleValue } from "./piece-size";

/** Lata comum de 350 ml, para dar noção de tamanho. */
const CAN = { height: 12.2, width: 6.6 };
const MIN_SHELF = 10;
const MAX_SHELF = 120;

/** Compara as escalas com uma lata e com a altura do vão da estante. */
export function SizeTool() {
  const [scale, setScale] = useState<ScaleValue>(rememberedScale);
  const [shelf, setShelf] = useState("");
  const sizes = SCALES.flatMap((item) => ("height" in item ? [item] : []));
  const size = sizes.find((item) => item.value === scale) ?? sizes[0];
  const space = Number(shelf);
  const valid = space >= MIN_SHELF && space <= MAX_SHELF;
  const ceiling = Math.max(42, valid ? space + 4 : 0);
  const spare = Math.round(space - size.height);

  return (
    <section className="hr-section hr-white" aria-labelledby="hr-size">
      <div className="hr-wrap hr-size">
        <div>
          <h2 id="hr-size">Cabe na sua estante?</h2>
          <p className="hr-lead">
            Compare com uma lata de refrigerante ou digite a altura do vão onde
            ela vai morar.
          </p>
          <div className="hr-chips" role="group" aria-label="Escala">
            {sizes.map((item) => (
              <button
                key={item.value}
                type="button"
                aria-pressed={item.value === size.value}
                onClick={() => {
                  setScale(item.value);
                  rememberScale(item.value);
                }}
              >
                Escala {item.value}
              </button>
            ))}
          </div>
          <label>
            Altura do vão, em cm (opcional)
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
          <p className="hr-fit" data-fit={valid ? (spare >= 0 ? "yes" : "no") : undefined} aria-live="polite">
            {!valid
              ? `Na escala ${size.value}, a peça fica com cerca de ${size.height} cm.`
              : spare >= 0
                ? `Cabe, com ${spare === 0 ? "a medida justa" : `uns ${spare} cm de folga`}.`
                : `Não cabe: passa uns ${-spare} cm do vão.`}
          </p>
          <p className="hr-note">
            Medida aproximada de um personagem em pé. Base, armas e pose mudam a
            altura; confirmamos no orçamento.
          </p>
        </div>
        <div className="hr-scene" style={{ "--ceiling": ceiling } as CSSProperties} aria-hidden="true">
          {valid && (
            <div className="hr-scene-shelf" data-fit={spare >= 0} style={{ "--cm": space } as CSSProperties}>
              <span>Vão de {space} cm</span>
            </div>
          )}
          <figure style={{ "--cm": size.height } as CSSProperties}>
            <img src={rankInfo("E").cutout.src} alt="" />
            <figcaption>{size.height} cm</figcaption>
          </figure>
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
