import { TbLock, TbUsers } from "react-icons/tb";
import { Vazio } from "@/components/comunidade/Falhas";
import { jogoPorSlug } from "@/lib/jogos/catalogo";
import type { SalaResumo } from "@/lib/jogos/servidor";

/** Salas abertas: nome, jogo, quem criou, lotação e o estado. Um toque entra na sala. */
export function ListaDeSalas({ salas, mostrarJogo = true }: { salas: SalaResumo[]; mostrarJogo?: boolean }) {
  if (!salas.length) return <Vazio titulo="Nenhuma sala aberta agora.">Crie uma e chame a turma pelo link.</Vazio>;
  return (
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {salas.map((s) => {
        const cheia = s.jogadores >= s.maxJogadores && !s.souJogador;
        return (
          <li key={s.id}>
            {/* <a> e não <Link>: a sala precisa de carregamento completo para o celular abrir com 1024px de largura. */}
            <a
              href={`/comunidade/jogos/sala/${s.codigo}`}
              aria-disabled={cheia || undefined}
              className="flex min-h-11 items-center gap-3 border-2 border-borda bg-cartao p-4 hover:border-inverso aria-disabled:pointer-events-none aria-disabled:opacity-60"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold">{s.nome}</p>
                <p className="rotulo mt-1 truncate text-[10px] text-suave">
                  {mostrarJogo && <>{jogoPorSlug(s.jogo)?.nome ?? s.jogo} · </>}
                  {s.anfitriao} · {s.codigo}
                </p>
              </div>
              <span className="flex shrink-0 flex-col items-end gap-1">
                <span className={`rotulo px-2 py-0.5 text-[10px] font-bold ${s.status === "jogando" ? "bg-marca text-sobre-marca" : "bg-ouro text-sobre-ouro"}`}>
                  {s.status === "jogando" ? "Em andamento" : "Esperando"}
                </span>
                <span className="flex items-center gap-1 text-xs text-suave">
                  <TbUsers aria-hidden="true" /> {s.jogadores}/{s.maxJogadores}
                </span>
              </span>
              <span className="rotulo shrink-0 text-[11px] font-bold text-marca-texto">
                {cheia ? <><TbLock aria-hidden="true" className="inline" /> Cheia</> : s.souJogador ? "Voltar" : "Entrar"}
              </span>
            </a>
          </li>
        );
      })}
    </ul>
  );
}
