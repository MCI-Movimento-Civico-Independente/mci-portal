import type { IconType } from "react-icons";
import { TbAward, TbCalendarCheck, TbEye, TbLink, TbSearch, TbSparkles, TbSpeakerphone, TbUser, TbUsers } from "react-icons/tb";
import type { ConquistaDaComunidade, NivelDaEscada, PerfilDaComunidade } from "@/lib/comunidade/dados";
import { diaEMes, formatarXp, progressoDoNivel, quandoCurto, rotuloDaOrigem } from "@/lib/comunidade/tipos";
import { BotaoVincularTelegram } from "./Falhas";

/** Cartão preto da pessoa: avatar, nome, desde quando e os comitês. */
export function CartaoDaPessoa({ inicial, nome, p, foto = null }: { inicial: string; nome: string; p: PerfilDaComunidade; foto?: string | null }) {
  const coordena = p.comites.some((c) => c.coordenador);
  return (
    <section className="relative isolate overflow-hidden bg-bloco p-6 text-sobre-bloco">
      <div aria-hidden="true" className="absolute -right-12 -top-12 -z-10 size-40 rounded-full bg-marca" />
      <div aria-hidden="true" className="flex size-16 items-center justify-center overflow-hidden rounded-full bg-ouro font-impacto text-3xl text-sobre-ouro">
        {foto ? (
          // eslint-disable-next-line @next/next/no-img-element -- bucket público já otimizado pelo bot
          <img src={foto} alt="" decoding="async" className="size-full object-cover" />
        ) : (
          inicial
        )}
      </div>
      <h1 className="mt-4 break-words font-impacto text-5xl uppercase leading-none">{nome}</h1>
      <p className="rotulo mt-2 text-[10px] text-sobre-bloco/75">
        {p.desde ? `Membro desde ${p.desde}` : "Membro"}
        {coordena && " · Coordenação"}
      </p>
      {p.comites.length > 0 && (
        <ul aria-label="Seus comitês" className="mt-4 flex flex-wrap gap-2">
          {p.comites.map((c) => (
            <li key={c.nome} className="rotulo border border-sobre-bloco/70 px-2 py-1 text-[10px]">
              {c.nome}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Cartão amarelo do nível com a escada: um trecho para cada um dos níveis. */
export function CartaoDaEscada({ p }: { p: PerfilDaComunidade }) {
  const pr = progressoDoNivel(p.faixa);
  const trecho = (n: NivelDaEscada) => (n.nivel < p.faixa.nivel ? 100 : n.nivel === p.faixa.nivel ? Math.max(pr.pct, 2) : 0);
  return (
    <section aria-label="Seu nível" className="flex flex-col gap-5 bg-ouro p-5 text-sobre-ouro md:p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="rotulo text-[11px]">
            Nível {p.faixa.nivel} · {formatarXp(p.faixa.total)}
          </p>
          <p className="break-words font-impacto text-5xl uppercase leading-none md:text-6xl">{p.nivelNome ?? "Membro"}</p>
        </div>
        <p className="font-impacto text-7xl leading-none md:text-8xl">{p.faixa.nivel}</p>
      </div>
      {p.niveis.length > 0 && (
        <ol className="grid grid-cols-3 gap-x-2 gap-y-4 md:grid-cols-6">
          {p.niveis.map((n) => (
            <li key={n.nivel} aria-current={n.nivel === p.faixa.nivel ? "step" : undefined}>
              <div aria-hidden="true" className="h-2 bg-sobre-ouro/25">
                <div className="h-full bg-sobre-ouro" style={{ width: `${trecho(n)}%` }} />
              </div>
              <p className="rotulo mt-1.5 text-[10px] font-bold leading-tight">
                {n.nivel} · {n.nome}
              </p>
              <p className="rotulo text-[10px]">{formatarXp(n.xpMin).replace(" XP", "")} XP</p>
            </li>
          ))}
        </ol>
      )}
      <p className="text-base font-bold">{pr.maximo ? "Nível máximo!" : `Faltam ${pr.faltam.toLocaleString("pt-BR")} XP para ${p.faixa.proximoNome ?? "o próximo nível"}`}</p>
    </section>
  );
}

function iconeDa(c: ConquistaDaComunidade): IconType {
  const chave = `${c.acao ?? ""} ${c.slug}`.toLowerCase();
  if (/voto|radar/.test(chave)) return TbEye;
  if (/achado|fonte|checad|fiscal/.test(chave)) return TbSearch;
  if (/envio|aprovad|voz/.test(chave)) return TbSpeakerphone;
  if (/comite|massa/.test(chave)) return TbUsers;
  if (/evento|presen/.test(chave)) return TbCalendarCheck;
  if (/vincul|ponte|conta/.test(chave)) return TbLink;
  if (/perfil|resposta|pergunta/.test(chave)) return TbUser;
  if (/cadastro|primeiro|voo/.test(chave)) return TbSparkles;
  return TbAward;
}

/** Conquistas: as ganhas com círculo laranja, as que faltam em cinza tracejado, cada uma com a regra. */
export function GradeDeConquistas({ lista }: { lista: ConquistaDaComunidade[] }) {
  return (
    <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {lista.map((c) => {
        const Icone = iconeDa(c);
        return (
          <li key={c.slug} className={`flex flex-col items-center gap-2 border-2 p-4 text-center ${c.ganhoEm ? "border-borda bg-cartao" : "border-dashed border-borda-forte bg-cartao/40 text-suave"}`}>
            <span aria-hidden="true" className={`flex size-12 items-center justify-center rounded-full ${c.ganhoEm ? "bg-marca text-sobre-marca" : "border-2 border-dashed border-borda-forte"}`}>
              <Icone size={22} />
            </span>
            <p className="text-sm font-bold leading-tight">
              {c.nome}
              <span className="sr-only">{c.ganhoEm ? " (conquistada)" : " (ainda não conquistada)"}</span>
            </p>
            {c.descricao && <p className="text-xs">{c.descricao}</p>}
            {c.ganhoEm && <p className="rotulo text-[10px] text-verde-texto">{diaEMes(c.ganhoEm)}</p>}
          </li>
        );
      })}
    </ul>
  );
}

/** Histórico do mês: o que rendeu XP, de onde veio (Portal, Telegram, App) e quanto. */
export function ListaDoHistorico({ p, agora }: { p: PerfilDaComunidade; agora: number }) {
  return (
    <ul>
      {p.historico.map((e, i) => (
        <li key={i} className="flex items-center justify-between gap-3 border-t border-borda py-3 first:border-t-0">
          <div className="min-w-0">
            <p className="break-words text-sm font-bold">{e.descricao ?? "XP"}</p>
            <p className="rotulo text-[10px] text-suave">
              {rotuloDaOrigem(e.origem)} · {quandoCurto(e.criadoEm, agora, false)}
            </p>
          </div>
          <span className="shrink-0 font-impacto text-2xl leading-none text-marca-texto">+{e.xp}</span>
        </li>
      ))}
    </ul>
  );
}

/** Contas ligadas ao acesso: conectada, ou o link para vincular. */
export function ContasVinculadas({ provedores }: { provedores: string[] }) {
  const link = "rotulo flex min-h-11 items-center text-[11px] font-bold text-marca-texto underline underline-offset-4";
  return (
    <ul>
      {[
        { k: "telegram", nome: "Telegram" },
        { k: "google", nome: "Google" },
      ].map(({ k, nome }) => (
        <li key={k} className="flex items-center justify-between gap-3 border-t border-borda first:border-t-0">
          <span className="text-sm font-bold">{nome}</span>
          {provedores.includes(k) ? (
            <span className="rotulo text-[11px] font-bold text-verde-texto">Conectado</span>
          ) : k === "telegram" ? (
            <BotaoVincularTelegram next="/comunidade/perfil" variante="link" className="contents" />
          ) : (
            <form action="/auth/google" method="post">
              <input type="hidden" name="modo" value="vincular" />
              <button type="submit" className={link}>
                Vincular
              </button>
            </form>
          )}
        </li>
      ))}
    </ul>
  );
}
