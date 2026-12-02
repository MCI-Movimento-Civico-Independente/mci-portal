// Miniaturas desenhadas com as cores do sistema, só para o passeio de boas-vindas. Não mostram
// dados de ninguém e são decorativas (o texto do passo diz tudo o que elas mostram).

const moldura = "pointer-events-none select-none overflow-hidden border-2 border-borda bg-superficie p-3 text-left";
const linha = "h-2 bg-borda";

/** Página estilo Notion: título, texto, lista de marcar e uma tarefa citada com "{". */
export function MiniPagina() {
  return (
    <div aria-hidden="true" className={moldura}>
      <div className="h-4 w-2/3 bg-inverso" />
      <div className="mt-3 flex flex-col gap-1.5">
        <div className={`${linha} w-full`} />
        <div className={`${linha} w-5/6`} />
      </div>
      <div className="mt-3 flex flex-col gap-2">
        {[true, false].map((feito, i) => (
          <div key={i} className="flex items-center gap-2">
            <span className={`size-3.5 shrink-0 border-2 border-inverso ${feito ? "bg-verde" : ""}`} />
            <div className={`${linha} ${feito ? "w-1/2" : "w-2/5"}`} />
          </div>
        ))}
      </div>
      <div className="mt-3 flex items-center gap-2 border border-borda-forte bg-menu px-2 py-1.5 text-[11px]">
        <span className="font-mono font-bold">T-12</span>
        <span className="min-w-0 flex-1 truncate">Revisar o estatuto</span>
        <span className="shrink-0 bg-ouro px-1.5 py-0.5 font-bold text-sobre-ouro">Em andamento</span>
      </div>
      <p className="mt-2 font-mono text-[10px] text-suave">digite { "{" } para citar uma tarefa · @ para marcar alguém</p>
    </div>
  );
}

/** Cronograma (Gantt): barras de início a prazo, a linha de hoje e uma dependência. */
export function MiniCronograma() {
  const barras = [
    { rotulo: "Planejar", de: 2, largura: 30, cor: "bg-verde" },
    { rotulo: "Produzir", de: 28, largura: 38, cor: "bg-ouro" },
    { rotulo: "Publicar", de: 62, largura: 28, cor: "bg-azul" },
  ];
  return (
    <div aria-hidden="true" className={moldura}>
      <div className="flex justify-between font-mono text-[10px] text-suave">
        <span>NOV</span>
        <span>DEZ</span>
        <span>JAN</span>
      </div>
      <div className="relative mt-2 flex flex-col gap-2.5 border-t border-borda pt-2.5">
        <span className="absolute inset-y-0 left-[45%] w-0.5 bg-marca" />
        {barras.map((b) => (
          <div key={b.rotulo} className="relative h-5">
            <span className={`absolute inset-y-0 flex items-center px-1.5 text-[10px] font-bold text-sobre-ouro ${b.cor} ${b.cor === "bg-verde" || b.cor === "bg-azul" ? "text-sobre-verde" : ""}`} style={{ left: `${b.de}%`, width: `${b.largura}%` }}>
              {b.rotulo}
            </span>
          </div>
        ))}
      </div>
      <p className="mt-2 font-mono text-[10px] text-suave">a linha laranja é hoje · arraste uma barra para mudar as datas</p>
    </div>
  );
}

/** Visão geral: uma "bateria" por grupo, dividida pelo status das tarefas. */
export function MiniVisaoGeral() {
  const baterias = [
    { nome: "Planejamento", pct: 100, partes: [{ c: "bg-verde", n: 4 }] },
    { nome: "Produção", pct: 40, partes: [{ c: "bg-verde", n: 2 }, { c: "bg-ouro", n: 2 }, { c: "bg-inverso", n: 1 }] },
  ];
  return (
    <div aria-hidden="true" className={moldura}>
      <div className="flex flex-col gap-3">
        {baterias.map((b) => (
          <div key={b.nome}>
            <div className="flex items-end justify-between">
              <span className="text-xs font-extrabold uppercase">{b.nome}</span>
              <span className="font-impacto text-xl leading-none">{b.pct}%</span>
            </div>
            <div className="mt-1 flex h-5 gap-px bg-borda">
              {b.partes.map((p, i) => (
                <span key={i} className={`flex items-center justify-center font-mono text-[10px] font-bold text-sobre-verde ${p.c} ${p.c === "bg-ouro" ? "text-sobre-ouro" : ""} ${p.c === "bg-inverso" ? "text-sobre-inverso" : ""}`} style={{ flexGrow: p.n, flexBasis: 0 }}>
                  {p.n}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 font-mono text-[10px] text-suave">
        <span className="border border-borda px-2 py-1.5">ATRASADAS · 0</span>
        <span className="border border-borda px-2 py-1.5">PRÓXIMAS · 4</span>
      </div>
    </div>
  );
}

/** Tabela: uma tarefa por linha, com status, executor e prazo à vista. */
export function MiniTabela() {
  const linhas = [
    { t: "Revisar o estatuto", s: "Em andamento", c: "bg-ouro text-sobre-ouro", p: "05/12" },
    { t: "Manual da marca", s: "Em revisão", c: "bg-marca text-sobre-marca", p: "06/12" },
    { t: "Convidar membros", s: "Concluída", c: "bg-verde text-sobre-verde", p: "01/12" },
  ];
  return (
    <div aria-hidden="true" className={moldura}>
      <div className="grid grid-cols-[1fr_5.5rem_2.5rem] gap-2 border-b-2 border-borda pb-1 font-mono text-[10px] font-bold text-suave">
        <span>TAREFA</span>
        <span>STATUS</span>
        <span>PRAZO</span>
      </div>
      {linhas.map((l) => (
        <div key={l.t} className="grid grid-cols-[1fr_5.5rem_2.5rem] items-center gap-2 border-b border-borda py-1.5 text-[11px]">
          <span className="truncate">{l.t}</span>
          <span className={`truncate px-1.5 py-0.5 text-center text-[10px] font-bold ${l.c}`}>{l.s}</span>
          <span className="font-mono text-[10px]">{l.p}</span>
        </div>
      ))}
      <p className="mt-2 font-mono text-[10px] text-suave">clique numa célula para editar · filtre, agrupe e exporte</p>
    </div>
  );
}
