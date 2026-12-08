import { AdminLayout } from "@/components/admin/shared/AdminLayout";
import { Button } from "@/components/ui/button";
import { ExternalLink, Images, Terminal } from "lucide-react";

const COLLECTOR_URL = "http://127.0.0.1:17640/#gallery";

export default function AdminTelegramCollector() {
  return (
    <AdminLayout>
      <main className="mx-auto w-full max-w-6xl space-y-8">
        <header className="space-y-3">
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-muted-foreground">
            TONART Studio · Curadoria
          </p>
          <h1 className="text-3xl font-bold tracking-tight md:text-4xl">
            Galeria visual e coleta Telegram
          </h1>
          <p className="max-w-3xl text-base leading-7 text-muted-foreground">
            A galeria privada, a coleta local e a curadoria fazem parte do
            TONART Studio. O agente Telegram permanece no computador autorizado
            para proteger sessões, arquivos e credenciais locais.
          </p>
        </header>

        <section className="grid gap-5 md:grid-cols-2">
          <article className="rounded-2xl border bg-card p-6 shadow-sm">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Images className="h-6 w-6" />
            </div>
            <h2 className="text-xl font-semibold">Abrir galeria visual</h2>
            <p className="mt-2 min-h-16 text-sm leading-6 text-muted-foreground">
              Navegue pelas imagens, Studios, franquias e registros da
              biblioteca privada.
            </p>
            <Button asChild className="mt-5 w-full">
              <a href={COLLECTOR_URL} target="_blank" rel="noopener noreferrer">
                Abrir galeria local <ExternalLink className="ml-2 h-4 w-4" />
              </a>
            </Button>
          </article>

          <article className="rounded-2xl border bg-card p-6 shadow-sm">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Terminal className="h-6 w-6" />
            </div>
            <h2 className="text-xl font-semibold">Iniciar agente local</h2>
            <p className="mt-2 min-h-16 text-sm leading-6 text-muted-foreground">
              Execute o agente no computador que possui a sessão Telegram e os
              arquivos locais.
            </p>
            <pre className="mt-5 overflow-x-auto rounded-lg bg-muted p-3 text-xs">
              <code>npm run collector:start</code>
            </pre>
            <p className="mt-3 text-xs text-muted-foreground">
              Comando executado na raiz do repositório TONART Studio.
            </p>
          </article>
        </section>

        <p className="rounded-xl border border-dashed p-4 text-sm leading-6 text-muted-foreground">
          Segurança: o agente e seus arquivos não são publicados no site. A
          interface web abre apenas o serviço local em 127.0.0.1; a autenticação
          e as permissões da biblioteca continuam sob controle do backend
          TONART.
        </p>
      </main>
    </AdminLayout>
  );
}
