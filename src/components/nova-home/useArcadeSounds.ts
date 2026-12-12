import { useCallback, useEffect, useRef, useState } from "react";

const STORAGE_KEY = "tonart-arcade-sound";

export type ArcadeSoundKind = "blip" | "tick" | "jingle" | "coin";

/**
 * Sons estilo fliperama (Metal Slug) da Nova Home — WebAudio, sem arquivo
 * de áudio: blip ao passar pelo personagem, jingle ao selecionar, ticks
 * na roleta e moeda no pedido. Não há padrão de SFX no projeto (o único
 * áudio existente é a notificação ao cliente); aqui o som é sintetizado
 * no navegador, como no concept.
 *
 * O AudioContext só é criado no primeiro gesto (política de autoplay):
 * antes do primeiro clique/toque não há som. A preferência fica em
 * localStorage; a tecla M liga/desliga (fora de campos de texto).
 */
export function useArcadeSounds() {
  const [enabled, setEnabled] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(STORAGE_KEY) !== "off";
    } catch {
      return true;
    }
  });
  const ctxRef = useRef<AudioContext | null>(null);

  const tone = useCallback(
    (
      frequency: number,
      startAt: number,
      duration: number,
      type: OscillatorType,
      volume: number,
    ) => {
      const ctx = ctxRef.current;
      if (!ctx) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(frequency, ctx.currentTime + startAt);
      gain.gain.setValueAtTime(volume, ctx.currentTime + startAt);
      gain.gain.exponentialRampToValueAtTime(
        0.001,
        ctx.currentTime + startAt + duration,
      );
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + startAt);
      osc.stop(ctx.currentTime + startAt + duration);
    },
    [],
  );

  const ensureContext = useCallback(() => {
    if (ctxRef.current) {
      if (ctxRef.current.state === "suspended") {
        void ctxRef.current.resume();
      }
      return true;
    }
    const AudioCtx =
      window.AudioContext ??
      (
        window as unknown as {
          webkitAudioContext?: typeof AudioContext;
        }
      ).webkitAudioContext;
    if (!AudioCtx) return false;
    try {
      ctxRef.current = new AudioCtx();
    } catch {
      return false;
    }
    return true;
  }, []);

  const play = useCallback(
    (kind: ArcadeSoundKind) => {
      if (!enabled) return;
      if (!ensureContext()) return;
      if (kind === "blip") {
        tone(660, 0, 0.06, "square", 0.08);
        tone(880, 0.05, 0.06, "square", 0.08);
      } else if (kind === "tick") {
        tone(1200, 0, 0.02, "square", 0.05);
      } else if (kind === "jingle") {
        [523.25, 659.25, 783.99, 1046.5].forEach((freq, index) =>
          tone(freq, index * 0.09, 0.1, "square", 0.08),
        );
      } else {
        tone(987.77, 0, 0.08, "sine", 0.12);
        tone(1318.51, 0.08, 0.25, "sine", 0.12);
      }
    },
    [enabled, ensureContext, tone],
  );

  const toggle = useCallback(() => {
    setEnabled((current) => {
      const next = !current;
      try {
        window.localStorage.setItem(STORAGE_KEY, next ? "on" : "off");
      } catch {
        // Preferência local é opcional.
      }
      return next;
    });
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) {
        return;
      }
      if (event.key === "m" || event.key === "M") toggle();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toggle]);

  return { enabled, toggle, play };
}
