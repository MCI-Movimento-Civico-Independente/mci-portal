"use client";

import Link from "next/link";
import { useEffect, useSyncExternalStore } from "react";
import { TbArrowUpRight } from "react-icons/tb";
import { Avatar } from "@/components/ui/Avatar";
import { CartaoFlutuante } from "../CartaoFlutuante";
import { buscarPessoas, lerPessoas, ouvirPessoas } from "./dados";

const atualizar = () => void buscarPessoas("").catch(() => {});

/** Menção de pessoa: o nome atual em laranja de texto; ao passar o mouse, o cartão dela. */
export function PessoaChip({ contaId, selecionado = false }: { contaId: string; selecionado?: boolean }) {
  const pessoas = useSyncExternalStore(ouvirPessoas, lerPessoas, () => null);
  useEffect(atualizar, []);
  const p = pessoas?.get(contaId);
  const classe = `font-semibold ${selecionado ? "outline-2 outline-marca-texto" : ""}`;
  if (!p) return <span className={`${classe} text-suave`}>@{pessoas ? "pessoa" : "…"}</span>;
  return (
    <CartaoFlutuante etiqueta={`@${p.nome}`} aoAbrir={atualizar} className={`${classe} text-marca-texto hover:underline`}>
      <span className="flex items-center gap-3">
        <Avatar pessoa={p} />
        <span className="min-w-0">
          <span className="block truncate text-base font-extrabold">{p.nome}</span>
          <span className="rotulo block text-[10px] text-suave">{p.papel}</span>
        </span>
      </span>
      <span className="mt-3 grid grid-cols-[6.5rem_1fr] gap-x-2 gap-y-1 text-[13px]">
        <span className="text-suave">Nível</span>
        <span>{p.nivel ? `${p.nivel.numero}${p.nivel.nome ? ` · ${p.nivel.nome}` : ""}` : "Sem nível"}</span>
        <span className="text-suave">Comitês</span>
        <span>{p.comites.join(", ") || "Nenhum"}</span>
        <span className="text-suave">Em aberto</span>
        <span>{p.tarefasAbertas === 1 ? "1 tarefa" : `${p.tarefasAbertas} tarefas`}</span>
      </span>
      <Link
        href={`/org/tarefas?quem=todas&pessoa=${p.id}`}
        className="sem-estilo mt-3 flex min-h-11 items-center justify-center gap-2 bg-inverso text-sm font-bold text-sobre-inverso"
      >
        Ver tarefas desta pessoa
        <TbArrowUpRight size={15} aria-hidden="true" />
      </Link>
    </CartaoFlutuante>
  );
}
