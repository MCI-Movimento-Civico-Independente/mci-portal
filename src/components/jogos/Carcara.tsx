// Marca do Plenário do Absurdo: um carcará minimalista nas cores do MCI
// (preto #2A2A22, laranja #EB3C11, amarelo #C7AC00), com a estrela de quatro pontas.

export function Carcara({ className = "", estrela = true, titulo }: { className?: string; estrela?: boolean; titulo?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} role={titulo ? "img" : undefined} aria-label={titulo} aria-hidden={titulo ? undefined : true}>
      <path d="M26 92 C24 66 28 42 44 32 C52 27 62 27 68 31 L70 46 C64 52 60 62 60 92 Z" fill="#fff" stroke="#2A2A22" strokeWidth="3" strokeLinejoin="round" />
      <path d="M34 72 l4 3 M42 66 l4 3 M38 82 l4 3 M48 76 l4 3 M50 86 l4 3" stroke="#2A2A22" strokeWidth="3" strokeLinecap="round" />
      <path d="M18 42 C26 34 34 26 48 24 C60 22 70 24 74 30 L54 32 C46 33 40 38 36 46 Z" fill="#2A2A22" />
      <path d="M54 32 L70 31 L71 45 L60 47 C55 43 53 38 54 32 Z" fill="#EB3C11" />
      <path d="M69 31 C78 30 86 33 88 40 C89 44 87 48 84 49 C84 45 82 43 79 43 L71 45 Z" fill="#C7AC00" stroke="#2A2A22" strokeWidth="2.4" strokeLinejoin="round" />
      <circle cx="62" cy="37" r="3.4" fill="#2A2A22" />
      <circle cx="63.2" cy="35.8" r="1.1" fill="#fff" />
      {estrela && <path d="M84 8 L86 15 L93 17 L86 19 L84 26 L82 19 L75 17 L82 15 Z" fill="#EB3C11" />}
    </svg>
  );
}

/** Estrela de quatro pontas da identidade do MCI. */
export function Estrela({ className = "", cor = "#EB3C11" }: { className?: string; cor?: string }) {
  return (
    <svg viewBox="0 0 20 20" className={className} aria-hidden="true">
      <path d="M10 0 L12.2 7.8 L20 10 L12.2 12.2 L10 20 L7.8 12.2 L0 10 L7.8 7.8 Z" fill={cor} />
    </svg>
  );
}
