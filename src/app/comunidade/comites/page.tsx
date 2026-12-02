import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { CartaoComite } from "@/components/comunidade/CartaoComite";
import { Carregando, ErroDaSecao, TituloDeSecao, Vazio } from "@/components/comunidade/Falhas";
import { getSessao } from "@/lib/auth/sessao";
import { listarComites, telegramDaConta } from "@/lib/comunidade/dados";

export const metadata = { title: "Comitês · Comunidade MCi" };

export default async function ComitesPage() {
  const sessao = await getSessao();
  if (!sessao) redirect("/login?next=/comunidade/comites");
  await connection();
  return (
    <div className="flex flex-col gap-6">
      <TituloDeSecao rotulo="// comitês" titulo="Comitês" />
      <p className="max-w-xl text-sm text-suave">Cada comitê cuida de uma parte do movimento. Peça para entrar: a coordenação responde e, se aprovado, você ganha XP.</p>
      <Suspense fallback={<Carregando linhas={3} />}>
        <Lista contaId={sessao.conta.id} />
      </Suspense>
    </div>
  );
}

async function Lista({ contaId }: { contaId: string }) {
  let comites;
  try {
    comites = (await listarComites(contaId, await telegramDaConta(contaId))).filter((c) => c.aceitaPedidos || c.souMembro);
  } catch (erro) {
    console.error("Comunidade: falha ao ler os comitês:", erro);
    return <ErroDaSecao />;
  }
  if (!comites.length) return <Vazio titulo="Nenhum comitê cadastrado ainda." />;
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {comites.map((c) => (
        <CartaoComite key={c.slug} comite={c} />
      ))}
    </div>
  );
}
