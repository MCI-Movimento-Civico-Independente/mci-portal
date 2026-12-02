import Link from "next/link";
import { TbArrowUpRight } from "react-icons/tb";
import { Card } from "@/components/ui/Card";
import { EtiquetaStatus } from "@/components/ui/EtiquetaStatus";
import { COTA_ORGANIZACAO } from "@/lib/limites";
import { formatarTamanho } from "@/lib/paginas/arquivos-tipos";
import type { Sessao } from "@/lib/auth/sessao";
import { formatarPrazo } from "@/lib/datas";
import type { Proximo, Saudacao } from "@/lib/inicio";
import type { ComiteResumo } from "@/lib/organizacao";
import type { TarefaDb } from "@/lib/tarefas";
import { CartaoComite } from "./CartaoComite";
import { EstadoVazio } from "@/components/ui/EstadoVazio";

type Props = {
  primeiroNome: string;
  nivel: Sessao["nivel"];
  /** Tarefas em aberto do usuário (a lista mostra as 4 primeiras). */
  abertas: TarefaDb[];
  comites: ComiteResumo[];
  hoje: string;
  saudacao: Saudacao;
  /** Reuniões dos próximos 7 dias; null se não deu para ler (a frase não fala delas). */
  reunioes: number | null;
  proximos: Proximo[];
  /** Só para admins, e só acima de 800 MB: bytes em uso. */
  espacoUsado?: number | null;
};

const fraseDasReunioes = (n: number) =>
  `${n === 0 ? "nenhuma reunião" : n === 1 ? "1 reunião" : `${n} reuniões`} nos próximos 7 dias`;

const titulo2 = "font-titulo text-xl font-extrabold uppercase tracking-tight md:text-2xl";

