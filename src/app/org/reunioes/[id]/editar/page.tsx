import { notFound, redirect } from "next/navigation";
import { FormReuniao } from "@/components/reunioes/FormReuniao";
import { getSessao } from "@/lib/auth/sessao";
import { hojeSP } from "@/lib/datas";
import { comitesBasicos } from "@/lib/organizacao";
import { pessoasConvidaveis, reuniaoPorId } from "@/lib/reunioes/servidor";
import { partesEmBrasilia, podeAlterar } from "@/lib/reunioes/tipos";

export const metadata = { title: "Alterar reunião · MCi" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function EditarReuniaoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const sessao = await getSessao();
  if (!sessao) redirect(`/login?next=/org/reunioes/${encodeURIComponent(id)}/editar`);
  if (!sessao.podeOrg) redirect("/comunidade");
  if (!UUID.test(id)) notFound();

  const [reuniao, pessoas, comites] = await Promise.all([reuniaoPorId(id), pessoasConvidaveis(), comitesBasicos()]);
  if (!reuniao) notFound();
  const quem = { contaId: sessao.conta.id, souAdmin: sessao.souAdmin };
  if (!podeAlterar(reuniao, quem) || reuniao.canceladaEm || reuniao.encerrada) {
    redirect(`/org/reunioes/${id}`);
  }
  // Quem foi convidado e depois saiu da organização e dos comitês continua na lista.
  const conhecidas = new Set(pessoas.map((p) => p.id));
  const forasteiras = reuniao.convidados
    .filter((c) => !conhecidas.has(c.contaId))
    .map((c) => ({ id: c.contaId, nome: c.nome, acesso: c.acesso, telegram: c.telegram, comites: [] }));

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5">
      <h1 className="font-titulo text-2xl font-black uppercase leading-none tracking-tight md:text-4xl">Alterar reunião</h1>
      <FormReuniao
        key={reuniao.inicioEm}
        id={id}
        inicial={{
          titulo: reuniao.titulo,
          ...partesEmBrasilia(reuniao.inicioEm),
          duracao: reuniao.duracao,
          local: reuniao.local ?? "",
          link: reuniao.link ?? "",
          pauta: reuniao.pauta,
          convidados: reuniao.convidados.map((c) => ({ contaId: c.contaId, origem: c.origem })),
        }}
        hoje={hojeSP()}
        pessoas={[...pessoas, ...forasteiras]}
        comites={comites}
        voltar={`/org/reunioes/${id}`}
        organizador={reuniao.criadoPor}
      />
    </div>
  );
}
