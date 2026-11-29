// Textos da tela de Início que dependem do dia e da hora. Sem "server-only": são funções puras.
const FUSO = "America/Sao_Paulo";

export type Saudacao = { data: string; dataCurta: string; periodo: "Bom dia" | "Boa tarde" | "Boa noite" };

export type Proximo = {
  id: string;
  href: string;
  tipo: "reuniao" | "debate";
  /** "Ter" e "24". */
  diaSemana: string;
  dia: string;
  titulo: string;
  detalhe: string;
  /** "AAAA-MM-DD HH:MM", para ordenar. */
  quando: string;
};

const semPonto = (t: string) => t.replace(/\./g, "");
const comMaiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

export function saudacaoDe(agora: Date): Saudacao {
  const texto = (opcoes: Intl.DateTimeFormatOptions) => agora.toLocaleDateString("pt-BR", { ...opcoes, timeZone: FUSO });
  const hora = Number(agora.toLocaleTimeString("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: FUSO }).slice(0, 2));
  const semana = comMaiuscula(texto({ weekday: "long" }).replace("-feira", ""));
  const curta = comMaiuscula(semPonto(texto({ weekday: "short" })));
  return {
    data: `${semana} · ${texto({ day: "numeric", month: "long" })}`,
    dataCurta: `${curta} · ${texto({ day: "numeric" })} ${semPonto(texto({ month: "short" }))}`,
    periodo: hora >= 5 && hora < 12 ? "Bom dia" : hora >= 12 && hora < 18 ? "Boa tarde" : "Boa noite",
  };
}

/** Dia da semana curto e número do dia, para o quadradinho dos "Próximos". */
export function quadradoDoDia(dia: string): { diaSemana: string; dia: string } {
  const semana = new Date(`${dia}T12:00:00Z`).toLocaleDateString("pt-BR", { weekday: "short", timeZone: "UTC" });
  return { diaSemana: comMaiuscula(semPonto(semana)), dia: dia.slice(8, 10) };
}
