import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent,
} from "react";
import { Paintbrush } from "lucide-react";
import { rankInfo } from "./ranks";
import type { RankLetter } from "@/services/collector/rank-points";

const PIECES: ReadonlyArray<{ rank: RankLetter; name: string }> = [
  { rank: "E", name: "Flash" },
  { rank: "S", name: "Hulk" },
  { rank: "A", name: "Kratos" },
];
/** Grade grosseira para medir quanto já foi pintado sem ler a imagem toda. */
const GRID = 48;
const DONE = 0.86;

/** A peça começa cinza, como sai da impressora; o visitante passa o pincel. */
export function PaintPiece() {
  const [index, setIndex] = useState(0);
  const [painted, setPainted] = useState(0);
  const canvas = useRef<HTMLCanvasElement>(null);
  const work = useRef<{
    color: HTMLImageElement;
    mask: HTMLCanvasElement;
    cells: Set<number>;
    todo: Set<number>;
  } | null>(null);
  const last = useRef<{ x: number; y: number } | null>(null);
  const piece = PIECES[index];
  const src = rankInfo(piece.rank).cutout.src;

  const render = useCallback(() => {
    const view = canvas.current;
    const data = work.current;
    if (!view || !data) return;
    const c = view.getContext("2d")!;
    c.globalCompositeOperation = "copy";
    c.drawImage(data.mask, 0, 0);
    c.globalCompositeOperation = "source-in";
    c.drawImage(data.color, 0, 0, view.width, view.height);
  }, []);

  const reset = useCallback(() => {
    const data = work.current;
    if (!data) return;
    data.mask
      .getContext("2d")!
      .clearRect(0, 0, data.mask.width, data.mask.height);
    data.cells.clear();
    setPainted(0);
    render();
  }, [render]);

  useEffect(() => {
    let active = true;
    work.current = null;
    setPainted(0);
    const color = new Image();
    color.onload = () => {
      const view = canvas.current;
      if (!active || !view) return;
      view.width = color.naturalWidth;
      view.height = color.naturalHeight;
      const mask = document.createElement("canvas");
      mask.width = view.width;
      mask.height = view.height;
      const probe = document.createElement("canvas");
      probe.width = GRID;
      probe.height = GRID;
      const p = probe.getContext("2d", { willReadFrequently: true })!;
      p.drawImage(color, 0, 0, GRID, GRID);
      const pixels = p.getImageData(0, 0, GRID, GRID).data;
      const todo = new Set<number>();
      for (let cell = 0; cell < GRID * GRID; cell++)
        if (pixels[cell * 4 + 3] > 128) todo.add(cell);
      work.current = { color, mask, cells: new Set(), todo };
    };
    color.src = src;
    return () => {
      active = false;
    };
  }, [src]);

  const finish = useCallback(() => {
    const data = work.current;
    if (!data) return;
    const m = data.mask.getContext("2d")!;
    const started = performance.now();
    const frame = (now: number) => {
      const progress = Math.min(1, (now - started) / 700);
      m.fillStyle = "#000";
      m.fillRect(
        0,
        data.mask.height * (1 - progress),
        data.mask.width,
        data.mask.height,
      );
      render();
      if (progress < 1 && work.current === data) requestAnimationFrame(frame);
    };
    setPainted(1);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      m.fillRect(0, 0, data.mask.width, data.mask.height);
      render();
    } else requestAnimationFrame(frame);
  }, [render]);

  const paint = (event: PointerEvent<HTMLCanvasElement>) => {
    const view = canvas.current;
    const data = work.current;
    if (!view || !data || painted === 1) return;
    // Mouse pinta ao passar por cima; no toque, arrastando.
    const box = view.getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width) * view.width;
    const y = ((event.clientY - box.top) / box.height) * view.height;
    const radius = view.width * 0.105;
    const m = data.mask.getContext("2d")!;
    m.strokeStyle = m.fillStyle = "#000";
    m.lineWidth = radius * 2;
    m.lineCap = "round";
    m.shadowColor = "#000";
    m.shadowBlur = radius * 0.35;
    const from = last.current ?? { x, y };
    m.beginPath();
    m.moveTo(from.x, from.y);
    m.lineTo(x + 0.1, y);
    m.stroke();
    last.current = { x, y };
    const steps =
      Math.ceil(Math.hypot(x - from.x, y - from.y) / (radius / 2)) || 1;
    for (let step = 0; step <= steps; step++) {
      const px = from.x + ((x - from.x) * step) / steps;
      const py = from.y + ((y - from.y) * step) / steps;
      for (const cell of data.todo) {
        const dx = (((cell % GRID) + 0.5) / GRID) * view.width - px;
        const dy = ((Math.floor(cell / GRID) + 0.5) / GRID) * view.height - py;
        if (dx * dx + dy * dy < radius * radius) data.cells.add(cell);
      }
    }
    render();
    const ratio = data.cells.size / data.todo.size;
    if (ratio >= DONE) finish();
    else setPainted(ratio);
  };
  const lift = () => {
    last.current = null;
  };

  return (
    <div className="hr-paint" data-rank={piece.rank} data-done={painted === 1}>
      <div className="hr-paint-stage">
        <img src={src} alt={`${piece.name} sem pintura, cinza`} />
        <canvas
          ref={canvas}
          role="img"
          aria-label={`Parte já pintada de ${piece.name}`}
          onPointerMove={paint}
          onPointerDown={paint}
          onPointerLeave={lift}
          onPointerUp={(event) => event.pointerType !== "mouse" && lift()}
          onPointerCancel={lift}
        />
        {painted === 0 && (
          <p>
            <Paintbrush size={22} aria-hidden="true" /> Passe o pincel na peça
          </p>
        )}
      </div>
      <div className="hr-paint-bar">
        <div className="hr-chips" role="group" aria-label="Peça para pintar">
          {PIECES.map((item, position) => (
            <button
              key={item.name}
              type="button"
              aria-pressed={position === index}
              onClick={() => setIndex(position)}
            >
              {item.name}
            </button>
          ))}
        </div>
        <output>
          {painted === 1
            ? "Pronta para a estante"
            : `${Math.round((painted / DONE) * 100)}% pintada`}
        </output>
        <button
          type="button"
          className="hr-link"
          onClick={painted === 1 ? reset : finish}
        >
          {painted === 1 ? "Pintar de novo" : "Pintar tudo"}
        </button>
      </div>
    </div>
  );
}
