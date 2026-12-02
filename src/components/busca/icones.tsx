import { TbFileDescription, TbFileText, TbLayoutKanban, TbSquareCheck, TbUser, TbUsersGroup } from "react-icons/tb";
import type { TipoDeBusca } from "@/lib/busca/tipos";

const ICONES = {
  tarefa: TbSquareCheck,
  projeto: TbLayoutKanban,
  pagina: TbFileDescription,
  documento: TbFileText,
  pessoa: TbUser,
  comite: TbUsersGroup,
} as const;

export function IconeDeBusca({ tipo, size = 16 }: { tipo: TipoDeBusca; size?: number }) {
  const Icone = ICONES[tipo];
  return <Icone size={size} aria-hidden="true" className="shrink-0 text-suave" />;
}
