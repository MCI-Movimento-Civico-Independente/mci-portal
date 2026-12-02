import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Carregando, ErroDaSecao, TituloDeSecao, Vazio } from "@/components/comunidade/Falhas";
import { Botao } from "@/components/ui/Botao";
import { getSessao } from "@/lib/auth/sessao";
import { listarEventos } from "@/lib/comunidade/dados";

export const metadata = { title: "Eventos · Comunidade MCi" };

const quando = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "long", day: "2-digit", month: "long", hour: "2-digit", minute: "2-digit" });

export default async function EventosPage() {
  const sessao = await getSessao();
  if (!sessao) redirect("/login?next=/comunidade/eventos");
  await connection();
  return (
    <div className="flex flex-col gap-6">
      <TituloDeSecao rotulo="// agenda" titulo="Eventos" />
      <Suspense fallback={<Carregando linhas={3} />}>
        <Lista contaId={sessao.conta.id} />
      </Suspense>
    </div>
  );
}

async function Lista({ contaId }: { contaId: string }) {
  let eventos;
  try {
    eventos = await listarEventos(contaId);
  } catch (erro) {
    console.error("Comunidade: falha ao ler os eventos:", erro);
    return <ErroDaSecao />;
  }
  if (!eventos.length) return <Vazio titulo="Nenhum evento marcado.">Quando a coordenação publicar um, ele aparece aqui.</Vazio>;
  return (
    <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {eventos.map((e) => (
        <li key={e.id} className="flex flex-col gap-3 border-2 border-borda bg-superficie p-4 md:p-5">
          <p className="rotulo text-suave">{quando(e.quando)}</p>
          <h2 className="font-impacto text-2xl uppercase leading-tight">{e.titulo}</h2>
          {e.inscrito ? (
            <p className="rotulo font-bold text-verde-texto">Você está inscrito ✓</p>
          ) : (
            <div>
              <Botao href={`/comunidade/enviar?form=eventos&evento=${encodeURIComponent(e.titulo)}&agenda=${e.id}`} variante="destaque">
                Quero participar
              </Botao>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
