import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { CartaoNivel } from "@/components/comunidade/BlocosDoInicio";
import { Carregando, ErroDaSecao, MensagemDeFalha, TituloDeSecao, Vazio, BotaoVincularTelegram } from "@/components/comunidade/Falhas";
import { SobreVoce } from "@/components/comunidade/SobreVoce";
import { getSessao } from "@/lib/auth/sessao";
import { perfilDaComunidade, type ConquistaDaComunidade, type PerfilDaComunidade } from "@/lib/comunidade/dados";
import { formatarXp, rotuloDaOrigem } from "@/lib/comunidade/tipos";
import { lerSobreVoce } from "@/lib/comunidade/leituras-bot";

export const metadata = { title: "Perfil · Comunidade MCi" };

const dia = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "short" });
const PROVEDORES: Record<string, string> = { telegram: "Telegram", google: "Google" };

export default async function PerfilPage() {
  const sessao = await getSessao();
  if (!sessao) redirect("/login?next=/comunidade/perfil");
  await connection();
  return (
    <div className="flex flex-col gap-8">
      <TituloDeSecao rotulo="// você" titulo={sessao.nome} />
      <Suspense fallback={<Carregando linhas={4} />}>
        <Conteudo contaId={sessao.conta.id} />
      </Suspense>
      <section className="flex flex-col gap-3">
        <TituloDeSecao rotulo="// opcional" titulo="Sobre você" />
        <Suspense fallback={<Carregando linhas={2} />}>
          <Perguntas />
        </Suspense>
      </section>
    </div>
  );
}

async function Conteudo({ contaId }: { contaId: string }) {
  let p: PerfilDaComunidade;
  try {
    p = await perfilDaComunidade(contaId);
  } catch (erro) {
    console.error("Comunidade: falha ao ler o perfil:", erro);
    return <ErroDaSecao />;
  }
  return (
    <>
      <CartaoNivel faixa={p.faixa} nivelNome={p.nivelNome} />
      <Escada p={p} />
      <Conquistas lista={p.conquistas} />
      <Historico p={p} />
      <Contas provedores={p.provedores} />
    </>
  );
}

function Escada({ p }: { p: PerfilDaComunidade }) {
  if (!p.niveis.length) return null;
  return (
    <section className="flex flex-col gap-3" aria-labelledby="escada">
      <TituloDeSecao rotulo="// níveis" titulo="Escada de níveis" />
      <ol id="escada" className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
        {p.niveis.map((n) => {
          const atual = n.nivel === p.faixa.nivel;
          const alcancado = n.nivel <= p.faixa.nivel;
          return (
            <li
              key={n.nivel}
              aria-current={atual ? "step" : undefined}
              className={`flex items-center gap-3 border-2 p-3 ${atual ? "border-inverso bg-ouro text-sobre-ouro" : alcancado ? "border-borda bg-superficie" : "border-dashed border-borda-forte text-suave"}`}
            >
              <span className="font-impacto text-4xl leading-none">{n.nivel}</span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-bold">{n.nome}</span>
                <span className="rotulo">{formatarXp(n.xpMin)}{atual && " · você está aqui"}</span>
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function Conquistas({ lista }: { lista: ConquistaDaComunidade[] }) {
  return (
    <section className="flex flex-col gap-3" aria-labelledby="conquistas">
      <TituloDeSecao rotulo="// conquistas" titulo="Conquistas" />
      {lista.length === 0 ? (
        <Vazio titulo="Nenhuma conquista cadastrada." />
      ) : (
        <ul id="conquistas" className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {lista.map((c) => (
            <li key={c.slug} className={`flex flex-col gap-1 border-2 p-3 ${c.ganhoEm ? "border-verde bg-verde-suave" : "border-dashed border-borda-forte bg-transparent text-suave"}`}>
              <p className="text-sm font-bold">
                {c.ganhoEm ? "✓ " : ""}
                {c.nome}
              </p>
              {c.descricao && <p className="text-xs">{c.descricao}</p>}
              <p className="rotulo">{c.ganhoEm ? `Conquistada em ${dia(c.ganhoEm)}` : "Ainda não conquistada"}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Historico({ p }: { p: PerfilDaComunidade }) {
  return (
    <section className="flex flex-col gap-3" aria-labelledby="historico">
      <TituloDeSecao rotulo="// este mês" titulo={`${formatarXp(p.xpDoMes)} no mês`} />
      {p.historico.length === 0 ? (
        <Vazio titulo="Nenhum XP neste mês ainda.">Vote, envie ou participe de um debate para começar.</Vazio>
      ) : (
        <ul id="historico" className="border-2 border-borda bg-superficie">
          {p.historico.map((e, i) => (
            <li key={i} className="flex items-center gap-3 border-b border-borda px-4 py-3 last:border-b-0">
              <span className="rotulo w-14 shrink-0 text-suave">{dia(e.criadoEm)}</span>
              <span className="min-w-0 flex-1 truncate text-sm">{e.descricao ?? "XP"}</span>
              <span className="rotulo shrink-0 border border-borda-forte px-1.5 py-0.5">{rotuloDaOrigem(e.origem)}</span>
              <span className="rotulo w-14 shrink-0 text-right font-bold text-verde-texto">+{e.xp}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Contas({ provedores }: { provedores: string[] }) {
  const temTelegram = provedores.includes("telegram");
  return (
    <section className="flex flex-col gap-3" aria-labelledby="contas">
      <TituloDeSecao rotulo="// acesso" titulo="Contas vinculadas" />
      <ul id="contas" className="flex flex-col border-2 border-borda bg-superficie">
        {["telegram", "google"].map((k) => (
          <li key={k} className="flex items-center justify-between gap-3 border-b border-borda px-4 py-3 last:border-b-0">
            <span className="text-sm font-bold">{PROVEDORES[k]}</span>
            <span className={`rotulo font-bold ${provedores.includes(k) ? "text-verde-texto" : "text-suave"}`}>{provedores.includes(k) ? "Vinculado ✓" : "Não vinculado"}</span>
          </li>
        ))}
      </ul>
      {!temTelegram && <BotaoVincularTelegram next="/comunidade/perfil" />}
    </section>
  );
}

async function Perguntas() {
  const r = await lerSobreVoce();
  if (!r.ok) return r.motivo === "sem_telegram" ? <MensagemDeFalha erro={r.erro} motivo={r.motivo} next="/comunidade/perfil" /> : <ErroDaSecao>{r.erro}</ErroDaSecao>;
  const perguntas = r.dados.perguntas ?? [];
  if (!perguntas.length) return <Vazio titulo="Sem perguntas por enquanto." />;
  return <SobreVoce perguntas={perguntas} />;
}
