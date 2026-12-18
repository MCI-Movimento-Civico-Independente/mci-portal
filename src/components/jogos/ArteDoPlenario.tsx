import { Carcara, Estrela } from "./Carcara";
import { Jabuti } from "./jabuti/Jabuti";

// Arte do card do Plenário do Absurdo no catálogo: uma pauta (carta preta) e uma resposta (carta branca),
// inclinadas e saindo para fora do card. Ao passar o mouse, as cartas abrem um pouco mais.

export function ArteDoPlenario() {
  return (
    <div className="pointer-events-none absolute -left-3 -top-7 h-[210px] w-[170px] sm:-left-5 sm:-top-9 sm:h-[260px] sm:w-[220px]" aria-hidden="true">
      {/* Carta branca (resposta), atrás */}
      <div className="absolute left-[44%] top-[16%] flex h-[150px] w-[108px] origin-bottom-left rotate-[14deg] flex-col justify-between border-2 border-[#2A2A22]/15 bg-white p-2.5 text-[#2A2A22] shadow-[0_14px_24px_rgba(0,0,0,.35)] transition-transform duration-300 group-hover:translate-x-2 group-hover:rotate-[20deg] sm:h-[190px] sm:w-[136px] sm:p-3">
        <p className="text-[12px] font-bold leading-tight sm:text-[15px]">Uma pochete com o brasão da República.</p>
        <span className="flex items-center gap-1">
          <Carcara className="size-5 sm:size-6" estrela={false} />
          <span className="font-mono text-[7px] uppercase leading-tight tracking-wider text-[#2A2A22]/60 sm:text-[8px]">Plenário do absurdo</span>
        </span>
      </div>
      {/* Carta preta (pauta), na frente */}
      <div className="absolute left-[6%] top-[8%] flex h-[160px] w-[116px] origin-bottom-right -rotate-[8deg] flex-col justify-between bg-[#2A2A22] p-3 text-[#ECEEF3] shadow-[0_18px_30px_rgba(0,0,0,.45)] transition-transform duration-300 group-hover:-translate-x-1 group-hover:-rotate-[12deg] sm:h-[205px] sm:w-[148px] sm:p-3.5">
        <Estrela className="absolute right-2.5 top-2.5 size-3 sm:size-3.5" />
        <p className="pr-3 text-[13px] font-bold leading-tight sm:text-[16px]">
          A lei aprovada de madrugada proíbe <span className="inline-block w-[2.2em] border-b-2 border-[#C7AC00] align-baseline" />.
        </p>
        <span className="flex items-center gap-1">
          <Carcara className="size-5 sm:size-6" estrela={false} />
          <span className="font-mono text-[7px] uppercase leading-tight tracking-wider text-[#ECEEF3]/60 sm:text-[8px]">Plenário do absurdo</span>
        </span>
      </div>
    </div>
  );
}

/** Arte do card do Emenda Jabuti: o papel secreto (carta escura com o jabuti) e um projeto de lei carimbado. */
export function ArteDoJabuti() {
  return (
    <div className="pointer-events-none absolute -left-3 -top-7 h-[210px] w-[170px] sm:-left-5 sm:-top-9 sm:h-[260px] sm:w-[220px]" aria-hidden="true">
      {/* Projeto de lei, atrás */}
      <div className="absolute left-[44%] top-[16%] flex h-[150px] w-[108px] origin-bottom-left rotate-[14deg] flex-col gap-1.5 border-2 border-[#2A2A22]/15 bg-[#ECEEF3] p-2.5 text-[#2A2A22] shadow-[0_14px_24px_rgba(0,0,0,.35)] transition-transform duration-300 group-hover:translate-x-2 group-hover:rotate-[20deg] sm:h-[190px] sm:w-[136px] sm:p-3">
        <span className="font-mono text-[7px] uppercase tracking-wider text-[#2A2A22]/60 sm:text-[8px]">PL 2 · comissão</span>
        <p className="font-impacto text-[16px] uppercase leading-none sm:text-[20px]">PL da Pochete Oficial</p>
        <span className="mt-auto self-start -rotate-6 border-2 border-[#EB3C11] px-1.5 py-0.5 font-impacto text-[13px] uppercase text-[#EB3C11] sm:text-[16px]">Caiu</span>
      </div>
      {/* Papel secreto, na frente */}
      <div className="absolute left-[6%] top-[8%] flex h-[160px] w-[116px] origin-bottom-right -rotate-[8deg] flex-col justify-between bg-[#19191b] p-3 text-[#ECEEF3] shadow-[0_18px_30px_rgba(0,0,0,.45)] ring-2 ring-[#EB3C11] transition-transform duration-300 group-hover:-translate-x-1 group-hover:-rotate-[12deg] sm:h-[205px] sm:w-[148px] sm:p-3.5">
        <span className="font-mono text-[7px] uppercase tracking-wider text-[#EB3C11] sm:text-[8px]">só você vê</span>
        <Jabuti className="h-12 w-16 sm:h-14 sm:w-20" />
        <p className="font-impacto text-[18px] uppercase leading-none sm:text-[22px]">Bancada Oculta</p>
      </div>
    </div>
  );
}

/** Arte do card do Stop: a letra sorteada e uma folha de respostas. */
export function ArteDoStop() {
  return (
    <div className="pointer-events-none absolute -left-3 -top-7 h-[210px] w-[170px] sm:-left-5 sm:-top-9 sm:h-[260px] sm:w-[220px]" aria-hidden="true">
      {/* Folha, atrás */}
      <div className="absolute left-[40%] top-[14%] flex h-[150px] w-[112px] origin-bottom-left rotate-[12deg] flex-col gap-1 border-2 border-[#2A2A22]/15 bg-[#f4efe3] p-2.5 text-[#2A2A22] shadow-[0_14px_24px_rgba(0,0,0,.35)] transition-transform duration-300 group-hover:translate-x-2 group-hover:rotate-[18deg] sm:h-[190px] sm:w-[140px] sm:p-3">
        {[
          ["Nome", "Mariana"],
          ["Animal", "Macaco"],
          ["Cor", "Marrom"],
          ["Fruta", "Manga"],
          ["Marca", "M"],
        ].map(([t, r]) => (
          <span key={t} className="flex items-baseline justify-between gap-1 border-b border-[#1f6690]/25 pb-0.5">
            <span className="font-mono text-[7px] uppercase text-[#2A2A22]/60 sm:text-[8px]">{t}</span>
            <span className="text-[11px] font-bold sm:text-[13px]">{r}</span>
          </span>
        ))}
      </div>
      {/* Letra, na frente */}
      <div className="absolute left-[4%] top-[10%] flex size-[118px] origin-bottom-right -rotate-[8deg] items-center justify-center border-4 border-[#2A2A22] bg-[#EB3C11] font-impacto text-[88px] leading-none text-[#2A2A22] shadow-[0_18px_30px_rgba(0,0,0,.45)] transition-transform duration-300 group-hover:-translate-x-1 group-hover:-rotate-[13deg] sm:size-[148px] sm:text-[112px]">
        M
      </div>
    </div>
  );
}
