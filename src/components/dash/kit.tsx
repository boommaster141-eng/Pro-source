'use client';
import { useRouter, useSearchParams, usePathname } from 'next/navigation';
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
  <section className="glass min-w-0 p-5 sm:p-6">
    {(title || action) && <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="text-2xl">{title}</h2>{action}</div>}
    {children}
  </section>
);

export const Badge = ({ v }: { v: string }) => {
  const tone = /approved|paid|won|resolved|accepted|open$|available|issue/.test(v) ? 'text-emerald-300' : /reject|suspend|lost|cancel|sold/.test(v) ? 'text-red-300' : 'text-gold';
  return <span className={`rounded-full border border-white/15 px-2 py-0.5 text-xs ${tone}`}>{v.replace(/_/g, ' ')}</span>;
};

export function Table({ rows, cols, empty = 'Nothing here yet.' }: { rows: Row[]; cols: [string, (r: Row) => React.ReactNode][]; empty?: string }) {
  if (!rows.length) return <p className="text-sm text-white/50">{empty}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="text-left text-white/50"><tr>{cols.map(([h]) => <th key={h} className="py-1 pr-4 font-normal">{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={r.id ?? i} className="border-t border-white/10 align-top">{cols.map(([h, f]) => <td key={h} className="py-2 pr-4">{f(r)}</td>)}</tr>)}</tbody>
      </table>
    </div>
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

export const Stat = ({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) => (
  <div className="glass relative min-w-0 overflow-hidden p-5"><span className="absolute inset-x-5 top-0 h-px bg-gradient-to-r from-transparent via-gold/70 to-transparent" /><p className="text-[11px] uppercase tracking-widest text-white/50">{label}</p><p className="mt-2 break-words font-display text-3xl">{value}</p>{hint && <p className="text-xs text-white/40">{hint}</p>}</div>
);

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

export type Tab = { key: string; label: string; render: () => React.ReactNode };
export function Shell({ title, tabs }: { title: string; tabs: Tab[] }) {
  const router = useRouter(), path = usePathname(), q = useSearchParams();
  const tab = tabs.find((t) => t.key === q.get('tab')) ?? tabs[0];
  return (
    <div className="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-4 py-8 lg:grid-cols-[240px_minmax(0,1fr)]">
      <aside className="glass h-fit min-w-0 p-3 lg:sticky lg:top-24"><p className="eyebrow mb-3 px-2 pt-1">{title}</p>
        <nav className="flex gap-1 overflow-x-auto lg:flex-col">{tabs.map((t) => (
          <button key={t.key} aria-current={t.key === tab.key} onClick={() => router.push(`${path}?tab=${t.key}`, { scroll: false })}
            className={`whitespace-nowrap rounded-xl px-3 py-2 text-left text-sm transition ${t.key === tab.key ? 'bg-royal text-white shadow-lg shadow-royal/30' : 'text-white/60 hover:bg-white/10'}`}>{t.label}</button>))}</nav>
      </aside>
      <div className="min-w-0 space-y-6" key={tab.key}><h1 className="text-4xl">{tab.label}</h1>{tab.render()}</div>
    </div>
  );
}
