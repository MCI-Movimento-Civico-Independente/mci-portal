import type { Viewport } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { Vazio } from "@/components/comunidade/Falhas";
import { Mesa } from "@/components/jogos/plenario/Mesa";
import { MesaJabuti } from "@/components/jogos/jabuti/MesaJabuti";
import { MesaStop } from "@/components/jogos/stop/MesaStop";
import { getSessao } from "@/lib/auth/sessao";
import { jogoPorSlug } from "@/lib/jogos/catalogo";
import { visaoDe } from "@/lib/jogos/plenario/motor";
import * as Jabuti from "@/lib/jogos/jabuti/motor";
import * as Stop from "@/lib/jogos/stop/motor";
import { fotosDosJogadores, salaPorCodigo } from "@/lib/jogos/servidor";

export const metadata = { title: "Sala · Jogos · Comunidade MCi" };

// A partida é desenhada para tela de computador. No celular a página já chega com 1024px de largura
// (igual ao "site para computador" do navegador), e o navegador encolhe tudo para caber.
// Precisa vir do servidor: trocar a tag depois que a página abriu não funciona em todo navegador.
// Por isso os links para a sala (e o "Sair") fazem carregamento completo, não navegação do Next.
// Sem initial-scale (o Next põe 1 por padrão, o que deixaria a página ampliada no celular).
export const viewport: Viewport = { width: 1024, initialScale: undefined };

const CODIGO = /^[A-Z0-9]{5}$/;

export default async function SalaPage({ params }: { params: Promise<{ codigo: string }> }) {
  const { codigo: bruto } = await params;
  const codigo = bruto.toUpperCase();
  const sessao = await getSessao();
  if (!sessao) redirect(`/login?next=/comunidade/jogos/sala/${encodeURIComponent(codigo)}`);
  if (!CODIGO.test(codigo)) notFound();
  await connection();
  const sala = await salaPorCodigo(codigo);
  if (!sala) notFound();
  const jogo = jogoPorSlug(sala.jogo);
  if (!jogo) notFound();

  const migalha = (
    <p className="rotulo text-suave">
      <Link href="/comunidade/jogos" className="inline-flex min-h-11 items-center text-marca-texto hover:underline">
        Jogos
      </Link>
      <span aria-hidden="true"> / </span>
      <Link href={`/comunidade/jogos/${jogo.slug}`} className="inline-flex min-h-11 items-center text-marca-texto hover:underline">
        {jogo.nome}
      </Link>
      <span aria-hidden="true"> / </span>
      {sala.nome}
    </p>
  );

  if (sala.status === "encerrada") {
    return (
      <div className="flex flex-col gap-4">
        {migalha}
        <Vazio titulo="Esta sala já foi encerrada.">Crie uma sala nova em {jogo.nome}.</Vazio>
      </div>
    );
  }

  const eu = sessao.conta.id;
  const souJogador = sala.estado.jogadores.some((j) => j.id === eu && j.ativo);
  const fotos = souJogador ? await fotosDosJogadores(sala.estado.jogadores.filter((j) => j.ativo).map((j) => j.id)) : {};

  if (sala.jogo === "stop") {
    const estado = sala.estado as unknown as Stop.Estado;
    return (
      <div className="flex flex-col gap-3">
        {migalha}
        <MesaStop
          salaId={sala.id}
          codigo={sala.codigo}
          nomeDaSala={sala.nome}
          eu={eu}
          meuNome={sessao.primeiroNome}
          inicial={souJogador ? { visao: Stop.visaoDe(estado, eu), versao: sala.versao, fotos } : null}
        />
      </div>
    );
  }

  if (sala.jogo === "jabuti") {
    const estado = sala.estado as unknown as Jabuti.Estado;
    return (
      <div className="flex flex-col gap-3">
        {migalha}
        <MesaJabuti
          salaId={sala.id}
          codigo={sala.codigo}
          nomeDaSala={sala.nome}
          eu={eu}
          meuNome={sessao.primeiroNome}
          inicial={souJogador ? { visao: Jabuti.visaoDe(estado, eu), versao: sala.versao, fotos } : null}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {migalha}
      <Mesa
        salaId={sala.id}
        codigo={sala.codigo}
        nomeDaSala={sala.nome}
        eu={eu}
        meuNome={sessao.primeiroNome}
        inicial={souJogador ? { visao: visaoDe(sala.estado, eu), versao: sala.versao, fotos } : null}
      />
    </div>
  );
}
