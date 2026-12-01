import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { PUBLIC_ROUTES } from "@/config/routes";

type CopyStatus = "idle" | "copied" | "error";

function fallbackCopy(value: string): void {
  const field = document.createElement("textarea");
  field.value = value;
  field.setAttribute("readonly", "");
  field.style.position = "fixed";
  field.style.top = "0";
  field.style.left = "-9999px";
  document.body.appendChild(field);
  field.select();
  const copied = document.execCommand("copy");
  field.remove();
  if (!copied) throw new Error("clipboard_copy_failed");
}

export function catalogModelShareUrl(slug: string): string {
  if (!slug || slug.length > 200) throw new Error("invalid_catalog_model_slug");
  return new URL(
    `${PUBLIC_ROUTES.catalogModels}/${encodeURIComponent(slug)}`,
    window.location.origin,
  ).toString();
}

export function CatalogCopyLink({
  slug,
  className = "",
}: {
  slug: string;
  className?: string;
}) {
  const [status, setStatus] = useState<CopyStatus>("idle");

  async function copyLink() {
    try {
      const url = catalogModelShareUrl(slug);
      if (navigator.clipboard?.writeText) {
        try {
          await navigator.clipboard.writeText(url);
        } catch {
          fallbackCopy(url);
        }
      } else {
        fallbackCopy(url);
      }
      setStatus("copied");
    } catch {
      setStatus("error");
    }
  }

  return (
    <div className={className}>
      <button
        type="button"
        onClick={() => void copyLink()}
        aria-label={
          status === "copied"
            ? "Link copiado para compartilhar no Instagram"
            : "Copiar link para Instagram"
        }
        className="inline-flex min-h-11 w-full items-center justify-center gap-2 border border-[hsl(var(--gold-accent)/0.45)] px-4 py-3 text-sm font-semibold text-[hsl(var(--gold-accent))] transition-colors hover:bg-[hsl(0,0%,9%)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[hsl(var(--gold-accent))]"
      >
        {status === "copied" ? (
          <Check size={16} aria-hidden="true" />
        ) : (
          <Copy size={16} aria-hidden="true" />
        )}
        {status === "copied" ? "Link copiado" : "Copiar link para Instagram"}
      </button>
      {status !== "idle" && (
        <p
          role="status"
          aria-live="polite"
          className="mt-2 text-xs leading-relaxed text-[hsl(0,0%,58%)]"
        >
          {status === "copied"
            ? "Pronto! Cole o link no Direct ou no adesivo de link dos Stories."
            : "Não foi possível copiar automaticamente. Verifique as permissões do navegador e tente novamente."}
        </p>
      )}
    </div>
  );
}
