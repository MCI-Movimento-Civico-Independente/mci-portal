import "server-only";
import { redirect } from "next/navigation";
import { getSessao } from "@/lib/auth/sessao";
import { caminhoDaPasta, podeMoverPasta, porPosicao, type Pasta } from "./tipos";

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Sessão das telas de Documentos (o layout também confere, mas cada página é endereçável sozinha). */
export async function sessaoDeDocumentos(proximo: string) {
  const sessao = await getSessao();
  if (!sessao) redirect(`/login?next=${encodeURIComponent(proximo)}`);
  if (!sessao.podeOrg) redirect("/comunidade");
  return { sessao, quem: { contaId: sessao.conta.id, souAdmin: sessao.souAdmin } };
}

/** Pastas de destino para "Mover para…" (com o caminho inteiro de cada uma). */
export const destinosDe = (pastas: Pasta[]) =>
  [...pastas].sort(porPosicao).map((p) => ({ id: p.id, rotulo: caminhoDaPasta(pastas, p.id).map((x) => x.nome).join(" / ") }));

export const ehDestinoValido = podeMoverPasta;
