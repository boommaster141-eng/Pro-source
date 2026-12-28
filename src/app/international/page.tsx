import Link from 'next/link';
import { DESTINATIONS } from '@/config/destinations';
import { Skyline } from '@/components/ui/art';
import { PageHero } from '@/components/ui/PageHero';
export const metadata = { title: 'International Properties' };
export default function Page() {
  return (
    <>
      <PageHero eyebrow="Destinations" title="International Properties" text="Five cities, each with its own skyline, environment and listings." city="shanghai" />
      <div className="wrap grid gap-6 pt-12 sm:grid-cols-2 lg:grid-cols-6">
        {DESTINATIONS.map((d, i) => (
          <article key={d.slug} className={`glass lift reveal overflow-hidden ${i < 2 ? 'lg:col-span-3' : 'lg:col-span-2'}`}>
            <div className="relative"><Skyline city={d.slug} className="h-52 w-full" /></div>
            <div className="p-6"><p className="eyebrow">{d.country}</p><h2 className="mt-2 text-3xl"><Link href={`/international/${d.slug}`}>{d.name}</Link></h2><p className="mt-2 text-sm text-white/60">{d.blurb}</p>
              <div className="mt-5 flex gap-2"><Link className="btn-primary" href={`/city?d=${d.slug}`}>3D city</Link><Link className="btn-ghost" href={`/international/${d.slug}`}>Properties</Link></div></div>
          </article>
        ))}
      </div>
    </>
  );
}
