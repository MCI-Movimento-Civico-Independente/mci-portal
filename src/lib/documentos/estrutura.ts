import "server-only";
import type { Documento } from "@/lib/editor/documento";
import { createAdminClient } from "@/lib/supabase/admin";
import { todasAsPastas, type Acesso } from "./acesso";
import { modeloDe, modeloRelatorioDeFiscalizacao } from "./modelos";
import { podeEditarPasta, podeVerPasta, type Pasta } from "./tipos";

type Folha = { nome: string; comite?: string; filhas?: Folha[]; modelos?: boolean };
type Topo = Folha & { somenteAdmin?: boolean };

const comAtas = (nome: string, ...outras: string[]): Folha => ({ nome, filhas: [...outras.map((n) => ({ nome: n })), { nome: "Atas" }] });

/** A estrutura criada uma única vez quando Documentos abre sem nenhuma pasta. A ordem é a da lista. */
const ESTRUTURA: Topo[] = [
  {
    nome: "01 · Institucional",
    filhas: [{ nome: "Estatuto e regimento" }, { nome: "Manifesto e princípios" }, { nome: "Identidade visual" }, { nome: "Guias da comunidade" }],
  },
  { nome: "02 · Atas", filhas: [{ nome: "Assembleias gerais" }, { nome: "2026", filhas: [{ nome: "12 · Dezembro" }] }] },
  {
    nome: "03 · Coordenação",
    comite: "coordenacao",
    filhas: [{ nome: "Planejamento e metas" }, { nome: "Decisões e deliberações" }, { nome: "Moderação" }, { nome: "Atas da coordenação" }],
  },
  {
    nome: "04 · Comitês",
    filhas: [
      { ...comAtas("Conteúdo", "Linha editorial", "Pautas e roteiros", "Checagem e fontes"), comite: "conteudo" },
      { ...comAtas("Mídia", "Calendário de publicações", "Briefings de peças", "Redes sociais"), comite: "midia" },
      { ...comAtas("Pesquisa", "Fiscalizações", "Bases de dados e fontes públicas", "Relatórios"), comite: "pesquisa" },
      { ...comAtas("TI · Automação e Logística", "Bot e Mini App do Carcará", "Portal MCI", "Infraestrutura", "Manuais técnicos e prompts"), comite: "ti" },
    ],
  },
  { nome: "05 · Debates e eventos", filhas: [{ nome: "Roteiros de debates" }, { nome: "Eventos e mutirões" }, { nome: "Materiais de apoio" }] },
  { nome: "06 · Modelos", somenteAdmin: true, modelos: true },
];

type Inserir = (titulo: string, doc: Documento, pastaId: string) => Promise<void>;

/**
 * Cria a estrutura inicial se não houver nenhuma pasta e se ela ainda não foi criada. O marcador
 * em `documentos_config` garante que só uma abertura faça isso (e que apagar as pastas depois não
 * traga tudo de volta). Se algo falhar no meio, o marcador sai e a próxima abertura reaproveita o
 * que já existe. Sem a migração (tabela ausente), não faz nada.
 */
export async function garantirEstruturaInicial(autorId: string, inserir: Inserir): Promise<boolean> {
  const db = createAdminClient();
  if ((await todasAsPastas()).length > 0) return false;
  const marcador = await db.from("documentos_config").insert({ chave: "estrutura_inicial" });
  if (marcador.error) {
    if (marcador.error.code === "23505") return false;
    if (marcador.error.code === "PGRST205" || marcador.error.code === "42P01") return false;
    throw marcador.error;
  }
  try {
    const comites = await db.from("comites_org").select("slug");
    if (comites.error) throw comites.error;
    const existentes = new Set((comites.data ?? []).map((c) => c.slug as string));
    const atuais = await todasAsPastas();

    async function criar(f: Topo, paiId: string | null, posicao: number): Promise<void> {
      // Pasta restrita a um comitê que não existe mais: não cria (melhor faltar do que ficar aberta a todos).
      if (f.comite && !existentes.has(f.comite)) return;
      let id = atuais.find((p) => p.pai_id === paiId && p.nome === f.nome)?.id;
      if (!id) {
        const r = await db
          .from("doc_pastas")
          .insert({ nome: f.nome, pai_id: paiId, posicao, comite_slug: f.comite ?? null, edicao_admin: !!f.somenteAdmin, criado_por: autorId })
          .select("id")
          .single();
        if (r.error) throw r.error;
        id = r.data.id as string;
      }
      if (f.modelos) {
        const ja = await db.from("documentos").select("titulo").eq("pasta_id", id).is("excluido_em", null);
        if (ja.error) throw ja.error;
        const tem = new Set((ja.data ?? []).map((d) => d.titulo as string));
        for (const m of [modeloDe("ata"), modeloDe("proposta"), modeloDe("guia"), modeloRelatorioDeFiscalizacao()]) {
          if (!tem.has(m.titulo)) await inserir(m.titulo, m.doc, id);
        }
      }
      for (const [i, filha] of (f.filhas ?? []).entries()) await criar(filha, id, i);
    }
    for (const [i, topo] of ESTRUTURA.entries()) await criar(topo, null, i);
    return true;
  } catch (e) {
    await db.from("documentos_config").delete().eq("chave", "estrutura_inicial");
    throw e;
  }
}

