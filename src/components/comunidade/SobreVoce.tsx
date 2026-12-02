"use client";

import { useState, useTransition } from "react";
import { apagarRespostaAction, salvarRespostaAction } from "@/app/comunidade/acoes";
import type { PerguntaDoPerfil } from "@/lib/comunidade/leituras-bot";
import { campoDeTexto } from "@/components/documentos/DialogoDePedido";
import { Botao } from "@/components/ui/Botao";
import type { AvisoDoXp, Resultado } from "@/lib/comunidade/tipos";
import { AvisoDeXp, MensagemDeFalha } from "./Falhas";

type Falha = Extract<Resultado, { ok: false }>;

function Pergunta({ pergunta, aoSalvar }: { pergunta: PerguntaDoPerfil; aoSalvar: (slug: string, resposta: string | null) => void }) {
  const [editando, setEditando] = useState(false);
  const [texto, setTexto] = useState(pergunta.resposta ?? "");
  const [xp, setXp] = useState<AvisoDoXp | null>(null);
  const [falha, setFalha] = useState<Falha | null>(null);
  const [pendente, iniciar] = useTransition();

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (pendente) return;
    setFalha(null);
    iniciar(async () => {
      const r = await salvarRespostaAction(pergunta.slug, texto).catch((): Resultado<never> => ({ ok: false, erro: "Algo deu errado. Tente de novo." }));
      if (!r.ok) return setFalha(r);
      setXp(r.xp);
      setEditando(false);
      aoSalvar(pergunta.slug, texto.trim());
    });
  }
  function apagar() {
    if (pendente) return;
    setFalha(null);
    iniciar(async () => {
      const r = await apagarRespostaAction(pergunta.slug).catch((): Resultado<never> => ({ ok: false, erro: "Algo deu errado. Tente de novo." }));
      if (!r.ok) return setFalha(r);
      setTexto("");
      setXp(null);
      aoSalvar(pergunta.slug, null);
    });
  }

  return (
    <li className="flex flex-col gap-2 border-b border-borda p-4 last:border-b-0">
      <p className="text-sm font-bold">{pergunta.texto}</p>
      {editando ? (
        <form onSubmit={salvar} className="flex flex-col gap-2">
          <label className="sr-only" htmlFor={`resp-${pergunta.slug}`}>
            Sua resposta
          </label>
          <textarea id={`resp-${pergunta.slug}`} required maxLength={1000} rows={3} value={texto} onChange={(e) => setTexto(e.target.value)} className={`${campoDeTexto} py-2`} />
          <div className="flex gap-2">
            <Botao type="submit" disabled={pendente}>
              {pendente ? "Salvando…" : "Salvar"}
            </Botao>
            <Botao variante="secundario" onClick={() => setEditando(false)}>
              Cancelar
            </Botao>
          </div>
        </form>
      ) : pergunta.resposta ? (
        <>
          <p className="whitespace-pre-line break-words text-sm text-suave">{pergunta.resposta}</p>
          <div className="flex gap-4">
            <button type="button" onClick={() => setEditando(true)} className="rotulo min-h-11 font-bold underline underline-offset-4">
              Editar
            </button>
            <button type="button" onClick={apagar} disabled={pendente} className="rotulo min-h-11 font-bold text-marca-texto underline underline-offset-4 disabled:opacity-60">
              Apagar
            </button>
          </div>
        </>
      ) : (
        <div>
          <Botao variante="secundario" onClick={() => setEditando(true)}>
            Responder
          </Botao>
        </div>
      )}
      <AvisoDeXp xp={xp} />
      {falha && <MensagemDeFalha {...falha} next="/comunidade/perfil" />}
    </li>
  );
}

/** "Sobre você": perguntas opcionais respondidas na própria página (o bot guarda as respostas). */
export function SobreVoce({ perguntas: inicial }: { perguntas: PerguntaDoPerfil[] }) {
  const [perguntas, setPerguntas] = useState(inicial);
  const atualizar = (slug: string, resposta: string | null) => setPerguntas((l) => l.map((p) => (p.slug === slug ? { ...p, resposta } : p)));
  const respondidas = perguntas.filter((p) => p.resposta).length;
  return (
    <div className="flex flex-col gap-2">
      <p className="rotulo text-suave">
        {respondidas}/{perguntas.length} respondidas
      </p>
      <ul className="border-2 border-borda bg-superficie">
        {perguntas.map((p) => (
          <Pergunta key={p.slug} pergunta={p} aoSalvar={atualizar} />
        ))}
      </ul>
    </div>
  );
}
