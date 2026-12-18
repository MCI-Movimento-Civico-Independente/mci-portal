import Link from "next/link";
import { TbArrowRight, TbCards, TbClock, TbUsers } from "react-icons/tb";
import { JOGOS } from "@/lib/jogos/catalogo";
import { ArteDoJabuti, ArteDoPlenario, ArteDoStop } from "./ArteDoPlenario";

/** Os jogos da comunidade, cada um num card escuro com a arte saindo para fora. */
export function CatalogoDeJogos() {
  return (
    <ul className="flex flex-col gap-6 pt-6 sm:pt-8">
      {JOGOS.map((j) => (
        <li key={j.slug}>
          <Link
            href={`/comunidade/jogos/${j.slug}`}
            className="group relative ml-3 flex min-h-[200px] flex-col justify-center gap-3 border-2 border-[#2A2A22] bg-[#2A2A22] px-5 pb-6 pt-[170px] text-[#ECEEF3] shadow-[6px_6px_0_#EB3C11] transition-[box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:shadow-[8px_8px_0_#C7AC00] sm:ml-5 sm:min-h-[230px] sm:py-8 sm:pl-[290px] sm:pr-8"
          >
            {j.slug === "plenario" ? <ArteDoPlenario /> : j.slug === "jabuti" ? <ArteDoJabuti /> : j.slug === "stop" ? <ArteDoStop /> : null}
            <span className="rotulo text-[10px] text-[#C7AC00]">{j.slug === "jabuti" ? "// dedução social · ao vivo" : j.slug === "stop" ? "// palavras · ao vivo" : "// cartas · ao vivo"}</span>
            <span className="font-impacto text-3xl uppercase leading-[0.95] sm:text-5xl">{j.nome}</span>
            <span className="max-w-md text-sm text-[#ECEEF3]/80 sm:text-base">{j.chamada}</span>
            <span className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-2">
              <span className="rotulo flex items-center gap-1 text-[10px] text-[#ECEEF3]/70">
                <TbUsers aria-hidden="true" /> {j.jogadores}
              </span>
              <span className="rotulo flex items-center gap-1 text-[10px] text-[#ECEEF3]/70">
                <TbClock aria-hidden="true" /> {j.duracao}
              </span>
              <span className="rotulo ml-auto inline-flex items-center gap-1 bg-[#EB3C11] px-3 py-2 text-[11px] font-bold text-[#2A2A22] transition-colors group-hover:bg-[#C7AC00]">
                Jogar <TbArrowRight aria-hidden="true" />
              </span>
            </span>
          </Link>
        </li>
      ))}
      <li className="ml-3 flex items-center gap-4 border-2 border-dashed border-borda-forte p-5 text-sm sm:ml-5">
        <span className="flex size-12 shrink-0 items-center justify-center border-2 border-borda-forte text-suave">
          <TbCards size={24} aria-hidden="true" />
        </span>
        <span className="flex flex-col gap-1">
          <span className="font-bold">Mais jogos em breve</span>
          <span className="text-suave">Tem ideia de jogo para a comunidade? Mande em Enviar.</span>
        </span>
      </li>
    </ul>
  );
}
