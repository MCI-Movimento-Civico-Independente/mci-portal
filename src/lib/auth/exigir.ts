import "server-only";
import { redirect } from "next/navigation";
import { getSessao } from "./sessao";

// Conferência de papel das PÁGINAS. O layout não basta: a página é montada e enviada mesmo que
// o layout redirecione, e não é refeito a cada navegação. Toda página de /org chama uma destas
// ANTES de buscar qualquer dado.

export async function exigirOrgNaPagina(proximo = "/org") {
  const sessao = await getSessao();
  if (!sessao) redirect(`/login?next=${encodeURIComponent(proximo)}`);
  if (!sessao.podeOrg) redirect("/comunidade");
  return sessao;
}

export async function exigirAdminNaPagina(proximo = "/org/admin") {
  const sessao = await exigirOrgNaPagina(proximo);
  if (!sessao.souAdmin) redirect("/org");
  return sessao;
}
