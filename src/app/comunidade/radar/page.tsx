import { Suspense } from "react";
import { redirect } from "next/navigation";
import Link from "next/link";
import { connection } from "next/server";
import { CartaoRadar } from "@/components/comunidade/CartaoRadar";
import { Carregando, ErroDaSecao, TituloDeSecao, Vazio } from "@/components/comunidade/Falhas";
import { getSessao } from "@/lib/auth/sessao";
import { paraCartao } from "@/lib/comunidade/tipos";
import { ehFiltroDoRadar, listarRadar, telegramDaConta, type FiltroDoRadar } from "@/lib/comunidade/dados";

export const metadata = { title: "Radar · Comunidade MCi" };

const ABAS: { chave: FiltroDoRadar; rotulo: string }[] = [
  { chave: "para_votar", rotulo: "Para votar" },
  { chave: "votadas", rotulo: "Votadas" },
  { chave: "resultados", rotulo: "Resultados" },
];

const VAZIOS: Record<FiltroDoRadar, [string, string]> = {
  para_votar: ["Você já votou em tudo.", "Quando sair notícia nova, ela aparece aqui."],
  votadas: ["Você ainda não votou em nada.", "Vá em “Para votar” e escolha entre Absurdo e Excelente."],
  resultados: ["Ainda não há resultados.", "Os placares aparecem quando a comunidade começa a votar."],
};

export default async function RadarPage({ searchParams }: { searchParams: Promise<{ aba?: string }> }) {
  const sessao = await getSessao();
  if (!sessao) redirect("/login?next=/comunidade/radar");
  await connection();
  const { aba } = await searchParams;
  const atual: FiltroDoRadar = ehFiltroDoRadar(aba) ? aba : "para_votar";

  return (
    <div className="flex flex-col gap-6">
      <TituloDeSecao titulo="Radar" rotulo="// absurdo ou excelente?" />
      <p className="max-w-xl text-sm text-suave">Notícias que a comunidade vota: Absurdo ou Excelente? Cada voto novo vale XP.</p>
      <nav aria-label="Filtros do Radar">
        <ul className="flex flex-wrap gap-2">
          {ABAS.map((a) => (
            <li key={a.chave}>
              <Link
                href={a.chave === "para_votar" ? "/comunidade/radar" : `/comunidade/radar?aba=${a.chave}`}
                aria-current={a.chave === atual ? "page" : undefined}
                className="rotulo flex min-h-11 items-center border-2 border-inverso px-4 font-bold hover:bg-sutil aria-[current=page]:bg-inverso aria-[current=page]:text-sobre-inverso"
              >
                {a.rotulo}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <Suspense key={atual} fallback={<Carregando linhas={3} />}>
        <Lista contaId={sessao.conta.id} filtro={atual} />
      </Suspense>
    </div>
  );
}

async function Lista({ contaId, filtro }: { contaId: string; filtro: FiltroDoRadar }) {
  let itens;
  try {
    itens = (await listarRadar(await telegramDaConta(contaId), filtro)).itens;
  } catch (erro) {
    console.error("Comunidade: falha ao ler o Radar:", erro);
    return <ErroDaSecao />;
  }
  if (!itens.length) return <Vazio titulo={VAZIOS[filtro][0]}>{VAZIOS[filtro][1]}</Vazio>;
  const agora = new Date().getTime();
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {itens.map((i) => (
        <CartaoRadar key={`${filtro}-${i.id}`} item={paraCartao(i, agora, filtro === "resultados")} />
      ))}
    </div>
  );
}
