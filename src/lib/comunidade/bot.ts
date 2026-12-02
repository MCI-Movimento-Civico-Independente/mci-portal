import "server-only";
import { getSessao } from "@/lib/auth/sessao";
import type { MotivoDeFalha } from "./tipos";

// Chamadas ao bot Carcará no "modo portal": Authorization: Bearer PORTAL_BOT_SECRET e X-Conta-Id.
// A conta SEMPRE vem da sessão, aqui no servidor: nenhuma rota, ação ou componente escolhe a conta,
// e o segredo nunca sai deste arquivo (por isso o "server-only").

const TEMPO_MAX_MS = 15_000;
const GENERICO = "Algo deu errado. Tente de novo em alguns minutos.";
const FORA_DO_GRUPO = "Entre no grupo do MCI no Telegram para participar.";
const SEM_TELEGRAM = "Vincule seu Telegram para fazer isso.";

export type FalhaDoBot = { ok: false; status: number; erro: string; motivo?: MotivoDeFalha };
export type RespostaDoBot<T> = { ok: true; dados: T } | FalhaDoBot;

/** Link do grupo do MCI no Telegram, se estiver configurado (TELEGRAM_GRUPO_URL). */
export const linkDoGrupo = (): string | null => process.env.TELEGRAM_GRUPO_URL?.trim() || null;

export async function chamarBot<T>(metodo: "GET" | "POST" | "PUT" | "DELETE", caminho: string, corpo?: unknown): Promise<RespostaDoBot<T>> {
  const sessao = await getSessao();
  if (!sessao) return { ok: false, status: 401, erro: "Entre no portal de novo para continuar.", motivo: "login" };

  const bot = process.env.PORTAL_BOT_URL?.replace(/\/+$/, "");
  const segredo = process.env.PORTAL_BOT_SECRET;
  if (!bot || !segredo) {
    console.warn("Comunidade: defina PORTAL_BOT_URL e PORTAL_BOT_SECRET.");
    return { ok: false, status: 503, erro: "A comunidade está indisponível agora. Tente de novo mais tarde.", motivo: "indisponivel" };
  }

  try {
    const r = await fetch(`${bot}${caminho}`, {
      method: metodo,
      headers: {
        authorization: `Bearer ${segredo}`,
        "x-conta-id": sessao.conta.id,
        ...(corpo !== undefined ? { "content-type": "application/json" } : {}),
      },
      body: corpo !== undefined ? JSON.stringify(corpo) : undefined,
      signal: AbortSignal.timeout(TEMPO_MAX_MS),
      cache: "no-store",
    });
    const json = (await r.json().catch(() => null)) as (Record<string, unknown> & { erro?: string; mensagem?: string; motivo?: string }) | null;
    if (r.ok && json?.ok !== false) return { ok: true, dados: (json ?? {}) as T };

    if (r.status === 409 && json?.motivo === "sem_telegram") {
      return { ok: false, status: 409, erro: json.mensagem || SEM_TELEGRAM, motivo: "sem_telegram" };
    }
    if (r.status === 403) return { ok: false, status: 403, erro: FORA_DO_GRUPO, motivo: "fora_do_grupo" };
    // 401 e 503 são problema de configuração entre o portal e o bot: vai para o log, não para a pessoa.
    if (r.status === 401 || r.status === 503 || r.status >= 500) {
      console.error(`O bot respondeu ${r.status} em ${metodo} ${caminho}:`, json?.erro);
      return { ok: false, status: r.status, erro: GENERICO, motivo: "indisponivel" };
    }
    return { ok: false, status: r.status, erro: typeof json?.erro === "string" && json.erro ? json.erro : GENERICO };
  } catch (erro) {
    console.error(`Falha ao chamar o bot em ${metodo} ${caminho}:`, erro instanceof Error ? erro.message : erro);
    return { ok: false, status: 502, erro: "Não consegui falar com o Carcará agora. Tente de novo em alguns minutos.", motivo: "indisponivel" };
  }
}
