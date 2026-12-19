import { Mesa } from "@/components/jogos/plenario/Mesa";
import { MesaJabuti } from "@/components/jogos/jabuti/MesaJabuti";
import { MesaStop } from "@/components/jogos/stop/MesaStop";
import { visaoDe } from "@/lib/jogos/plenario/motor";
import * as Jabuti from "@/lib/jogos/jabuti/motor";
import * as Stop from "@/lib/jogos/stop/motor";
import { fotosDosJogadores, type EstadoBase, type Sala } from "@/lib/jogos/servidor";
import type { Jogador } from "@/lib/jogos/jogador";

// A mesa certa para o jogo da sala. Usada pela sala da comunidade (membros) e pela página
// pública /jogar/<código> (convidados).

export async function SalaDoJogo({ sala, jogador, voltar }: { sala: Sala<EstadoBase>; jogador: Jogador; voltar?: string }) {
  const eu = jogador.id;
  const souJogador = sala.estado.jogadores.some((j) => j.id === eu && j.ativo);
  const fotos = souJogador ? await fotosDosJogadores(sala.estado.jogadores.filter((j) => j.ativo).map((j) => j.id)) : {};
  const comum = { salaId: sala.id, codigo: sala.codigo, nomeDaSala: sala.nome, eu, meuNome: jogador.primeiroNome, voltar };

  if (sala.jogo === "stop") {
    const estado = sala.estado as unknown as Stop.Estado;
    return <MesaStop {...comum} inicial={souJogador ? { visao: Stop.visaoDe(estado, eu), versao: sala.versao, fotos } : null} />;
  }
  if (sala.jogo === "jabuti") {
    const estado = sala.estado as unknown as Jabuti.Estado;
    return <MesaJabuti {...comum} inicial={souJogador ? { visao: Jabuti.visaoDe(estado, eu), versao: sala.versao, fotos } : null} />;
  }
  const estado = sala.estado as unknown as Parameters<typeof visaoDe>[0];
  return <Mesa {...comum} inicial={souJogador ? { visao: visaoDe(estado, eu), versao: sala.versao, fotos } : null} />;
}
