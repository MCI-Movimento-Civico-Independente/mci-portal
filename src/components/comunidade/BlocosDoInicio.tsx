import Link from "next/link";
import { Botao } from "@/components/ui/Botao";
import { ROTULO_DO_ENVIO, ROTULO_DO_STATUS, type EnvioDaPessoa, type Pendencia } from "@/lib/comunidade/leituras-bot";
import { formatarXp, progressoDoNivel, quandoCurto, type FaixaDoNivel } from "@/lib/comunidade/tipos";

const ROTAS: Record<string, string> = {
  radar: "/comunidade/radar",
  perfil: "/comunidade/perfil",
  debate: "/comunidade/debates",
  praca: "/comunidade/debates",
};

/** Bloco preto de boas-vindas: círculo da marca com o X, meio-tom amarelo e, no celular, a barra do nível. */
export function BlocoOla({ nome, frase, dia, faixa }: { nome: string; frase: string; dia: string; faixa?: { faixa: FaixaDoNivel } | null }) {
  const p = faixa ? progressoDoNivel(faixa.faixa) : null;
  return (
    <section className="relative isolate overflow-hidden bg-bloco p-6 text-sobre-bloco md:p-9">
      <svg aria-hidden="true" viewBox="0 0 100 100" className="absolute -right-16 -top-16 -z-10 size-60 md:-right-12 md:-top-12 md:size-80">
        <circle cx="50" cy="50" r="50" className="fill-marca" />
        <path d="M24 24 L76 76 M76 24 L24 76" stroke="#000001" strokeWidth="9" />
      </svg>
      <div aria-hidden="true" className="meio-tom absolute bottom-0 right-6 -z-10 size-28 text-ouro md:right-40 md:size-36" />
      <p className="rotulo text-[11px] text-ouro">{`// ${dia}`}</p>
      <h1 className="mt-2 break-words font-impacto text-5xl uppercase leading-none md:text-7xl">Olá, {nome}</h1>
      {p && faixa && (
        <div className="mt-3 flex items-center gap-3 md:hidden">
          <span className="rotulo font-bold text-ouro">Nível {faixa.faixa.nivel}</span>
          <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={p.pct} aria-label="Progresso no nível" className="h-2.5 flex-1 bg-sobre-bloco/20">
            <div className="h-full bg-ouro" style={{ width: `${p.pct}%` }} />
          </div>
        </div>
      )}
      {p && faixa && !p.maximo && (
        <p className="rotulo mt-3 text-[11px] text-sobre-bloco/75 md:hidden">
          Faltam {p.faltam.toLocaleString("pt-BR")} XP para {faixa.faixa.proximoNome ?? "o próximo nível"}
        </p>
      )}
      <p className="mt-4 max-w-md text-base text-sobre-bloco/90">{frase}</p>
      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <Botao href="/comunidade/radar" className="border-ouro bg-ouro font-impacto text-base uppercase tracking-wide text-sobre-ouro hover:border-marca hover:bg-marca hover:text-sobre-marca">
          Votar no Radar
        </Botao>
        <Botao href="/comunidade/enviar?form=noticia" className="border-sobre-bloco bg-transparent font-impacto text-base uppercase tracking-wide text-sobre-bloco hover:border-ouro hover:bg-ouro hover:text-sobre-ouro">
          Enviar notícia
        </Botao>
      </div>
    </section>
  );
}

/** Cartão amarelo do nível (telas largas): título, número grande, barra e quanto falta. */
export function CartaoNivel({ faixa, nivelNome }: { faixa: FaixaDoNivel; nivelNome: string | null }) {
  const p = progressoDoNivel(faixa);
  return (
    <section aria-label="Seu nível" className="hidden flex-col justify-between gap-6 bg-ouro p-6 text-sobre-ouro md:flex">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="rotulo text-[11px]">Seu nível</p>
          <p className="break-words font-impacto text-4xl uppercase leading-none">{nivelNome ?? "Membro"}</p>
        </div>
        <p className="font-impacto text-7xl leading-none">{faixa.nivel}</p>
      </div>
      <div className="flex flex-col gap-2">
        <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={p.pct} aria-label="Progresso no nível" className="h-3 w-full bg-sobre-ouro/25">
          <div className="h-full bg-sobre-ouro" style={{ width: `${p.pct}%` }} />
        </div>
        <p className="rotulo flex justify-between gap-3 text-[11px] font-bold">
          <span>{formatarXp(faixa.total)}</span>
          <span>{p.maximo ? "Nível máximo" : `Faltam ${p.faltam.toLocaleString("pt-BR")} XP para ${faixa.proximoNome ?? "o próximo nível"}`}</span>
        </p>
        <Link href="/comunidade/perfil" className="flex min-h-11 items-center text-sm font-bold underline underline-offset-4">
          Ver conquistas e histórico
        </Link>
      </div>
    </section>
  );
}

