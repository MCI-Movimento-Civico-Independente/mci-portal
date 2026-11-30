"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type ReactNode } from "react";
import { TbCheck, TbCopy, TbFileUpload } from "react-icons/tb";
import { conferirImportacaoAction, importarAction } from "@/app/org/projetos/importar/acoes";
import { campo, rotulo } from "@/components/tarefas/estilos";
import { Botao } from "@/components/ui/Botao";
import { formatarDataCurta } from "@/lib/datas";
import { semResposta, type ItemPrevia, type Previa } from "@/lib/importacao/analise";
import { LIMITE_IMPORTACAO } from "@/lib/importacao/formato";
import type { ComiteBasico } from "@/lib/organizacao";
import { PRIORIDADE_OPCOES } from "@/lib/tarefas-campos";

type Props = {
  /** Projeto que vai receber a importação; null cria um novo. */
  destino: string | null;
  projetos: { id: string; rotulo: string }[];
  instrucoes: string;
  comites: ComiteBasico[];
  pessoas: { id: string; nome: string }[];
};

const PENDENTE = "?";
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
const selo = "rotulo ml-2 inline-block border border-borda-forte px-1.5 py-0.5 align-middle text-[10px] font-bold";

function Passo({ numero, titulo, children }: { numero: number; titulo: string; children: ReactNode }) {
  return (
    <section aria-labelledby={`passo-${numero}`} className="flex flex-col gap-3 border-2 border-borda bg-superficie p-3 md:p-5">
      <h2 id={`passo-${numero}`} className="font-titulo text-base font-extrabold uppercase tracking-tight md:text-lg">
        {numero}. {titulo}
      </h2>
      {children}
    </section>
  );
}

function Erros({ lista }: { lista: string[] }) {
  if (!lista.length) return null;
  return (
    <ul role="alert" className="flex flex-col gap-1 border-2 border-marca p-3 text-sm font-bold text-marca-texto">
      {lista.map((e, i) => (
        <li key={i} className="wrap-break-word">
          {e}
        </li>
      ))}
    </ul>
  );
}

