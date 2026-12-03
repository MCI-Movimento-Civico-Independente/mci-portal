"use client";

import { createContext, useContext, useState } from "react";
import type { Pessoa } from "@/lib/tarefas";

/** "Vitor Moraes" → "VM"; "Vitor" → "V". Primeira letra do primeiro e do último nome. */
export function iniciais(nome: string | null | undefined): string {
  const partes = (nome ?? "").trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "?";
  const primeira = partes[0][0];
  const ultima = partes.length > 1 ? partes[partes.length - 1][0] : "";
  return `${primeira}${ultima}`.toUpperCase();
}

// Cores da marca, com texto de contraste. A pessoa sempre recebe a mesma cor (pelo id).
const TONS = [
  "bg-marca text-sobre-marca",
  "bg-ouro text-sobre-ouro",
  "bg-verde text-sobre-verde",
  "bg-roxo text-sobre-roxo",
  "bg-inverso text-sobre-inverso",
];

function tomDe(chave: string) {
  let h = 0;
  for (const c of chave) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return TONS[h % TONS.length];
}

/** Fotos de perfil (id da conta → endereço), dadas pelo layout: o Avatar acha a foto sozinho pelo id. */
const Fotos = createContext<Record<string, string>>({});
export const FotosDeAvatar = Fotos.Provider;

const TAMANHOS = { sm: "size-6 text-[9px]", md: "size-7 text-[10px]", lg: "size-10 text-sm", xl: "size-16 text-xl", xxl: "size-20 text-2xl" };

/** Foto do Telegram quando há; senão, círculo com as iniciais. */
export function Avatar({ pessoa, tamanho = "md" }: { pessoa: Pessoa; tamanho?: "sm" | "md" | "lg" | "xl" | "xxl" }) {
  const url = useContext(Fotos)[pessoa.id] ?? null;
  // Se a imagem não carregar, volta às iniciais (guarda a url que falhou, para valer só para ela).
  const [falhou, setFalhou] = useState<string | null>(null);
  const foto = url && falhou !== url ? url : null;
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-superficie font-mono font-bold leading-none ${
        TAMANHOS[tamanho]
      } ${tomDe(pessoa.id)}`}
    >
      {foto ? (
        // eslint-disable-next-line @next/next/no-img-element -- bucket público já otimizado pelo bot
        <img src={foto} alt="" loading="lazy" decoding="async" onError={() => setFalhou(foto)} className="size-full object-cover" />
      ) : (
        iniciais(pessoa.nome)
      )}
    </span>
  );
}
