import { Botao } from "@/components/ui/Botao";

export const metadata = { title: "Não encontrado · MCi" };

export default function NaoEncontradoNoOrg() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-start gap-3 py-10">
      <h1 className="font-titulo text-2xl font-black uppercase tracking-tight">Não encontramos esta página</h1>
      <p className="text-[15px] text-suave">O endereço pode estar errado, o item pode ter sido excluído ou você não tem acesso a ele.</p>
      <Botao href="/org">Voltar ao início</Botao>
    </div>
  );
}
