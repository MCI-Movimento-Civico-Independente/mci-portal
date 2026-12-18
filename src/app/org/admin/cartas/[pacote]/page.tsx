import Link from "next/link";
import { notFound } from "next/navigation";
import { TbChevronLeft, TbEye, TbEyeOff, TbTrash } from "react-icons/tb";
import { FormEditarPacote, FormNovaCarta, TextoEditavelDaCarta } from "@/components/admin/FormCartas";
import { PainelDaPrevia, PreviaDeCartasProvider } from "@/components/admin/PreviaDeCartas";
import { BotaoAcao } from "@/components/ui/BotaoAcao";
import { Card } from "@/components/ui/Card";
import { exigirAdminNaPagina } from "@/lib/auth/exigir";
import { cartasDoPacoteAdmin, pacoteAdmin, type CartaAdmin } from "@/lib/jogos/cartas-admin";
import { alternarCartaAction, alternarPacoteAction, excluirCartaAction } from "../acoes";

export const metadata = { title: "Pacote de cartas · Administração · MCi" };

const SLUG = /^[a-z0-9-]{1,40}$/;

function ListaDeCartas({ titulo, cartas, tipo }: { titulo: string; cartas: CartaAdmin[]; tipo: "pauta" | "resposta" }) {
  return (
    <Card>
      <h2 className="mb-2 text-lg font-bold">
        {titulo} <span className="rotulo text-[11px] text-suave">({cartas.filter((c) => c.ativa).length})</span>
      </h2>
      <ul>
        {cartas.map((c) => (
          <li key={c.id} className={`flex items-start gap-1 border-b border-borda py-1 last:border-b-0 ${c.ativa ? "" : "opacity-50"}`}>
            <TextoEditavelDaCarta id={c.id} texto={c.texto} tipo={tipo} />
            <BotaoAcao acao={alternarCartaAction.bind(null, c.id, !c.ativa)} rotulo={c.ativa ? "Desativar carta" : "Ativar carta"} titulo={c.ativa ? "Desativar carta" : "Ativar carta"}>
              {c.ativa ? <TbEye size={16} aria-hidden="true" /> : <TbEyeOff size={16} aria-hidden="true" />}
            </BotaoAcao>
            <BotaoAcao acao={excluirCartaAction.bind(null, c.id)} aviso={`Excluir a carta "${c.texto.slice(0, 60)}"? Não dá para desfazer.`} perigo rotulo="Excluir carta" titulo="Excluir carta">
              <TbTrash size={16} aria-hidden="true" />
            </BotaoAcao>
          </li>
        ))}
        {!cartas.length && <li className="text-sm text-suave">Nenhuma carta ainda.</li>}
      </ul>
    </Card>
  );
}

export default async function PacoteAdminPage({ params }: { params: Promise<{ pacote: string }> }) {
  const { pacote: slug } = await params;
  await exigirAdminNaPagina(`/org/admin/cartas/${encodeURIComponent(slug)}`);
  if (!SLUG.test(slug)) notFound();
  const [pacote, cartas] = await Promise.all([pacoteAdmin(slug), cartasDoPacoteAdmin(slug)]);
  if (!pacote) notFound();

  return (
    <PreviaDeCartasProvider>
    <div className="flex flex-col gap-6">
    <div className="flex max-w-[48rem] flex-col gap-6">
      <Link href="/org/admin/cartas" className="inline-flex min-h-11 w-fit items-center gap-1 rotulo text-marca-texto hover:underline">
        <TbChevronLeft size={14} aria-hidden="true" />
        Cartas dos jogos
      </Link>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-titulo text-3xl font-black uppercase tracking-tight md:text-4xl">{pacote.nome.replace(/\s*\(\+18\)\s*/, "")}</h1>
        {pacote.nome.includes("+18") && <span className="rotulo bg-marca px-2 py-1 text-[10px] text-sobre-marca">+18</span>}
        <div className="ml-auto flex items-center gap-1 text-sm">
          {pacote.ativo ? "Ativo" : "Desativado"}
          <BotaoAcao acao={alternarPacoteAction.bind(null, pacote.slug, !pacote.ativo)} rotulo={pacote.ativo ? "Desativar pacote" : "Ativar pacote"} titulo={pacote.ativo ? "Desativar pacote" : "Ativar pacote"}>
            {pacote.ativo ? <TbEye size={16} aria-hidden="true" /> : <TbEyeOff size={16} aria-hidden="true" />}
          </BotaoAcao>
        </div>
      </div>

    </div>
    <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-[minmax(0,48rem)_auto]">
    <div className="flex min-w-0 flex-col gap-6">
      <Card>
        <h2 className="mb-3 text-lg font-bold">Nova carta</h2>
        <FormNovaCarta pacote={pacote.slug} />
      </Card>

      <ListaDeCartas titulo="Pautas" tipo="pauta" cartas={cartas.filter((c) => c.tipo === "pauta")} />
      <ListaDeCartas titulo="Respostas" tipo="resposta" cartas={cartas.filter((c) => c.tipo === "resposta")} />

      <Card>
        <h2 className="mb-3 text-lg font-bold">Dados do pacote</h2>
        <FormEditarPacote slug={pacote.slug} nome={pacote.nome} descricao={pacote.descricao} />
      </Card>
    </div>
    <PainelDaPrevia />
    </div>
    </div>
    </PreviaDeCartasProvider>
  );
}
