import type { RankLetter } from "@/services/collector/rank-points";
import { rankInfo } from "./ranks";

const W = 1080;
const H = 1350;
const INK = "#14163b";
const COLORS: Record<RankLetter, [paint: string, text: string]> = {
  E: ["#5a6788", "#fff"],
  D: ["#08795a", "#fff"],
  C: ["#1b56f5", "#fff"],
  B: ["#6b36e8", "#fff"],
  A: ["#d81e3f", "#fff"],
  S: ["#ffc81a", INK],
};

export type ShareCard = {
  rank: RankLetter;
  name: string;
  pieces: number;
  points: number;
};

const load = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("share_card_image"));
    image.src = src;
  });

/** Desenha o card em 1080x1350, pronto para story ou feed. */
export async function drawShareCard({
  rank,
  name,
  pieces,
  points,
}: ShareCard): Promise<Blob> {
  const info = rankInfo(rank);
  const [paint, text] = COLORS[rank];
  const [figure] = await Promise.all([
    load(info.cutout.src),
    document.fonts.load('80px "Dela Gothic One"'),
    document.fonts.load('italic 900 80px "Barlow Condensed"'),
    document.fonts.load('700 40px "Zen Kaku Gothic New"'),
  ]);
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext("2d")!;
  const display = (size: number) => `${size}px "Dela Gothic One", sans-serif`;
  const title = (size: number) =>
    `italic 900 ${size}px "Barlow Condensed", sans-serif`;
  const body = (size: number) =>
    `700 ${size}px "Zen Kaku Gothic New", sans-serif`;

  c.fillStyle = paint;
  c.fillRect(0, 0, W, H);
  c.save();
  c.globalAlpha = 0.13;
  c.fillStyle = text;
  c.translate(W / 2, 560);
  for (let i = 0; i < 40; i++) {
    c.rotate((Math.PI * 2) / 40);
    c.beginPath();
    c.moveTo(300, 0);
    c.lineTo(1300, -26);
    c.lineTo(1300, 26);
    c.fill();
  }
  c.restore();

  c.font = display(900);
  c.textAlign = "center";
  c.lineJoin = "round";
  c.lineWidth = 26;
  c.strokeStyle = INK;
  c.strokeText(rank, W / 2, 860);
  c.fillStyle = rank === "S" ? "#fff" : text;
  c.fillText(rank, W / 2, 860);

  const height = 900;
  const width = (figure.width / figure.height) * height;
  const scale = Math.min(1, 960 / width);
  c.shadowColor = "rgb(13 15 44 / 0.5)";
  c.shadowBlur = 50;
  c.shadowOffsetY = 24;
  c.drawImage(
    figure,
    (W - width * scale) / 2,
    1010 - height * scale,
    width * scale,
    height * scale,
  );
  c.shadowColor = "transparent";

  c.fillStyle = INK;
  c.beginPath();
  c.moveTo(0, 985);
  c.lineTo(W, 925);
  c.lineTo(W, H);
  c.lineTo(0, H);
  c.fill();
  c.fillStyle = "#fff";
  c.textAlign = "left";
  const label = name.trim() || "Colecionador";
  let size = 124;
  do c.font = title(size);
  while (c.measureText(label).width > 940 && (size -= 4) > 56);
  c.fillText(label, 70, 1100);
  c.font = body(42);
  c.fillStyle = "#c3c7e4";
  c.fillText(`Rank ${rank}, ${info.level}`, 70, 1160);
  c.fillStyle = "#fff";
  c.font = title(66);
  const count = `${pieces} ${pieces === 1 ? "peça" : "peças"}`;
  c.fillText(count, 70, 1262);
  c.fillText(
    `${Math.round(points).toLocaleString("pt-BR")} pontos`,
    110 + c.measureText(count).width,
    1262,
  );
  c.textAlign = "right";
  c.fillStyle = "#ffc81a";
  c.font = display(34);
  c.fillText("TONART STUDIO", W - 70, 1262);

  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("share_card_blob"))),
      "image/png",
    ),
  );
}
