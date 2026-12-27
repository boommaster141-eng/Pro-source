import { serverDb } from '@/lib/server';
import { isConfigured } from '@/config/site';

/** Page shell. Admin-edited `site_content` rows override the built-in copy. */
export async function ContentPage({ slug, eyebrow, title, children }: { slug: string; eyebrow: string; title: string; children: React.ReactNode }) {
  let override: { title: string; body: string } | null = null;
  if (isConfigured) {
    const { data } = await (await serverDb()).from('site_content').select('title,body').eq('key', slug).maybeSingle();
    override = data;
  }
  return (
    <article className="mx-auto max-w-3xl px-4 py-14">
      <p className="eyebrow">{eyebrow}</p>
      <h1 className="mt-2 mb-8 text-5xl">{override?.title ?? title}</h1>
      <div className="space-y-4 leading-7 text-white/75 [&_h2]:mt-8 [&_h2]:text-2xl [&_h2]:text-white [&_li]:ml-5 [&_li]:list-disc">
        {override ? override.body.split(/\n{2,}/).map((p, i) => <p key={i} className="whitespace-pre-line">{p}</p>) : children}
      </div>
    </article>
  );
}
export const Draft = () => <p className="rounded-xl border border-gold/40 bg-gold/10 p-3 text-sm text-white">Draft template. A qualified lawyer must review and complete this before public launch.</p>;
