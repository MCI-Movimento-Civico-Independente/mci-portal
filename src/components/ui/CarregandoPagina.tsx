/** Tela de espera: aparece assim que a rota muda, enquanto os dados chegam do banco. */
export function CarregandoPagina() {
  return (
    <div role="status" aria-busy="true" className="flex flex-col gap-5">
      <span className="sr-only">Carregando…</span>
      <div aria-hidden="true" className="h-10 w-56 bg-sutil motion-safe:animate-pulse" />
      <div aria-hidden="true" className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-28 bg-sutil motion-safe:animate-pulse" />
        ))}
      </div>
      <div aria-hidden="true" className="h-64 bg-sutil motion-safe:animate-pulse" />
    </div>
  );
}
