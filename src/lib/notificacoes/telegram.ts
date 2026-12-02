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

function configuracaoDoBot() {
  const bot = process.env.PORTAL_BOT_URL?.replace(/\/+$/, "");
  const segredo = process.env.PORTAL_BOT_SECRET;
  if (!bot || !segredo) {
    console.warn("Telegram não avisado: defina PORTAL_BOT_URL e PORTAL_BOT_SECRET.");
    return null;
  }
  return { bot, segredo };
}

const postarNoBot = ({ bot, segredo }: { bot: string; segredo: string }, caminho: string, corpo: unknown) =>
  fetch(`${bot}${caminho}`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${segredo}` },
    body: JSON.stringify(corpo),
    signal: AbortSignal.timeout(TEMPO_MAX_MS),
    cache: "no-store",
  });

/**
 * Um pedido ao bot Carcará (POST /api/portal/notificar). "falhou" quer dizer que vale tentar de
 * novo: erro de rede, tempo esgotado ou resposta 5xx. Qualquer outra resposta encerra o assunto,
 * inclusive sem_telegram, bloqueado e ja_enviado.
 */
export async function chamarBot(a: Aviso): Promise<"respondeu" | "falhou"> {
  const config = configuracaoDoBot();
  if (!config) return "respondeu";
  try {
    const r = await postarNoBot(config, "/api/portal/notificar", {
      ...a.extras,
      conta_id: a.conta_id,
      titulo: a.titulo,
      corpo: a.corpo,
      link: `${enderecoDoPortal()}${a.link}`,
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

/** O que o bot precisa para mandar os cards. "nivel" vai só quando a pessoa subiu. */
export type CardsDeXp = { conta_id: string; nivel?: number; novas_conquistas: string[] };

/** Espera antes da única nova tentativa, quando o bot responde 503 (outro envio em andamento). */
const ESPERA_503_MS = 2 * 60 * 1000;

/**
 * Pede ao bot os cards de nível e conquista (POST /api/portal/xp). Só o 503 vale uma segunda
 * tentativa; qualquer outra falha encerra o assunto, porque o aviso no portal continua.
 * Nunca lança erro. Com a espera, cabe nos 300 s que a função tem na Vercel.
 */
export async function pedirCardsDeXp(pedido: CardsDeXp): Promise<void> {
  const config = configuracaoDoBot();
  if (!config) return;
  for (let tentativa = 1; tentativa <= 2; tentativa++) {
    try {
      const r = await postarNoBot(config, "/api/portal/xp", pedido);
      if (r.ok) return;
      console.error(`O bot respondeu ${r.status} ao pedido de cards de XP.`);
      if (r.status !== 503 || tentativa === 2) return;
    } catch (erro) {
      console.error("Falha ao pedir os cards de XP:", erro instanceof Error ? erro.message : erro);
      return;
    }
    await new Promise((pronto) => setTimeout(pronto, ESPERA_503_MS));
  }
}

/**
 * Pede ao bot o convite de uso único para o chat do comitê (POST /api/portal/comite-convite), uma
 * vez por aprovação. Devolve null se o convite foi enviado, ou o que a coordenação precisa saber.
 */
export async function pedirConviteDeComite(contaId: string, comiteSlug: string): Promise<string | null> {
  const config = configuracaoDoBot();
  if (!config) return "O bot não está configurado; envie o convite manualmente.";
  try {
    const r = await postarNoBot(config, "/api/portal/comite-convite", { conta_id: contaId, comite_slug: comiteSlug });
    const json = (await r.json().catch(() => null)) as { enviado?: boolean; motivo?: string } | null;
    if (r.ok && json?.enviado) return null;
    if (r.ok && json?.motivo === "sem_chat") return "Este comitê ainda não tem chat cadastrado; envie o convite manualmente.";
    if (r.ok && (json?.motivo === "sem_telegram" || json?.motivo === "bloqueado")) return "A pessoa não recebe mensagens do bot; envie o convite manualmente.";
    console.error(`O bot respondeu ${r.status} ao convite do comitê ${comiteSlug}.`);
    return "Não consegui criar o convite. Confira se o bot é admin do chat do comitê com permissão de convidar.";
  } catch (erro) {
    console.error("Falha ao pedir o convite do comitê:", erro instanceof Error ? erro.message : erro);
    return "Não consegui criar o convite. Confira se o bot é admin do chat do comitê com permissão de convidar.";
  }
}
