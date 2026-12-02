import Link from "next/link";
import { Botao } from "@/components/ui/Botao";
import { formatarXp, progressoDoNivel, type FaixaDoNivel } from "@/lib/comunidade/tipos";
import { ROTULO_DO_ENVIO, ROTULO_DO_STATUS, type EnvioDaPessoa, type Pendencia } from "@/lib/comunidade/leituras-bot";

const ROTAS: Record<string, string> = {
  radar: "/comunidade/radar",
  perfil: "/comunidade/perfil",
  debate: "/comunidade/debates",
  praca: "/comunidade/debates",
};

/** Bloco preto de boas-vindas, com o círculo da marca e o meio-tom amarelo. */
export function BlocoOla({ nome, frase }: { nome: string; frase: string }) {
  return (
    <section className="relative isolate overflow-hidden bg-bloco p-6 text-sobre-bloco md:p-10">
      <div aria-hidden="true" className="absolute -right-10 -top-10 -z-10 size-44 rounded-full bg-marca md:size-64" />
      <div aria-hidden="true" className="meio-tom absolute bottom-0 right-4 -z-10 size-28 text-ouro md:size-40" />
      <p className="rotulo text-ouro">Comunidade MCI</p>
      <h1 className="mt-2 break-words font-impacto text-5xl uppercase leading-none md:text-7xl">Olá, {nome}</h1>
      <p className="mt-4 max-w-md text-base text-sobre-bloco/85">{frase}</p>
      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <Botao href="/comunidade/radar" variante="destaque" className="border-marca">
          Votar no Radar
        </Botao>
        <Botao href="/comunidade/enviar?form=noticia" className="border-sobre-bloco bg-transparent text-sobre-bloco hover:border-ouro hover:bg-ouro hover:text-sobre-ouro">
          Enviar notícia
        </Botao>
      </div>
    </section>
  );
}

/** Cartão amarelo do nível: título, XP e a barra do nível atual. */
export function CartaoNivel({ faixa, nivelNome }: { faixa: FaixaDoNivel; nivelNome: string | null }) {
  const p = progressoDoNivel(faixa);
  return (
    <section aria-label="Seu nível" className="flex flex-col gap-3 bg-ouro p-5 text-sobre-ouro md:p-6">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="rotulo">Nível {faixa.nivel}</p>
          <p className="font-impacto text-3xl uppercase leading-none md:text-4xl">{nivelNome ?? "Membro"}</p>
        </div>
        <p className="font-impacto text-3xl leading-none md:text-4xl">{formatarXp(faixa.total)}</p>
      </div>
      <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={p.pct} aria-label="Progresso no nível" className="h-3 w-full border-2 border-sobre-ouro">
        <div className="h-full bg-sobre-ouro" style={{ width: `${p.pct}%` }} />
      </div>
      <p className="rotulo">{p.maximo ? "Nível máximo" : `Faltam ${p.faltam.toLocaleString("pt-BR")} XP para ${faixa.proximoNome ?? "o próximo nível"}`}</p>
    </section>
  );
}

/** "Para hoje": as pendências do dia que o bot calcula. */
export function ParaHoje({ pendencias }: { pendencias: Pendencia[] }) {
  return (
    <ul className="flex flex-col border-2 border-borda bg-superficie">
      {pendencias.map((p) => {
        const href = ROTAS[p.acao] ?? "/comunidade";
        return (
          <li key={p.chave} className="border-b border-borda last:border-b-0">
            <Link href={href} className="flex min-h-14 items-center gap-3 px-4 py-3 hover:bg-sutil">
              <span
                aria-hidden="true"
                className={`flex size-6 shrink-0 items-center justify-center border-2 text-xs font-black ${p.feito ? "border-verde bg-verde text-sobre-verde" : "border-borda-forte"}`}
              >
                {p.feito ? "✓" : ""}
              </span>
              <span className="min-w-0 flex-1">
                <span className={`block text-sm font-bold ${p.feito ? "text-suave line-through" : ""}`}>{p.titulo}</span>
                <span className="block truncate text-xs text-suave">{p.detalhe}</span>
              </span>
              {p.xp > 0 && <span className="rotulo shrink-0 font-bold text-verde-texto">{p.feito ? "feito" : `+${p.xp} XP`}</span>}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

const COR_DO_STATUS: Record<string, string> = {
  pendente: "border-ouro bg-ouro-suave text-ouro-texto",
  aprovado: "border-verde bg-verde-suave text-verde-texto",
  corrigido: "border-verde bg-verde-suave text-verde-texto",
  recusado: "border-marca bg-marca-suave text-marca-texto",
};

/** Meus envios, cada um com o status da análise. */
export function MeusEnvios({ envios }: { envios: EnvioDaPessoa[] }) {
  return (
    <ul className="flex flex-col border-2 border-borda bg-superficie">
      {envios.map((e) => (
        <li key={e.chave} className="flex flex-col gap-1 border-b border-borda px-4 py-3 last:border-b-0">
          <div className="flex items-center justify-between gap-3">
            <span className="rotulo text-suave">{ROTULO_DO_ENVIO[e.tipo] ?? e.tipo}</span>
            <span className={`rotulo border px-2 py-0.5 font-bold ${COR_DO_STATUS[e.status] ?? "border-borda-forte"}`}>{ROTULO_DO_STATUS[e.status] ?? e.status}</span>
          </div>
          <p className="break-words text-sm font-bold">{e.titulo}</p>
          {e.status === "recusado" && e.motivo_recusa && <p className="text-xs text-suave">Motivo: {e.motivo_recusa}</p>}
        </li>
      ))}
    </ul>
  );
}
