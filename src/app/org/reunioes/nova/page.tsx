import { redirect } from "next/navigation";
import { FormReuniao } from "@/components/reunioes/FormReuniao";
import { getSessao } from "@/lib/auth/sessao";
import { dataValida, hojeSP } from "@/lib/datas";
import { comitesBasicos } from "@/lib/organizacao";
import { pessoasConvidaveis } from "@/lib/reunioes/servidor";
import { ORIGEM_AVULSA } from "@/lib/reunioes/tipos";

export const metadata = { title: "Nova reunião · MCi" };

export default async function NovaReuniaoPage({ searchParams }: { searchParams: Promise<{ dia?: string }> }) {
  const sessao = await getSessao();
  if (!sessao) redirect("/login?next=/org/reunioes/nova");
  if (!sessao.podeOrg) redirect("/comunidade");

  const { dia } = await searchParams;
  const hoje = hojeSP();
  const data = dia && dataValida(dia) && dia >= hoje ? dia : hoje;
  const [pessoas, comites] = await Promise.all([pessoasConvidaveis(), comitesBasicos()]);
  const voltar = `/org/calendario?mes=${data.slice(0, 7)}&dia=${data}`;

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5">
      <h1 className="font-titulo text-2xl font-black uppercase leading-none tracking-tight md:text-4xl">Nova reunião</h1>
      <FormReuniao
        // Voltar a esta tela por outro dia recomeça o formulário.
        key={data}
        id={null}
        inicial={{
          titulo: "",
          data,
          hora: "19:00",
          duracao: 60,
          local: "",
          link: "",
          pauta: "",
          // Quem agenda já vem marcado; dá para desmarcar.
          convidados: [{ contaId: sessao.conta.id, origem: ORIGEM_AVULSA }],
        }}
        hoje={hoje}
        pessoas={pessoas}
        comites={comites}
        voltar={voltar}
      />
    </div>
  );
}
