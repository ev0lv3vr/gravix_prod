/** Schematic only. The gap is exaggerated to make the bond line visible. */
export function BondDiagram() {
  return (
    <svg className="mx-auto w-full max-w-xl" viewBox="0 0 560 438" role="img" aria-label="Exploded view of an adhesive layer between two substrates">
      <defs>
        <pattern id="grid" width="28" height="28" patternUnits="userSpaceOnUse">
          <path d="M28 0H0V28" fill="none" stroke="#72afff" strokeOpacity=".18" />
        </pattern>
        <linearGradient id="metal" x1="0" x2="1" y1="0" y2=".55">
          <stop stopColor="#284564" /><stop offset=".42" stopColor="#99bbda" /><stop offset="1" stopColor="#395573" />
        </linearGradient>
        <linearGradient id="edge">
          <stop stopColor="#547b9c" /><stop offset=".65" stopColor="#263d56" /><stop offset="1" stopColor="#587eab" />
        </linearGradient>
        <linearGradient id="resin">
          <stop stopColor="#1674ff" /><stop offset=".56" stopColor="#2fcdfb" /><stop offset="1" stopColor="#9affe7" />
        </linearGradient>
        <pattern id="grain" width="5" height="5" patternUnits="userSpaceOnUse">
          <path d="M0 0L5 2" stroke="#e6f6ff" opacity=".24" strokeWidth=".8" />
        </pattern>
        <g id="plate" stroke="#b9d8fb" strokeLinejoin="round">
          <path d="M86 86L238 18 465 107 313 176Z" fill="url(#metal)" />
          <path d="M86 86L238 18 465 107 313 176Z" fill="url(#grain)" />
          <path d="M86 86V113L313 203V176Z" fill="url(#edge)" />
          <path d="M313 176V203L465 134V107Z" fill="#1a3656" />
        </g>
      </defs>
      <rect width="560" height="438" fill="url(#grid)" />
      <use href="#plate" y="207" />
      <path d="M86 113V293 M465 134V314 M313 203V383 M238 45V225" stroke="#86d9ff" strokeDasharray="5 5" opacity=".85" />
      <g transform="translate(0 121)" stroke="#93f9ff" strokeLinejoin="round">
        <path d="M86 86L238 18 465 107 313 176Z" fill="url(#resin)" />
        <path d="M86 86V94L313 184V176Z" fill="#1672ea" />
        <path d="M313 176V184L465 115V107Z" fill="#42e3ef" />
      </g>
      <use href="#plate" y="18" />
      <g fontFamily="var(--font-jetbrains-mono), monospace" fontSize="13" letterSpacing="1.7" fill="#d8edff">
        <path d="M340 99L414 38H535 M181 340L119 394H23" fill="none" stroke="#d8edff" />
        <circle cx="340" cy="99" r="4" /><circle cx="181" cy="340" r="4" />
        <text x="535" y="28" textAnchor="end">SUBSTRATE A</text>
        <text x="23" y="417">SUBSTRATE B</text>
        <path d="M190 225L123 165H23" fill="none" stroke="#67efff" />
        <circle cx="190" cy="225" r="4" fill="#fff" />
        <text x="23" y="154" fill="#67efff">ADHESIVE</text>
      </g>
    </svg>
  );
}
