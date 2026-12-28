'use client';
import Link from 'next/link';
import { useSearchParams, usePathname } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { db } from '@/lib/supabase';
import { toCsv } from '@/lib/format';

// Rows come straight from PostgREST; the database schema is the contract.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Row = Record<string, any>;

export async function must<T>(q: PromiseLike<{ data: T; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return data;
}
export const rpc = (name: string, args: Row) => must(db().rpc(name, args));
export const uid = async () => (await db().auth.getUser()).data.user!.id;

export function useLoad<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const reload = useCallback(async () => { try { setData(await fn()); setError(''); } catch (e) { setError((e as Error).message); } }, deps);
  useEffect(() => { setData(null); reload(); }, [reload]);
  return { data, error, reload };
}

export function Loaded<T>({ q, children }: { q: { data: T | null; error: string }; children: (d: T) => React.ReactNode }) {
  if (q.error) return <p role="alert" className="text-red-400">{q.error}</p>;
  if (q.data === null) return <p className="text-white/50">Loading…</p>;
  return <>{children(q.data)}</>;
}

export const Card = ({ title, children, action }: { title?: string; children: React.ReactNode; action?: React.ReactNode }) => (
  <section className="panel min-w-0">
    {(title || action) && <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-3 sm:px-5"><h2 className="font-sans text-base font-semibold capitalize">{title}</h2>{action}</div>}
    <div className="p-4 sm:p-5">{children}</div>
  </section>
);

export const Badge = ({ v }: { v: string }) => {
  const tone = /approved|paid|won|resolved|accepted|open$|available|issue/.test(v) ? 'text-emerald-300' : /reject|suspend|lost|cancel|sold/.test(v) ? 'text-red-300' : 'text-gold';
  return <span className={`rounded-full border border-white/15 px-2 py-0.5 text-xs ${tone}`}>{v.replace(/_/g, ' ')}</span>;
};

export function Table({ rows, cols, empty = 'Nothing here yet.' }: { rows: Row[]; cols: [string, (r: Row) => React.ReactNode][]; empty?: string }) {
  const [find, setFind] = useState('');
  if (!rows.length) return <p className="rounded-xl border border-dashed border-white/15 px-4 py-8 text-center text-sm text-white/50">{empty}</p>;
  // search the row's own values, including joined records
  const shown = find ? rows.filter((r) => JSON.stringify(Object.values(r)).toLowerCase().includes(find.toLowerCase())) : rows;
  return (
    <>
      {rows.length > 5 && <input type="search" aria-label="Search this table" placeholder={`Search ${rows.length} rows`} className="input mb-3 sm:!w-72" value={find} onChange={(e) => setFind(e.target.value)} />}
      <div className="sm:overflow-x-auto">
        <table className="stack-table w-full text-sm">
          <thead className="text-left text-[11px] uppercase tracking-wider text-white/45"><tr>{cols.map(([h]) => <th key={h} className="bg-white/[0.04] px-3 py-2.5 font-medium first:rounded-l-lg last:rounded-r-lg">{h}</th>)}</tr></thead>
          <tbody>{shown.map((r, i) => <tr key={r.id ?? i} className="align-top sm:border-b sm:border-white/[0.07] sm:hover:bg-white/[0.03]">{cols.map(([h, f]) => <td key={h} data-label={h} className="px-3 py-3">{f(r)}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </>
  );
}

/** A button that performs a database action and shows why it failed. `ask` collects a note or value first. */
export function Act({ label, run, done, ask, confirm, tone = 'ghost' }: { label: string; run: (input: string) => Promise<unknown>; done?: () => void; ask?: string; confirm?: string; tone?: 'ghost' | 'primary' }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <span className="inline-block">
      <button type="button" className={`btn-${tone} !px-3 !py-1 text-xs`} disabled={busy} onClick={async () => {
        let input = '';
        if (ask) { const v = window.prompt(ask); if (v === null) return; input = v; }
        if (confirm && !window.confirm(confirm)) return;
        setBusy(true); setError('');
        try { await run(input); done?.(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
      }}>{label}</button>
      {error && <span role="alert" className="block max-w-56 text-xs text-red-400">{error}</span>}
    </span>
  );
}

export function download(name: string, rows: Row[]) {
  const url = URL.createObjectURL(new Blob([toCsv(rows)], { type: 'text/csv' }));
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  URL.revokeObjectURL(url);
}
export const CsvButton = ({ name, rows }: { name: string; rows: Row[] }) => <button type="button" className="btn-ghost !px-3 !py-1 text-xs" disabled={!rows.length} onClick={() => download(name, rows)}>Download CSV</button>;

export async function openPrivate(bucket: string, path: string) {
  const data = await must(db().storage.from(bucket).createSignedUrl(path, 60));
  window.open((data as { signedUrl: string }).signedUrl, '_blank', 'noopener');
}

export async function upload(bucket: string, folder: string, file: File) {
  const path = `${folder}/${crypto.randomUUID()}-${file.name.replace(/[^\w.-]+/g, '_').slice(-80)}`;
  const type = file.name.toLowerCase().endsWith('.glb') ? 'model/gltf-binary' : file.type;
  await must(db().storage.from(bucket).upload(path, new Blob([file], { type }), { contentType: type }));
  return path;
}

export const Stat = ({ label, value, hint, href }: { label: string; value: React.ReactNode; hint?: string; href?: string }) => {
  const body = <><span className="absolute inset-y-4 left-0 w-0.5 rounded bg-gradient-to-b from-gold to-royal" /><p className="text-[11px] uppercase tracking-widest text-white/50">{label}</p><p className="mt-2 break-words text-2xl font-semibold tabular-nums">{value}</p>{hint && <p className="mt-1 text-xs text-white/40">{hint}</p>}</>;
  const cls = 'panel relative block min-w-0 overflow-hidden px-5 py-4';
  return href ? <Link href={href} scroll={false} className={`${cls} transition hover:border-gold/50`}>{body}</Link> : <div className={cls}>{body}</div>;
};

export function Bars({ data, format = String }: { data: [string, number][]; format?: (n: number) => string }) {
  if (!data.length) return <p className="text-sm text-white/50">No data yet.</p>;
  const max = Math.max(...data.map((d) => Math.abs(d[1])), 1);
  return (
    <div className="space-y-2">{data.map(([l, v]) => (
      <div key={l} className="text-xs"><div className="flex justify-between text-white/60"><span>{l.replace(/_/g, ' ')}</span><span>{format(v)}</span></div>
        <div className="mt-1 h-2 rounded bg-white/10"><div className={`h-2 rounded transition-all duration-700 ${v < 0 ? 'bg-gold' : 'bg-royal'}`} style={{ width: `${(Math.abs(v) / max) * 100}%` }} /></div></div>
    ))}</div>
  );
}

export type Tab = { key: string; label: string; group?: string; render: () => React.ReactNode };
export function Shell({ title, tabs }: { title: string; tabs: Tab[] }) {
  const q = useSearchParams(), path = usePathname();
  const [open, setOpen] = useState(false);
  const tab = tabs.find((t) => t.key === q.get('tab')) ?? tabs[0];
  useEffect(() => setOpen(false), [tab.key]);
  const groups = [...new Set(tabs.map((t) => t.group ?? 'Menu'))];
  return (
    <div className="app-shell lg:grid lg:grid-cols-[256px_minmax(0,1fr)]">
      <aside className="border-white/10 bg-panel lg:sticky lg:top-[4.5rem] lg:h-[calc(100svh-4.5rem)] lg:overflow-y-auto lg:border-r">
        <div className="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-4">
          <div><p className="eyebrow">{title}</p><p className="text-sm font-medium lg:hidden">{tab.label}</p></div>
          <button type="button" className="btn-ghost !px-4 !py-1.5 text-xs lg:!hidden" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Close' : 'Sections'}</button>
        </div>
        <nav aria-label={`${title} sections`} className={`${open ? 'block' : 'hidden'} px-3 pb-6 lg:block`}>
          {groups.map((g) => (
            <div key={g} className="mt-4"><p className="px-3 pb-1 text-[10px] uppercase tracking-[0.2em] text-white/35">{g}</p>
              {tabs.filter((t) => (t.group ?? 'Menu') === g).map((t) => (
                <Link key={t.key} href={`${path}?tab=${t.key}`} scroll={false} aria-current={t.key === tab.key ? 'page' : undefined} onClick={() => setOpen(false)}
                  className={`block rounded-lg border-l-2 px-3 py-2 text-sm transition ${t.key === tab.key ? 'border-gold bg-royal/20 text-white' : 'border-transparent text-white/60 hover:bg-white/[0.06] hover:text-white'}`}>{t.label}</Link>))}
            </div>))}
        </nav>
      </aside>
      <div className="min-w-0 px-4 py-6 sm:px-8" key={tab.key}>
        <div className="mx-auto max-w-6xl space-y-5">
          <header className="border-b border-white/10 pb-4"><p className="text-xs text-white/40">{title} / {tab.group ?? 'Menu'}</p><h1 className="mt-1 text-3xl sm:text-4xl">{tab.label}</h1></header>
          {tab.render()}
        </div>
      </div>
    </div>
  );
}
