import "server-only";
import { cache } from "react";
import { urlDoAvatar } from "@/lib/avatares";
import { createAdminClient } from "@/lib/supabase/admin";

const SEM_COLUNA = "42703";

/** Foto de quem tem acesso à organização (id → endereço). Sem a coluna ou com falha: ninguém tem foto. */
export const avataresDaOrg = cache(async (): Promise<Record<string, string>> => {
  try {
    const { data, error } = await createAdminClient()
      .from("contas")
      .select("id, avatar_caminho")
      .in("papel", ["organizacao", "admin"])
      .not("avatar_caminho", "is", null)
      .limit(2000);
    if (error) {
      if (error.code !== SEM_COLUNA) console.error("Falha ao ler as fotos de perfil:", error);
      return {};
    }
    const saida: Record<string, string> = {};
    for (const c of data ?? []) {
      const url = urlDoAvatar(c.avatar_caminho as string);
      if (url) saida[c.id as string] = url;
    }
    return saida;
  } catch (erro) {
    console.error("Falha ao ler as fotos de perfil:", erro);
    return {};
  }
});

/** Foto e preferência de uma conta (a da sessão, no perfil e no cabeçalho). */
export const fotoDaConta = cache(async (contaId: string): Promise<{ url: string | null; usar: boolean | null }> => {
  try {
    const { data, error } = await createAdminClient().from("contas").select("avatar_caminho, usar_foto_telegram").eq("id", contaId).maybeSingle();
    if (error) {
      if (error.code !== SEM_COLUNA) console.error("Falha ao ler a foto da conta:", error);
      return { url: null, usar: null };
    }
    return { url: urlDoAvatar(data?.avatar_caminho as string | null), usar: (data?.usar_foto_telegram as boolean | null | undefined) ?? true };
  } catch (erro) {
    console.error("Falha ao ler a foto da conta:", erro);
    return { url: null, usar: null };
  }
});