export function ImportarProjeto({ destino, projetos, instrucoes, comites, pessoas }: Props) {
  const router = useRouter();
  const [texto, setTexto] = useState("");
  const [semRepetir, setSemRepetir] = useState(true);
  const [avisar, setAvisar] = useState(true);
  const [resultado, setResultado] = useState<{ chave: string; previa: Previa } | null>(null);
  const [escolhidos, setEscolhidos] = useState<Record<string, string>>({});
  const [comite, setComite] = useState<string | null>(null);
  const [erros, setErros] = useState<string[]>([]);
  const [copiado, setCopiado] = useState(false);
  const [verInstrucoes, setVerInstrucoes] = useState(false);
  const [ocupado, iniciar] = useTransition();
  // O mesmo texto no mesmo destino leva sempre o mesmo número: reenviar não cria tudo de novo.
  const envio = useRef<{ chave: string; id: string } | null>(null);

  const chave = `${destino ?? ""}|${texto}`;
  const previa = resultado?.chave === chave ? resultado.previa : null;

  function limpar() {
    setResultado(null);
    setEscolhidos({});
    setComite(null);
    setErros([]);
  }

  function conferir(mudanca: { comite?: string; semRepetir?: boolean } = {}) {
    // Plano ou destino diferentes começam sem as escolhas anteriores.
    const mesmo = envio.current?.chave === chave;
    if (!mesmo) envio.current = { chave, id: crypto.randomUUID() };
    const entrada = {
      texto,
      destino,
      comite: mudanca.comite ?? (mesmo ? comite : null),
      responsaveis: {},
      semRepetir: mudanca.semRepetir ?? semRepetir,
    };
    if (!mesmo) {
      setEscolhidos({});
      setComite(null);
    }
    setErros([]);
    iniciar(async () => {
      const r = await conferirImportacaoAction(entrada);
      if ("erros" in r) {
        setResultado(null);
        setErros(r.erros);
      } else setResultado({ chave, previa: r.previa });
    });
  }

  function importar() {
    if (!previa || !envio.current) return;
    const { id } = envio.current;
    setErros([]);
    iniciar(async () => {
      const r = await importarAction(id, { texto, destino, comite: previa.projeto.comite, responsaveis: escolhidos, semRepetir }, avisar);
      if ("erros" in r) return setErros(r.erros);
      envio.current = null;
      setTexto("");
      limpar();
      router.push(`/org/projetos/${r.projetoId}`);
    });
  }

  async function copiar() {
    try {
      await navigator.clipboard.writeText(instrucoes);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2500);
    } catch {
      setVerInstrucoes(true);
    }
  }

  async function lerArquivo(arquivo: File | undefined) {
    if (!arquivo) return;
    limpar();
    if (arquivo.size > LIMITE_IMPORTACAO.texto * 4) return setErros(["Esse arquivo é grande demais."]);
    setTexto(await arquivo.text());
  }

  const pendentes = previa ? semResposta(previa.grupos, escolhidos) : [];
  const nomeDe = new Map(pessoas.map((p) => [p.id, p.nome]));
  const novas = previa ? previa.contagem.grupos + previa.contagem.tarefas + previa.contagem.subtarefas : 0;
  const podeImportar = !!previa && !previa.impedimentos.length && !pendentes.length && (!destino || novas > 0);

  function item(i: ItemPrevia, sub: boolean) {
    const valor = escolhidos[i.caminho] ?? i.responsavel ?? PENDENTE;
    const prioridade = i.prioridade && PRIORIDADE_OPCOES.find((o) => o.valor === i.prioridade)?.rotulo;
    const datas =
      i.inicio && i.entrega
        ? `${formatarDataCurta(i.inicio)} → ${formatarDataCurta(i.entrega)}`
        : i.entrega
          ? `Entrega ${formatarDataCurta(i.entrega)}`
          : i.inicio
            ? `Começa ${formatarDataCurta(i.inicio)}`
            : null;
    const detalhes = [datas, prioridade && `Prioridade ${prioridade.toLowerCase()}`].filter(Boolean).join(" · ");
    return (
      <li key={i.caminho} className={`py-2 ${sub ? "" : "border-t border-borda first:border-t-0"}`}>
        <div className="flex flex-col gap-1.5 md:flex-row md:items-start md:gap-4">
          <div className="min-w-0 flex-1">
            <p className={`wrap-break-word text-sm ${sub ? "" : "font-bold"} ${i.jaExiste ? "text-suave" : ""}`}>
              {i.titulo}
              {i.jaExiste && <span className={selo}>Já existe</span>}
            </p>
            {!i.jaExiste && detalhes && <p className="text-xs text-suave">{detalhes}</p>}
            {!i.jaExiste && i.descricao && <p className="line-clamp-2 whitespace-pre-line wrap-break-word text-xs text-suave">{i.descricao}</p>}
            {!i.jaExiste && i.nota && escolhidos[i.caminho] === undefined && (
              <p className={`text-xs ${i.responsavel === null ? "font-bold text-marca-texto" : "text-suave"}`}>{i.nota}</p>
            )}
          </div>
          {!i.jaExiste && (
            <select
              aria-label={`Responsável por ${i.titulo}`}
              value={valor}
              onChange={(e) => setEscolhidos((m) => ({ ...m, [i.caminho]: e.target.value }))}
              className={`${campo} text-sm! md:w-52 md:shrink-0 ${valor === PENDENTE ? "border-marca!" : ""}`}
            >
              {i.responsavel === null && (
                <option value={PENDENTE} disabled>
                  Escolha o responsável
                </option>
              )}
              <option value="">Sem responsável</option>
              {[...nomeDe].map(([id, nome]) => (
                <option key={id} value={id}>
                  {nome}
                </option>
              ))}
            </select>
          )}
        </div>
        {i.subtarefas.length > 0 && <ul className="mt-1 border-l-2 border-borda pl-3">{i.subtarefas.map((s) => item(s, true))}</ul>}
      </li>
    );
  }

  return (
    <>
      <Passo numero={1} titulo="Para onde vai">
        <div>
          <label htmlFor="destino" className={rotulo}>
            Destino
          </label>
          <select
            id="destino"
            value={destino ?? ""}
            disabled={ocupado}
            onChange={(e) => {
              limpar();
              router.replace(e.target.value ? `/org/projetos/importar?projeto=${e.target.value}` : "/org/projetos/importar", { scroll: false });
            }}
            className={campo}
          >
            <option value="">Projeto novo</option>
            {projetos.map((p) => (
              <option key={p.id} value={p.id}>
                {p.rotulo}
              </option>
            ))}
          </select>
        </div>
      </Passo>

      <Passo numero={2} titulo="Leve as instruções para a IA">
        <p className="text-sm text-suave">
          Cole na conversa com o assistente antes de planejar. Vão o formato, {destino ? "o que o projeto já tem" : "os comitês"} e os nomes e IDs das pessoas
          da organização: use um assistente em que você confia.
        </p>
        <div>
          <Botao onClick={copiar} variante="secundario">
            {copiado ? <TbCheck size={17} aria-hidden="true" /> : <TbCopy size={17} aria-hidden="true" />}
            {copiado ? "Copiado" : "Copiar instruções para a IA"}
          </Botao>
        </div>
        <details open={verInstrucoes} onToggle={(e) => setVerInstrucoes(e.currentTarget.open)}>
          <summary className="rotulo flex min-h-11 cursor-pointer items-center text-marca-texto underline">Ver o texto</summary>
          <textarea aria-label="Instruções para a IA" readOnly rows={10} value={instrucoes} onFocus={(e) => e.target.select()} className={`${campo} py-2 font-mono text-xs!`} />
        </details>
      </Passo>

      <Passo numero={3} titulo="Cole o resultado">
        <textarea
          aria-label="Resultado da IA (JSON)"
          rows={10}
          value={texto}
          spellCheck={false}
          placeholder={'{ "projeto": { … }, "grupos": [ … ] }'}
          onChange={(e) => {
            setTexto(e.target.value);
            limpar();
          }}
          className={`${campo} py-2 font-mono text-xs!`}
        />
        <div className="flex flex-wrap items-center gap-3">
          <Botao onClick={() => conferir()} disabled={ocupado || !texto.trim()}>
            {ocupado && !previa ? "Conferindo…" : "Conferir"}
          </Botao>
          <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 border-2 border-borda-forte px-4 text-sm font-bold hover:border-texto focus-within:border-marca-texto">
            <TbFileUpload size={17} aria-hidden="true" />
            Escolher arquivo
            <input
              type="file"
              accept=".json,.txt,.md,application/json,text/plain"
              className="sr-only"
              onChange={(e) => {
                void lerArquivo(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
        </div>
        {destino && (
          <label className="flex min-h-11 items-center gap-2.5 text-sm">
            <input
              type="checkbox"
              checked={semRepetir}
              disabled={ocupado}
              onChange={(e) => {
                setSemRepetir(e.target.checked);
                if (previa) {
                  setEscolhidos({});
                  conferir({ semRepetir: e.target.checked });
                }
              }}
              className="size-5 shrink-0 accent-marca"
            />
            Não criar de novo as tarefas que o projeto já tem
          </label>
        )}
        {!previa && <Erros lista={erros} />}
      </Passo>

      {previa && (
        <Passo numero={4} titulo="Confira antes de criar">
          <div>
            <p className="wrap-break-word text-lg font-bold">{previa.projeto.nome || "Projeto sem nome"}</p>
            {previa.projeto.descricao && <p className="whitespace-pre-line wrap-break-word text-sm text-suave">{previa.projeto.descricao}</p>}
            <p className="rotulo mt-1 text-suave">
              Novos: {plural(previa.contagem.grupos, "grupo", "grupos")} · {plural(previa.contagem.tarefas, "tarefa", "tarefas")} ·{" "}
              {plural(previa.contagem.subtarefas, "subtarefa", "subtarefas")}
              {previa.contagem.jaExistem > 0 && ` · ${previa.contagem.jaExistem} já no projeto`}
            </p>
          </div>

          {!destino && (
            <div>
              <label htmlFor="comite-importacao" className={rotulo}>
                Comitê
              </label>
              <select
                id="comite-importacao"
                value={previa.projeto.comite ?? ""}
                disabled={ocupado}
                onChange={(e) => {
                  setComite(e.target.value);
                  conferir({ comite: e.target.value });
                }}
                className={campo}
              >
                <option value="" disabled>
                  Escolha o comitê
                </option>
                {comites.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.nome}
                  </option>
                ))}
              </select>
            </div>
          )}

          {previa.avisos.length > 0 && (
            <ul aria-label="Avisos" className="flex flex-col gap-1 border-2 border-ouro p-3 text-sm">
              {previa.avisos.map((a, i) => (
                <li key={i} className="wrap-break-word">
                  {a}
                </li>
              ))}
            </ul>
          )}

          {previa.grupos.map((g, n) => (
            <div key={n} className="border-2 border-borda">
              <h3 className="flex items-center gap-2 border-b-2 border-borda px-3 py-2 text-sm font-extrabold">
                <span aria-hidden="true" className="size-3 shrink-0" style={{ background: g.cor }} />
                <span className="min-w-0 wrap-break-word">{g.nome}</span>
                <span className={`${selo} ml-auto shrink-0`}>{g.existente ? "Já existe" : "Novo"}</span>
              </h3>
              {g.tarefas.length ? <ul className="px-3">{g.tarefas.map((t) => item(t, false))}</ul> : <p className="px-3 py-2 text-xs text-suave">Sem tarefas.</p>}
            </div>
          ))}

          <label className="flex min-h-11 items-center gap-2.5 text-sm">
            <input type="checkbox" checked={avisar} onChange={(e) => setAvisar(e.target.checked)} className="size-5 shrink-0 accent-marca" />
            Avisar os responsáveis (um aviso por pessoa)
          </label>

          {pendentes.length > 0 && (
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-sm font-bold text-marca-texto">
                {pendentes.length === 1 ? "Falta escolher 1 responsável." : `Faltam ${pendentes.length} responsáveis.`}
              </p>
              <Botao
                variante="secundario"
                onClick={() => setEscolhidos((m) => ({ ...m, ...Object.fromEntries(pendentes.map((i) => [i.caminho, ""])) }))}
              >
                Deixar sem responsável
              </Botao>
            </div>
          )}
          <Erros lista={[...previa.impedimentos, ...erros]} />
          <div>
            <Botao variante="destaque" onClick={importar} disabled={ocupado || !podeImportar} className="max-md:w-full">
              {ocupado ? "Aguarde…" : destino ? "Importar para o projeto" : "Criar projeto"}
            </Botao>
          </div>
        </Passo>
      )}
    </>
  );
}