/** Conteúdo da página Início (recebe os dados prontos, sem consultar nada). */
export function InicioView({ primeiroNome, nivel, abertas, comites, hoje, saudacao, reunioes, proximos, espacoUsado }: Props) {
  const tarefas = abertas.slice(0, 4);

  return (
    <div className="flex flex-col gap-5 md:gap-7">
      {espacoUsado != null && (
        <Link href="/org/admin/armazenamento" role="status" className="flex flex-wrap items-center justify-between gap-2 bg-ouro p-4 text-sobre-ouro hover:opacity-90">
          <span className="text-sm font-bold">
            {espacoUsado >= COTA_ORGANIZACAO.bloqueioBytes
              ? "O espaço da organização está quase cheio: os envios de arquivos estão bloqueados."
              : "O espaço da organização passou de 800 MB."}{" "}
            {formatarTamanho(espacoUsado)} de 1 GB em uso.
          </span>
          <span className="rotulo inline-flex items-center gap-1 font-bold">
            Ver armazenamento <TbArrowUpRight size={15} aria-hidden="true" />
          </span>
        </Link>
      )}
      {/* Boas-vindas: bloco preto, disco laranja recortado e meio-tom amarelo (manual). */}
      <section className="relative overflow-hidden bg-bloco px-6 py-8 text-sobre-bloco md:px-10 md:py-10">
        <div aria-hidden="true" className="absolute -right-16 -top-24 size-56 rounded-full bg-marca md:-right-24 md:-top-28 md:size-[420px]" />
        <div aria-hidden="true" className="meio-tom absolute bottom-0 right-6 hidden size-44 text-ouro md:block" />
        <div className="relative">
          <p className="rotulo-barras text-ouro">
            <span className="md:hidden">{saudacao.dataCurta}</span>
            <span className="hidden md:inline">{saudacao.data}</span>
          </p>
          <h1 className="mt-3 font-titulo text-[34px] font-black uppercase leading-none tracking-tight md:text-5xl">
            {saudacao.periodo},{" "}
            <span className="font-serif text-[1.15em] font-normal normal-case italic">{primeiroNome}.</span>
          </h1>
          <p className="mt-3 max-w-md text-base leading-snug opacity-90 md:text-lg">
            Você tem {abertas.length} {abertas.length === 1 ? "tarefa em aberto" : "tarefas em aberto"}
            {reunioes !== null && ` e ${fraseDasReunioes(reunioes)}`}.
          </p>
          <Link
            href="/org/tarefas"
            className="mt-5 inline-flex min-h-11 items-center gap-2 border-2 border-sobre-bloco bg-sobre-bloco px-5 text-sm font-bold text-bloco hover:bg-transparent hover:text-sobre-bloco"
          >
            Ver minhas tarefas
            <TbArrowUpRight size={17} aria-hidden="true" />
          </Link>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-[1fr_385px] md:gap-7">
        {/* Nível: cartão amarelo chapado, como no manual. */}
        <section
          aria-labelledby="titulo-nivel"
          className="self-start border-2 border-ouro bg-ouro p-5 text-sobre-ouro md:col-start-2 md:row-start-1 md:p-6"
        >
          <p className="rotulo-barras">Seu nível</p>
          <div className="mt-2 flex items-end justify-between gap-4">
            <h2 id="titulo-nivel" className="font-titulo text-4xl font-black uppercase leading-none tracking-tight">
              {nivel.nome}
            </h2>
            <span className="font-impacto text-7xl leading-[0.8]">{nivel.numero}</span>
          </div>
          <div
            role="progressbar"
            aria-label={nivel.proximo ? `Progresso para ${nivel.proximo}` : "Nível máximo"}
            aria-valuenow={Math.round(nivel.progresso * 100)}
            aria-valuemin={0}
            aria-valuemax={100}
            className="mt-5 h-2.5 bg-sobre-ouro/25"
          >
            <div className="h-full bg-sobre-ouro" style={{ width: `${nivel.progresso * 100}%` }} />
          </div>
          <p className="rotulo mt-3 font-bold">
            {nivel.proximo ? `Faltam ${nivel.xpFaltando} para ${nivel.proximo}` : "Você chegou ao nível máximo"}
          </p>
        </section>

        {/* Minhas tarefas */}
        <Card className="md:col-start-1 md:row-span-2 md:row-start-1">
          <div className="flex items-baseline justify-between">
            <h2 className={titulo2}>Minhas tarefas</h2>
            <Link href="/org/tarefas" className="rotulo inline-flex min-h-11 items-center text-marca-texto underline hover:text-texto">
              Todas
            </Link>
          </div>
          {tarefas.length === 0 ? (
            <div className="mt-3 border-t-2 border-borda pt-4">
              <EstadoVazio titulo="Nada em aberto para você." acao={{ href: "/org/tarefas?nova=1", rotulo: "Criar tarefa" }} compacto>
                Quando alguém passar uma tarefa para você, ela aparece aqui.
              </EstadoVazio>
            </div>
          ) : (
            <ul className="mt-1 border-t-2 border-borda">
              {tarefas.map((t) => {
                const atrasada = !!t.prazo && t.prazo < hoje;
                return (
                  <li key={t.id} className="flex items-center gap-3 border-b border-borda py-3.5 last:border-b-0 hover:bg-sutil md:-mx-2 md:px-2">
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/org/tarefas?tarefa=${t.id}`}
                        className="block text-[15px] font-semibold leading-snug hover:text-marca-texto hover:underline"
                      >
                        {t.titulo}
                      </Link>
                      <p className={`rotulo mt-1 ${atrasada ? "font-bold text-marca-texto" : "text-suave"}`}>
                        {formatarPrazo(t.prazo, hoje)}
                      </p>
                    </div>
                    <EtiquetaStatus status={t.status} />
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        {/* Próximos: só no desktop */}
        <Card className="hidden md:col-start-2 md:row-start-2 md:block">
          <h2 className={titulo2}>Próximos</h2>
          {proximos.length === 0 && <p className="mt-4 text-sm text-suave">Nada marcado nos próximos 7 dias.</p>}
          <ul className="mt-4 flex flex-col gap-3 empty:hidden">
            {proximos.map((e) => (
              <li key={e.id}>
                <Link href={e.href} className="group flex items-center gap-4">
                  <span
                    className={`flex size-14 shrink-0 flex-col items-center justify-center leading-none ${
                      e.tipo === "debate" ? "bg-roxo text-sobre-roxo" : "bg-azul text-sobre-azul"
                    }`}
                  >
                    <span className="rotulo text-[9px]">{e.diaSemana}</span>
                    <span className="mt-0.5 font-impacto text-2xl">{e.dia}</span>
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold group-hover:text-marca-texto group-hover:underline">{e.titulo}</span>
                    <span className="block text-xs text-suave">{e.detalhe}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      {/* Comitês */}
      <section aria-labelledby="titulo-comites">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 id="titulo-comites" className="font-titulo text-2xl font-black uppercase tracking-tight">
            Comitês
          </h2>
          <Link href="/org/projetos" className="rotulo inline-flex min-h-11 items-center text-marca-texto underline hover:text-texto">
            Ver projetos
          </Link>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {comites.map((c, i) => (
            <CartaoComite key={c.slug} comite={c} indice={i} />
          ))}
        </div>
      </section>
    </div>
  );
}
