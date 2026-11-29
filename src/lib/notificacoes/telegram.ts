import "server-only";

type Aviso = { conta_id: string; titulo: string; corpo: string; link: string; extras?: Record<string, unknown> };

const TEMPO_MAX_MS = 8000;
/** Quantos pedidos ao bot ao mesmo tempo (um convite pode ter dezenas de pessoas). */
const JUNTOS = 10;

/** Endereço completo do portal, para o link abrir a partir do Telegram. */
function enderecoDoPortal() {
  const configurado = process.env.PORTAL_URL;
  if (configurado) return configurado.replace(/\/+$/, "");
  const daVercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return daVercel ? `https://${daVercel}` : "";
}

/**
 * Pede ao bot Carcará que avise no Telegram (POST /api/portal/notificar). Falhas só vão para o
 * log: a notificação já está no portal.
 */
export async function avisarNoTelegram(avisos: Aviso[]): Promise<void> {
  const bot = process.env.PORTAL_BOT_URL?.replace(/\/+$/, "");
  const segredo = process.env.PORTAL_BOT_SECRET;
  if (!bot || !segredo) {
    console.warn("Telegram não avisado: defina PORTAL_BOT_URL e PORTAL_BOT_SECRET.");
    return;
  }
  const portal = enderecoDoPortal();
  const enviar = async (a: Aviso) => {
    try {
      const r = await fetch(`${bot}/api/portal/notificar`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${segredo}` },
        body: JSON.stringify({ ...a.extras, conta_id: a.conta_id, titulo: a.titulo, corpo: a.corpo, link: `${portal}${a.link}` }),
        signal: AbortSignal.timeout(TEMPO_MAX_MS),
        cache: "no-store",
      });
      if (!r.ok) console.error(`O bot respondeu ${r.status} ao aviso do portal.`);
    } catch (erro) {
      console.error("Falha ao chamar o bot:", erro instanceof Error ? erro.message : erro);
    }
  };
  for (let i = 0; i < avisos.length; i += JUNTOS) await Promise.all(avisos.slice(i, i + JUNTOS).map(enviar));
}
