"use client";

import { useActionState, useState } from "react";
import { TbPencil, TbPlus } from "react-icons/tb";
import { criarCartaAction, criarPacoteAction, editarCartaAction, editarPacoteAction, type EstadoCartas } from "@/app/org/admin/cartas/acoes";
import { campo, rotulo } from "@/components/tarefas/estilos";
import { Botao } from "@/components/ui/Botao";
import { CartaPauta, CartaResposta } from "@/components/jogos/plenario/Cartas";

// Formulários da administração de cartas dos jogos.

function Erro({ estado }: { estado: EstadoCartas }) {
  if (!estado.erro) return null;
  return (
    <p role="alert" className="text-sm font-bold text-marca-texto">
      {estado.erro}
    </p>
  );
}

export function FormNovoPacote() {
  const [estado, acao, pendente] = useActionState<EstadoCartas, FormData>(criarPacoteAction, {});
  return (
    <form action={acao} className="flex flex-col gap-3">
      <div>
        <label htmlFor="pacote-nome" className={rotulo}>
          Nome do pacote
        </label>
        <input id="pacote-nome" name="nome" required maxLength={60} placeholder="Ex.: Eleições 2026" className={campo} />
      </div>
      <div>
        <label htmlFor="pacote-descricao" className={rotulo}>
          Descrição (opcional)
        </label>
        <input id="pacote-descricao" name="descricao" maxLength={300} placeholder="Do que falam as cartas" className={campo} />
      </div>
      <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
        <input type="checkbox" name="maisDe18" className="size-4 accent-marca" />
        Só para maiores de 18 (começa desmarcado na criação da sala)
      </label>
      <Botao type="submit" disabled={pendente} className="self-start">
        <TbPlus size={16} aria-hidden="true" /> {pendente ? "Criando…" : "Criar pacote"}
      </Botao>
      <Erro estado={estado} />
    </form>
  );
}

export function FormEditarPacote({ slug, nome, descricao }: { slug: string; nome: string; descricao: string | null }) {
  const [estado, acao, pendente] = useActionState<EstadoCartas, FormData>(editarPacoteAction.bind(null, slug), {});
  const maisDe18 = nome.includes("+18");
  return (
    <form action={acao} className="flex flex-col gap-3">
      <div>
        <label htmlFor="editar-nome" className={rotulo}>
          Nome
        </label>
        <input id="editar-nome" name="nome" required maxLength={60} defaultValue={nome.replace(/\s*\(\+18\)\s*/, "")} className={`${campo} font-bold`} />
      </div>
      <div>
        <label htmlFor="editar-descricao" className={rotulo}>
          Descrição
        </label>
        <input id="editar-descricao" name="descricao" maxLength={300} defaultValue={descricao ?? ""} className={campo} />
      </div>
      <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
        <input type="checkbox" name="maisDe18" defaultChecked={maisDe18} className="size-4 accent-marca" />
        Só para maiores de 18
      </label>
      <div className="flex items-center gap-3">
        <Botao type="submit" variante="secundario" disabled={pendente}>
          {pendente ? "Salvando…" : "Salvar pacote"}
        </Botao>
        {estado.ok && !pendente && (
          <span role="status" className="rotulo font-bold text-suave">
            Salvo
          </span>
        )}
      </div>
      <Erro estado={estado} />
    </form>
  );
}

export function FormNovaCarta({ pacote }: { pacote: string }) {
  const [estado, acao, pendente] = useActionState<EstadoCartas, FormData>(criarCartaAction.bind(null, pacote), {});
  const [tipo, setTipo] = useState<"pauta" | "resposta">("resposta");
  const [texto, setTexto] = useState("");
  // Carta salva: o formulário recomeça vazio (o tipo fica, para adicionar várias seguidas).
  const [salvas, setSalvas] = useState(estado.n ?? 0);
  if ((estado.n ?? 0) !== salvas) {
    setSalvas(estado.n ?? 0);
    if (estado.ok) setTexto("");
  }
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_auto]">
    <form key={estado.n ?? 0} action={acao} className="flex flex-col gap-3">
      <fieldset className="flex flex-wrap gap-2">
        <legend className={rotulo}>Tipo</legend>
        {(["resposta", "pauta"] as const).map((t) => (
          <label key={t} className={`flex min-h-11 cursor-pointer items-center gap-2 border-2 px-3 text-sm font-bold ${tipo === t ? "border-inverso bg-ouro-suave" : "border-borda"}`}>
            <input type="radio" name="tipo" value={t} checked={tipo === t} onChange={() => setTipo(t)} className="accent-marca" />
            {t === "pauta" ? "Pauta (carta preta, com lacuna)" : "Resposta (carta branca)"}
          </label>
        ))}
      </fieldset>
      <div>
        <label htmlFor="carta-texto" className={rotulo}>
          Texto
        </label>
        <textarea
          id="carta-texto"
          name="texto"
          required
          maxLength={200}
          rows={2}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder={tipo === "pauta" ? "Ex.: A sessão foi suspensa por causa de ____." : "Ex.: Um carimbo muito orgulhoso de si."}
          className={`${campo} py-2`}
        />
        {tipo === "pauta" && <p className="mt-1 text-xs text-suave">Use ____ (quatro sublinhados) para cada lacuna. Até 3 lacunas.</p>}
      </div>
      <Botao type="submit" disabled={pendente} className="self-start">
        <TbPlus size={16} aria-hidden="true" /> {pendente ? "Salvando…" : "Adicionar carta"}
      </Botao>
      <Erro estado={estado} />
      {estado.ok && !pendente && (
        <p role="status" className="rotulo font-bold text-suave">
          Carta adicionada
        </p>
      )}
    </form>
    <PreviaDaCarta tipo={tipo} texto={texto} />
    </div>
  );
}