/** "2 DE 4 · +12 XP POSSÍVEIS" */
export function ResumoDoDia({ pendencias }: { pendencias: Pendencia[] }) {
  const feitas = pendencias.filter((p) => p.feito).length;
  const possivel = pendencias.filter((p) => !p.feito).reduce((s, p) => s + p.xp, 0);
  return (
    <p className="rotulo text-[11px] text-suave">
      {feitas} de {pendencias.length}
      {possivel > 0 && ` · +${possivel} XP possíveis`}
    </p>
  );
}

/** "Para hoje": um cartão por pendência do dia (o bot calcula). */
export function ParaHoje({ pendencias }: { pendencias: Pendencia[] }) {
  return (
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {pendencias.map((p) => {
        // "Votar em 3 notícias": o bot manda o total; o cartão mostra quanto vale cada voto.
        const n = p.chave === "votar" ? Number(/\d+/.exec(p.titulo)?.[0]) : 0;
        const xp = n > 0 ? `+${Math.round(p.xp / n)} cada` : `+${p.xp}`;
        return (
          <li key={p.chave}>
            <Link
              href={ROTAS[p.acao] ?? "/comunidade"}
              className={`flex h-full min-h-28 flex-col gap-3 border-2 p-4 ${p.feito ? "border-borda bg-cartao/60 text-suave" : "border-inverso bg-cartao hover:bg-sutil"}`}
            >
              <span className="flex items-start justify-between gap-2">
                <span aria-hidden="true" className={`flex size-5 shrink-0 items-center justify-center border-2 text-[11px] font-black ${p.feito ? "border-inverso bg-inverso text-sobre-inverso" : "border-inverso"}`}>
                  {p.feito ? "✓" : ""}
                </span>
                {p.xp > 0 && <span className="rotulo text-[11px] font-bold text-marca-texto">{xp}</span>}
              </span>
              <span className={`text-sm font-bold leading-snug ${p.feito ? "line-through" : ""}`}>{p.titulo}</span>
              <span className="rotulo mt-auto text-[10px] text-suave">{p.detalhe}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

const COR_DO_STATUS: Record<string, string> = {
  pendente: "border-inverso text-texto",
  aprovado: "border-ouro bg-ouro text-sobre-ouro",
  corrigido: "border-ouro bg-ouro text-sobre-ouro",
  recusado: "border-marca text-marca-texto",
};

/** Meus envios: lista enxuta, cada um com a etiqueta do status. */
export function MeusEnvios({ envios, agora }: { envios: EnvioDaPessoa[]; agora: number }) {
  return (
    <ul className="flex flex-col">
      {envios.map((e) => (
        <li key={e.chave} className="flex items-start justify-between gap-3 border-t border-borda py-3 first:border-t-0">
          <div className="min-w-0">
            <p className="break-words text-sm font-bold leading-snug">{e.titulo}</p>
            <p className="rotulo mt-0.5 text-[10px] text-suave">
              {ROTULO_DO_ENVIO[e.tipo] ?? e.tipo}
              {e.criado_em && ` · ${quandoCurto(e.criado_em, agora)}`}
            </p>
            {e.status === "recusado" && e.motivo_recusa && <p className="mt-1 text-xs text-suave">Motivo: {e.motivo_recusa}</p>}
          </div>
          <span className={`rotulo shrink-0 border px-1.5 py-0.5 text-[10px] font-bold ${COR_DO_STATUS[e.status] ?? "border-borda-forte"}`}>{ROTULO_DO_STATUS[e.status] ?? e.status}</span>
        </li>
      ))}
    </ul>
  );
}

/** Meus comitês na coluna lateral: nome e, no fim, o convite para entrar em outro. */
export function ListaDeComites({ nomes, xpDaEntrada }: { nomes: string[]; xpDaEntrada: number }) {
  return (
    <div className="flex flex-col">
      {nomes.map((n) => (
        <p key={n} className="border-t border-borda py-3 text-sm font-bold first:border-t-0">
          {n}
        </p>
      ))}
      <Link href="/comunidade/comites" className="flex min-h-11 items-center gap-2 border-t border-borda py-3 text-sm font-bold text-marca-texto">
        + Entrar em {nomes.length ? "outro" : "um"} comitê
        {xpDaEntrada > 0 && <span className="rotulo text-[10px]">+{xpDaEntrada} XP</span>}
      </Link>
    </div>
  );
}
