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
    <li className="flex flex-col gap-2 border-b border-borda py-4 last:border-b-0">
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

/** Próxima pergunta ainda sem resposta, num campo só. */
function ProximaPergunta({ pergunta, xp: valor, aoSalvar }: { pergunta: PerguntaDoPerfil; xp: number; aoSalvar: (slug: string, resposta: string | null) => void }) {
  const [texto, setTexto] = useState("");
  const [falha, setFalha] = useState<Falha | null>(null);
  const [pendente, iniciar] = useTransition();

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (pendente) return;
    setFalha(null);
    iniciar(async () => {
      const r = await salvarRespostaAction(pergunta.slug, texto).catch((): Resultado<never> => ({ ok: false, erro: "Algo deu errado. Tente de novo." }));
      if (!r.ok) return setFalha(r);
      aoSalvar(pergunta.slug, texto.trim());
    });
  }

  return (
    <form onSubmit={salvar} className="flex flex-col gap-3">
      <label htmlFor={`prox-${pergunta.slug}`} className="text-sm font-bold">
        {pergunta.texto}
      </label>
      <input id={`prox-${pergunta.slug}`} required maxLength={1000} value={texto} onChange={(e) => setTexto(e.target.value)} className={campoDeTexto} />
      <button type="submit" disabled={pendente} className="min-h-11 bg-inverso px-4 font-impacto text-lg uppercase tracking-wide text-sobre-inverso hover:bg-marca hover:text-sobre-marca disabled:opacity-60">
        {pendente ? "Salvando…" : `Salvar${valor > 0 ? ` · +${valor} XP` : ""}`}
      </button>
      {falha && <MensagemDeFalha {...falha} next="/comunidade/perfil" />}
    </form>
  );
}

/** "Sobre você": uma pergunta por vez; as já respondidas ficam numa lista para editar ou apagar. */
export function SobreVoce({ perguntas: inicial, xp = 0 }: { perguntas: PerguntaDoPerfil[]; xp?: number }) {
  const [perguntas, setPerguntas] = useState(inicial);
  const atualizar = (slug: string, resposta: string | null) => setPerguntas((l) => l.map((p) => (p.slug === slug ? { ...p, resposta } : p)));
  const respondidas = perguntas.filter((p) => p.resposta);
  const proxima = perguntas.find((p) => !p.resposta);
  return (
    <section className="flex flex-col gap-3 border-2 border-borda bg-cartao p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-impacto text-3xl uppercase leading-none">Sobre você</h2>
        <span className="rotulo text-[11px] text-suave">
          {respondidas.length} de {perguntas.length}
        </span>
      </div>
      <p className="text-sm text-suave">
        Ajuda a montar comitês e eventos perto de você.{xp > 0 && ` Cada resposta vale +${xp} XP.`}
      </p>
      {proxima ? <ProximaPergunta key={proxima.slug} pergunta={proxima} xp={xp} aoSalvar={atualizar} /> : <p className="text-sm font-bold">Você respondeu tudo. Obrigado!</p>}
      {respondidas.length > 0 && (
        <details className="border-t border-borda pt-2">
          <summary className="rotulo flex min-h-11 items-center text-[11px] font-bold text-marca-texto underline underline-offset-4">Ver e editar respostas</summary>
          <ul>
            {respondidas.map((p) => (
              <Pergunta key={p.slug} pergunta={p} aoSalvar={atualizar} />
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
