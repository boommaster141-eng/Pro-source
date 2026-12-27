/** Original vector artwork drawn for this project. It is illustration, never a photo of a listed property. */
export const Logo = ({ className = 'h-8 w-8' }: { className?: string }) => (
  <svg viewBox="0 0 32 32" className={className} aria-hidden>
    <rect x="0.5" y="0.5" width="31" height="31" rx="9" fill="#0b0e18" stroke="#d0b06a" strokeOpacity=".6" />
    <path d="M8 25V14l5-3v14M14.5 25V6l3.5 3v16M20 25V13l4.5 2.5V25" fill="none" stroke="#d0b06a" strokeWidth="1.5" />
  </svg>
);

const P = (d: string, key?: number) => <path key={key} d={d} />;
const block = (x: number, w: number, h: number) => `M${x} 200V${200 - h}h${w}V200Z`;
const CITY: Record<string, React.ReactNode> = {
  dubai: <>{P('M194 200 198 96 203 96 204 66 209 66 210 34 212 34 213 6 214 34 216 34 218 74 223 74 225 118 230 118 236 200Z')}{P('M300 200C300 120 320 78 352 62 348 110 350 160 352 200Z', 1)}</>,
  milan: <>{P('M120 200V142l10-8v-18l5-18 5 18v12l12-8v-20l6-24 6 24v14l14-10V74l8-36 8 36v26l14 10V96l6-24 6 24v20l12 8v-12l5-18 5 18v18l10 8v58Z')}{P('M300 200 306 70 326 56 332 200Z', 1)}</>,
  rome: <>{P('M40 200v-62q60-18 120 0v62h-12v-22a7 9 0 0 0-14 0v22h-10v-22a7 9 0 0 0-14 0v22h-10v-22a7 9 0 0 0-14 0v22h-10v-22a7 9 0 0 0-14 0v22Z')}{P('M230 200v-52h10v-14q4-40 40-46V70h8v18q36 6 40 46v14h10v52Z', 1)}</>,
  tokyo: <>{P('M178 200 204 92h4l2-40 2-26 2 26 2 40h4l26 108h-12l-16-62h-16l-16 62Z')}{P('M196 118h32v8h-32ZM186 160h52v8h-52Z', 1)}</>,
  shanghai: <>{P('M130 200V96h2V30h2v66h2v104Z')}<circle cx="133" cy="104" r="15" /><circle cx="133" cy="62" r="9" />{P('M232 200C224 120 236 60 252 24c14 40 22 100 16 176Z', 1)}{P('M288 200V58l12-14h12l12 14v142Zm17-146-9 14h18Z', 2)}</>,
};

export function Skyline({ city = 'dubai', className = '' }: { city?: string; className?: string }) {
  const id = `sky-${city}`;
  const back = Array.from({ length: 17 }, (_, i) => block(i * 24 - 4, 17, 22 + ((i * 37 + city.length * 13) % 58))).join('');
  const front = Array.from({ length: 13 }, (_, i) => block(i * 32, 24, 12 + ((i * 53 + city.length * 7) % 34))).join('');
  return (
    <svg viewBox="0 0 400 240" preserveAspectRatio="xMidYMax slice" className={className} aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#070a16" /><stop offset=".62" stopColor="#15276b" /><stop offset=".84" stopColor="#8a6d55" /></linearGradient>
        <linearGradient id={`${id}-w`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#14214f" /><stop offset="1" stopColor="#05060a" /></linearGradient>
      </defs>
      <rect width="400" height="200" fill={`url(#${id})`} />
      {[[40, 30], [90, 58], [160, 22], [262, 40], [340, 26], [372, 66], [22, 80]].map(([x, y]) => <circle key={x} cx={x} cy={y} r=".9" fill="#fff" opacity=".7" />)}
      <path d={back} fill="#141b3d" />
      <g fill="#0b0f22" stroke="#d0b06a" strokeOpacity=".55" strokeWidth=".8">{CITY[city] ?? CITY.dubai}</g>
      <path d={front} fill="#070914" />
      {Array.from({ length: 60 }, (_, i) => <rect key={i} x={(i * 67) % 398} y={178 + ((i * 29) % 18)} width="1.6" height="2.2" fill={i % 3 ? '#ffd58a' : '#9fc4ff'} opacity=".8" />)}
      <rect y="200" width="400" height="40" fill={`url(#${id}-w)`} />
      {Array.from({ length: 26 }, (_, i) => <rect key={i} x={(i * 89) % 380} y={204 + ((i * 11) % 32)} width={6 + (i % 5) * 4} height="1" fill="#d0b06a" opacity=".3" />)}
    </svg>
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
