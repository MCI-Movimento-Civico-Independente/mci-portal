import { Suspense } from "react";
import { redirect } from "next/navigation";
import Link from "next/link";
import { connection } from "next/server";
import { BlocoOla, CartaoNivel, MeusEnvios, ParaHoje } from "@/components/comunidade/BlocosDoInicio";
import { CartaoComite } from "@/components/comunidade/CartaoComite";
import { CartaoDebate } from "@/components/comunidade/CartaoDebate";
import { CartaoRadar } from "@/components/comunidade/CartaoRadar";
import { Carregando, ErroDaSecao, MensagemDeFalha, TituloDeSecao, Vazio } from "@/components/comunidade/Falhas";
import { getSessao } from "@/lib/auth/sessao";
import { faixaDaConta, listarComites, listarDebates, listarRadar, telegramDaConta } from "@/lib/comunidade/dados";
import { lerMeusEnvios, lerPendencias } from "@/lib/comunidade/leituras-bot";
import { fraseDoDia, fraseDoInicio } from "@/lib/comunidade/tipos";
import { hojeSP } from "@/lib/datas";

export const metadata = { title: "Comunidade · MCi" };

const AVISOS: Record<string, string> = {
  google_vinculado: "Google vinculado à sua conta.",
  google_outra_conta: "Esse Google já está vinculado a outra conta MCI.",
  telegram_vinculado: "Telegram vinculado! Agora você pode votar, enviar e participar.",
  telegram_outra_conta: "Esse Telegram já está vinculado a outra conta MCI.",
};

export default async function ComunidadePage({ searchParams }: { searchParams: Promise<{ aviso?: string }> }) {
  const sessao = await getSessao();
  if (!sessao) redirect("/login?next=/comunidade");
  await connection();
  const { aviso } = await searchParams;
  const contaId = sessao.conta.id;

  return (
    <div className="flex flex-col gap-8">
      {aviso && AVISOS[aviso] && (
        <p role="status" className="border-2 border-ouro bg-ouro-suave p-3 text-sm font-bold text-ouro-texto">
          {AVISOS[aviso]}
        </p>
      )}
      <div className="grid gap-4 md:grid-cols-[2fr_1fr]">
        <Suspense fallback={<BlocoOla nome={sessao.primeiroNome} frase={fraseDoDia(hojeSP())} />}>
          <Ola nome={sessao.primeiroNome} />
        </Suspense>
        <Suspense fallback={<Carregando linhas={1} />}>
          <Nivel contaId={contaId} />
        </Suspense>
      </div>
      <section className="flex flex-col gap-3">
        <TituloDeSecao rotulo="// hoje" titulo="Para hoje" />
        <Suspense fallback={<Carregando linhas={3} />}>
          <Hoje />
        </Suspense>
      </section>
      <section className="flex flex-col gap-3">
        <TituloDeSecao rotulo="// radar" titulo="Vote no Radar" acao={<Mais href="/comunidade/radar" />} />
        <Suspense fallback={<Carregando linhas={2} />}>
          <RadarDoInicio contaId={contaId} />
        </Suspense>
      </section>
      <section className="flex flex-col gap-3">
        <TituloDeSecao rotulo="// debates" titulo="Próximo debate" acao={<Mais href="/comunidade/debates" />} />
        <Suspense fallback={<Carregando linhas={1} />}>
          <ProximoDebate contaId={contaId} />
        </Suspense>
      </section>
      <section className="flex flex-col gap-3">
        <TituloDeSecao rotulo="// comitês" titulo="Meus comitês" acao={<Mais href="/comunidade/comites" />} />
        <Suspense fallback={<Carregando linhas={1} />}>
          <MeusComites contaId={contaId} />
        </Suspense>
      </section>
      <section className="flex flex-col gap-3">
        <TituloDeSecao rotulo="// envios" titulo="Meus envios" acao={<Mais href="/comunidade/enviar" rotulo="Enviar" />} />
        <Suspense fallback={<Carregando linhas={2} />}>
          <Envios />
        </Suspense>
      </section>
    </div>
  );
}

