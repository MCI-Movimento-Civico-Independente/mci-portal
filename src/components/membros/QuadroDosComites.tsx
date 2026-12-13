"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { TbGripVertical, TbMinus, TbPlus, TbSearch, TbUser, TbArrowUp, TbArrowDown } from "react-icons/tb";
import { aceitarPedidosAction, adicionarMembroAction, buscarPessoasAction, mudarPapelNoComiteAction, removerMembroAction } from "@/app/org/membros/acoes";
import { Avatar } from "@/components/ui/Avatar";
import type { PapelNoComite, PessoaDaLista } from "@/lib/comites/membros";
import { podeConfigurarPedidos, podeGerirMembros, podeNomearCoordenacao } from "@/lib/comites/regras";

export type ComiteDoQuadro = { slug: string; nome: string; descricao: string | null; aceitando: boolean | null };
export type Vinculo = { comite: string; contaId: string; papel: PapelNoComite };

/** "TI · Automação e Logística" → "TI". */
const sigla = (nome: string) => nome.split(/\s[·-]\s/)[0].trim();
const mesAno = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", month: "short", year: "numeric" }).replace(".", "").replace(" de ", " ").toUpperCase() : null;

const aba = "inline-flex min-h-9 items-center gap-2 border border-borda-forte px-3 text-sm font-bold";
const FALHA = "Algo deu errado. Tente de novo.";

