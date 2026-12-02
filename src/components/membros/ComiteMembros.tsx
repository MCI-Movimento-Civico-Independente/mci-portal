"use client";

import { useState, useTransition } from "react";
import { TbPlus, TbSearch, TbTrash } from "react-icons/tb";
import { aceitarPedidosAction, adicionarMembroAction, buscarContasAction, mudarPapelNoComiteAction, removerMembroAction } from "@/app/org/membros/acoes";
import { Alcance } from "@/components/reunioes/SeletorDeConvidados";
import { campo } from "@/components/tarefas/estilos";
import { Avatar } from "@/components/ui/Avatar";
import type { Membro, PapelNoComite, Situacao } from "@/lib/comites/membros";

const botaoPequeno = "rotulo min-h-11 md:min-h-9 border-2 border-borda-forte px-2.5 text-[11px] font-bold hover:border-inverso disabled:opacity-50";

/** Um comitê: a lista de membros e, para quem coordena ou é admin, adicionar e remover. */
export function ComiteMembros({
  slug,
  nome,
  membros,
  podeGerir,
  souAdmin,
  aberto,
  aceitando,
}: {
  slug: string;
  nome: string;
  membros: Membro[];
  podeGerir: boolean;
  souAdmin: boolean;
  aberto: boolean;
  /** O comitê recebe pedidos da comunidade? null: a coluna ainda não existe (esconde o interruptor). */
  aceitando: boolean | null;
}) {
  const [aceita, setAceita] = useState(aceitando);
  const [busca, setBusca] = useState("");
  const [achadas, setAchadas] = useState<Situacao[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  const agir = (fazer: () => Promise<{ erro?: string }>, depois?: () => void) => {
    setErro(null);
    iniciar(async () => {
      const r = await fazer();
      if (r.erro) setErro(r.erro);
      else depois?.();
    });
  };
  const procurar = (e: React.FormEvent) => {
    e.preventDefault();
    setErro(null);
    iniciar(async () => {
      const r = await buscarContasAction(slug, busca);
      if (r.erro) setErro(r.erro);
      setAchadas(r.contas ?? null);
    });
  };
  const adicionar = (c: Situacao, papel: PapelNoComite) =>
    agir(
      () => adicionarMembroAction(slug, c.id, papel),
      () => setAchadas((lista) => lista?.filter((x) => x.id !== c.id) ?? null),
    );

  return (
    <details id={`comite-${slug}`} open={aberto} className="group scroll-mt-24 border-2 border-borda bg-superficie">
      <summary className="flex min-h-12 cursor-pointer flex-wrap items-center gap-x-3 px-4 py-2 hover:bg-sutil">
        <span aria-hidden="true" className="transition-transform group-open:rotate-90">
          ▸
        </span>
        <span className="min-w-0 flex-1 font-titulo text-base font-extrabold uppercase tracking-tight md:text-lg">{nome}</span>
        <span className="rotulo text-suave">
          {membros.length} {membros.length === 1 ? "membro" : "membros"}
        </span>
      </summary>

      <div className="border-t-2 border-borda">
        {souAdmin && aceita !== null && (
          <label className="flex min-h-12 cursor-pointer items-center justify-between gap-3 border-b border-borda px-4 py-2 text-sm">
            <span>
              <span className="font-bold">Aceitando pedidos</span>
              <span className="block text-xs text-suave">Desligado, o comitê some da lista de pedidos na comunidade.</span>
            </span>
            <input
              type="checkbox"
              role="switch"
              checked={aceita}
              disabled={pendente}
              onChange={(e) => {
                const novo = e.target.checked;
                agir(() => aceitarPedidosAction(slug, novo), () => setAceita(novo));
              }}
              className="size-6 shrink-0 accent-[var(--marca)]"
            />
          </label>
        )}
        {membros.length === 0 && <p className="px-4 py-3 text-sm text-suave">Ninguém neste comitê ainda.</p>}
        <ul>
          {membros.map((m) => {
            const coordena = m.papel === "coordenador";
            return (
              <li key={m.id} className="flex min-h-12 items-center gap-3 border-b border-borda px-4 py-2">
                <Avatar pessoa={m} tamanho="sm" />
                {/* No celular o nome ocupa a linha e os selos descem. */}
                <div className="flex min-w-0 flex-1 flex-col gap-1 md:flex-row md:items-center md:gap-3">
                  <span className="min-w-0 truncate text-sm font-bold md:flex-1">{m.nome}</span>
                  <div className="flex flex-wrap items-center gap-2 empty:hidden">
                    {coordena && <span className="rotulo bg-ouro px-1.5 py-0.5 text-[10px] font-bold text-sobre-ouro">Coordenação</span>}
                    <Alcance acesso={m.acesso} telegram={m.telegram} />
                    {souAdmin && (
                      <button
                        type="button"
                        disabled={pendente}
                        onClick={() => agir(() => mudarPapelNoComiteAction(slug, m.id, coordena ? "membro" : "coordenador"))}
                        className={botaoPequeno}
                      >
                        {coordena ? "Tirar da coordenação" : "Tornar coordenação"}
                      </button>
                    )}
                  </div>
                </div>
                {podeGerir && (souAdmin || !coordena) && (
                  <button
                    type="button"
                    disabled={pendente}
                    aria-label={`Remover ${m.nome} do ${nome}`}
                    title="Remover do comitê"
                    onClick={() => window.confirm(`Remover ${m.nome} do ${nome}?`) && agir(() => removerMembroAction(slug, m.id))}
                    className="flex size-11 items-center justify-center text-marca-texto hover:bg-marca-suave disabled:opacity-50"
                  >
                    <TbTrash size={16} aria-hidden="true" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>

        {podeGerir && (
          <div className="flex flex-col gap-2 p-4">
            <form onSubmit={procurar} className="flex gap-2">
              <input
                type="search"
                aria-label={`Buscar pessoa para o ${nome}`}
                placeholder="Nome de quem vai entrar"
                minLength={2}
                required
                value={busca}
                onChange={(e) => {
                  setBusca(e.target.value);
                  setAchadas(null);
                }}
                className={`${campo} min-w-0 flex-1`}
              />
              <button type="submit" disabled={pendente} className="flex min-h-11 items-center gap-2 border-2 border-inverso px-3 text-sm font-bold hover:bg-inverso hover:text-sobre-inverso disabled:opacity-50">
                <TbSearch size={16} aria-hidden="true" />
                Buscar
              </button>
            </form>
            {achadas?.length === 0 && <p className="text-sm text-suave">Ninguém de fora do comitê com esse nome. A pessoa precisa já ter conta (pelo bot ou pelo portal).</p>}
            {!!achadas?.length && (
              <ul className="border-2 border-borda">
                {achadas.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-borda px-3 py-1.5 last:border-b-0">
                    <Avatar pessoa={c} tamanho="sm" />
                    <span className="min-w-0 flex-1 basis-40 truncate text-sm font-bold">{c.nome}</span>
                    <Alcance acesso={c.acesso} telegram={c.telegram} />
                    <button type="button" disabled={pendente} onClick={() => adicionar(c, "membro")} className={`${botaoPequeno} inline-flex items-center gap-1`}>
                      <TbPlus size={13} aria-hidden="true" />
                      Adicionar
                    </button>
                    {souAdmin && (
                      <button type="button" disabled={pendente} onClick={() => adicionar(c, "coordenador")} className={botaoPequeno}>
                        Como coordenação
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {erro && (
          <p role="alert" className="px-4 pb-3 text-sm font-bold text-marca-texto">
            {erro}
          </p>
        )}
      </div>
    </details>
  );
}
