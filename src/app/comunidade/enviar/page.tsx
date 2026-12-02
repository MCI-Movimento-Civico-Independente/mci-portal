import { Suspense } from "react";
import { redirect } from "next/navigation";
import Link from "next/link";
import { connection } from "next/server";
import { Carregando, TituloDeSecao } from "@/components/comunidade/Falhas";
import { FormularioEnvio } from "@/components/comunidade/FormularioEnvio";
import { getSessao } from "@/lib/auth/sessao";
import { regrasDeXp } from "@/lib/comunidade/dados";
import { FORMULARIOS, type ChaveDoFormulario } from "@/lib/comunidade/tipos";

export const metadata = { title: "Enviar · Comunidade MCi" };

const CHAVES = ["noticia", "propor", "pauta", "fiscalizar", "eventos"] as const;
type Chave = (typeof CHAVES)[number];
const ehChave = (v: unknown): v is Chave => typeof v === "string" && (CHAVES as readonly string[]).includes(v);

export default async function EnviarPage({ searchParams }: { searchParams: Promise<{ form?: string; evento?: string; agenda?: string }> }) {
  const sessao = await getSessao();
  if (!sessao) redirect("/login?next=/comunidade/enviar");
  await connection();
  const { form, evento, agenda } = await searchParams;
  const atual: Chave = ehChave(form) ? form : "noticia";

  return (
    <div className="flex flex-col gap-6">
      <TituloDeSecao rotulo="// participe" titulo="Enviar" />
      <nav aria-label="O que enviar">
        <ul className="flex flex-wrap gap-2">
          {CHAVES.map((c) => (
            <li key={c}>
              <Link
                href={`/comunidade/enviar?form=${c}`}
                aria-current={c === atual ? "page" : undefined}
                className="rotulo flex min-h-11 items-center border-2 border-inverso px-4 font-bold hover:bg-sutil aria-[current=page]:bg-inverso aria-[current=page]:text-sobre-inverso"
              >
                {FORMULARIOS[c].titulo}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <Suspense key={atual} fallback={<Carregando linhas={1} />}>
        <Formulario chave={atual} evento={atual === "eventos" ? evento : undefined} agenda={atual === "eventos" && /^\d{1,12}$/.test(agenda ?? "") ? Number(agenda) : undefined} />
      </Suspense>
      <section className="relative isolate overflow-hidden bg-bloco p-5 text-sobre-bloco md:p-6">
        <div aria-hidden="true" className="absolute -right-6 -top-6 -z-10 size-24 rounded-full bg-marca" />
        <p className="rotulo text-ouro">Denunciar</p>
        <h2 className="font-impacto text-3xl uppercase leading-none">Viu algo errado no grupo?</h2>
        <p className="mt-3 max-w-xl text-sm text-sobre-bloco/85">
          Denúncias são feitas no próprio grupo do MCI no Telegram: responda à mensagem com o comando <strong className="font-mono">/denunciar</strong>. A moderação recebe na hora e age sem expor você.
        </p>
      </section>
    </div>
  );
}

async function Formulario({ chave, evento, agenda }: { chave: ChaveDoFormulario & Chave; evento?: string; agenda?: number }) {
  const def = FORMULARIOS[chave];
  // Se as regras não carregarem, o formulário aparece sem o valor do XP.
  const regras = await regrasDeXp().catch((erro) => {
    console.error("Comunidade: falha ao ler xp_regras:", erro);
    return null;
  });
  return <FormularioEnvio key={chave} chave={chave} xp={regras?.get(def.acaoDeXp)?.xp ?? 0} inicial={evento ? { evento: evento.slice(0, 200) } : {}} agendaId={agenda} />;
}
