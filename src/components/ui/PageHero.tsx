import { Skyline } from './art';

export function PageHero({ eyebrow, title, text, city = 'dubai', children }: { eyebrow: string; title: string; text?: string; city?: string; children?: React.ReactNode }) {
  return (
    <header className="relative overflow-hidden border-b border-white/10">
      <Skyline city={city} className="absolute inset-y-0 right-0 h-full w-full opacity-70 lg:w-3/4" />
      <div className="absolute inset-0 bg-gradient-to-r from-ink via-ink/85 to-ink/20" />
      <div className="wrap enter relative py-16 sm:py-20">
        <p className="eyebrow">{eyebrow}</p>
        <h1 className="mt-3 max-w-3xl text-5xl leading-[1.05] sm:text-6xl">{title}</h1>
        {text && <p className="lead max-w-xl">{text}</p>}
        {children && <div className="mt-7 flex flex-wrap gap-3">{children}</div>}
      </div>
    </header>
  );
}