function Mais({ href, rotulo = "Ver tudo" }: { href: string; rotulo?: string }) {
  return (
    <Link href={href} className="rotulo flex min-h-11 shrink-0 items-center font-bold underline underline-offset-4">
      {rotulo}
    </Link>
  );
}

async function Ola({ nome }: { nome: string }) {
  const r = await lerPendencias();
  const resumo = r.ok
    ? { pendencias: r.dados.pendencias ?? [], falta: r.dados.perfil?.falta ?? null, proximoNome: r.dados.perfil?.proximo_nome ?? null }
    : null;
  return <BlocoOla nome={nome} frase={fraseDoInicio(hojeSP(), resumo)} />;
}

async function Nivel({ contaId }: { contaId: string }) {
  let dados;
  try {
    dados = await faixaDaConta(contaId);
  } catch (erro) {
    console.error("Comunidade: falha ao ler o nível:", erro);
    return <ErroDaSecao />;
  }
  return <CartaoNivel faixa={dados.faixa} nivelNome={dados.nivelNome} />;
}

async function Hoje() {
  const r = await lerPendencias();
  if (!r.ok) return r.motivo === "sem_telegram" ? <MensagemDeFalha erro={r.erro} motivo={r.motivo} /> : <ErroDaSecao>{r.erro}</ErroDaSecao>;
  if (!r.dados.telegram_vinculado) return <MensagemDeFalha erro="" motivo="sem_telegram" />;
  if (!r.dados.pendencias?.length) return <Vazio titulo="Nada pendente por hoje.">Volte amanhã para novas missões.</Vazio>;
  return <ParaHoje pendencias={r.dados.pendencias} />;
}

async function RadarDoInicio({ contaId }: { contaId: string }) {
  let itens;
  try {
    itens = (await listarRadar(await telegramDaConta(contaId), "para_votar", 4)).itens;
  } catch (erro) {
    console.error("Comunidade: falha ao ler o Radar:", erro);
    return <ErroDaSecao />;
  }
  if (!itens.length) return <Vazio titulo="Você já votou em tudo.">Quando sair notícia nova, ela aparece aqui.</Vazio>;
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {itens.map((i) => (
        <CartaoRadar key={i.id} item={i} />
      ))}
    </div>
  );
}

async function ProximoDebate({ contaId }: { contaId: string }) {
  let proximo;
  try {
    proximo = (await listarDebates(contaId)).proximos[0];
  } catch (erro) {
    console.error("Comunidade: falha ao ler os debates:", erro);
    return <ErroDaSecao />;
  }
  if (!proximo) return <Vazio titulo="Nenhum debate marcado ainda.">Proponha um tema em Enviar.</Vazio>;
  return <CartaoDebate debate={proximo} destaque />;
}

async function MeusComites({ contaId }: { contaId: string }) {
  let meus;
  try {
    meus = (await listarComites(contaId, await telegramDaConta(contaId))).filter((c) => c.souMembro);
  } catch (erro) {
    console.error("Comunidade: falha ao ler os comitês:", erro);
    return <ErroDaSecao />;
  }
  if (!meus.length) return <Vazio titulo="Você ainda não está em nenhum comitê.">Veja os comitês e peça para entrar.</Vazio>;
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {meus.map((c) => (
        <CartaoComite key={c.slug} comite={c} />
      ))}
    </div>
  );
}

async function Envios() {
  const r = await lerMeusEnvios();
  if (!r.ok) return r.motivo === "sem_telegram" ? <MensagemDeFalha erro={r.erro} motivo={r.motivo} /> : <ErroDaSecao>{r.erro}</ErroDaSecao>;
  if (!r.dados.envios?.length) return <Vazio titulo="Você ainda não enviou nada.">Sugira uma notícia, proponha um debate ou fiscalize um achado.</Vazio>;
  return <MeusEnvios envios={r.dados.envios.slice(0, 8)} />;
}
