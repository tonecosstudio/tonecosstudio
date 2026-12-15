import { log } from "@/lib/logger";
import {
  
  currentUserHasAdminAccess,
  getCurrentUserId,
} from "@/services/auth/current-user";


export async function isAdmin(): Promise<boolean> {
  try {
    const uid = await getCurrentUserId();

    if (!uid) {
      return false;
    }

    return await currentUserHasAdminAccess();
  } catch (error) {
    log.error("Erro ao verificar permissao administrativa", { error });
    return false;
  }
}






export async function requireAdmin(): Promise<void> {
  const admin = await isAdmin();
  if (!admin) {
    throw new Error(
      "Acesso negado: apenas administradores podem realizar esta acao",
    );
  }
}


