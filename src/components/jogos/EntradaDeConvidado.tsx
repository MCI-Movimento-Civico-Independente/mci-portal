"use client";

import { useState } from "react";
import { TbBrandTelegram, TbUser } from "react-icons/tb";
import { Botao } from "@/components/ui/Botao";
import { createClient } from "@/lib/supabase/client";

// Tela de entrada da sala para quem não está logado: entra com o Telegram (como membro)
// ou como convidado, só com um nome. O convidado ganha um login anônimo do Supabase.

const MAX_NOME = 24;

export function EntradaDeConvidado({ codigo }: { codigo: string }) {
  const [nome, setNome] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const limpo = nome.replace(/\s+/g, " ").trim();

  async function entrar(ev: React.FormEvent) {
    ev.preventDefault();
    if (limpo.length < 2) {
      setErro("Escreva um nome com pelo menos 2 letras.");
      return;
    }
    setEnviando(true);
    setErro(null);
    const supabase = createClient();
    const { error } = await supabase.auth.signInAnonymously({ options: { data: { nome: limpo.slice(0, MAX_NOME) } } });
    if (error) {
      setEnviando(false);
      setErro(/anonymous/i.test(error.message) ? "A entrada como convidado ainda não está ligada. Entre com o Telegram." : "Não deu para entrar agora. Tente de novo em alguns segundos.");
      return;
    }
    // Carregamento completo: a sala precisa chegar do servidor já com a largura de tela certa.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(`/jogar/${codigo}`);
  }

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={entrar} className="flex flex-col gap-3 border-2 border-borda bg-cartao p-5">
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <TbUser size={20} aria-hidden="true" />
          Entrar como convidado
        </h2>
        <label htmlFor="nome-convidado" className="rotulo text-[11px] text-suave">
          Seu nome na mesa
        </label>
        <input
          id="nome-convidado"
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          maxLength={MAX_NOME}
          autoComplete="nickname"
          autoFocus
          placeholder="Ex.: Tio do Pavê"
          className="min-h-11 border-2 border-borda bg-fundo px-3 text-base outline-none focus:border-marca"
        />
        {erro && (
          <p role="alert" className="text-sm font-bold text-marca-texto">
            {erro}
          </p>
        )}
        <Botao type="submit" disabled={enviando || !limpo} className="w-full">
          {enviando ? "Entrando…" : "Entrar na sala"}
        </Botao>
        <p className="text-xs text-suave">Convidado só joga. Para criar salas e participar da comunidade, entre com o Telegram.</p>
      </form>

      <div className="flex items-center gap-3 text-xs text-suave" aria-hidden="true">
        <span className="h-px flex-1 bg-borda" />
        ou
        <span className="h-px flex-1 bg-borda" />
      </div>

      <Botao href={`/login?next=${encodeURIComponent(`/comunidade/jogos/sala/${codigo}`)}`} variante="secundario" className="w-full">
        <TbBrandTelegram size={18} aria-hidden="true" />
        Entrar com o Telegram
      </Botao>
    </div>
  );
}
