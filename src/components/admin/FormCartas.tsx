"use client";

import { useActionState, useState } from "react";
import { TbPencil, TbPlus } from "react-icons/tb";
import { criarCartaAction, criarPacoteAction, editarCartaAction, editarPacoteAction, type EstadoCartas } from "@/app/org/admin/cartas/acoes";
import { campo, rotulo } from "@/components/tarefas/estilos";
import { Botao } from "@/components/ui/Botao";
import { usePrevia } from "./PreviaDeCartas";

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
  const { digitar } = usePrevia();
  const mudarTexto = (t: string) => {
    setTexto(t);
    digitar(tipo, t);
  };
  const mudarTipo = (t: "pauta" | "resposta") => {
    digitar(tipo, "");
    setTipo(t);
    digitar(t, texto);
  };
  // Carta salva: o formulário recomeça vazio (o tipo fica, para adicionar várias seguidas).
  const [salvas, setSalvas] = useState(estado.n ?? 0);
  if ((estado.n ?? 0) !== salvas) {
    setSalvas(estado.n ?? 0);
    if (estado.ok) {
      setTexto("");
      digitar(tipo, "");
    }
  }
  return (
    <form key={estado.n ?? 0} action={acao} className="flex flex-col gap-3">
      <fieldset className="flex flex-wrap gap-2">
        <legend className={rotulo}>Tipo</legend>
        {(["resposta", "pauta"] as const).map((t) => (
          <label key={t} className={`flex min-h-11 cursor-pointer items-center gap-2 border-2 px-3 text-sm font-bold ${tipo === t ? "border-inverso bg-ouro-suave" : "border-borda"}`}>
            <input type="radio" name="tipo" value={t} checked={tipo === t} onChange={() => mudarTipo(t)} className="accent-marca" />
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
          rows={3}
          value={texto}
          onChange={(e) => mudarTexto(e.target.value)}
          placeholder={tipo === "pauta" ? "Ex.: A sessão foi suspensa por causa de ____." : "Ex.: Um carimbo muito orgulhoso de si."}
          className={`${campo} py-2`}
        />
        <p className="mt-1 text-xs text-suave">
          {tipo === "pauta" ? "Use ____ (quatro sublinhados) para cada lacuna. Até 3 lacunas. " : ""}Enter quebra a linha na carta.
        </p>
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
  );
}

export function TextoEditavelDaCarta({ id, texto, tipo }: { id: number; texto: string; tipo: "pauta" | "resposta" }) {
  const [editando, setEditando] = useState(false);
  const { pauta, resposta, escolher } = usePrevia();
  const naPrevia = (tipo === "pauta" ? pauta : resposta)?.id === id;
  const [estado, acao, pendente] = useActionState<EstadoCartas, FormData>(async (anterior, form) => {
    const r = await editarCartaAction(id, anterior, form);
    if (r.ok) setEditando(false);
    return r;
  }, {});
  if (!editando)
    return (
      <div className="flex min-w-0 flex-1 items-start gap-1">
        <button
          type="button"
          onClick={() => escolher(tipo, id, texto)}
          aria-pressed={naPrevia}
          title="Ver na prévia"
          className={`min-h-11 min-w-0 flex-1 whitespace-pre-line border-l-4 px-2 py-2.5 text-left text-sm transition-[transform,background-color,border-color] duration-150 hover:translate-x-1 hover:bg-ouro-suave/40 ${naPrevia ? "border-marca bg-ouro-suave/50 font-bold" : "border-transparent hover:border-ouro"}`}
        >
          {texto}
        </button>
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
      <textarea id={`carta-${id}`} name="texto" required maxLength={200} rows={3} defaultValue={texto} className={`${campo} py-2`} autoFocus />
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
