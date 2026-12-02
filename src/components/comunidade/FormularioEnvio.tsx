"use client";

import { useState, useTransition } from "react";
import { enviarFormularioAction } from "@/app/comunidade/acoes";
import { campoDeTexto } from "@/components/documentos/DialogoDePedido";
import { Botao } from "@/components/ui/Botao";
import { FORMULARIOS, type AvisoDoXp, type ChaveDoFormulario, type Resultado } from "@/lib/comunidade/tipos";
import { AvisoDeXp, MensagemDeFalha } from "./Falhas";

type Falha = Extract<Resultado, { ok: false }>;

/** Um dos formulários do Mini App (mesmos campos e limites). Envia pelo bot, no servidor. */
export function FormularioEnvio({ chave, xp, inicial = {}, agendaId }: { chave: Exclude<ChaveDoFormulario, "comite">; xp: number; inicial?: Record<string, string>; agendaId?: number }) {
  const def = FORMULARIOS[chave];
  const [valores, setValores] = useState<Record<string, string>>(inicial);
  const [feito, setFeito] = useState<AvisoDoXp | "sem" | null>(null);
  const [falha, setFalha] = useState<Falha | null>(null);
  const [pendente, iniciar] = useTransition();

  const mudar = (nome: string) => (e: { target: { value: string } }) => setValores((v) => ({ ...v, [nome]: e.target.value }));

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (pendente) return;
    setFalha(null);
    iniciar(async () => {
      const r = await enviarFormularioAction(chave, valores, { agendaId }).catch((): Resultado<never> => ({ ok: false, erro: "Algo deu errado. Tente de novo." }));
      if (!r.ok) return setFalha(r);
      setValores({});
      setFeito(r.xp ?? "sem");
    });
  }

  if (feito !== null) {
    return (
      <div role="status" className="flex flex-col items-start gap-3 border-2 border-verde bg-verde-suave p-5">
        <p className="font-impacto text-2xl uppercase text-verde-texto">Enviado!</p>
        <p className="text-sm">{def.sucesso}</p>
        {feito !== "sem" && <AvisoDeXp xp={feito} />}
        <Botao variante="secundario" onClick={() => setFeito(null)}>
          Enviar outro
        </Botao>
      </div>
    );
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-4 border-2 border-borda bg-superficie p-4 md:p-6">
      <div>
        <h2 className="font-impacto text-3xl uppercase leading-none">{def.titulo}</h2>
        <p className="mt-2 text-sm text-suave">{def.descricao}</p>
        {xp > 0 && (
          <p className="rotulo mt-2 font-bold text-verde-texto">
            +{xp} XP {def.xpQuando}
          </p>
        )}
      </div>
      {def.campos.map((c) => (
        <label key={c.nome} className="flex flex-col gap-1 text-sm font-bold">
          <span>
            {c.rotulo}
            {c.obrigatorio && <span aria-hidden="true" className="text-marca-texto"> *</span>}
          </span>
          {c.tipo === "textarea" || c.tipo === "links" ? (
            <textarea required={c.obrigatorio} maxLength={c.max} rows={4} placeholder={c.placeholder} value={valores[c.nome] ?? ""} onChange={mudar(c.nome)} className={`${campoDeTexto} py-2 font-normal`} />
          ) : c.tipo === "select" ? (
            <select value={valores[c.nome] ?? ""} onChange={mudar(c.nome)} className={`${campoDeTexto} font-normal`}>
              <option value="">Escolha…</option>
              {c.opcoes?.map((o) => (
                <option key={o.valor} value={o.valor}>
                  {o.rotulo}
                </option>
              ))}
            </select>
          ) : (
            <input
              type={c.tipo === "data" ? "date" : c.tipo === "link" ? "url" : "text"}
              required={c.obrigatorio}
              maxLength={c.max}
              placeholder={c.placeholder}
              value={valores[c.nome] ?? ""}
              onChange={mudar(c.nome)}
              className={`${campoDeTexto} font-normal`}
            />
          )}
          {c.dica && <span className="text-xs font-normal text-suave">{c.dica}</span>}
        </label>
      ))}
      <p className="text-xs text-suave">{def.depois}</p>
      {falha && <MensagemDeFalha {...falha} next="/comunidade/enviar" />}
      <Botao type="submit" variante="destaque" disabled={pendente} className="self-start">
        {pendente ? "Enviando…" : def.botao}
      </Botao>
    </form>
  );
}
