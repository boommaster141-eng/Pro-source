import Link from 'next/link';
import { serverDb } from '@/lib/server';
import { isConfigured } from '@/config/site';
import { PageHero } from './PageHero';

/** Page shell. Admin-edited `site_content` rows override the built-in copy. */
export async function ContentPage({ slug, eyebrow, title, children }: { slug: string; eyebrow: string; title: string; children: React.ReactNode }) {
  let override: { title: string; body: string } | null = null;
  if (isConfigured) {
    try {
      const { data, error } = await (await serverDb()).from('site_content').select('title,body').eq('key', slug).maybeSingle();
      if (error) console.error('site_content query failed:', error.message);
      override = data;
    } catch (e) { console.error('site_content query failed:', e); }
  }
  return (
    <>
      <PageHero eyebrow={eyebrow} title={override?.title ?? title} />
      <div className="wrap grid gap-8 pt-12 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <article className="glass min-w-0 space-y-4 p-6 leading-7 text-white/70 sm:p-10 [&_h2]:!mt-9 [&_h2]:text-3xl [&_h2]:text-white [&_h2:first-child]:!mt-0 [&_li]:ml-5 [&_li]:list-disc [&_li]:marker:text-gold">
          {override ? override.body.split(/\n{2,}/).map((p, i) => <p key={i} className="whitespace-pre-line">{p}</p>) : children}
        </article>
        <aside className="glass h-fit p-6 lg:sticky lg:top-24"><p className="eyebrow">Explore</p><p className="mt-3 font-display text-2xl leading-snug">See the skylines for yourself.</p>
          <div className="mt-5 grid gap-2"><Link className="btn-gold" href="/city">Enter the 3D city</Link><Link className="btn-ghost" href="/contact">Ask a question</Link></div></aside>
      </div>
    </>
  );
}
export const Draft = () => <p className="rounded-xl border border-gold/40 bg-gold/10 p-3 text-sm text-white">Draft template. A qualified lawyer must review and complete this before public launch.</p>;
