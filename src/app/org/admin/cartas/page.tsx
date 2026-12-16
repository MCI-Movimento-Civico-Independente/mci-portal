import Link from "next/link";
import { TbChevronLeft, TbChevronRight, TbEye, TbEyeOff } from "react-icons/tb";
import { FormNovoPacote } from "@/components/admin/FormCartas";
import { BotaoAcao } from "@/components/ui/BotaoAcao";
import { Card } from "@/components/ui/Card";
import { exigirAdminNaPagina } from "@/lib/auth/exigir";
import { listarPacotesAdmin } from "@/lib/jogos/cartas-admin";
import { alternarPacoteAction } from "./acoes";

export const metadata = { title: "Cartas dos jogos · Administração · MCi" };

export default async function CartasAdminPage() {
  await exigirAdminNaPagina("/org/admin/cartas");
  const pacotes = await listarPacotesAdmin();

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <Link href="/org/admin" className="inline-flex min-h-11 w-fit items-center gap-1 rotulo text-marca-texto hover:underline">
        <TbChevronLeft size={14} aria-hidden="true" />
        Administração
      </Link>
      <div>
        <h1 className="font-titulo text-3xl font-black uppercase tracking-tight md:text-4xl">Cartas dos jogos</h1>
        <p className="mt-2 text-sm text-suave">Pacotes do Plenário do Absurdo. Pacote desativado some da criação de salas; as salas que já estão jogando continuam com as cartas que pegaram.</p>
      </div>

      <Card>
        <ul>
          {pacotes.map((p) => (
            <li key={p.slug} className={`flex flex-wrap items-center gap-2 border-b border-borda py-3 last:border-b-0 ${p.ativo ? "" : "opacity-60"}`}>
              <Link href={`/org/admin/cartas/${p.slug}`} className="group flex min-h-11 min-w-0 flex-1 basis-64 flex-col justify-center hover:text-marca-texto">
                <span className="flex items-center gap-2 font-bold">
                  {p.nome.replace(/\s*\(\+18\)\s*/, "")}
                  {p.nome.includes("+18") && <span className="rotulo bg-marca px-1.5 py-0.5 text-[9px] text-sobre-marca">+18</span>}
                  {!p.ativo && <span className="rotulo border border-borda-forte px-1.5 py-0.5 text-[9px]">Desativado</span>}
                  <TbChevronRight size={14} aria-hidden="true" className="opacity-0 group-hover:opacity-100" />
                </span>
                <span className="rotulo text-[10px] text-suave">
                  {p.pautas} pautas · {p.respostas} respostas{p.desativadas ? ` · ${p.desativadas} desativadas` : ""}
                </span>
              </Link>
              <BotaoAcao acao={alternarPacoteAction.bind(null, p.slug, !p.ativo)} rotulo={p.ativo ? `Desativar ${p.nome}` : `Ativar ${p.nome}`} titulo={p.ativo ? "Desativar pacote" : "Ativar pacote"}>
                {p.ativo ? <TbEye size={16} aria-hidden="true" /> : <TbEyeOff size={16} aria-hidden="true" />}
              </BotaoAcao>
            </li>
          ))}
          {!pacotes.length && <li className="text-sm text-suave">Nenhum pacote ainda.</li>}
        </ul>
      </Card>

      <Card>
        <h2 className="mb-3 text-lg font-bold">Novo pacote</h2>
        <FormNovoPacote />
      </Card>
    </div>
  );
}
