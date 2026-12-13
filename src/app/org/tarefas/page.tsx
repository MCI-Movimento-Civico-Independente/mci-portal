import { exigirOrgNaPagina } from "@/lib/auth/exigir";
import { Suspense } from "react";
import { TbPlus } from "react-icons/tb";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CartaoTarefa } from "@/components/tarefas/CartaoTarefa";
import { JanelasTarefa } from "@/components/tarefas/JanelasTarefa";
import { PorProjeto } from "@/components/tarefas/PorProjeto";
import { TabelaTarefas } from "@/components/tarefas/TabelaTarefas";
import { Botao } from "@/components/ui/Botao";
import { Card } from "@/components/ui/Card";
import { hojeSP } from "@/lib/datas";
import { listarCamposPersonalizados } from "@/lib/campos-personalizados";
import { listarFormularios } from "@/lib/formularios";
import { listarGrupos } from "@/lib/grupos";
import { comitesBasicos, projetosBasicos, projetosComResumo } from "@/lib/organizacao";
import { listarTarefas, membrosOrg, tarefaPorId, type TarefaDb } from "@/lib/tarefas";
import { STATUS_OPCOES } from "@/lib/tarefas-campos";
import { EstadoVazio } from "@/components/ui/EstadoVazio";

export const metadata = { title: "Tarefas · MCi" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** "projeto" é a visão padrão e não aparece na URL. */
type Vista = "projeto" | "lista" | "quadro";

function Aba({ href, ativa, children }: { href: string; ativa: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={ativa ? "page" : undefined}
      className={`rotulo inline-flex min-h-11 items-center border-2 px-4 font-bold ${
        ativa
          ? "border-inverso bg-inverso text-sobre-inverso"
          : "border-borda-forte text-texto hover:border-inverso hover:bg-inverso hover:text-sobre-inverso"
      }`}
    >
      {children}
    </Link>
  );
}

export default async function TarefasPage({
  searchParams,
}: {
  searchParams: Promise<{ vista?: string; quem?: string; tarefa?: string; nova?: string; comite?: string; projeto?: string; pessoa?: string }>;
}) {
  const sessao = await exigirOrgNaPagina("/org/tarefas");

  const { vista, quem, tarefa: tarefaId, comite: comiteParam, projeto: projetoParam, pessoa: pessoaParam } = await searchParams;
  const atual: Vista = vista === "quadro" || vista === "lista" ? vista : "projeto";
  const quadro = atual === "quadro";
  const todas = quem === "todas";

  const [membros, comites, projetos, formularios, camposPersonalizados, grupos] = await Promise.all([
    membrosOrg(),
    comitesBasicos(),
    projetosBasicos(),
    listarFormularios(),
    listarCamposPersonalizados(),
    listarGrupos(),
  ]);
  // Só aceita filtros que existem de verdade.
  const comite = comites.find((c) => c.slug === comiteParam)?.slug;
  const projeto = projetos.find((p) => p.id === projetoParam)?.id;
  // "Ver tarefas desta pessoa" (cartão da menção).
  const pessoa = membros.find((m) => m.id === pessoaParam);

  // Query que a janela da tarefa conserva ao abrir e ao fechar.
  const montarQs = (v: Vista, t: boolean, comPessoa = true) =>
    new URLSearchParams({
      ...(pessoa && comPessoa ? { pessoa: pessoa.id } : {}),
      ...(v === "projeto" ? {} : { vista: v }),
      ...(t ? { quem: "todas" } : {}),
      ...(comite ? { comite } : {}),
      ...(projeto ? { projeto } : {}),
    }).toString();
  const qs = montarQs(atual, todas);
  const base = `/org/tarefas${qs ? `?${qs}` : ""}`;
  const semFiltrosQs = new URLSearchParams({ ...(atual === "projeto" ? {} : { vista: atual }), ...(todas ? { quem: "todas" } : {}) }).toString();
  const semFiltros = `/org/tarefas${semFiltrosQs ? `?${semFiltrosQs}` : ""}`;
  const href = (v: Vista, t: boolean, comPessoa = true) => {
    const p = montarQs(v, t, comPessoa);
    return `/org/tarefas${p ? `?${p}` : ""}`;
  };

  const [tarefas, aberta, resumos] = await Promise.all([
    listarTarefas({ executorId: pessoa?.id ?? (todas ? undefined : sessao.conta.id), comite, projetoId: projeto }),
    tarefaId && UUID.test(tarefaId) ? tarefaPorId(tarefaId) : Promise.resolve(null),
    // Nome, comitê e progresso de cada projeto; só a visão por projeto usa.
    atual === "projeto" ? projetosComResumo() : Promise.resolve([]),
  ]);
  if (tarefaId && !aberta) notFound();
  const hoje = hojeSP();

  const emAberto = tarefas.filter((t) => t.status !== "concluida");
  const concluidas = tarefas.filter((t) => t.status === "concluida");
  const novaTarefaHref = `/org/tarefas?${qs ? `${qs}&` : ""}nova=1`;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-titulo font-black uppercase tracking-tight text-3xl md:text-4xl">
          {pessoa ? `Tarefas de ${pessoa.nome?.trim() || "membro"}` : todas ? "Todas as tarefas" : "Minhas tarefas"}
        </h1>
        <Botao href={novaTarefaHref} local>
          <TbPlus size={16} aria-hidden="true" />
          Nova tarefa
        </Botao>
      </div>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <nav aria-label="Quem" className="flex gap-2">
          <Aba href={href(atual, false, false)} ativa={!todas && !pessoa}>
            Minhas
          </Aba>
          <Aba href={href(atual, true, false)} ativa={todas && !pessoa}>
            Todas
          </Aba>
        </nav>
        <nav aria-label="Visualização" className="flex gap-2">
          <Aba href={href("projeto", todas)} ativa={atual === "projeto"}>
            Por projeto
          </Aba>
          <Aba href={href("lista", todas)} ativa={atual === "lista"}>
            Lista
          </Aba>
          <Aba href={href("quadro", todas)} ativa={quadro}>
            Quadro
          </Aba>
        </nav>
      </div>

      {atual === "projeto" ? (
        (comite || projeto) && (
          <p className="flex flex-wrap items-center gap-x-3 text-sm text-suave">
            Filtrando por {[comites.find((c) => c.slug === comite)?.nome, projetos.find((p) => p.id === projeto)?.nome].filter(Boolean).join(" · ")}
            <Link href={semFiltros} className="inline-flex min-h-11 items-center font-bold text-marca-texto underline">
              Limpar filtros
            </Link>
          </p>
        )
      ) : (
        <form method="get" action="/org/tarefas" className="flex flex-wrap items-end gap-3">
          <input type="hidden" name="vista" value={atual} />
          {todas && <input type="hidden" name="quem" value="todas" />}
          {pessoa && <input type="hidden" name="pessoa" value={pessoa.id} />}
          <label className="flex flex-col gap-1 text-xs font-bold">
            Comitê
            <select name="comite" defaultValue={comite ?? ""} className="min-h-11 w-64 max-w-full rounded-lg border border-borda bg-superficie px-2 text-sm font-medium hover:border-borda-forte">
              <option value="">Todos os comitês</option>
              {comites.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.nome}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-bold">
            Projeto
            <select name="projeto" defaultValue={projeto ?? ""} className="min-h-11 w-64 max-w-full rounded-lg border border-borda bg-superficie px-2 text-sm font-medium hover:border-borda-forte">
              <option value="">Todos os projetos</option>
              {projetos
                .filter((p) => p.status === "ativo" || p.id === projeto)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nome}
                  </option>
                ))}
            </select>
          </label>
          <Botao type="submit" variante="secundario">
            Filtrar
          </Botao>
          {(comite || projeto) && (
            <Link href={semFiltros} className="inline-flex min-h-11 items-center px-2 text-sm font-bold text-marca-texto underline">
              Limpar filtros
            </Link>
          )}
        </form>
      )}

      {atual === "projeto" ? (
        <PorProjeto
          tarefas={tarefas}
          projetos={resumos}
          comites={comites}
          hoje={hoje}
          qs={qs}
          mostrarExecutor={todas || !!pessoa}
          novaTarefaHref={novaTarefaHref}
        />
      ) : quadro ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {STATUS_OPCOES.map(({ valor, rotulo }) => {
            const itens: TarefaDb[] = tarefas.filter((t) => t.status === valor);
            return (
              <section key={valor} aria-label={rotulo} className="flex flex-col gap-3 rounded-2xl bg-sutil p-3">
                <h2 className="rotulo font-bold tracking-widest text-suave">
                  {rotulo} · {itens.length}
                </h2>
                <ul className="flex flex-col gap-3">
                  {itens.map((t) => (
                    <CartaoTarefa key={t.id} t={t} membros={membros} hoje={hoje} qs={qs} />
                  ))}
                </ul>
                {itens.length === 0 && <p className="px-1 text-sm text-suave">Nada por aqui.</p>}
              </section>
            );
          })}
        </div>
      ) : (
        <>
          <Card className="p-4 md:p-4">
            <h2 className="rotulo-barras text-suave">
              Em aberto · {emAberto.length}
            </h2>
            {emAberto.length === 0 ? (
              <div className="mt-3">
                <EstadoVazio titulo="Nenhuma tarefa em aberto." acao={{ href: novaTarefaHref, rotulo: "Criar tarefa" }} compacto>
                  Tarefas novas e as que passarem para você aparecem aqui.
                </EstadoVazio>
              </div>
            ) : (
              <div className="mt-3">
                <TabelaTarefas tarefas={emAberto} membros={membros} comites={comites} projetos={projetos} hoje={hoje} qs={qs} />
              </div>
            )}
          </Card>

          {concluidas.length > 0 && (
            <Card className="p-4 md:p-4">
              <h2 className="rotulo-barras text-suave">
                Concluídas · {concluidas.length}
              </h2>
              <div className="mt-3">
                <TabelaTarefas tarefas={concluidas} membros={membros} comites={comites} projetos={projetos} hoje={hoje} qs={qs} />
              </div>
            </Card>
          )}
        </>
      )}

      <Suspense fallback={null}>
        <JanelasTarefa
          tarefas={tarefas}
          inicial={aberta}
          membros={membros}
          comites={comites}
          projetos={projetos}
          formularios={formularios}
          grupos={grupos}
          camposPersonalizados={camposPersonalizados}
          caminho="/org/tarefas"
          base={base}
          qs={qs}
          euId={sessao.conta.id}
          souAdmin={sessao.conta.papel === "admin"}
          hoje={hoje}
        />
      </Suspense>
    </div>
  );
}
