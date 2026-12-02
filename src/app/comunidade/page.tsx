import { Suspense, type ReactNode } from "react";
import { redirect } from "next/navigation";
import Link from "next/link";
import { connection } from "next/server";
import { BlocoOla, CartaoNivel, ListaDeComites, MeusEnvios, ParaHoje, ResumoDoDia } from "@/components/comunidade/BlocosDoInicio";
import { CartaoDebate } from "@/components/comunidade/CartaoDebate";
import { CartaoRadar } from "@/components/comunidade/CartaoRadar";
import { Carregando, ErroDaSecao, MensagemDeFalha, TituloDeSecao, Vazio } from "@/components/comunidade/Falhas";
import { getSessao } from "@/lib/auth/sessao";
import { faixaDaConta, listarComites, listarDebates, listarRadar, regrasDeXp, telegramDaConta } from "@/lib/comunidade/dados";
import { lerMeusEnvios, lerPendencias } from "@/lib/comunidade/leituras-bot";
import { diaPorExtenso, fraseDoDia, fraseDoInicio, paraCartao } from "@/lib/comunidade/tipos";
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
  const dia = diaPorExtenso(new Date().getTime());

  return (
    <div className="flex flex-col gap-8">
      {aviso && AVISOS[aviso] && (
        <p role="status" className="border-2 border-ouro bg-ouro-suave p-3 text-sm font-bold text-ouro-texto">
          {AVISOS[aviso]}
        </p>
      )}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-[1.9fr_1fr]">
        <Suspense fallback={<BlocoOla nome={sessao.primeiroNome} frase={fraseDoDia(hojeSP())} dia={dia} />}>
          <Ola nome={sessao.primeiroNome} dia={dia} contaId={contaId} />
        </Suspense>
        <Suspense fallback={<div className="hidden md:block"><Carregando linhas={1} /></div>}>
          <Nivel contaId={contaId} />
        </Suspense>
      </div>
      <Suspense fallback={<Carregando linhas={2} />}>
        <Hoje />
      </Suspense>
      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[1.9fr_1fr]">
        <section className="flex flex-col gap-3">
          <TituloDeSecao titulo="Radar" rotulo="// absurdo ou excelente?" acao={<Mais href="/comunidade/radar" rotulo="Ver todas" />} />
          <Suspense fallback={<Carregando linhas={2} />}>
            <RadarDoInicio contaId={contaId} />
          </Suspense>
        </section>
        <div className="flex flex-col gap-8">
          <Suspense fallback={<Carregando linhas={1} />}>
            <ProximoDebate contaId={contaId} />
          </Suspense>
          <Lateral titulo="Meus comitês" href="/comunidade/comites" rotulo="Todos">
            <Suspense fallback={<Carregando linhas={1} />}>
              <MeusComites contaId={contaId} />
            </Suspense>
          </Lateral>
          <Lateral titulo="Meus envios" href="/comunidade/enviar" rotulo="Enviar">
            <Suspense fallback={<Carregando linhas={2} />}>
              <Envios />
            </Suspense>
          </Lateral>
        </div>
      </div>
    </div>
  );
}

function Mais({ href, rotulo }: { href: string; rotulo: string }) {
  return (
    <Link href={href} className="rotulo flex min-h-11 shrink-0 items-center text-[11px] font-bold text-marca-texto underline underline-offset-4">
      {rotulo}
    </Link>
  );
}

function Lateral({ titulo, href, rotulo, children }: { titulo: string; href: string; rotulo: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-1">
      <TituloDeSecao titulo={titulo} acao={<Mais href={href} rotulo={rotulo} />} />
      {children}
    </section>
  );
}

async function Ola({ nome, dia, contaId }: { nome: string; dia: string; contaId: string }) {
  const [r, nivel] = await Promise.all([
    lerPendencias(),
    faixaDaConta(contaId).catch((erro) => {
      console.error("Comunidade: falha ao ler o nível:", erro);
      return null;
    }),
  ]);
  const resumo = r.ok ? { pendencias: r.dados.pendencias ?? [], falta: r.dados.perfil?.falta ?? null, proximoNome: r.dados.perfil?.proximo_nome ?? null } : null;
  return <BlocoOla nome={nome} dia={dia} frase={fraseDoInicio(hojeSP(), resumo)} faixa={nivel} />;
}

async function Nivel({ contaId }: { contaId: string }) {
  let dados;
  try {
    dados = await faixaDaConta(contaId);
  } catch {
    return null; // o bloco de boas-vindas já mostra o essencial
  }
  return <CartaoNivel faixa={dados.faixa} nivelNome={dados.nivelNome} />;
}

async function Hoje() {
  const r = await lerPendencias();
  const pendencias = r.ok ? (r.dados.pendencias ?? []) : [];
  let conteudo: ReactNode;
  if (!r.ok) conteudo = r.motivo === "sem_telegram" ? <MensagemDeFalha erro={r.erro} motivo={r.motivo} /> : <ErroDaSecao>{r.erro}</ErroDaSecao>;
  else if (!r.dados.telegram_vinculado) conteudo = <MensagemDeFalha erro="" motivo="sem_telegram" />;
  else if (!pendencias.length) conteudo = <Vazio titulo="Nada pendente por hoje.">Volte amanhã para novas missões.</Vazio>;
  else conteudo = <ParaHoje pendencias={pendencias} />;
  return (
    <section className="flex flex-col gap-3">
      <TituloDeSecao titulo="Para hoje" acao={pendencias.length ? <ResumoDoDia pendencias={pendencias} /> : undefined} />
      {conteudo}
    </section>
  );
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
  const agora = new Date().getTime();
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {itens.map((i) => (
        <CartaoRadar key={i.id} item={paraCartao(i, agora)} />
      ))}
    </div>
  );
}

async function ProximoDebate({ contaId }: { contaId: string }) {
  let proximo;
  let xp = 0;
  try {
    proximo = (await listarDebates(contaId)).proximos[0];
    xp = (await regrasDeXp().catch(() => null))?.get("evento_inscricao")?.xp ?? 0;
  } catch (erro) {
    console.error("Comunidade: falha ao ler os debates:", erro);
    return <ErroDaSecao />;
  }
  if (!proximo) return <Vazio titulo="Nenhum debate marcado ainda.">Proponha um tema em Enviar.</Vazio>;
  return <CartaoDebate debate={proximo} xp={xp} />;
}

async function MeusComites({ contaId }: { contaId: string }) {
  let meus;
  let xp = 0;
  try {
    meus = (await listarComites(contaId, await telegramDaConta(contaId))).filter((c) => c.souMembro);
    xp = (await regrasDeXp().catch(() => null))?.get("comite_entrada")?.xp ?? 0;
  } catch (erro) {
    console.error("Comunidade: falha ao ler os comitês:", erro);
    return <ErroDaSecao />;
  }
  return <ListaDeComites nomes={meus.map((c) => c.nome)} xpDaEntrada={xp} />;
}

async function Envios() {
  const r = await lerMeusEnvios();
  if (!r.ok) return r.motivo === "sem_telegram" ? <MensagemDeFalha erro={r.erro} motivo={r.motivo} /> : <ErroDaSecao>{r.erro}</ErroDaSecao>;
  if (!r.dados.envios?.length) return <Vazio titulo="Você ainda não enviou nada.">Sugira uma notícia, proponha um debate ou fiscalize um achado.</Vazio>;
  return <MeusEnvios envios={r.dados.envios.slice(0, 6)} agora={new Date().getTime()} />;
}