/** Tela principal: comitês em cima, organograma (ou o resumo de todos) no centro e as pessoas à direita. */
export function QuadroDosComites({
  comites,
  vinculos,
  pessoas,
  pendentesPorComite,
  euId,
  souAdmin,
  inicial,
}: {
  comites: ComiteDoQuadro[];
  vinculos: Vinculo[];
  pessoas: PessoaDaLista[];
  pendentesPorComite: Record<string, number>;
  euId: string;
  souAdmin: boolean;
  inicial: string | null;
}) {
  const [slug, setSlug] = useState<string | null>(inicial && comites.some((c) => c.slug === inicial) ? inicial : null);
  const [aberto, setAberto] = useState<string | null>(null);
  const [arrastando, setArrastando] = useState<string | null>(null);
  const [sobre, setSobre] = useState(false);
  const [aviso, setAviso] = useState<{ texto: string; erro: boolean; desfazer?: () => void } | null>(null);
  const [pendente, iniciar] = useTransition();
  const [aceita, setAceita] = useState<Record<string, boolean>>({});

  const escolher = (novo: string | null) => {
    setSlug(novo);
    setAberto(null);
    window.history.replaceState(null, "", novo ? `/org/membros?comite=${novo}` : "/org/membros");
  };

  const comite = comites.find((c) => c.slug === slug) ?? null;
  const pessoaPorId = useMemo(() => new Map(pessoas.map((p) => [p.id, p])), [pessoas]);
  const doComite = (s: string) => vinculos.filter((v) => v.comite === s);
  const papeis = { souAdmin, coordena: vinculos.filter((v) => v.contaId === euId && v.papel === "coordenador").map((v) => v.comite) };
  const podeGerir = !!comite && podeGerirMembros(comite.slug, papeis);
  const semComite = pessoas.filter((p) => !vinculos.some((v) => v.contaId === p.id)).length;
  const totalPendentes = Object.values(pendentesPorComite).reduce((a, b) => a + b, 0);

  // Avisos somem sozinhos; erros ficam um pouco mais.
  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), aviso.erro ? 9000 : 7000);
    return () => clearTimeout(t);
  }, [aviso]);

  const agir = (fazer: () => Promise<{ erro?: string }>, depois?: () => void) =>
    iniciar(async () => {
      const r = await fazer().catch((): { erro?: string } => ({ erro: FALHA }));
      if (r.erro) setAviso({ texto: r.erro, erro: true });
      else depois?.();
    });

  const adicionar = (contaId: string) => {
    if (!comite || !podeGerir) return;
    const c = comite;
    const nome = pessoaPorId.get(contaId)?.nome ?? "A pessoa";
    if (vinculos.some((v) => v.comite === c.slug && v.contaId === contaId)) return setAviso({ texto: `${nome} já está no comitê.`, erro: true });
    agir(
      () => adicionarMembroAction(c.slug, contaId, "membro"),
      () =>
        setAviso({
          texto: `${nome} entrou no comitê de ${sigla(c.nome)}`,
          erro: false,
          desfazer: () => agir(() => removerMembroAction(c.slug, contaId), () => setAviso(null)),
        }),
    );
  };

  return (
    <div className="flex flex-col gap-5">
      <nav aria-label="Comitês" className="flex flex-wrap gap-2">
        <button type="button" aria-pressed={!comite} onClick={() => escolher(null)} className={`${aba} ${!comite ? "border-inverso bg-inverso text-sobre-inverso" : "bg-cartao hover:border-inverso"}`}>
          Todos
        </button>
        {comites.map((c) => {
          const ativo = c.slug === slug;
          return (
            <button key={c.slug} type="button" aria-pressed={ativo} onClick={() => escolher(c.slug)} className={`${aba} ${ativo ? "border-inverso bg-inverso text-sobre-inverso" : "bg-cartao hover:border-inverso"}`}>
              {c.nome}
              <span className="font-mono text-[11px] font-normal opacity-80">{doComite(c.slug).length}</span>
            </button>
          );
        })}
      </nav>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="min-w-0">
          {comite ? (
            <Organograma
              key={comite.slug}
              comite={comite}
              aceitando={aceita[comite.slug] ?? comite.aceitando}
              podeNomear={podeNomearCoordenacao(papeis)}
              podeConfigurar={podeConfigurarPedidos(papeis)}
              podeGerir={podeGerir}
              membros={doComite(comite.slug).map((v) => ({ ...v, pessoa: pessoaPorId.get(v.contaId) ?? { id: v.contaId, nome: "Sem nome", acesso: false, telegram: false, desde: null } }))}
              aberto={aberto}
              setAberto={setAberto}
              arrastando={arrastando}
              sobre={sobre}
              setSobre={setSobre}
              ocupado={pendente}
              aoSoltar={adicionar}
              aoMudarPapel={(id, papel) => agir(() => mudarPapelNoComiteAction(comite.slug, id, papel), () => setAberto(null))}
              aoRemover={(id, nome) => {
                setAberto(null);
                if (window.confirm(`Remover ${nome} do ${comite.nome}?`)) agir(() => removerMembroAction(comite.slug, id));
              }}
              aoAceitar={(v) => agir(() => aceitarPedidosAction(comite.slug, v), () => setAceita((a) => ({ ...a, [comite.slug]: v })))}
            />
          ) : (
            <Resumo comites={comites} vinculos={vinculos} pessoaPorId={pessoaPorId} total={pessoas.length} semComite={semComite} pendentes={totalPendentes} pendentesPorComite={pendentesPorComite} aoAbrir={escolher} />
          )}
        </div>

        <Lateral pessoas={pessoas} vinculos={vinculos} comites={comites} comite={comite} podeGerir={podeGerir} ocupado={pendente} setArrastando={setArrastando} aoAdicionar={adicionar} />
      </div>

      {aviso && (
        <div role={aviso.erro ? "alert" : "status"} className="fixed inset-x-4 bottom-20 z-40 mx-auto flex max-w-md items-center gap-4 bg-bloco px-4 py-3 text-sm text-sobre-bloco md:bottom-8">
          <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${aviso.erro ? "bg-marca" : "bg-ouro"}`} />
          <span className="min-w-0 flex-1">{aviso.texto}</span>
          {aviso.desfazer && (
            <button type="button" onClick={aviso.desfazer} disabled={pendente} className="min-h-9 shrink-0 border border-sobre-bloco/70 px-3 text-xs font-bold hover:border-ouro hover:text-ouro">
              Desfazer
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function Resumo({
  comites,
  vinculos,
  pessoaPorId,
  total,
  semComite,
  pendentes,
  pendentesPorComite,
  aoAbrir,
}: {
  comites: ComiteDoQuadro[];
  vinculos: Vinculo[];
  pessoaPorId: Map<string, PessoaDaLista>;
  total: number;
  semComite: number;
  pendentes: number;
  pendentesPorComite: Record<string, number>;
  aoAbrir: (slug: string) => void;
}) {
  const numero = "mt-1 font-impacto text-5xl leading-none";
  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="bg-bloco p-4 text-sobre-bloco">
          <p className="rotulo text-[10px] opacity-80">Membros na organização</p>
          <p className={numero}>{total}</p>
        </div>
        <div className="border border-borda bg-cartao p-4">
          <p className="rotulo text-[10px] text-suave">Sem comitê</p>
          <p className={numero}>{semComite}</p>
        </div>
        <Link href="/org/membros/solicitacoes" className="bg-ouro p-4 text-sobre-ouro hover:opacity-90">
          <p className="rotulo text-[10px]">Solicitações pendentes</p>
          <p className={numero}>{pendentes}</p>
        </Link>
      </div>
      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {comites.map((c) => {
          const lista = vinculos.filter((v) => v.comite === c.slug).sort((a, b) => Number(b.papel === "coordenador") - Number(a.papel === "coordenador"));
          const coordena = lista.filter((v) => v.papel === "coordenador");
          const p = pendentesPorComite[c.slug] ?? 0;
          const primeiro = pessoaPorId.get(lista[0]?.contaId ?? "");
          return (
            <li key={c.slug} className="flex flex-col gap-3 border border-borda bg-cartao p-4 hover:border-inverso">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="font-titulo text-lg font-extrabold leading-tight">{c.nome}</h2>
                  {c.aceitando !== null && (
                    <p className={`rotulo mt-1 text-[10px] font-bold ${c.aceitando ? "text-verde-texto" : "text-marca-texto"}`}>{c.aceitando ? "Aceitando pedidos" : "Pedidos fechados"}</p>
                  )}
                </div>
                <span className="font-impacto text-4xl leading-none">{lista.length}</span>
              </div>
              {lista.length ? (
                <div className="flex items-center gap-3">
                  <div className="flex -space-x-1.5">
                    {lista.slice(0, 5).map((v) => (
                      <Avatar key={v.contaId} pessoa={pessoaPorId.get(v.contaId) ?? { id: v.contaId, nome: null }} tamanho="lg" />
                    ))}
                  </div>
                  <p className="text-xs text-suave">{lista.length > 1 ? `${(primeiro?.nome ?? "").split(/\s+/)[0]} e mais ${lista.length - 1}` : primeiro?.nome}</p>
                </div>
              ) : (
                <div className="flex items-center gap-3 text-xs text-suave">
                  <span aria-hidden="true" className="size-10 rounded-full border-2 border-dashed border-borda-forte" />
                  Ninguém ainda
                </div>
              )}
              {coordena.length === 0 && lista.length > 0 && <p className="text-xs text-suave">Sem coordenação ainda</p>}
              <div className="mt-auto flex items-center justify-between gap-3 border-t border-borda pt-3 text-xs">
                <Link href={`/org/membros/solicitacoes?comite=${c.slug}`} className="text-suave hover:text-texto hover:underline">
                  {p === 0 ? "Nenhuma solicitação" : p === 1 ? "1 solicitação pendente" : `${p} solicitações pendentes`}
                </Link>
                <button type="button" onClick={() => aoAbrir(c.slug)} className="min-h-9 font-bold hover:underline">
                  Ver organograma →
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

type MembroDoNo = Vinculo & { pessoa: PessoaDaLista };

function Organograma({
  comite,
  aceitando,
  podeNomear,
  podeConfigurar,
  podeGerir,
  membros,
  aberto,
  setAberto,
  arrastando,
  sobre,
  setSobre,
  ocupado,
  aoSoltar,
  aoMudarPapel,
  aoRemover,
  aoAceitar,
}: {
  comite: ComiteDoQuadro;
  aceitando: boolean | null;
  podeNomear: boolean;
  podeConfigurar: boolean;
  podeGerir: boolean;
  membros: MembroDoNo[];
  aberto: string | null;
  setAberto: (id: string | null) => void;
  arrastando: string | null;
  sobre: boolean;
  setSobre: (v: boolean) => void;
  ocupado: boolean;
  aoSoltar: (contaId: string) => void;
  aoMudarPapel: (contaId: string, papel: PapelNoComite) => void;
  aoRemover: (contaId: string, nome: string) => void;
  aoAceitar: (v: boolean) => void;
}) {
  const coordenacao = membros.filter((m) => m.papel === "coordenador");
  const demais = membros.filter((m) => m.papel !== "coordenador");
  const raiz = useRef<HTMLDivElement>(null);

  // O menu do membro fecha com Esc ou clicando fora.
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: PointerEvent) => {
      if (!(e.target as Element).closest("[data-no-do-organograma]")) setAberto(null);
    };
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && setAberto(null);
    document.addEventListener("pointerdown", fora);
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("pointerdown", fora);
      document.removeEventListener("keydown", tecla);
    };
  }, [aberto, setAberto]);

  const no = (m: MembroDoNo, i: number, grande: boolean) => {
    const coordena = m.papel === "coordenador";
    const nome = m.pessoa.nome;
    return (
      <div key={m.contaId} data-no-do-organograma className={`organo-no relative flex w-28 flex-col items-center text-center ${aberto === m.contaId ? "z-30" : ""}`} style={{ "--i": i } as React.CSSProperties}>
        <button
          type="button"
          aria-haspopup="menu"
          aria-expanded={aberto === m.contaId}
          aria-label={`Opções de ${nome}`}
          onClick={() => setAberto(aberto === m.contaId ? null : m.contaId)}
          className={`rounded-full outline-offset-2 hover:scale-105 focus-visible:outline-2 ${coordena ? "ring-4 ring-ouro ring-offset-2 ring-offset-fundo" : ""}`}
        >
          <Avatar pessoa={m.pessoa} tamanho={grande ? "xxl" : "xl"} />
        </button>
        <p className="mt-2 break-words text-sm font-bold leading-tight">{nome}</p>
        {coordena ? (
          <span className="rotulo mt-1 bg-bloco px-1.5 py-0.5 text-[9px] font-bold text-ouro">Coordenação</span>
        ) : (
          <span className="rotulo mt-1 text-[9px] text-suave">Membro</span>
        )}
        {aberto === m.contaId && (
          <div role="menu" className="absolute left-1/2 top-full z-20 mt-1 w-60 -translate-x-1/2 border border-texto bg-menu text-left text-texto">
            <div className="flex items-center gap-3 border-b border-borda p-3">
              <Avatar pessoa={m.pessoa} tamanho="lg" />
              <div className="min-w-0">
                <p className="truncate text-sm font-bold">{nome}</p>
                {m.pessoa.desde && <p className="rotulo text-[9px] text-suave">Membro desde {mesAno(m.pessoa.desde)}</p>}
              </div>
            </div>
            {podeNomear && (
              <button type="button" role="menuitem" disabled={ocupado} onClick={() => aoMudarPapel(m.contaId, coordena ? "membro" : "coordenador")} className="flex min-h-11 w-full items-center gap-3 px-3 text-left text-sm font-bold hover:bg-superficie disabled:opacity-50">
                {coordena ? <TbArrowDown size={16} aria-hidden="true" /> : <TbArrowUp size={16} aria-hidden="true" />}
                {coordena ? "Remover da coordenação" : "Promover à coordenação"}
              </button>
            )}
            <Link role="menuitem" href={`/org/tarefas?pessoa=${m.contaId}`} className="flex min-h-11 w-full items-center gap-3 px-3 text-sm hover:bg-superficie">
              <TbUser size={16} aria-hidden="true" />
              Ver perfil e tarefas
            </Link>
            {podeGerir && (podeNomear || !coordena) && (
              <button type="button" role="menuitem" disabled={ocupado} onClick={() => aoRemover(m.contaId, nome)} className="flex min-h-11 w-full items-center gap-3 border-t border-borda px-3 text-left text-sm font-bold text-marca-texto hover:bg-superficie disabled:opacity-50">
                <TbMinus size={16} aria-hidden="true" />
                Remover do comitê
              </button>
            )}
          </div>
        )}
      </div>
    );
  };

  const alvo = (
    <div
      key="alvo"
      className={`organo-no flex w-28 flex-col items-center text-center ${arrastando ? "" : "opacity-90"}`}
      style={{ "--i": demais.length } as React.CSSProperties}
    >
      <span className={`flex size-16 items-center justify-center rounded-full border-2 ${sobre ? "border-inverso bg-ouro" : "border-dashed border-borda-forte"}`}>
        <TbPlus size={22} aria-hidden="true" />
      </span>
      <p className="mt-2 text-xs font-bold text-suave">{sobre ? "Solte para adicionar" : "Arraste um membro aqui"}</p>
    </div>
  );

  return (
    <section className="flex flex-col gap-4" aria-label={comite.nome}>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="rotulo text-[10px] text-marca-texto">
            Comitê · {membros.length} {membros.length === 1 ? "membro" : "membros"}
          </p>
          <h2 className="mt-1 font-titulo text-3xl font-black leading-none tracking-tight">{comite.nome}</h2>
          {comite.descricao && <p className="mt-2 max-w-xl text-sm text-suave">{comite.descricao}</p>}
        </div>
        {aceitando !== null && (
          <label className={`flex min-h-11 items-center gap-3 border border-borda bg-cartao px-3 text-sm font-bold ${podeConfigurar ? "cursor-pointer" : ""}`}>
            <input type="checkbox" role="switch" checked={aceitando} disabled={!podeConfigurar || ocupado} onChange={(e) => aoAceitar(e.target.checked)} className="size-5 accent-[var(--verde)]" />
            Aceitando pedidos
          </label>
        )}
      </header>

      <div
        ref={raiz}
        onDragOver={(e) => {
          if (!podeGerir || !arrastando) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = "copy";
          if (!sobre) setSobre(true);
        }}
        onDragLeave={(e) => {
          if (!raiz.current?.contains(e.relatedTarget as Node)) setSobre(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setSobre(false);
          const id = e.dataTransfer.getData("text/plain");
          if (podeGerir && id) aoSoltar(id);
        }}
        className={`organo-fundo flex min-h-96 flex-col items-center gap-0 border bg-superficie px-4 py-8 ${sobre ? "border-2 border-inverso" : "border-borda"}`}
      >
        {coordenacao.length ? (
          <div className="flex flex-wrap justify-center gap-8">{coordenacao.map((m, i) => no(m, i, true))}</div>
        ) : (
          <div className="flex w-28 flex-col items-center text-center">
            <span aria-hidden="true" className="size-20 rounded-full border-2 border-dashed border-borda-forte" />
            <p className="mt-2 text-xs font-bold text-suave">Sem coordenação ainda</p>
          </div>
        )}
        <div aria-hidden="true" className="organo-tronco" />
        <div className="organo-filhos">
          {[...demais.map((m, i) => no(m, i + 1, false)), ...(podeGerir ? [alvo] : [])].map((n, i) => (
            <div key={i} className="organo-filho">
              {n}
            </div>
          ))}
        </div>
        <p className="rotulo mt-10 text-center text-[10px] text-suave">{podeGerir ? "Clique na foto para promover ou remover · arraste da lista à direita para adicionar" : "Só a coordenação deste comitê ou a coordenação geral adiciona e remove membros"}</p>
      </div>
    </section>
  );
}

function Lateral({
  pessoas,
  vinculos,
  comites,
  comite,
  podeGerir,
  ocupado,
  setArrastando,
  aoAdicionar,
}: {
  pessoas: PessoaDaLista[];
  vinculos: Vinculo[];
  comites: ComiteDoQuadro[];
  comite: ComiteDoQuadro | null;
  podeGerir: boolean;
  ocupado: boolean;
  setArrastando: (id: string | null) => void;
  aoAdicionar: (id: string) => void;
}) {
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<"todos" | "fora" | "sem">("todos");
  const [extras, setExtras] = useState<PessoaDaLista[]>([]);
  const termo = busca.trim();

  // Quem ainda não está na lista (sem acesso à organização e sem comitê) se acha pela busca no servidor.
  useEffect(() => {
    if (termo.length < 2) return;
    let atual = true;
    const t = setTimeout(async () => {
      const r = await buscarPessoasAction(termo).catch(() => ({ pessoas: undefined }));
      if (atual) setExtras(r.pessoas ?? []);
    }, 300);
    return () => {
      atual = false;
      clearTimeout(t);
    };
  }, [termo]);

  const nomeDoComite = new Map(comites.map((c) => [c.slug, c.nome]));
  const dele = (id: string) => vinculos.filter((v) => v.contaId === id);
  const noSelecionado = (id: string) => !!comite && vinculos.some((v) => v.comite === comite.slug && v.contaId === id);
  const minusculo = termo.toLocaleLowerCase("pt-BR");
  const conhecidas = new Set(pessoas.map((p) => p.id));
  const lista = [...pessoas, ...(termo.length >= 2 ? extras.filter((p) => !conhecidas.has(p.id)) : [])].filter((p) => {
    if (minusculo && !p.nome.toLocaleLowerCase("pt-BR").includes(minusculo)) return false;
    if (filtro === "fora") return !comite || !noSelecionado(p.id);
    if (filtro === "sem") return dele(p.id).length === 0;
    return true;
  });
  const chip = (valor: typeof filtro, rotulo: string) => (
    <button key={valor} type="button" aria-pressed={filtro === valor} onClick={() => setFiltro(valor)} className={`rotulo min-h-9 flex-1 border px-2 text-[10px] font-bold leading-tight ${filtro === valor ? "border-inverso bg-inverso text-sobre-inverso" : "border-borda-forte hover:border-inverso"}`}>
      {rotulo}
    </button>
  );

  return (
    <aside aria-label="Todos os membros" className="flex flex-col gap-3 border border-borda bg-cartao p-4 lg:sticky lg:top-24 lg:max-h-[calc(100dvh-8rem)]">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-titulo text-lg font-extrabold">Todos os membros</h2>
        <span className="font-mono text-xs text-suave">{pessoas.length}</span>
      </div>
      <div className="relative">
        <TbSearch size={15} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-suave" />
        <input type="search" aria-label="Buscar membro por nome" placeholder="Buscar por nome" value={busca} onChange={(e) => setBusca(e.target.value)} className="min-h-11 w-full border border-borda-forte bg-superficie pl-9 pr-3 text-sm" />
      </div>
      {comite && (
        <div className="flex gap-1.5">
          {chip("todos", "Todos")}
          {chip("fora", "Fora deste comitê")}
          {chip("sem", "Sem comitê")}
        </div>
      )}
      <ul className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1">
        {lista.length === 0 && <li className="py-3 text-sm text-suave">Ninguém com esse nome.</li>}
        {lista.map((p) => {
          const vs = dele(p.id);
          const dentro = noSelecionado(p.id);
          const arrastavel = podeGerir && !!comite && !dentro;
          return (
            <li
              key={p.id}
              draggable={arrastavel}
              onDragStart={(e) => {
                e.dataTransfer.setData("text/plain", p.id);
                e.dataTransfer.effectAllowed = "copy";
                setArrastando(p.id);
              }}
              onDragEnd={() => setArrastando(null)}
              className={`flex min-h-14 items-center gap-2 border-b border-borda py-2 last:border-b-0 ${arrastavel ? "cursor-grab active:cursor-grabbing" : ""}`}
            >
              <TbGripVertical size={14} aria-hidden="true" className={arrastavel ? "shrink-0 text-suave" : "invisible shrink-0"} />
              <Avatar pessoa={p} tamanho="lg" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold">{p.nome}</p>
                <p className="rotulo truncate text-[9px] text-suave">
                  {vs.length === 0 ? "Sem comitê" : vs.map((v) => `${sigla(nomeDoComite.get(v.comite) ?? v.comite)}${v.papel === "coordenador" ? " · Coordenação" : ""}`).join(" · ")}
                </p>
              </div>
              {dentro && comite ? (
                <span className="rotulo shrink-0 text-[9px] font-bold text-verde-texto">No {sigla(comite.nome)}</span>
              ) : (
                arrastavel && (
                  <button type="button" disabled={ocupado} aria-label={`Adicionar ${p.nome} ao ${comite!.nome}`} title="Adicionar ao comitê" onClick={() => aoAdicionar(p.id)} className="flex size-9 shrink-0 items-center justify-center border border-borda-forte hover:border-inverso hover:bg-inverso hover:text-sobre-inverso disabled:opacity-50">
                    <TbPlus size={15} aria-hidden="true" />
                  </button>
                )
              )}
            </li>
          );
        })}
      </ul>
      <p className="bg-superficie p-3 text-xs text-suave">Competências e tags dos membros entram aqui depois.</p>
    </aside>
  );
}
