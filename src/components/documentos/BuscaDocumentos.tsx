"use client";

import Link from "next/link";
import { Fragment, useEffect, useState } from "react";
import { TbSearch } from "react-icons/tb";
import { buscarDocumentosAction } from "@/app/org/documentos/acoes";
import type { ResultadoDeBusca } from "@/lib/documentos/servidor";
import { pedacosDoTrecho } from "@/lib/documentos/tipos";
import { campoDeTexto } from "./DialogoDePedido";

/** Busca no topo: trecho achado em destaque e o caminho da pasta de cada resultado. */
export function BuscaDocumentos() {
  const [texto, setTexto] = useState("");
  const [achado, setAchado] = useState<{ q: string; itens: ResultadoDeBusca[] } | { q: string; erro: string } | null>(null);
  const q = texto.trim();

  useEffect(() => {
    if (!q) return;
    let ativo = true;
    const espera = window.setTimeout(() => {
      buscarDocumentosAction(q)
        .catch(() => ({ erro: "Não deu para buscar. Tente de novo." }))
        .then((r) => ativo && setAchado({ q, ...r }));
    }, 250);
    return () => {
      ativo = false;
      window.clearTimeout(espera);
    };
  }, [q]);

  const atual = q && achado?.q === q ? achado : null;
  return (
    <section aria-label="Buscar documentos">
      <div className="relative">
        <TbSearch size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-suave" />
        <input
          type="search"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="Buscar em títulos e textos"
          aria-label="Buscar documentos"
          maxLength={200}
          className={`${campoDeTexto} pl-9`}
        />
      </div>
      {q && (
        <div role="status" aria-live="polite" className="mt-3">
          {!atual ? (
            <p className="text-sm text-suave">Buscando…</p>
          ) : "erro" in atual ? (
            <p className="text-sm font-bold text-marca-texto">{atual.erro}</p>
          ) : atual.itens.length === 0 ? (
            <p className="text-sm">Nada encontrado para “{q}”.</p>
          ) : (
            <ul className="border-t border-borda">
              {atual.itens.map((r) => (
                <li key={r.id} className="border-b border-borda py-3">
                  <Link href={`/org/documentos/${r.id}`} className="font-bold hover:text-marca-texto hover:underline">
                    {r.titulo}
                  </Link>
                  <p className="rotulo mt-0.5 text-[10px] text-suave">
                    {r.caminho.map((c, i) => (
                      <Fragment key={`${c.id}-${i}`}>
                        {i > 0 && " / "}
                        {c.nome}
                      </Fragment>
                    ))}
                  </p>
                  {r.trecho && (
                    <p className="mt-1 text-sm text-suave">
                      {pedacosDoTrecho(r.trecho).map((p, i) =>
                        p.destaque ? (
                          <mark key={i} className="bg-ouro px-0.5 text-sobre-ouro">
                            {p.texto}
                          </mark>
                        ) : (
                          <Fragment key={i}>{p.texto}</Fragment>
                        ),
                      )}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