// ---------- onde a ata de uma reunião é guardada ----------

const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const NOME_NA_PASTA: Record<string, string> = { conteudo: "Conteúdo", midia: "Mídia", pesquisa: "Pesquisa", ti: "TI · Automação e Logística" };

const ehAtas = (nome: string) => /^(\d+\s*·\s*)?atas$/i.test(nome.trim());
const ehComites = (nome: string) => /^(\d+\s*·\s*)?comit[eê]s$/i.test(nome.trim());
const ehCoordenacao = (nome: string) => /^(\d+\s*·\s*)?coordena[cç][aã]o$/i.test(nome.trim());

type PastaComExcluida = Pasta & { excluido_em: string | null };

/**
 * A pasta da ata:
 * - reunião de um único comitê: 04 · Comitês › nome do comitê › Atas (a Coordenação usa 03 ›
 *   Atas da coordenação);
 * - as demais: 02 · Atas › ano › mês (o mês é criado se não existir).
 * Pastas que faltam são criadas. Se a pessoa não puder ver ou editar o destino, tenta o caminho
 * geral e, no último caso, devolve null (raiz).
 */
export async function pastaDaAta(opcoes: { data: string; comite: { slug: string; nome: string } | null; acesso: Acesso; autorId: string }): Promise<string | null> {
  const db = createAdminClient();
  const lista: PastaComExcluida[] = await todasAsPastas();
  const filha = (paiId: string | null, aceita: (p: Pasta) => boolean) => lista.find((p) => p.pai_id === paiId && aceita(p));

  async function garantir(paiId: string | null, aceita: (p: Pasta) => boolean, nome: string, comite: string | null = null): Promise<string> {
    const achada = filha(paiId, aceita);
    if (achada) return achada.id;
    const posicao = lista.filter((p) => p.pai_id === paiId).reduce((m, p) => Math.max(m, p.posicao + 1), 0);
    const r = await db.from("doc_pastas").insert({ nome, pai_id: paiId, posicao, comite_slug: comite, criado_por: opcoes.autorId }).select("id, nome, pai_id, posicao, comite_slug, edicao_admin").single();
    if (r.error) throw r.error;
    lista.push({ ...(r.data as Pasta), excluido_em: null });
    return r.data.id as string;
  }

  const utilizavel = (id: string) => podeVerPasta(lista, id, opcoes.acesso) && podeEditarPasta(lista, id, opcoes.acesso);

  if (opcoes.comite) {
    const { slug, nome } = opcoes.comite;
    try {
      let destino: string;
      if (slug === "coordenacao") {
        const topo = await garantir(null, (p) => ehCoordenacao(p.nome) && p.comite_slug === "coordenacao", "03 · Coordenação", "coordenacao");
        destino = await garantir(topo, (p) => p.nome.trim().toLowerCase() === "atas da coordenação", "Atas da coordenação");
      } else {
        const topo = await garantir(null, (p) => ehComites(p.nome), "04 · Comitês");
        const pasta = await garantir(topo, (p) => p.comite_slug === slug, NOME_NA_PASTA[slug] ?? nome, slug);
        destino = await garantir(pasta, (p) => ehAtas(p.nome), "Atas");
      }
      if (utilizavel(destino)) return destino;
    } catch (e) {
      console.error("Falha ao preparar a pasta de atas do comitê:", e);
    }
  }

  const [ano, mes] = opcoes.data.split("-");
  const topo = await garantir(null, (p) => ehAtas(p.nome), "02 · Atas");
  const daAno = await garantir(topo, (p) => p.nome.trim() === ano, ano);
  const doMes = await garantir(daAno, (p) => p.nome.trim().startsWith(mes), `${mes} · ${MESES[Number(mes) - 1] ?? mes}`);
  return utilizavel(doMes) ? doMes : null;
}
