import { useEffect, useRef, useState } from "react";
import { Download, Share2 } from "lucide-react";
import { drawShareCard, type ShareCard } from "./share-card";

/** Gera a imagem do card e abre a prévia para baixar ou compartilhar. */
export function ShareCardButton({
  className = "hr-button",
  ...card
}: ShareCard & { className?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [image, setImage] = useState<{ url: string; file: File } | null>(null);
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");
  useEffect(
    () => () => {
      if (image) URL.revokeObjectURL(image.url);
    },
    [image],
  );

  const open = async () => {
    setState("busy");
    try {
      const blob = await drawShareCard(card);
      const file = new File([blob], `meu-card-tonart-rank-${card.rank}.png`, {
        type: "image/png",
      });
      setImage({ url: URL.createObjectURL(blob), file });
      setState("idle");
      dialog.current?.showModal();
    } catch {
      setState("failed");
    }
  };
  const canShare =
    image !== null &&
    typeof navigator.canShare === "function" &&
    navigator.canShare({ files: [image.file] });

  return (
    <>
      <button
        type="button"
        className={className}
        disabled={state === "busy"}
        onClick={() => void open()}
      >
        <Share2 size={20} aria-hidden="true" />
        {state === "busy"
          ? "Preparando…"
          : state === "failed"
            ? "Não deu, tentar de novo"
            : "Compartilhar meu card"}
      </button>
      <dialog
        ref={dialog}
        className="hr-share"
        aria-labelledby="hr-share-title"
        onClick={(event) =>
          event.target === event.currentTarget && dialog.current?.close()
        }
      >
        {image && (
          <div>
            <img
              src={image.url}
              alt={`Card de rank ${card.rank} pronto para publicar`}
            />
            <div>
              <h2 id="hr-share-title">Pronto para postar</h2>
              <p>
                Cabe no story e no feed. No celular, você também pode segurar na
                imagem para salvar.
              </p>
              {canShare && (
                <button
                  type="button"
                  className="hr-button"
                  onClick={() =>
                    void navigator
                      .share({ files: [image.file] })
                      .catch(() => undefined)
                  }
                >
                  <Share2 size={20} aria-hidden="true" /> Compartilhar
                </button>
              )}
              <a
                className="hr-button"
                href={image.url}
                download={image.file.name}
              >
                <Download size={20} aria-hidden="true" /> Baixar imagem
              </a>
              <button
                type="button"
                className="hr-link"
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
