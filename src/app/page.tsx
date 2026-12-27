import Link from 'next/link';
import { HeroCity } from '@/components/three/HeroCity';
import { DESTINATIONS } from '@/config/destinations';
import { Listings } from '@/components/ui/Listings';
import { Icon, Skyline } from '@/components/ui/art';
export const dynamic = 'force-dynamic';

const STEPS = [
  ['city', 'Choose a city', 'Start above the skyline of Dubai, Milan, Rome, Tokyo or Shanghai.'],
  ['tower', 'Enter a building', 'Select a tower and orbit it from any angle.'],
  ['floors', 'Open a floor', 'Lift the floors apart and see which units are available.'],
  ['home', 'Tour the apartment', 'Walk the rooms, switch lights and compare day with night.'],
] as const;
const AUDIENCE = [
  ['Investors', 'Follow applications, unit records, statements and support in one dashboard.', '/register?role=investor', 'Open an investor account', 'chart'],
  ['Property owners', 'Build your property floor by floor, add 3D models and panoramas, then submit it for review.', '/property-owners', 'List a property', 'tower'],
  ['Sellers and brokers', 'Publish reviewed listings, manage leads and negotiate purchase offers.', '/sellers', 'Work with us', 'ledger'],
] as const;
const Head = ({ eyebrow, title, text }: { eyebrow: string; title: string; text?: string }) => (
  <div className="reveal mb-10 max-w-2xl"><p className="eyebrow">{eyebrow}</p><h2 className="title">{title}</h2>{text && <p className="lead">{text}</p>}</div>
);

export default function Home() {
  return (
    <>
      <section className="relative -mt-[4.5rem] flex min-h-[max(100svh,680px)] flex-col justify-end overflow-hidden">
        <HeroCity />
        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgba(5,6,10,.88)_0%,rgba(5,6,10,.45)_45%,transparent_70%)]" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-ink via-ink/60 to-transparent" />
        <div className="wrap relative pb-8 pt-28">
          <div className="enter max-w-2xl">
            <p className="eyebrow">Immersive property exploration</p>
            <h1 className="mt-4 text-[3.25rem] leading-[0.98] sm:text-7xl lg:text-[5.5rem]">Step inside<br />the <em className="text-gold">skyline.</em></h1>
            <p className="mt-6 max-w-lg text-base leading-7 text-white/75 sm:text-lg">Move from a city to a building, a floor and an apartment in live 3D. Every listing is reviewed before it appears.</p>
            <div className="mt-8 flex flex-wrap gap-3"><Link href="/city" className="btn-gold">Enter the 3D city <Icon name="arrow" className="h-4 w-4" /></Link><Link href="/explore" className="btn-ghost bg-black/30 backdrop-blur">Explore properties</Link></div>
          </div>
          <nav aria-label="Destinations" className="glass enter mt-12 flex gap-1 overflow-x-auto !rounded-2xl !bg-black/40 p-2">
            {DESTINATIONS.map((d) => <Link key={d.slug} href={`/city?d=${d.slug}`} className="min-w-36 flex-1 rounded-xl px-4 py-3 transition hover:bg-white/10"><span className="block font-display text-xl">{d.name}</span><span className="block text-[11px] uppercase tracking-widest text-white/45">{d.country}</span></Link>)}
          </nav>
        </div>
      </section>

      <section className="wrap py-24">
        <Head eyebrow="The experience" title="Explore a property the way you would visit it" />
        <ol className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map(([icon, title, text], i) => (
            <li key={title} className="glass lift reveal p-6">
              <div className="flex items-center justify-between text-gold"><Icon name={icon} className="h-8 w-8" /><span className="font-display text-4xl text-white/15">0{i + 1}</span></div>
              <h3 className="mt-8 text-2xl">{title}</h3><p className="mt-2 text-sm leading-6 text-white/55">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="wrap pb-24">
        <div className="flex flex-wrap items-end justify-between gap-4"><Head eyebrow="Properties" title="Verified properties" /><Link href="/explore" className="btn-ghost mb-10">View all</Link></div>
        <Listings limit={6} />
      </section>

      <section className="border-y border-white/10 bg-panel/60 py-24">
        <div className="wrap">
          <Head eyebrow="Destinations" title="Four countries, five skylines" text="Each destination has its own environment, landmarks and camera. Skylines are scenery; only reviewed properties become clickable listings." />
          <div className="grid gap-5 md:grid-cols-6">
            {DESTINATIONS.map((d, i) => (
              <Link key={d.slug} href={`/international/${d.slug}`} className={`lift reveal group relative h-72 overflow-hidden rounded-3xl border border-white/10 ${i < 2 ? 'md:col-span-3' : 'md:col-span-2'}`}>
                <Skyline city={d.slug} className="absolute inset-0 h-full w-full transition duration-700 group-hover:scale-105" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/10 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-5"><p className="eyebrow">{d.country}</p><h3 className="mt-1 text-3xl">{d.name}</h3><p className="mt-1 text-sm text-white/60">{d.blurb}</p></div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="wrap py-24">
        <Head eyebrow="Who it is for" title="One platform, three ways in" />
        <div className="grid gap-5 lg:grid-cols-3">
          {AUDIENCE.map(([title, text, href, cta, icon]) => (
            <div key={title} className="glass lift reveal flex flex-col p-8">
              <span className="grid h-12 w-12 place-items-center rounded-2xl border border-gold/30 bg-gold/10 text-gold"><Icon name={icon} className="h-6 w-6" /></span>
              <h3 className="mt-6 text-3xl">{title}</h3><p className="mt-3 flex-1 text-sm leading-6 text-white/60">{text}</p>
              <Link href={href} className="btn-ghost mt-6 self-start">{cta}</Link>
            </div>
          ))}
        </div>
      </section>

      <section className="wrap pb-24">
        <div className="glass reveal grid gap-10 p-8 sm:p-12 lg:grid-cols-2">
          <div><p className="eyebrow">Plain terms</p><h2 className="title">Clear about what a unit is, and what it is not</h2><p className="lead">The platform runs in sandbox mode. No real money is collected.</p><Link href="/risk" className="btn-ghost mt-6">Read the risk disclosure</Link></div>
          <ul className="space-y-6">
            {([['shield', 'Reviewed before listing', 'An administrator checks each property before it becomes public.'], ['lock', 'Documents stay private', 'Identity and property documents are visible only to their owner and authorised reviewers.'], ['ledger', 'A unit is not legal title', 'It is an allocation record. Legal rights depend on signed documents, and no return is guaranteed.']] as const).map(([icon, t, d]) => (
              <li key={t} className="flex gap-4"><Icon name={icon} className="h-7 w-7 shrink-0 text-gold" /><div><p className="font-medium">{t}</p><p className="mt-1 text-sm leading-6 text-white/55">{d}</p></div></li>
            ))}
          </ul>
        </div>
      </section>

      <section className="relative overflow-hidden border-t border-white/10">
        <Skyline city="dubai" className="absolute inset-0 h-full w-full opacity-60" />
        <div className="absolute inset-0 bg-gradient-to-b from-ink via-ink/40 to-ink/80" />
        <div className="wrap relative py-28 text-center">
          <h2 className="mx-auto max-w-2xl text-4xl leading-tight sm:text-6xl">Your first visit can start from anywhere.</h2>
          <div className="mt-8 flex flex-wrap justify-center gap-3"><Link href="/register" className="btn-gold">Create an account</Link><Link href="/how-it-works" className="btn-ghost">How it works</Link></div>
        </div>
      </section>
    </>
  );
}
