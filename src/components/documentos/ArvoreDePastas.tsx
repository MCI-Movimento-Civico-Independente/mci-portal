"use client";

import { DndContext, MouseSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { TbChevronRight, TbDots, TbEdit, TbFileText, TbFolder, TbFolderPlus, TbLock } from "react-icons/tb";
import {
  criarPastaAction,
  definirComiteAction,
  definirEdicaoAdminAction,
  excluirPastaAction,
  moverPastaAction,
  renomearPastaAction,
} from "@/app/org/documentos/acoes";
import { confirmar } from "@/components/org/confirmacao";
import { itemDeMenu, MenuSuspenso } from "@/components/paginas/MenuSuspenso";
import { DOCUMENTOS } from "@/lib/limites";
import { caminhoDaPasta, podeMoverPasta, porPosicao, type Pasta } from "@/lib/documentos/tipos";
import { campoDeTexto, DialogoDePedido } from "./DialogoDePedido";
import { LixeiraDocumentos } from "./LixeiraDocumentos";

type Comite = { slug: string; nome: string };
type DocDaArvore = { id: string; titulo: string; pasta_id: string | null };

const idDoDocumento = (pathname: string) => pathname.match(/^\/org\/documentos\/([0-9a-f-]{36})$/i)?.[1] ?? null;

function LinhaDoc({ doc, nivel, atual }: { doc: DocDaArvore; nivel: number; atual: string | null }) {
  return (
    <li>
      <Link
        href={`/org/documentos/${doc.id}`}
        aria-current={atual === doc.id ? "page" : undefined}
        style={{ paddingLeft: nivel * 12 + 36 }}
        className={`flex min-h-11 md:min-h-9 items-center gap-2 pr-2 text-sm hover:bg-sutil ${atual === doc.id ? "bg-superficie font-bold" : ""}`}
      >
        <TbFileText size={15} aria-hidden="true" className="shrink-0 text-suave" />
        <span className="truncate">{doc.titulo}</span>
      </Link>
    </li>
  );
}
type Dialogo =
  | { tipo: "nova"; pai: Pasta | null }
  | { tipo: "renomear"; pasta: Pasta }
  | { tipo: "mover"; pasta: Pasta }
  | { tipo: "comite"; pasta: Pasta };

const idDaRota = (pathname: string) => pathname.match(/^\/org\/documentos\/pasta\/([0-9a-f-]{36})/i)?.[1] ?? null;

function descendente(raiz: string, alvo: string, filhas: Map<string | null, Pasta[]>): boolean {
  return (filhas.get(raiz) ?? []).some((f) => f.id === alvo || descendente(f.id, alvo, filhas));
}

function Linha({
  pasta,
  nivel,
  filhas,
  docs,
  expandidos,
  alternar,
  atual,
  atualDoc,
  comites,
  abrirDialogo,
  irmas,
  aoErro,
  souAdmin,
}: {
  pasta: Pasta;
  nivel: number;
  filhas: Map<string | null, Pasta[]>;
  docs: Map<string | null, DocDaArvore[]>;
  expandidos: Set<string>;
  alternar: (id: string) => void;
  atual: string | null;
  atualDoc: string | null;
  comites: Map<string, string>;
  abrirDialogo: (d: Dialogo) => void;
  irmas: Pasta[];
  aoErro: (e: string | null) => void;
  souAdmin: boolean;
}) {
  const router = useRouter();
  const sub = filhas.get(pasta.id) ?? [];
  const docsDaPasta = docs.get(pasta.id) ?? [];
  const aberto = expandidos.has(pasta.id);
  const { setNodeRef: refArrasto, listeners, attributes, isDragging } = useDraggable({ id: pasta.id });
  const { setNodeRef: refDentro, isOver: sobreDentro } = useDroppable({ id: `dentro:${pasta.id}` });
  const { setNodeRef: refAntes, isOver: sobreAntes } = useDroppable({ id: `antes:${pasta.id}` });
  const posicao = irmas.findIndex((p) => p.id === pasta.id);

  async function reordenar(passo: -1 | 1) {
    aoErro(null);
    // Subir: antes da irmã de cima. Descer: antes da irmã que vem depois da próxima (ou no fim).
    const alvo = passo === -1 ? irmas[posicao - 1] : irmas[posicao + 2];
    const r = await moverPastaAction(pasta.id, pasta.pai_id, alvo?.id ?? null);
    if (r.erro) aoErro(r.erro);
  }

  return (
    <li>
      <div ref={refAntes} className={`h-1 ${sobreAntes ? "bg-marca" : ""}`} />
      <div
        ref={(n) => {
          refDentro(n);
          refArrasto(n);
        }}
        style={{ paddingLeft: nivel * 12 }}
        className={`group flex items-center ${sobreDentro ? "outline outline-2 -outline-offset-2 outline-marca" : ""} ${isDragging ? "opacity-40" : ""} ${atual === pasta.id ? "bg-superficie font-bold" : ""}`}
      >
        <button
          type="button"
          aria-label={`${aberto ? "Recolher" : "Expandir"} ${pasta.nome}`}
          aria-expanded={sub.length || docsDaPasta.length ? aberto : undefined}
          disabled={!sub.length && !docsDaPasta.length}
          onClick={() => alternar(pasta.id)}
          className="flex size-11 md:size-9 shrink-0 items-center justify-center text-suave disabled:opacity-30"
        >
          <TbChevronRight size={14} aria-hidden="true" className={aberto ? "rotate-90" : ""} />
        </button>
        <Link
          href={`/org/documentos/pasta/${pasta.id}`}
          {...listeners}
          {...attributes}
          aria-roledescription="pasta (arraste para mover)"
          className="flex min-h-11 md:min-h-9 min-w-0 flex-1 items-center gap-2 text-sm"
        >
          <TbFolder size={16} aria-hidden="true" className="shrink-0" />
          <span className="truncate">{pasta.nome}</span>
          {pasta.edicao_admin && <TbEdit size={12} aria-label="Só admins editam" className="shrink-0 text-suave" />}
          {pasta.comite_slug && (
            <TbLock size={12} aria-label={`Restrita ao comitê ${comites.get(pasta.comite_slug) ?? pasta.comite_slug}`} className="shrink-0 text-suave" />
          )}
        </Link>
        <MenuSuspenso
          rotulo={`Ações da pasta ${pasta.nome}`}
          botao={<TbDots size={16} aria-hidden="true" />}
          className="flex size-11 md:size-9 shrink-0 items-center justify-center text-suave hover:bg-inverso hover:text-sobre-inverso"
        >
          {(fechar) => {
            const item = (rotulo: string, f: () => void, desligado = false) => (
              <button
                type="button"
                disabled={desligado}
                className={itemDeMenu}
                onClick={() => {
                  fechar();
                  f();
                }}
              >
                {rotulo}
              </button>
            );
            return (
              <>
                {item("Nova subpasta", () => abrirDialogo({ tipo: "nova", pai: pasta }))}
                {item("Renomear", () => abrirDialogo({ tipo: "renomear", pasta }))}
                {item("Mover para…", () => abrirDialogo({ tipo: "mover", pasta }))}
                {item("Subir", () => void reordenar(-1), posicao <= 0)}
                {item("Descer", () => void reordenar(1), posicao >= irmas.length - 1)}
                {item("Restringir a comitê…", () => abrirDialogo({ tipo: "comite", pasta }))}
                {souAdmin &&
                  item(pasta.edicao_admin ? "Liberar edição para todos" : "Só admins editam", async () => {
                    const r = await definirEdicaoAdminAction(pasta.id, !pasta.edicao_admin);
                    aoErro(r.erro ?? null);
                  })}
                {item("Excluir", async () => {
                  if (!(await confirmar(`Excluir a pasta “${pasta.nome}” com tudo que há dentro? Dá para restaurar pela Lixeira.`))) return;
                  const r = await excluirPastaAction(pasta.id);
                  aoErro(r.erro ?? null);
                  if (r.erro || !atual) return;
                  // Estava dentro da pasta excluída (ou de uma de suas subpastas): sai para a pasta de cima.
                  if (atual === pasta.id || descendente(pasta.id, atual, filhas)) {
                    router.replace(pasta.pai_id ? `/org/documentos/pasta/${pasta.pai_id}` : "/org/documentos");
                  }
                })}
              </>
            );
          }}
        </MenuSuspenso>
      </div>
      {aberto && (sub.length > 0 || docsDaPasta.length > 0) && (
        <ul>
          {sub.map((f) => (
            <Linha
              key={f.id}
              pasta={f}
              nivel={nivel + 1}
              filhas={filhas}
              docs={docs}
              expandidos={expandidos}
              alternar={alternar}
              atual={atual}
              atualDoc={atualDoc}
              comites={comites}
              abrirDialogo={abrirDialogo}
              irmas={sub}
              aoErro={aoErro}
              souAdmin={souAdmin}
            />
          ))}
          {docsDaPasta.map((d) => (
            <LinhaDoc key={d.id} doc={d} nivel={nivel + 1} atual={atualDoc} />
          ))}
        </ul>
      )}
    </li>
  );
}

/** Coluna da esquerda: pastas em árvore. Arrastar para cima de uma pasta move para dentro; entre duas, reordena. */
export function ArvoreDePastas({ pastas, comites, docs, souAdmin }: { pastas: Pasta[]; comites: Comite[]; docs: DocDaArvore[]; souAdmin: boolean }) {
  const pathname = usePathname();
  const atual = idDaRota(pathname);
  const atualDoc = idDoDocumento(pathname);
  const pastaAtual = atual ?? docs.find((d) => d.id === atualDoc)?.pasta_id ?? null;
  const [expandidos, setExpandidos] = useState<Set<string>>(() => new Set(caminhoDaPasta(pastas, pastaAtual).map((p) => p.id)));
  // Ao navegar (busca, link, recentes), abre o caminho até o item atual.
  const [rota, setRota] = useState(pathname);
  if (rota !== pathname) {
    setRota(pathname);
    setExpandidos((s) => new Set([...s, ...caminhoDaPasta(pastas, pastaAtual).map((p) => p.id)]));
  }
  const [dialogo, setDialogo] = useState<Dialogo | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aberta, setAberta] = useState(false);
  const [texto, setTexto] = useState("");
  const [destino, setDestino] = useState<string>("");
  const nomesDosComites = useMemo(() => new Map(comites.map((c) => [c.slug, c.nome])), [comites]);
  const filhas = useMemo(() => {
    const m = new Map<string | null, Pasta[]>();
    for (const p of [...pastas].sort(porPosicao)) m.set(p.pai_id, [...(m.get(p.pai_id) ?? []), p]);
    return m;
  }, [pastas]);
  const docsPorPasta = useMemo(() => {
    const m = new Map<string | null, DocDaArvore[]>();
    for (const d of docs) m.set(d.pasta_id, [...(m.get(d.pasta_id) ?? []), d]);
    return m;
  }, [docs]);
  const raiz = filhas.get(null) ?? [];

  const sensores = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
  );
  const { setNodeRef: refRaiz, isOver: sobreRaiz } = useDroppable({ id: "dentro:raiz" });
  const { setNodeRef: refFim, isOver: sobreFim } = useDroppable({ id: "fim:raiz" });

  const alternar = (id: string) =>
    setExpandidos((s) => {
      const n = new Set(s);
      if (!n.delete(id)) n.add(id);
      return n;
    });

  async function aoSoltar(e: DragEndEvent) {
    const id = String(e.active.id);
    const sobre = e.over ? String(e.over.id) : null;
    if (!sobre) return;
    const [modo, alvo] = sobre.split(":");
    let pai: string | null = null;
    let antes: string | null = null;
    if (modo === "dentro" && alvo !== "raiz") pai = alvo;
    if (modo === "antes") {
      pai = pastas.find((p) => p.id === alvo)?.pai_id ?? null;
      antes = alvo;
    }
    if (antes === id) return;
    if (!podeMoverPasta(pastas, id, pai)) return setErro(`Não dá para mover a pasta para dentro dela mesma nem passar de ${DOCUMENTOS.profundidadeMax - 1} níveis abaixo da pasta de topo.`);
    setErro(null);
    if (pai) setExpandidos((s) => new Set(s).add(pai));
    const r = await moverPastaAction(id, pai, antes);
    if (r.erro) setErro(r.erro);
  }

  const pastaDoDialogo = dialogo && "pasta" in dialogo ? dialogo.pasta : null;
  const opcoesDeDestino = pastaDoDialogo
    ? pastas.filter((p) => podeMoverPasta(pastas, pastaDoDialogo.id, p.id)).map((p) => ({ id: p.id, rotulo: caminhoDaPasta(pastas, p.id).map((x) => x.nome).join(" / ") }))
    : [];

  return (
    <aside aria-label="Pastas" className="print:hidden md:w-64 md:shrink-0">
      <button
        type="button"
        aria-expanded={aberta}
        onClick={() => setAberta((v) => !v)}
        className="rotulo mb-2 flex min-h-11 w-full items-center justify-between border-2 border-borda-forte px-3 font-bold md:hidden"
      >
        Pastas
        <TbChevronRight size={14} aria-hidden="true" className={aberta ? "rotate-90" : ""} />
      </button>
      <div className={`${aberta ? "block" : "hidden"} md:sticky md:top-20 md:block`}>
        <DndContext sensors={sensores} onDragEnd={(e) => void aoSoltar(e)}>
          <div ref={refRaiz} className={`flex items-center ${sobreRaiz ? "outline outline-2 -outline-offset-2 outline-marca" : ""} ${pathname === "/org/documentos" ? "bg-superficie font-bold" : ""}`}>
            <Link href="/org/documentos" className="flex min-h-11 md:min-h-9 flex-1 items-center gap-2 px-2 text-sm">
              <TbFolder size={16} aria-hidden="true" />
              Documentos
            </Link>
            <button
              type="button"
              aria-label="Nova pasta na raiz"
              title="Nova pasta"
              onClick={() => setDialogo({ tipo: "nova", pai: null })}
              className="flex size-11 md:size-9 shrink-0 items-center justify-center text-suave hover:bg-inverso hover:text-sobre-inverso"
            >
              <TbFolderPlus size={16} aria-hidden="true" />
            </button>
          </div>
          <ul className="mt-1">
            {raiz.map((p) => (
              <Linha
                key={p.id}
                pasta={p}
                nivel={0}
                filhas={filhas}
                docs={docsPorPasta}
                expandidos={expandidos}
                alternar={alternar}
                atual={atual}
                atualDoc={atualDoc}
                comites={nomesDosComites}
                abrirDialogo={(d) => {
                  setErro(null);
                  setTexto(d.tipo === "renomear" ? d.pasta.nome : "");
                  setDestino(d.tipo === "comite" ? (d.pasta.comite_slug ?? "") : d.tipo === "mover" ? (d.pasta.pai_id ?? "") : "");
                  setDialogo(d);
                }}
                irmas={raiz}
                aoErro={setErro}
                souAdmin={souAdmin}
              />
            ))}
          </ul>
          {(docsPorPasta.get(null) ?? []).length > 0 && (
            <ul>
              {docsPorPasta.get(null)!.map((d) => (
                <LinhaDoc key={d.id} doc={d} nivel={0} atual={atualDoc} />
              ))}
            </ul>
          )}
          <div ref={refFim} className={`h-4 ${sobreFim ? "bg-marca" : ""}`} aria-hidden="true" />
        </DndContext>
        {pastas.length === 0 && <p className="px-2 text-sm text-suave">Nenhuma pasta ainda.</p>}
        {erro && (
          <p role="alert" className="mt-2 px-2 text-xs font-bold text-marca-texto">
            {erro}
          </p>
        )}
        <div className="mt-3 border-t border-borda pt-2">
          <LixeiraDocumentos />
        </div>
      </div>

      {dialogo?.tipo === "nova" && (
        <DialogoDePedido
          titulo={dialogo.pai ? `Nova subpasta em “${dialogo.pai.nome}”` : "Nova pasta"}
          rotuloConfirmar="Criar"
          aoFechar={() => setDialogo(null)}
          aoConfirmar={async () => {
            const r = await criarPastaAction(texto, dialogo.pai?.id ?? null);
            if (r.erro) return r.erro;
            if (dialogo.pai) setExpandidos((s) => new Set(s).add(dialogo.pai!.id));
          }}
        >
          <label className="rotulo mb-1 block" htmlFor="nome-pasta">
            Nome
          </label>
          <input id="nome-pasta" autoFocus required maxLength={DOCUMENTOS.nomeDaPastaMax} value={texto} onChange={(e) => setTexto(e.target.value)} className={campoDeTexto} />
        </DialogoDePedido>
      )}
      {dialogo?.tipo === "renomear" && (
        <DialogoDePedido titulo="Renomear pasta" rotuloConfirmar="Salvar" aoFechar={() => setDialogo(null)} aoConfirmar={async () => (await renomearPastaAction(dialogo.pasta.id, texto)).erro}>
          <label className="rotulo mb-1 block" htmlFor="nome-pasta">
            Nome
          </label>
          <input id="nome-pasta" autoFocus required maxLength={DOCUMENTOS.nomeDaPastaMax} value={texto} onChange={(e) => setTexto(e.target.value)} className={campoDeTexto} />
        </DialogoDePedido>
      )}
      {dialogo?.tipo === "mover" && (
        <DialogoDePedido
          titulo={`Mover “${dialogo.pasta.nome}”`}
          rotuloConfirmar="Mover"
          aoFechar={() => setDialogo(null)}
          aoConfirmar={async () => (await moverPastaAction(dialogo.pasta.id, destino || null, null)).erro}
        >
          <label className="rotulo mb-1 block" htmlFor="destino-pasta">
            Para dentro de
          </label>
          <select id="destino-pasta" value={destino} onChange={(e) => setDestino(e.target.value)} className={campoDeTexto}>
            <option value="">Documentos (raiz)</option>
            {opcoesDeDestino.map((o) => (
              <option key={o.id} value={o.id}>
                {o.rotulo}
              </option>
            ))}
          </select>
        </DialogoDePedido>
      )}
      {dialogo?.tipo === "comite" && (
        <DialogoDePedido
          titulo={`Restringir “${dialogo.pasta.nome}”`}
          descricao="Só membros do comitê e admins veem a pasta e o que há dentro dela. Sem comitê, toda a organização vê e edita."
          rotuloConfirmar="Salvar"
          aoFechar={() => setDialogo(null)}
          aoConfirmar={async () => (await definirComiteAction(dialogo.pasta.id, destino || null)).erro}
        >
          <label className="rotulo mb-1 block" htmlFor="comite-pasta">
            Comitê
          </label>
          <select id="comite-pasta" value={destino} onChange={(e) => setDestino(e.target.value)} className={campoDeTexto}>
            <option value="">Toda a organização</option>
            {comites.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.nome}
              </option>
            ))}
          </select>
        </DialogoDePedido>
      )}
    </aside>
  );
}
