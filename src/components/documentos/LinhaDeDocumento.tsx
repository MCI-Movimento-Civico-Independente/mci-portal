"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { TbDots, TbStar, TbStarFilled } from "react-icons/tb";
import { duplicarDocumentoAction, excluirDocumentoAction, favoritarAction, moverDocumentoAction, renomearDocumentoAction } from "@/app/org/documentos/acoes";
import { confirmar } from "@/components/org/confirmacao";
import { itemDeMenu, MenuSuspenso } from "@/components/paginas/MenuSuspenso";
import { dataRelativa } from "@/lib/datas";
import { PAGINA } from "@/lib/limites";
import { campoDeTexto, DialogoDePedido } from "./DialogoDePedido";

export type Destino = { id: string; rotulo: string };

/** Uma linha de lista: título, estrela de favorito e menu (renomear, mover, excluir). */
export function LinhaDeDocumento({
  id,
  titulo,
  atualizadoEm,
  favorito,
  pastaId,
  destinos,
  rotuloDoLugar,
  agora,
}: {
  id: string;
  titulo: string;
  atualizadoEm: string;
  favorito: boolean;
  pastaId: string | null;
  destinos: Destino[];
  rotuloDoLugar?: string;
  /** Hora da renderização no servidor, para o "há X min" não mudar entre servidor e navegador. */
  agora: number;
}) {
  const router = useRouter();
  const [fav, setFav] = useState(favorito);
  const [erro, setErro] = useState<string | null>(null);
  const [dialogo, setDialogo] = useState<"renomear" | "mover" | null>(null);
  const [nome, setNome] = useState(titulo);
  const [destino, setDestino] = useState(pastaId ?? "");

  async function alternar() {
    const novo = !fav;
    setFav(novo);
    const r = await favoritarAction(id, novo).catch(() => ({ erro: "Não deu para favoritar." }));
    if (r.erro) {
      setFav(!novo);
      setErro(r.erro);
    }
  }

  return (
    <li className="flex items-center border-b border-borda">
      <button
        type="button"
        onClick={() => void alternar()}
        aria-pressed={fav}
        aria-label={fav ? `Tirar “${titulo}” dos favoritos` : `Favoritar “${titulo}”`}
        className={`flex size-11 shrink-0 items-center justify-center ${fav ? "text-ouro" : "text-suave hover:text-texto"}`}
      >
        {fav ? <TbStarFilled size={18} aria-hidden="true" /> : <TbStar size={18} aria-hidden="true" />}
      </button>
      <Link href={`/org/documentos/${id}`} className="flex min-h-11 min-w-0 flex-1 flex-col justify-center py-1 hover:text-marca-texto">
        <span className="truncate text-sm font-bold">{titulo}</span>
        <span className="rotulo truncate text-[10px] text-suave">
          {rotuloDoLugar ? `${rotuloDoLugar} · ` : ""}editado {dataRelativa(atualizadoEm, Math.max(agora, Date.parse(atualizadoEm)))}
        </span>
      </Link>
      {erro && (
        <span role="alert" className="mr-2 text-xs font-bold text-marca-texto">
          {erro}
        </span>
      )}
      <MenuSuspenso
        rotulo={`Ações de ${titulo}`}
        botao={<TbDots size={16} aria-hidden="true" />}
        className="flex size-11 shrink-0 items-center justify-center text-suave hover:bg-inverso hover:text-sobre-inverso"
      >
        {(fechar) => (
          <>
            <button type="button" className={itemDeMenu} onClick={() => { fechar(); setNome(titulo); setDialogo("renomear"); }}>
              Renomear
            </button>
            <button type="button" className={itemDeMenu} onClick={() => { fechar(); setDestino(pastaId ?? ""); setDialogo("mover"); }}>
              Mover para…
            </button>
            <button
              type="button"
              className={itemDeMenu}
              onClick={async () => {
                fechar();
                const r = await duplicarDocumentoAction(id).catch(() => ({ erro: "Não deu para duplicar.", id: undefined }));
                if (r.id) router.push(`/org/documentos/${r.id}`);
                else setErro(r.erro ?? null);
              }}
            >
              Duplicar
            </button>
            <button
              type="button"
              className={itemDeMenu}
              onClick={async () => {
                fechar();
                if (!(await confirmar(`Excluir “${titulo}”? Dá para restaurar pela Lixeira.`))) return;
                const r = await excluirDocumentoAction(id);
                setErro(r.erro ?? null);
              }}
            >
              Excluir
            </button>
          </>
        )}
      </MenuSuspenso>
      {dialogo === "renomear" && (
        <DialogoDePedido titulo="Renomear documento" rotuloConfirmar="Salvar" aoFechar={() => setDialogo(null)} aoConfirmar={async () => (await renomearDocumentoAction(id, nome)).erro}>
          <label className="rotulo mb-1 block" htmlFor={`nome-${id}`}>
            Título
          </label>
          <input id={`nome-${id}`} autoFocus required maxLength={PAGINA.tituloMaxCaracteres} value={nome} onChange={(e) => setNome(e.target.value)} className={campoDeTexto} />
        </DialogoDePedido>
      )}
      {dialogo === "mover" && (
        <DialogoDePedido titulo="Mover documento" rotuloConfirmar="Mover" aoFechar={() => setDialogo(null)} aoConfirmar={async () => (await moverDocumentoAction(id, destino || null)).erro}>
          <label className="rotulo mb-1 block" htmlFor={`destino-${id}`}>
            Pasta
          </label>
          <select id={`destino-${id}`} value={destino} onChange={(e) => setDestino(e.target.value)} className={campoDeTexto}>
            <option value="">Documentos (raiz)</option>
            {destinos.map((d) => (
              <option key={d.id} value={d.id}>
                {d.rotulo}
              </option>
            ))}
          </select>
        </DialogoDePedido>
      )}
    </li>
  );
}