const EXEMPLO_PAUTA = "A sessão foi suspensa por causa de ____.";
const EXEMPLO_RESPOSTA = "Uma pochete com o brasão da República.";

/** Como a carta fica na partida: a preta, a branca e as duas juntas na mesa (a carta nova no lugar da de exemplo). */
function PreviaDaCarta({ tipo, texto }: { tipo: "pauta" | "resposta"; texto: string }) {
  const digitado = texto.replace(/\s+/g, " ").trim();
  const pauta = tipo === "pauta" ? digitado || EXEMPLO_PAUTA : EXEMPLO_PAUTA;
  const resposta = tipo === "resposta" ? digitado || EXEMPLO_RESPOSTA : EXEMPLO_RESPOSTA;
  const lacunas = Math.max(1, pauta.split("____").length - 1);
  const legenda = "rotulo text-[10px] text-suave";
  return (
    <aside aria-label="Prévia da carta" className="flex flex-col gap-3">
      <p className={legenda}>Prévia · como fica na partida</p>
      <div className="flex flex-wrap items-start gap-3">
        <figure className={`flex flex-col gap-1 ${tipo === "pauta" ? "" : "opacity-60"}`}>
          <CartaPauta texto={pauta} />
          <figcaption className={legenda}>{tipo === "pauta" ? "Sua pauta" : "Pauta de exemplo"}</figcaption>
        </figure>
        <figure className={`flex flex-col gap-1 ${tipo === "resposta" ? "" : "opacity-60"}`}>
          <CartaResposta texto={resposta} tamanho="mesa" />
          <figcaption className={legenda}>{tipo === "resposta" ? "Sua resposta" : "Resposta de exemplo"}</figcaption>
        </figure>
      </div>
      <figure className="flex flex-col gap-1">
        <CartaPauta texto={pauta} respostas={Array.from({ length: lacunas }, () => resposta)} />
        <figcaption className={legenda}>Na mesa, com a resposta na lacuna</figcaption>
      </figure>
    </aside>
  );
}

export function TextoEditavelDaCarta({ id, texto }: { id: number; texto: string }) {
  const [editando, setEditando] = useState(false);
  const [estado, acao, pendente] = useActionState<EstadoCartas, FormData>(async (anterior, form) => {
    const r = await editarCartaAction(id, anterior, form);
    if (r.ok) setEditando(false);
    return r;
  }, {});
  if (!editando)
    return (
      <div className="flex min-w-0 flex-1 items-start gap-1">
        <span className="min-w-0 flex-1 pt-2.5 text-sm">{texto}</span>
        <button type="button" onClick={() => setEditando(true)} aria-label="Editar texto" className="flex size-11 shrink-0 items-center justify-center text-suave hover:text-texto">
          <TbPencil size={16} aria-hidden="true" />
        </button>
      </div>
    );
  return (
    <form action={acao} className="flex min-w-0 flex-1 flex-col gap-2">
      <label htmlFor={`carta-${id}`} className="sr-only">
        Texto da carta
      </label>
      <textarea id={`carta-${id}`} name="texto" required maxLength={200} rows={2} defaultValue={texto} className={`${campo} py-2`} autoFocus />
      <div className="flex gap-2">
        <Botao type="submit" variante="secundario" disabled={pendente}>
          {pendente ? "…" : "Salvar"}
        </Botao>
        <Botao type="button" variante="secundario" onClick={() => setEditando(false)}>
          Cancelar
        </Botao>
      </div>
      <Erro estado={estado} />
    </form>
  );
}
