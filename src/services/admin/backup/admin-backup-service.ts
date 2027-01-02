import { supabase } from "@/integrations/supabase/client";

type Backup = { generated_at: string; tables: Record<string, unknown[]> };

/** O banco monta a cópia; o navegador só salva o arquivo no computador. */
export async function loadAdminBackup(): Promise<Backup> {
  const client = supabase as unknown as {
    rpc(
      name: string,
    ): PromiseLike<{ data: unknown; error: { message: string } | null }>;
  };
  const { data, error } = await client.rpc("admin_backup");
  if (error || !data) throw new Error(error?.message ?? "Cópia vazia");
  return data as Backup;
}

export const backupFileName = (generatedAt: string) =>
  `tonart-copia-${generatedAt.slice(0, 10)}.json`;
