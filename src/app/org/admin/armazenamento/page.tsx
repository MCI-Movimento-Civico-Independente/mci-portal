import { exigirAdminNaPagina } from "@/lib/auth/exigir";
import Link from "next/link";
import { connection } from "next/server";
import { resumoDeArmazenamento } from "@/lib/armazenamento";
import { COTA_DOCUMENTOS, COTA_ORGANIZACAO, COTA_PROJETO } from "@/lib/limites";
import { formatarTamanho } from "@/lib/paginas/arquivos-tipos";

export const metadata = { title: "Armazenamento · MCi" };

function Barra({ valor, maximo, alerta }: { valor: number; maximo: number; alerta?: boolean }) {
  const pct = Math.min(100, (valor / maximo) * 100);
  return (
    <div className="h-2 w-full bg-sutil" role="presentation">
      <div className={`h-full ${alerta ? "bg-marca" : "bg-inverso"}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

export default async function ArmazenamentoPage() {
  await exigirAdminNaPagina();
  // Os números mudam a cada envio: nunca entram na página pré-renderizada.
  await connection();
  const r = await resumoDeArmazenamento();
  const bloqueado = r.total >= COTA_ORGANIZACAO.bloqueioBytes;
  const aviso = r.total >= COTA_ORGANIZACAO.avisoBytes;
  const total = COTA_ORGANIZACAO.totalBytes;

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <header>
        <p className="rotulo text-suave">
          <Link href="/org/admin" className="inline-flex min-h-11 items-center text-marca-texto hover:underline">
            Administração
          </Link>
          <span aria-hidden="true"> / </span>Armazenamento
        </p>
        <h1 className="font-titulo text-3xl font-black uppercase tracking-tight md:text-4xl">Armazenamento</h1>
      </header>

      <section aria-labelledby="geral" className="border-2 border-borda bg-superficie p-4">
        <h2 id="geral" className="rotulo font-bold">Uso geral</h2>
        <p className="mt-2 font-titulo text-3xl font-extrabold">
          {formatarTamanho(r.total)} <span className="text-base font-normal text-suave">de {formatarTamanho(total)}</span>
        </p>
        <div className="relative mt-3">
          <Barra valor={r.total} maximo={total} alerta={aviso} />
          {[COTA_ORGANIZACAO.avisoBytes, COTA_ORGANIZACAO.bloqueioBytes].map((m) => (
            <span key={m} aria-hidden="true" className="absolute -top-1 h-4 w-0.5 bg-texto" style={{ left: `${(m / total) * 100}%` }} />
          ))}
        </div>
        <p className="rotulo mt-2 text-[10px] text-suave">
          Aviso a partir de {formatarTamanho(COTA_ORGANIZACAO.avisoBytes)} · envios bloqueados a partir de {formatarTamanho(COTA_ORGANIZACAO.bloqueioBytes)}
        </p>
        {(aviso || bloqueado) && (
          <p role="status" className="mt-3 bg-ouro p-3 text-sm font-bold text-sobre-ouro">
            {bloqueado ? "Os envios de arquivos estão bloqueados. Libere espaço nos projetos ou em Documentos." : "O espaço está acabando. Veja abaixo o que dá para limpar."}
          </p>
        )}
      </section>

      <section aria-labelledby="por-projeto">
        <h2 id="por-projeto" className="rotulo mb-2 font-bold">Por projeto e Documentos</h2>
        <ul className="border-t border-borda">
          <li className="grid gap-1 border-b border-borda py-3">
            <div className="flex items-baseline justify-between gap-3">
              <Link href="/org/documentos" className="font-bold hover:text-marca-texto hover:underline">
                Documentos
              </Link>
              <span className="text-sm text-suave">
                {formatarTamanho(r.documentos.bytes)} de {formatarTamanho(COTA_DOCUMENTOS.maxBytes)} · {r.documentos.arquivos} {r.documentos.arquivos === 1 ? "arquivo" : "arquivos"}
              </span>
            </div>
            <Barra valor={r.documentos.bytes} maximo={COTA_DOCUMENTOS.maxBytes} alerta={r.documentos.bytes >= COTA_DOCUMENTOS.maxBytes * COTA_DOCUMENTOS.avisoEm} />
          </li>
          {r.porProjeto.map((p) => (
            <li key={p.id} className="grid gap-1 border-b border-borda py-3">
              <div className="flex items-baseline justify-between gap-3">
                <Link href={`/org/projetos/${p.id}`} className="min-w-0 truncate font-bold hover:text-marca-texto hover:underline">
                  {p.nome}
                </Link>
                <span className="shrink-0 text-sm text-suave">
                  {formatarTamanho(p.bytes)} de {formatarTamanho(COTA_PROJETO.maxBytes)} · {p.arquivos} {p.arquivos === 1 ? "arquivo" : "arquivos"}
                </span>
              </div>
              <Barra valor={p.bytes} maximo={COTA_PROJETO.maxBytes} alerta={p.bytes >= COTA_PROJETO.maxBytes * COTA_PROJETO.avisoEm} />
            </li>
          ))}
        </ul>
        {r.porProjeto.length === 0 && <p className="mt-2 text-sm text-suave">Nenhum projeto com arquivos.</p>}
      </section>

      {r.removidos.arquivos > 0 && (
        <p className="border-2 border-borda p-3 text-sm text-suave">
          Há {r.removidos.arquivos} {r.removidos.arquivos === 1 ? "arquivo" : "arquivos"} ({formatarTamanho(r.removidos.bytes)}) que saíram das páginas ou foram para a Lixeira. Eles não entram na conta acima, mas ainda ocupam espaço no Storage do Supabase.
        </p>
      )}
    </div>
  );
}
