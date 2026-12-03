// Foto de perfil (Telegram): o bucket "avatares" é público, então o endereço se monta sem consulta.
// Sem "server-only": o navegador também usa (NEXT_PUBLIC_ entra no pacote).

export const BUCKET_AVATARES = "avatares";

export function urlDoAvatar(caminho: string | null | undefined): string | null {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, "");
  if (!caminho || !base) return null;
  const limpo = caminho.replace(/^\/+/, "").split("/").map(encodeURIComponent).join("/");
  return `${base}/storage/v1/object/public/${BUCKET_AVATARES}/${limpo}`;
}
