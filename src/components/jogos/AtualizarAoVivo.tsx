"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { CANAL_SALAS } from "@/lib/jogos/catalogo";

/** Recarrega a lista de salas quando alguém cria, entra, sai ou começa uma partida. */
export function AtualizarAoVivo() {
  const router = useRouter();
  useEffect(() => {
    const supabase = createClient();
    let espera: ReturnType<typeof setTimeout> | null = null;
    const atualizar = () => {
      if (espera) return;
      espera = setTimeout(() => {
        espera = null;
        router.refresh();
      }, 600);
    };
    const canal = supabase.channel(CANAL_SALAS, { config: { private: true } });
    let ativo = true;
    supabase.realtime.setAuth().finally(() => {
      if (ativo) canal.on("broadcast", { event: "salas" }, atualizar).subscribe();
    });
    // Sem o canal (rede ruim), a lista ainda se atualiza de vez em quando.
    const relogio = setInterval(() => document.visibilityState === "visible" && atualizar(), 30_000);
    return () => {
      ativo = false;
      clearInterval(relogio);
      if (espera) clearTimeout(espera);
      supabase.removeChannel(canal);
    };
  }, [router]);
  return null;
}
