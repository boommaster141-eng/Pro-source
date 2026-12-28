import { LICENSES } from '@/config/licenses';

export const metadata = { title: 'Image and asset credits' };

/** Renders the licence record that ships with the assets, so attribution cannot drift from the files. */
export default function Credits() {
  const rows = LICENSES.split('\n').filter((l) => l.startsWith('| `') || l.startsWith('| City') || l.startsWith('| Fonts')).map((l) => l.split('|').slice(1, -1).map((c) => c.trim().replace(/`/g, '')));
  const link = (value: string) => { const m = value.match(/^\[(.+)\]\((.+)\)$/) ?? value.match(/^(https?:\S+)$/); return m ? <a className="underline" href={m[2] ?? m[1]}>{m[2] ? m[1] : 'source'}</a> : value; };
  return (
    <div className="mx-auto max-w-4xl px-6 pb-20 pt-28">
      <h1 className="font-display text-4xl">Image and asset credits</h1>
      <p className="mt-3 text-white/60">Photographs show real places for atmosphere only. None of them is a listed property.</p>
      <ul className="mt-8 space-y-3 text-sm">{rows.map(([file, source, licence, credit]) => <li key={file} className="glass break-words p-4"><b>{file}</b><br />{link(source)} · {link(licence)} · {credit}</li>)}</ul>
    </div>
  );
}
