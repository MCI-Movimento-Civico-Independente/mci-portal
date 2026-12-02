"use client";

import { useState } from "react";
import { enviarFormularioAction } from "@/app/comunidade/acoes";
import { campoDeTexto, DialogoDePedido } from "@/components/documentos/DialogoDePedido";
import { Botao } from "@/components/ui/Botao";
import type { ComiteDaComunidade } from "@/lib/comunidade/dados";
import { FORMULARIOS, type Resultado } from "@/lib/comunidade/tipos";
import { MensagemDeFalha } from "./Falhas";

type Falha = Extract<Resultado, { ok: false }>;
const MAX_NOMES = 8;

/** Comitê: descrição, quem participa e "Pedir para entrar" (o bot recebe o pedido). */
export function CartaoComite({ comite }: { comite: ComiteDaComunidade }) {
  const def = FORMULARIOS.comite;
  const [aberto, setAberto] = useState(false);
  const [pedido, setPedido] = useState(comite.pedidoPendente);
  const [falha, setFalha] = useState<Falha | null>(null);
  const [valores, setValores] = useState<Record<string, string>>({});

  const mudar = (nome: string) => (e: { target: { value: string } }) => setValores((v) => ({ ...v, [nome]: e.target.value }));

  async function enviar(): Promise<string | void> {
    const r = await enviarFormularioAction("comite", valores, { comite: comite.slug });
    if (r.ok) {
      setPedido(true);
      setValores({});
      return;
    }
    if (r.motivo === "sem_telegram" || r.motivo === "fora_do_grupo") {
      setFalha(r);
      return;
    }
    return r.erro;
  }

  return (
    <article className="flex flex-col gap-3 border-2 border-borda bg-superficie p-4 md:p-5">
      <div className="flex items-start justify-between gap-3">
        <h3 className="font-impacto text-2xl uppercase leading-tight">{comite.nome}</h3>
        <span className="rotulo shrink-0 text-suave">{comite.total === 1 ? "1 membro" : `${comite.total} membros`}</span>
      </div>
      {comite.descricao && <p className="text-sm text-suave">{comite.descricao}</p>}
      {comite.membros.length > 0 && (
        <ul aria-label={`Membros de ${comite.nome}`} className="flex flex-wrap gap-1.5">
          {comite.membros.slice(0, MAX_NOMES).map((m, i) => (
            <li key={i} className={`rotulo border px-2 py-1 ${m.papel === "coordenador" ? "border-inverso bg-inverso font-bold text-sobre-inverso" : "border-borda-forte"}`}>
              {m.nome}
              {m.papel === "coordenador" && " · coord."}
            </li>
          ))}
          {comite.membros.length > MAX_NOMES && <li className="rotulo px-1 py-1 text-suave">+{comite.membros.length - MAX_NOMES}</li>}
        </ul>
      )}
      <div>
        {comite.souMembro ? (
          <p className="rotulo font-bold text-verde-texto">Você participa deste comitê ✓</p>
        ) : pedido ? (
          <p className="rotulo font-bold text-ouro-texto">Pedido em análise</p>
        ) : (
          <Botao variante="secundario" onClick={() => setAberto(true)}>
            Pedir para entrar
          </Botao>
        )}
      </div>
      {falha && <MensagemDeFalha {...falha} next="/comunidade/comites" />}
      {aberto && (
        <DialogoDePedido
          titulo={`Entrar em ${comite.nome}`}
          descricao={def.descricao}
          rotuloConfirmar={def.botao}
          aoConfirmar={enviar}
          aoFechar={() => setAberto(false)}
        >
          <div className="flex flex-col gap-3">
            {def.campos.map((c) => (
              <label key={c.nome} className="flex flex-col gap-1 text-sm font-bold">
                {c.rotulo}
                {c.tipo === "textarea" || c.tipo === "links" ? (
                  <textarea
                    required={c.obrigatorio}
                    maxLength={c.max}
                    rows={3}
                    placeholder={c.placeholder}
                    value={valores[c.nome] ?? ""}
                    onChange={mudar(c.nome)}
                    className={`${campoDeTexto} py-2 font-normal`}
                  />
                ) : (
                  <input required={c.obrigatorio} maxLength={c.max} placeholder={c.placeholder} value={valores[c.nome] ?? ""} onChange={mudar(c.nome)} className={`${campoDeTexto} font-normal`} />
                )}
                {c.dica && <span className="text-xs font-normal text-suave">{c.dica}</span>}
              </label>
            ))}
          </div>
        </DialogoDePedido>
      )}
    </article>
  );
}
