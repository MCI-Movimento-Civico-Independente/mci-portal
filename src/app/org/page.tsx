import { redirect } from "next/navigation";
import { InicioView } from "@/components/org/InicioView";
import { getSessao } from "@/lib/auth/sessao";
import { COTA_ORGANIZACAO } from "@/lib/limites";
import { usoGeral } from "@/lib/paginas/arquivos";
import { somarDias } from "@/lib/calendario";
import { hojeSP } from "@/lib/datas";
import { listarDebates } from "@/lib/debates";
import { quadradoDoDia, saudacaoDe, type Proximo } from "@/lib/inicio";
import { comitesComResumo } from "@/lib/organizacao";
import { minhasProximas } from "@/lib/reunioes/servidor";
import { partesEmBrasilia } from "@/lib/reunioes/tipos";
import { tarefasAbertasDe } from "@/lib/tarefas";

/** Quantos itens cabem em "Próximos". */
const NO_QUADRO = 4;

export default async function InicioPage() {
  const sessao = await getSessao();
  if (!sessao) redirect("/login?next=/org");
  const hoje = hojeSP();
  const [abertas, comites, reunioes, debates] = await Promise.all([
    tarefasAbertasDe(sessao.conta.id),
    comitesComResumo(),
    minhasProximas(sessao.conta.id),
    listarDebates(hoje, somarDias(hoje, 7)),
  ]);

  // Aviso só para admins: o espaço da organização passou de 800 MB.
  const espaco = sessao.souAdmin ? await usoGeral().catch(() => 0) : 0;

  const agora = partesEmBrasilia(new Date().toISOString());
  const proximos: Proximo[] = [
    ...(reunioes ?? []).map((r): Proximo => {
      const { data, hora } = partesEmBrasilia(r.inicioEm);
      const detalhe = [hora, r.local, r.resposta === "pendente" ? "responda se vai" : null].filter(Boolean).join(" · ");
      return { id: `reuniao-${r.id}`, href: `/org/reunioes/${r.id}`, tipo: "reuniao", ...quadradoDoDia(data), titulo: r.titulo, detalhe, quando: `${data} ${hora}` };
    }),
    // Os debates de hoje que já começaram ficam de fora.
    ...debates
      .filter((d) => `${d.de} ${d.hora}` >= `${agora.data} ${agora.hora}`)
      .map((d): Proximo => ({
        id: `debate-${d.id}`,
        href: `/org/calendario?mes=${d.de.slice(0, 7)}&dia=${d.de}`,
        tipo: "debate",
        ...quadradoDoDia(d.de),
        titulo: d.titulo,
        detalhe: `${d.hora} · debate`,
        quando: `${d.de} ${d.hora}`,
      })),
  ]
    .sort((a, b) => a.quando.localeCompare(b.quando))
    .slice(0, NO_QUADRO);

  return (
    <InicioView
      primeiroNome={sessao.primeiroNome}
      nivel={sessao.nivel}
      abertas={abertas}
      comites={comites}
      hoje={hoje}
      saudacao={saudacaoDe(new Date())}
      reunioes={reunioes?.length ?? null}
      proximos={proximos}
      espacoUsado={espaco >= COTA_ORGANIZACAO.avisoBytes ? espaco : null}
    />
  );
}
