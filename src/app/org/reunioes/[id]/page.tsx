import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { TbBrandTelegram, TbExternalLink, TbPencil } from "react-icons/tb";
import { CancelarReuniao, Presenca } from "@/components/reunioes/AcoesDaReuniao";
import { Alcance, SeloDeOrganizador } from "@/components/reunioes/SeletorDeConvidados";
import { CriarAta } from "@/components/documentos/CriarAta";
import { Avatar } from "@/components/ui/Avatar";
import { Botao } from "@/components/ui/Botao";
import { getSessao } from "@/lib/auth/sessao";
import { ataDaReuniao } from "@/lib/documentos/servidor";
import { formatarDataHora } from "@/lib/datas";
import { comitesBasicos } from "@/lib/organizacao";
import { reuniaoPorId } from "@/lib/reunioes/servidor";
import { partesEmBrasilia, podeAlterar, quandoPorExtenso, type Resposta } from "@/lib/reunioes/tipos";

export const metadata = { title: "Reunião · MCi" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const GRUPOS: { resposta: Resposta; titulo: string; marca: string }[] = [
  { resposta: "vou", titulo: "Vão", marca: "bg-verde" },
  { resposta: "nao_vou", titulo: "Não vão", marca: "bg-absurdo" },
  { resposta: "pendente", titulo: "Sem resposta", marca: "bg-borda-forte" },
];

function Dado({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-x-4 border-b border-borda py-2.5 last:border-b-0 md:grid-cols-[8rem_1fr]">
      <dt className="rotulo pt-0.5 text-suave">{rotulo}</dt>
      <dd className="min-w-0 break-words text-[15px]">{children}</dd>
    </div>
  );
}

export default async function ReuniaoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const sessao = await getSessao();
  if (!sessao) redirect(`/login?next=/org/reunioes/${encodeURIComponent(id)}`);
  if (!sessao.podeOrg) redirect("/comunidade");
  if (!UUID.test(id)) notFound();

  const [r, comites, ata] = await Promise.all([reuniaoPorId(id), comitesBasicos(), ataDaReuniao(id)]);
  if (!r) notFound();
  const nomeDoComite = new Map(comites.map((c) => [c.slug, c.nome]));
  const eu = r.convidados.find((c) => c.contaId === sessao.conta.id);
  const { encerrada } = r;
  const aberta = !r.canceladaEm && !encerrada;
  const posso = podeAlterar(r, { contaId: sessao.conta.id, souAdmin: sessao.souAdmin });
  const { data } = partesEmBrasilia(r.inicioEm);
  const convidados = [...new Set(r.convidados.map((c) => c.origem))].flatMap((o) => nomeDoComite.get(o) ?? []);

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5">
      <header>
        <p className="rotulo text-suave">
          <Link href={`/org/calendario?mes=${data.slice(0, 7)}&dia=${data}`} className="inline-flex min-h-11 items-center text-marca-texto hover:underline">
            Calendário
          </Link>
          <span aria-hidden="true"> / </span>Reunião
        </p>
        <h1 className={`font-titulo text-2xl font-black uppercase leading-tight tracking-tight md:text-4xl ${r.canceladaEm ? "line-through opacity-70" : ""}`}>
          {r.titulo}
        </h1>
      </header>

      {r.canceladaEm ? (
        <div role="status" className="bg-absurdo p-4 text-sobre-absurdo">
          <p className="font-bold">Reunião cancelada em {formatarDataHora(r.canceladaEm)}.</p>
          {r.motivo && <p className="mt-1 text-sm">Motivo: {r.motivo}</p>}
        </div>
      ) : encerrada ? (
        <p role="status" className="border-2 border-borda bg-superficie p-3 text-sm font-bold text-suave">
          Esta reunião já aconteceu.
        </p>
      ) : null}

      {aberta && eu && <Presenca id={r.id} resposta={eu.resposta} />}

      <dl className="border-2 border-borda bg-superficie px-4">
        <Dado rotulo="Quando">
          <strong>{quandoPorExtenso(r.inicioEm, r.duracao)}</strong>
          <span className="block text-sm text-suave">
            {r.duracao} min · horário de Brasília
            {r.remarcadaEm && ` · remarcada em ${formatarDataHora(r.remarcadaEm)}`}
          </span>
        </Dado>
        {r.local && <Dado rotulo="Local">{r.local}</Dado>}
        {r.link && (
          <Dado rotulo="Link">
            <a href={r.link} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1.5 break-all font-bold text-marca-texto underline">
              {r.link}
              <TbExternalLink size={15} aria-hidden="true" className="shrink-0" />
            </a>
          </Dado>
        )}
        <Dado rotulo="Agendada por">{r.criadorNome ?? "Conta removida"}</Dado>
        {convidados.length > 0 && <Dado rotulo="Comitês">{convidados.join(", ")}</Dado>}
        {r.pauta && (
          <Dado rotulo="Pauta">
            <span className="whitespace-pre-line">{r.pauta}</span>
          </Dado>
        )}
      </dl>

      {/* A ata fica nos Documentos; qualquer pessoa da organização cria. */}
      {ata ? (
        <p className="text-sm">
          Ata:{" "}
          <Link href={`/org/documentos/${ata.id}`} className="font-bold text-marca-texto underline">
            {ata.titulo}
          </Link>
        </p>
      ) : (
        !r.canceladaEm && <CriarAta reuniaoId={r.id} />
      )}

      {posso && aberta && (
        <div className="flex flex-wrap items-start gap-3">
          <Botao href={`/org/reunioes/${r.id}/editar`} variante="secundario">
            <TbPencil size={16} aria-hidden="true" />
            Alterar ou remarcar
          </Botao>
          <CancelarReuniao id={r.id} />
        </div>
      )}

      <section aria-labelledby="titulo-convidados" className="border-2 border-borda bg-superficie">
        <h2 id="titulo-convidados" className="border-b-2 border-borda px-4 py-2.5 font-titulo text-lg font-extrabold uppercase tracking-tight">
          Convidados · {r.convidados.length}
        </h2>
        {GRUPOS.map((g) => {
          const lista = r.convidados.filter((c) => c.resposta === g.resposta);
          return (
            <div key={g.resposta} className="border-b border-borda last:border-b-0">
              <h3 className="rotulo flex items-center gap-2 px-4 pb-1 pt-3 font-bold">
                <span aria-hidden="true" className={`size-2.5 ${g.marca}`} />
                {g.titulo} · {lista.length}
              </h3>
              {lista.length === 0 ? (
                <p className="px-4 pb-3 text-sm text-suave">Ninguém.</p>
              ) : (
                <ul className="pb-2">
                  {lista.map((c) => (
                    <li key={c.contaId} className="flex min-h-11 items-center gap-3 px-4 py-1">
                      <Avatar pessoa={{ id: c.contaId, nome: c.nome }} tamanho="sm" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-bold">
                          {c.nome}
                          {c.contaId === sessao.conta.id && " (você)"}
                        </span>
                        {nomeDoComite.has(c.origem) && <span className="block truncate text-xs text-suave">{nomeDoComite.get(c.origem)}</span>}
                        {c.contaId === r.criadoPor ? <SeloDeOrganizador /> : c.resposta === "pendente" && <Alcance acesso={c.acesso} telegram={c.telegram} />}
                      </span>
                      {c.respondidoPor === "telegram" && (
                        <span title="Respondeu pelo Telegram" className="text-suave">
                          <TbBrandTelegram size={16} aria-label="Respondeu pelo Telegram" role="img" />
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </section>
    </div>
  );
}
