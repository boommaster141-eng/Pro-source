/** Logo, icons and placeholder drawing are original vector work for this project. */
export const Logo = ({ className = 'h-8 w-8' }: { className?: string }) => (
  <svg viewBox="0 0 32 32" className={className} aria-hidden>
    <rect x="0.5" y="0.5" width="31" height="31" rx="9" fill="#0b0e18" stroke="#d0b06a" strokeOpacity=".6" />
    <path d="M8 25V14l5-3v14M14.5 25V6l3.5 3v16M20 25V13l4.5 2.5V25" fill="none" stroke="#d0b06a" strokeWidth="1.5" />
  </svg>
);

/** Licensed photograph of the city (credits: /credits). Atmosphere only, never a listed property. */
export function Skyline({ city = 'dubai', className = '' }: { city?: string; className?: string }) {
  return (
    <>
      <img src={`/assets/photos/${city}.jpg`} alt="" loading="lazy" decoding="async" className={`object-cover ${className}`} />
      <span className="pointer-events-none absolute right-2 top-2 z-10 rounded-full bg-black/60 px-2 py-0.5 text-[10px] text-white/70">City photo · not a listing</span>
    </>
  );
}

/** Cover for a property that has no uploaded photo: an architectural line drawing, labelled as such by the caller. */
export function Blueprint({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 400 240" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden>
      <rect width="400" height="240" fill="#0c1230" />
      <g stroke="#3550a8" strokeOpacity=".35">{Array.from({ length: 20 }, (_, i) => <path key={i} d={`M${i * 22} 0V240M0 ${i * 22}H400`} />)}</g>
      <g fill="none" stroke="#d0b06a" strokeWidth="1.2" strokeOpacity=".85">
        <path d="M120 205V70l50-26v161M170 44l44 22v139M214 100h58v105M90 205h220" />
        {Array.from({ length: 9 }, (_, i) => <path key={i} d={`M126 ${80 + i * 14}l38-12M176 ${64 + i * 15}l32 10M220 ${112 + i * 10}h46`} strokeOpacity=".45" />)}
      </g>
    </svg>
  );
}

const ICON = {
  city: 'M3 21V9l5-3v15M10 21V3l5 3v15M17 21v-9l4 2v7M2 21h20',
  tower: 'M7 21V4h10v17M10 8h4M10 12h4M10 16h4M4 21h16',
  floors: 'M12 3 3 8l9 5 9-5-9-5ZM3 13l9 5 9-5M3 17l9 5 9-5',
  home: 'M4 11 12 4l8 7v9H4v-9ZM10 20v-6h4v6',
  shield: 'M12 3 5 6v6c0 4.500 3 7.500 7 9 4-1.500 7-4.500 7-9V6l-7-3ZM9 12l2 2 4-4',
  lock: 'M6 11h12v10H6zM9 11V8a3 3 0 0 1 6 0v3',
  ledger: 'M5 3h14v18H5zM9 8h6M9 12h6M9 16h3',
  chart: 'M4 20V4M4 20h16M8 16v-5M12 16V8M16 16v-7',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM21 21l-5-5',
  arrow: 'M5 12h14M13 6l6 6-6 6',
};
export const Icon = ({ name, className = 'h-5 w-5' }: { name: keyof typeof ICON; className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={ICON[name]} /></svg>
);
