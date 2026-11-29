import "server-only";

export type Aviso = { conta_id: string; titulo: string; corpo: string; link: string; extras?: Record<string, unknown> };

const TEMPO_MAX_MS = 15_000;
/** Quantos pedidos ao bot ao mesmo tempo (um convite pode ter dezenas de pessoas). */
export const JUNTOS = 10;

/** Endereço completo do portal, para o link abrir a partir do Telegram. */
function enderecoDoPortal() {
  const configurado = process.env.PORTAL_URL;
  if (configurado) return configurado.replace(/\/+$/, "");
  const daVercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return daVercel ? `https://${daVercel}` : "";
}

/**
 * Um pedido ao bot Carcará (POST /api/portal/notificar). "falhou" quer dizer que vale tentar de
 * novo: erro de rede, tempo esgotado ou resposta 5xx. Qualquer outra resposta encerra o assunto,
 * inclusive sem_telegram, bloqueado e ja_enviado.
 */
export async function chamarBot(a: Aviso): Promise<"respondeu" | "falhou"> {
  const bot = process.env.PORTAL_BOT_URL?.replace(/\/+$/, "");
  const segredo = process.env.PORTAL_BOT_SECRET;
  if (!bot || !segredo) {
    console.warn("Telegram não avisado: defina PORTAL_BOT_URL e PORTAL_BOT_SECRET.");
    return "respondeu";
  }
  try {
    const r = await fetch(`${bot}/api/portal/notificar`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${segredo}` },
      body: JSON.stringify({ ...a.extras, conta_id: a.conta_id, titulo: a.titulo, corpo: a.corpo, link: `${enderecoDoPortal()}${a.link}` }),
      signal: AbortSignal.timeout(TEMPO_MAX_MS),
      cache: "no-store",
    });
    if (!r.ok) console.error(`O bot respondeu ${r.status} ao aviso do portal.`);
    return r.status >= 500 ? "falhou" : "respondeu";
  } catch (erro) {
    console.error("Falha ao chamar o bot:", erro instanceof Error ? erro.message : erro);
    return "falhou";
  }
}

/** Avisos comuns, sem repetição: se falharem, a notificação continua no portal. */
export async function avisarNoTelegram(avisos: Aviso[]): Promise<void> {
  for (let i = 0; i < avisos.length; i += JUNTOS) await Promise.all(avisos.slice(i, i + JUNTOS).map(chamarBot));
}
