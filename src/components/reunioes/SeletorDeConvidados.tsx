"use client";

import Link from "next/link";
import { useState } from "react";
import { TbCheck, TbMinus, TbUsers } from "react-icons/tb";
import { campo } from "@/components/tarefas/estilos";
import { Avatar } from "@/components/ui/Avatar";
import type { ComiteBasico } from "@/lib/organizacao";
import { ORIGEM_AVULSA, type Convidavel } from "@/lib/reunioes/tipos";

/** conta → origem do convite ('avulso' ou o slug do comitê). */
export type Selecao = Record<string, string>;

const semMaiusculasNemAcentos = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export function SeloDeOrganizador() {
  return <span className="rotulo bg-ouro px-1.5 py-0.5 text-[10px] font-bold text-sobre-ouro">Organiza</span>;
}

/** O que muda para quem não entra no portal ou não tem Telegram. */
export function Alcance({ acesso, telegram }: { acesso: boolean; telegram: boolean }) {
  if (acesso && telegram) return null;
  return (
    <span className={`rotulo border px-1.5 py-0.5 text-[10px] ${telegram || acesso ? "border-borda-forte text-suave" : "border-marca-texto font-bold text-marca-texto"}`}>
      {!acesso && !telegram ? "Não recebe o convite" : !acesso ? "Só pelo Telegram" : "Sem Telegram"}
    </span>
  );
}

/** Escolha dos convidados: um comitê inteiro (ou vários) num toque e pessoas uma a uma. */
export function SeletorDeConvidados({
  pessoas,
  comites,
  selecao,
  aoMudar,
  organizador,
}: {
  /** Quem criou a reunião: está sempre na lista. */
  organizador: string | null;
  pessoas: Convidavel[];
  comites: ComiteBasico[];
  selecao: Selecao;
  aoMudar: (s: Selecao) => void;
}) {
  const [busca, setBusca] = useState("");
  const nomeDoComite = new Map(comites.map((c) => [c.slug, c.nome]));
  const escolhidas = pessoas.filter((p) => p.id in selecao);
  // Quem organiza não recebe convite.
  const aConvidar = escolhidas.filter((p) => p.id !== organizador);
  const semPortal = aConvidar.filter((p) => !p.acesso && p.telegram).length;
  const semAviso = aConvidar.filter((p) => !p.acesso && !p.telegram).length;
  const termo = semMaiusculasNemAcentos(busca.trim());
  const visiveis = pessoas.filter((p) => !termo || semMaiusculasNemAcentos(p.nome).includes(termo));

  /** Marca o comitê inteiro; se já estiver todo marcado, desmarca. */
  function alternarComite(slug: string, membros: Convidavel[]) {
    const novo = { ...selecao };
    const todos = membros.every((m) => m.id in novo);
    for (const m of membros) {
      if (todos) {
        if (m.id !== organizador) delete novo[m.id];
      }
      else novo[m.id] ??= slug;
    }
    aoMudar(novo);
  }
  function alternarPessoa(id: string) {
    const novo = { ...selecao };
    if (id in novo) delete novo[id];
    else novo[id] = ORIGEM_AVULSA;
    aoMudar(novo);
  }

  return (
    <fieldset className="flex min-w-0 flex-col gap-3">
      <legend className="rotulo mb-1.5 text-suave">Convidados</legend>

      <div role="group" aria-label="Convidar comitês" className="flex flex-wrap gap-2">
        {comites.map((c) => {
          const membros = pessoas.filter((p) => p.comites.includes(c.slug));
          const marcados = membros.filter((m) => m.id in selecao).length;
          const todos = membros.length > 0 && marcados === membros.length;
          return (
            <button
              key={c.slug}
              type="button"
              disabled={!membros.length}
              aria-pressed={todos ? true : marcados ? "mixed" : false}
              onClick={() => alternarComite(c.slug, membros)}
              className={`flex min-h-11 items-center gap-2 border-2 px-3 text-left text-[13px] font-bold disabled:opacity-50 ${
                todos ? "border-inverso bg-inverso text-sobre-inverso" : "border-borda-forte hover:border-inverso"
              }`}
            >
              {todos ? <TbCheck size={16} aria-hidden="true" /> : marcados ? <TbMinus size={16} aria-hidden="true" /> : <TbUsers size={16} aria-hidden="true" />}
              <span>
                {c.nome}
                <span className="rotulo ml-2 font-normal opacity-80">{membros.length ? `${marcados}/${membros.length}` : "sem membros"}</span>
              </span>
            </button>
          );
        })}
      </div>
      {comites.some((c) => !pessoas.some((p) => p.comites.includes(c.slug))) && (
        <p className="text-xs text-suave">
          Comitê sem membros não pode ser convidado.{" "}
          <Link href="/org/membros" className="font-bold text-marca-texto underline">
            Cadastrar membros
          </Link>
        </p>
      )}

      <input type="search" aria-label="Buscar pessoa" placeholder="Buscar pessoa pelo nome" value={busca} onChange={(e) => setBusca(e.target.value)} className={campo} />
      <ul className="max-h-72 overflow-y-auto border-2 border-borda">
        {visiveis.map((p) => (
          <li key={p.id} className="border-b border-borda last:border-b-0">
            <label className="flex min-h-12 cursor-pointer items-center gap-3 px-3 py-1.5 hover:bg-sutil">
              <input
                type="checkbox"
                checked={p.id in selecao}
                disabled={p.id === organizador}
                onChange={() => alternarPessoa(p.id)}
                className="size-5 shrink-0 accent-marca"
              />
              <Avatar pessoa={p} tamanho="sm" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold">{p.nome}</span>
                {p.comites.length > 0 && <span className="block truncate text-xs text-suave">{p.comites.map((s) => nomeDoComite.get(s) ?? s).join(", ")}</span>}
                {p.id === organizador ? <SeloDeOrganizador /> : <Alcance acesso={p.acesso} telegram={p.telegram} />}
              </span>
            </label>
          </li>
        ))}
        {visiveis.length === 0 && <li className="px-3 py-3 text-sm text-suave">Ninguém com esse nome entre a organização e os comitês.</li>}
      </ul>

      <p aria-live="polite" className="text-sm">
        <strong>{escolhidas.length === 1 ? "1 convidado" : `${escolhidas.length} convidados`}</strong>
        {semPortal > 0 && <span className="text-suave"> · {semPortal} só pelo Telegram</span>}
        {semAviso > 0 && <span className="font-bold text-marca-texto"> · {semAviso} sem como receber (sem portal e sem Telegram)</span>}
      </p>
    </fieldset>
  );
}
