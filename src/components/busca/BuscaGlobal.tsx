"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { TbArrowRight, TbBolt, TbHistory, TbSearch } from "react-icons/tb";
import { criarDocumentoAction } from "@/app/org/documentos/acoes";
import {
  atalhosQueCombinam,
  hrefDeVerTodos,
  type GrupoDeBusca,
  type TipoDeBusca,
} from "@/lib/busca/tipos";
import { lerCodigo } from "@/lib/vinculos/tipos";
import { IconeDeBusca } from "./icones";
import { guardarRecente, lerRecentes, type Recente } from "./recentes";

export const EVENTO_ABRIR_BUSCA = "mci:abrir-busca";

type Opcao = {
  chave: string;
  secao: string;
  rotulo: string;
  detalhe?: string | null;
  icone: React.ReactNode;
  escolher: () => void;
};

function Painel({ aoFechar }: { aoFechar: () => void }) {
  const router = useRouter();
  const ref = useRef<HTMLDialogElement>(null);
  const lista = useRef<HTMLDivElement>(null);
  const idLista = useId();
  const [texto, setTexto] = useState("");
  const [recentes] = useState<Recente[]>(lerRecentes);
  const [achado, setAchado] = useState<{ q: string; grupos: GrupoDeBusca[] | null } | null>(null);
  const [indice, setIndice] = useState(0);
  const [erro, setErro] = useState<string | null>(null);
  const q = texto.trim();
  const buscavel = q.length >= 2 || (q.length > 0 && lerCodigo(q) !== null);

  useEffect(() => {
    if (ref.current && !ref.current.open) ref.current.showModal();
  }, []);

  useEffect(() => {
    if (!buscavel) return;
    const controle = new AbortController();
    const espera = window.setTimeout(() => {
      fetch(`/api/busca?q=${encodeURIComponent(q)}`, { signal: controle.signal, cache: "no-store" })
        .then(async (r) => (r.ok ? ((await r.json()) as { grupos: GrupoDeBusca[] }).grupos : null))
        .then((grupos) => setAchado({ q, grupos }))
        .catch(() => !controle.signal.aborted && setAchado({ q, grupos: null }));
    }, 200);
    return () => {
      window.clearTimeout(espera);
      controle.abort();
    };
  }, [q, buscavel]);

  const atual = buscavel && achado?.q === q ? achado : null;

  function ir(href: string, recente?: Recente) {
    if (recente) guardarRecente(recente);
    aoFechar();
    router.push(href);
  }

  const opcoes: Opcao[] = [];
  const atalhos = atalhosQueCombinam(buscavel || q ? q : "");
  const opcaoDeAtalho = (a: (typeof atalhos)[number]): Opcao => ({
    chave: a.id,
    secao: "Atalhos",
    rotulo: a.rotulo,
    icone: <TbBolt size={16} aria-hidden="true" className="shrink-0 text-suave" />,
    escolher: async () => {
      if (a.href) return ir(a.href);
      setErro(null);
      const r = await criarDocumentoAction("branco", null).catch(() => ({ erro: "Não deu para criar o documento.", id: undefined }));
      if (r.id) ir(`/org/documentos/${r.id}`);
      else setErro(r.erro ?? "Não deu para criar o documento.");
    },
  });

  if (!q) {
    for (const r of recentes) {
      opcoes.push({ chave: `rec-${r.href}`, secao: "Recentes", rotulo: r.titulo, detalhe: r.detalhe, icone: <IconeDeBusca tipo={r.tipo} />, escolher: () => ir(r.href, r) });
    }
    atalhos.forEach((a) => opcoes.push(opcaoDeAtalho(a)));
  } else {
    // Atalhos que combinam com o texto vêm primeiro ("nova" → Nova tarefa…).
    if (q.length >= 2) atalhos.forEach((a) => opcoes.push(opcaoDeAtalho(a)));
    for (const g of atual?.grupos ?? []) {
      for (const i of g.itens) {
        opcoes.push({ chave: `${i.tipo}-${i.id}`, secao: g.titulo, rotulo: i.titulo, detalhe: i.detalhe, icone: <IconeDeBusca tipo={i.tipo} />, escolher: () => ir(i.href, { tipo: i.tipo as TipoDeBusca, titulo: i.titulo, detalhe: i.detalhe, href: i.href }) });
      }
      if (g.mais) {
        opcoes.push({ chave: `todos-${g.tipo}`, secao: g.titulo, rotulo: `Ver todos em ${g.titulo.toLowerCase()}`, icone: <TbArrowRight size={16} aria-hidden="true" className="shrink-0 text-marca-texto" />, escolher: () => ir(hrefDeVerTodos(q, g.tipo)) });
      }
    }
  }
  const ativo = Math.min(indice, Math.max(0, opcoes.length - 1));
  const carregando = buscavel && !atual;

  useEffect(() => {
    lista.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [ativo, opcoes.length]);

  function aoTeclar(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!opcoes.length) return;
      setIndice((ativo + (e.key === "ArrowDown" ? 1 : -1) + opcoes.length) % opcoes.length);
    } else if (e.key === "Enter" && !e.nativeEvent.isComposing) {
      e.preventDefault();
      // Com a busca ainda chegando, Enter espera para não abrir o item errado.
      if (!carregando) opcoes[ativo]?.escolher();
    }
  }

  const semResultado = buscavel && atual && !atual.grupos?.length;
  return (
    <dialog
      ref={ref}
      onClose={aoFechar}
      aria-label="Busca"
      className="m-0 mx-auto mt-[8dvh] max-h-[80dvh] w-[min(100%-1rem,40rem)] overflow-hidden border border-texto bg-menu p-0 text-texto backdrop:bg-black/60 max-md:mt-2"
    >
      <div className="flex max-h-[80dvh] flex-col">
        <div className="flex items-center gap-3 border-b border-borda px-4">
          <TbSearch size={18} aria-hidden="true" className="shrink-0 text-suave" />
          <input
            autoFocus
            role="combobox"
            aria-expanded="true"
            aria-controls={idLista}
            aria-activedescendant={opcoes[ativo] ? `${idLista}-${ativo}` : undefined}
            aria-label="Buscar tarefas, projetos, páginas, documentos, pessoas e comitês"
            value={texto}
            onChange={(e) => {
              setTexto(e.target.value);
              setIndice(0);
            }}
            onKeyDown={aoTeclar}
            maxLength={100}
            placeholder="Buscar ou ir para…"
            className="min-h-14 min-w-0 flex-1 bg-transparent text-base placeholder:text-suave focus:outline-none md:text-sm"
          />
          <kbd className="rotulo hidden shrink-0 border border-borda px-1.5 py-0.5 text-[10px] text-suave md:block">Esc</kbd>
        </div>
        <div ref={lista} id={idLista} role="listbox" aria-label="Resultados" aria-busy={carregando} className="overflow-y-auto p-1.5">
          {opcoes.map((o, i) => (
            <div key={o.chave}>
              {o.secao !== opcoes[i - 1]?.secao && (
                <p className="rotulo flex items-center gap-1.5 px-3 pb-1 pt-2 text-[10px] text-suave">
                  {o.secao === "Recentes" && <TbHistory size={12} aria-hidden="true" />}
                  {o.secao}
                </p>
              )}
              <div
                id={`${idLista}-${i}`}
                role="option"
                aria-selected={i === ativo}
                onMouseMove={() => i !== ativo && setIndice(i)}
                onClick={o.escolher}
                className="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-1 aria-selected:bg-superficie md:min-h-10"
              >
                {o.icone}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold">{o.rotulo}</span>
                  {o.detalhe && <span className="rotulo block truncate text-[10px] text-suave">{o.detalhe}</span>}
                </span>
              </div>
            </div>
          ))}
          {carregando && <p className="px-3 py-2 text-sm text-suave">Buscando…</p>}
          {buscavel && achado?.q === q && !achado.grupos && <p role="alert" className="px-3 py-2 text-sm font-bold text-marca-texto">Não deu para buscar. Tente de novo.</p>}
          {semResultado && <p className="px-3 py-2 text-sm text-suave">Nada encontrado para “{q}”.</p>}
          {q.length === 1 && lerCodigo(q) === null && <p className="px-3 py-2 text-sm text-suave">Digite pelo menos 2 letras.</p>}
          {!q && !recentes.length && <p className="px-3 pt-1 text-xs text-suave">Busque por tarefa (nome ou T-12), projeto, página, documento, pessoa ou comitê.</p>}
          {erro && <p role="alert" className="px-3 py-2 text-sm font-bold text-marca-texto">{erro}</p>}
        </div>
        <p className="rotulo hidden border-t border-borda px-4 py-2 text-[10px] text-suave md:block">↑↓ navega · Enter abre · Esc fecha</p>
      </div>
    </dialog>
  );
}

/** Caixa de busca global: abre com Ctrl+K / Cmd+K ou pelos botões da barra superior. */
export function BuscaGlobal() {
  const [aberta, setAberta] = useState(false);

  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      // O editor usa Ctrl+K para link: se ele tratou a tecla, não abrimos.
      if (e.defaultPrevented || !(e.metaKey || e.ctrlKey) || e.altKey || e.key.toLowerCase() !== "k") return;
      e.preventDefault();
      setAberta((v) => !v);
    };
    const abrir = () => setAberta(true);
    window.addEventListener("keydown", aoTeclar);
    window.addEventListener(EVENTO_ABRIR_BUSCA, abrir);
    return () => {
      window.removeEventListener("keydown", aoTeclar);
      window.removeEventListener(EVENTO_ABRIR_BUSCA, abrir);
    };
  }, []);

  return aberta ? <Painel aoFechar={() => setAberta(false)} /> : null;
}
