import Link from 'next/link';
import { HeroCity } from '@/components/three/HeroCity';
import { DESTINATIONS } from '@/config/destinations';
import { Listings } from '@/components/ui/Listings';
export const dynamic = 'force-dynamic';
export default function Home() {
  return (
    <>
      <section className="relative h-[calc(100svh-4rem)] min-h-[560px] overflow-hidden">
        <HeroCity />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink via-transparent to-ink/30" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 mx-auto max-w-7xl px-4 pb-14">
          <p className="eyebrow">Immersive property exploration</p>
          <h1 className="mt-3 max-w-3xl text-5xl leading-[1.05] md:text-7xl">Step inside the skyline.</h1>
          <p className="mt-4 max-w-xl text-white/70">Move from a city to a building, a floor and an apartment in live 3D. Investment records run in sandbox mode.</p>
          <div className="pointer-events-auto mt-6 flex flex-wrap gap-3"><Link href="/city" className="btn-gold">Enter the 3D city</Link><Link href="/explore" className="btn-ghost">Explore properties</Link></div>
        </div>
      </section>
      <section className="mx-auto max-w-7xl px-4 py-16">
        <p className="eyebrow">Destinations</p><h2 className="mt-2 mb-6 text-4xl">Four countries, five skylines</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">{DESTINATIONS.map((d) => <Link key={d.slug} href={`/city?d=${d.slug}`} className="glass p-5 transition hover:-translate-y-1 hover:border-gold/50"><p className="font-display text-2xl">{d.name}</p><p className="mt-1 text-xs text-white/50">{d.blurb}</p></Link>)}</div>
      </section>
      <section className="mx-auto max-w-7xl px-4"><p className="eyebrow">Listings</p><h2 className="mt-2 mb-6 text-4xl">Verified properties</h2><Listings /></section>
    </>
  );
}
