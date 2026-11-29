import "server-only";
import { randomUUID } from "node:crypto";
import { chamarBot, JUNTOS, type Aviso } from "@/lib/notificacoes/telegram";
import { createAdminClient } from "@/lib/supabase/admin";
import { fimDe, type Resposta } from "./tipos";

/*
 * Convites e remarcações (com os botões Vou e Não vou) não podem se perder: cada um fica em
 * reuniao_envios até o bot responder. Se a chamada falhar, a rotina das reuniões repete depois
 * de 30 s, 2 min e 10 min, e então desiste.
 */

const ESPERAS_MS = [30_000, 2 * 60_000, 10 * 60_000];
/** Enquanto um envio está em curso ninguém mais pega a linha; se a função morrer, ela volta. */
const RESERVA_MS = 5 * 60_000;
/** Por rodada da rotina: três levas, para caber no tempo da função. */
const POR_RODADA = 3 * JUNTOS;

type Linha = { id: string; reuniao_id: string; conta_id: string; pedido: Aviso; tentativas: number };

const emIso = (ms: number) => new Date(ms).toISOString();

/** Tenta um envio guardado e atualiza a fila com o resultado. */
async function tentar(linha: Linha, agora: () => number): Promise<"entregue" | "adiado" | "desistiu"> {
  const resultado = await chamarBot(linha.pedido);
  const db = createAdminClient();
  // Filtra pelo id do envio: um convite mais novo para a mesma pessoa não é tocado.
  if (resultado === "respondeu") {
    const { error } = await db.from("reuniao_envios").delete().eq("id", linha.id);
    if (error) console.error("Falha ao tirar o convite da fila:", error.message);
    return "entregue";
  }
  const falhas = linha.tentativas + 1;
  if (falhas > ESPERAS_MS.length) {
    console.error(`Desisti do convite da reunião ${linha.reuniao_id} para a conta ${linha.conta_id} depois de ${falhas} tentativas.`);
    await db.from("reuniao_envios").delete().eq("id", linha.id);
    return "desistiu";
  }
  const { error } = await db
    .from("reuniao_envios")
    .update({ tentativas: falhas, proxima_em: emIso(agora() + ESPERAS_MS[falhas - 1]) })
    .eq("id", linha.id);
  if (error) console.error("Falha ao remarcar o reenvio do convite:", error.message);
  return "adiado";
}

async function emLevas(linhas: Linha[], agora: () => number) {
  const saida: Awaited<ReturnType<typeof tentar>>[] = [];
  for (let i = 0; i < linhas.length; i += JUNTOS) saida.push(...(await Promise.all(linhas.slice(i, i + JUNTOS).map((l) => tentar(l, agora)))));
  return saida;
}

/** Primeiro envio: guarda todos antes de chamar o bot. Um convite novo substitui o que esperava. */
export async function enviarConvites(avisos: Aviso[], agora: () => number = Date.now): Promise<void> {
  const linhas: Linha[] = avisos.map((a) => ({
    id: randomUUID(),
    reuniao_id: String(a.extras?.reuniao_id),
    conta_id: a.conta_id,
    pedido: a,
    tentativas: 0,
  }));
  const reserva = emIso(agora() + RESERVA_MS);
  const { error } = await createAdminClient()
    .from("reuniao_envios")
    .upsert(linhas.map((l) => ({ ...l, proxima_em: reserva })), { onConflict: "reuniao_id,conta_id" });
  // Sem a fila o convite ainda sai; só não há como repetir.
  if (error) console.error("Falha ao guardar os convites:", error.message);
  await emLevas(linhas, agora);
}

/** Só vale repetir se o convite ainda faz sentido: mesma data, não cancelada e sem resposta. */
async function aindaValem(linhas: Linha[], agora: number): Promise<Set<string>> {
  const db = createAdminClient();
  const ids = [...new Set(linhas.map((l) => l.reuniao_id))];
  const [reunioes, convidados] = await Promise.all([
    db.from("reunioes").select("id, inicio_em, duracao_min, cancelada_em").in("id", ids),
    db.from("reuniao_convidados").select("reuniao_id, conta_id, resposta").in("reuniao_id", ids),
  ]);
  if (reunioes.error) throw reunioes.error;
  if (convidados.error) throw convidados.error;
  const reuniao = new Map((reunioes.data ?? []).map((r) => [r.id as string, r]));
  const resposta = new Map((convidados.data ?? []).map((c) => [`${c.reuniao_id}|${c.conta_id}`, c.resposta as Resposta]));
  return new Set(
    linhas
      .filter((l) => {
        const r = reuniao.get(l.reuniao_id);
        return (
          !!r &&
          !r.cancelada_em &&
          fimDe(r.inicio_em as string, r.duracao_min as number) > agora &&
          // Compara o instante: o banco escreve a data de outro jeito.
          Date.parse(r.inicio_em as string) === Date.parse(String(l.pedido.extras?.inicio_em)) &&
          resposta.get(`${l.reuniao_id}|${l.conta_id}`) === "pendente"
        );
      })
      .map((l) => l.id),
  );
}

/** Rotina: repete os convites cuja hora de tentar chegou. */
export async function reenviarConvites(agora: () => number = Date.now): Promise<{ entregues: number; adiados: number; desistidos: number; descartados: number }> {
  const db = createAdminClient();
  const vencidos = emIso(agora());
  const { data, error } = await db
    .from("reuniao_envios")
    .select("id, reuniao_id, conta_id, pedido, tentativas")
    .lte("proxima_em", vencidos)
    .order("proxima_em")
    .limit(POR_RODADA);
  if (error) throw error;

  // Duas rodadas ao mesmo tempo: só uma consegue reservar cada linha.
  const minhas: Linha[] = [];
  for (const linha of (data ?? []) as Linha[]) {
    const r = await db
      .from("reuniao_envios")
      .update({ proxima_em: emIso(agora() + RESERVA_MS) })
      .eq("id", linha.id)
      .lte("proxima_em", vencidos)
      .select("id");
    if (r.error) throw r.error;
    if (r.data?.length) minhas.push(linha);
  }
  const total = { entregues: 0, adiados: 0, desistidos: 0, descartados: 0 };
  if (!minhas.length) return total;

  const validos = await aindaValem(minhas, agora());
  const velhos = minhas.filter((l) => !validos.has(l.id));
  if (velhos.length) {
    const r = await db.from("reuniao_envios").delete().in("id", velhos.map((l) => l.id));
    if (r.error) throw r.error;
    total.descartados = velhos.length;
  }
  for (const resultado of await emLevas(minhas.filter((l) => validos.has(l.id)), agora)) {
    total[resultado === "entregue" ? "entregues" : resultado === "adiado" ? "adiados" : "desistidos"]++;
  }
  return total;
}
