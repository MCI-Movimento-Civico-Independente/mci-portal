import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { CartaoDaEscada, CartaoDaPessoa, ContasVinculadas, GradeDeConquistas, ListaDoHistorico } from "@/components/comunidade/BlocosDoPerfil";
import { Carregando, ErroDaSecao, MensagemDeFalha, TituloDeSecao, Vazio } from "@/components/comunidade/Falhas";
import { FotoDoTelegram } from "@/components/comunidade/FotoDoTelegram";
import { SobreVoce } from "@/components/comunidade/SobreVoce";
import { getSessao } from "@/lib/auth/sessao";
import { fotoDaConta } from "@/lib/avatares-servidor";
import { perfilDaComunidade, regrasDeXp, type PerfilDaComunidade } from "@/lib/comunidade/dados";
import { lerSobreVoce } from "@/lib/comunidade/leituras-bot";

export const metadata = { title: "Perfil · Comunidade MCi" };

export default async function PerfilPage() {
  const sessao = await getSessao();
  if (!sessao) redirect("/login?next=/comunidade/perfil");
  await connection();
  return (
    <Suspense fallback={<Carregando linhas={4} />}>
      <Conteudo contaId={sessao.conta.id} inicial={sessao.inicial} nome={sessao.primeiroNome} />
    </Suspense>
  );
}

async function Conteudo({ contaId, inicial, nome }: { contaId: string; inicial: string; nome: string }) {
  let p: PerfilDaComunidade;
  try {
    p = await perfilDaComunidade(contaId);
  } catch (erro) {
    console.error("Comunidade: falha ao ler o perfil:", erro);
    return <ErroDaSecao />;
  }
  const foto = await fotoDaConta(contaId);
  const agora = new Date().getTime();
  const ganhas = p.conquistas.filter((c) => c.ganhoEm).length;

  return (
    <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-[1fr_2.2fr]">
      <div className="flex flex-col gap-6">
        <CartaoDaPessoa inicial={inicial} nome={nome} p={p} foto={foto.url} />
        <Suspense fallback={<Carregando linhas={1} />}>
          <Perguntas />
        </Suspense>
        {p.provedores.includes("telegram") && foto.usar !== null && <FotoDoTelegram usando={foto.usar} />}
        <section className="flex flex-col gap-1">
          <TituloDeSecao titulo="Contas vinculadas" />
          <ContasVinculadas provedores={p.provedores} />
        </section>
      </div>
      <div className="flex flex-col gap-8">
        <CartaoDaEscada p={p} />
        <section className="flex flex-col gap-3">
          <TituloDeSecao titulo="Conquistas" acao={<span className="rotulo text-[11px] text-suave">{ganhas} de {p.conquistas.length}</span>} />
          {p.conquistas.length ? <GradeDeConquistas lista={p.conquistas} /> : <Vazio titulo="Nenhuma conquista cadastrada." />}
        </section>
        <section className="flex flex-col gap-1">
          <TituloDeSecao titulo="Histórico de XP" acao={<span className="rotulo text-[11px] text-suave">Este mês · +{p.xpDoMes} XP</span>} />
          {p.historico.length ? <ListaDoHistorico p={p} agora={agora} /> : <Vazio titulo="Nenhum XP neste mês ainda.">Vote, envie ou participe de um debate para começar.</Vazio>}
        </section>
      </div>
    </div>
  );
}

async function Perguntas() {
  const [r, regras] = await Promise.all([lerSobreVoce(), regrasDeXp().catch(() => null)]);
  if (!r.ok) return r.motivo === "sem_telegram" ? <MensagemDeFalha erro={r.erro} motivo={r.motivo} next="/comunidade/perfil" /> : <ErroDaSecao>{r.erro}</ErroDaSecao>;
  const perguntas = r.dados.perguntas ?? [];
  if (!perguntas.length) return <Vazio titulo="Sem perguntas por enquanto." />;
  return <SobreVoce perguntas={perguntas} xp={regras?.get("perfil_resposta")?.xp ?? 0} />;
}
