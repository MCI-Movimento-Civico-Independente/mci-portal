import type { Viewport } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { Vazio } from "@/components/comunidade/Falhas";
import { SalaDoJogo } from "@/components/jogos/SalaDoJogo";
import { jogoPorSlug } from "@/lib/jogos/catalogo";
import { getJogador } from "@/lib/jogos/jogador";
import { salaPorCodigo } from "@/lib/jogos/servidor";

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
  if (!CODIGO.test(codigo)) notFound();
  // Membros jogam aqui, dentro da comunidade. Quem não é membro (ou é convidado) vai para a
  // página pública da sala, onde escolhe entrar com o Telegram ou como convidado.
  const jogador = await getJogador();
  if (!jogador || jogador.convidado) redirect(`/jogar/${codigo}`);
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

  return (
    <div className="flex flex-col gap-3">
      {migalha}
      <SalaDoJogo sala={sala} jogador={jogador} />
    </div>
  );
}
