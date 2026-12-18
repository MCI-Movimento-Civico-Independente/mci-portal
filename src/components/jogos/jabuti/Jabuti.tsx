// Marca do Emenda Jabuti: um jabuti minimalista, de lado, com o casco em losangos.

export function Jabuti({ className = "", casco = "#C7AC00", corpo = "#ECEEF3", titulo }: { className?: string; casco?: string; corpo?: string; titulo?: string }) {
  return (
    <svg viewBox="0 0 190 150" className={className} role={titulo ? "img" : undefined} aria-label={titulo} aria-hidden={titulo ? undefined : true}>
      <ellipse cx="92" cy="88" rx="66" ry="44" fill={corpo} />
      <path d="M40 86 L60 58 L92 50 L124 58 L144 86 L124 112 L92 120 L60 112 Z M60 58 L76 86 L60 112 M124 58 L108 86 L124 112 M76 86 L108 86" fill="none" stroke={casco} strokeWidth="8" strokeLinejoin="round" />
      <circle cx="164" cy="74" r="17" fill={corpo} />
      <rect x="44" y="122" width="18" height="16" fill={corpo} />
      <rect x="118" y="122" width="18" height="16" fill={corpo} />
    </svg>
  );
}
