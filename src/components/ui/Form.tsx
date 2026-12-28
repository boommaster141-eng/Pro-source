'use client';
import { useState, type FormEvent } from 'react';
import { useBackendReady } from './Backend';

export type Field = {
  name: string; label: string;
  type?: 'text' | 'email' | 'password' | 'number' | 'textarea' | 'select' | 'file' | 'tel' | 'month' | 'date';
  options?: [string, string][]; required?: boolean; min?: number; max?: number; step?: string;
  minLength?: number; maxLength?: number; accept?: string; placeholder?: string; defaultValue?: string | number | null;
};
export type Values = Record<string, string> & { files?: Record<string, File> };

/** Every form validates (HTML constraints here, CHECK constraints in the database) and reports the outcome. */
export function Form({ fields, submit, onSubmit, success = 'Saved', inline, keep }: {
  fields: Field[]; submit: string; inline?: boolean; keep?: boolean; success?: string;
  onSubmit: (v: Values) => Promise<string | void>;
}) {
  const ready = useBackendReady();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  async function handle(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const values = { files: {} } as Values;
    for (const [k, v] of new FormData(form).entries()) {
      if (v instanceof File) { if (v.size) values.files![k] = v; }
      else (values as Record<string, unknown>)[k] = v.trim();
    }
    setBusy(true); setMsg(null);
    try {
      const text = await onSubmit(values);
      setMsg({ ok: true, text: text || success });
      if (!keep) form.reset();
    } catch (err) {
      const text = err instanceof Error ? err.message : String((err as { message?: string })?.message ?? err);
      setMsg({ ok: false, text: /failed to fetch|networkerror|load failed/i.test(text) ? 'We could not reach the server. Check your connection and try again.' : text });
    } finally { setBusy(false); }
  }
  return (
    <form onSubmit={handle} className={inline ? 'flex flex-wrap items-end gap-3' : 'grid gap-3.5 grid-cols-[repeat(auto-fit,minmax(min(100%,13rem),1fr))]'}>
      {fields.map((f) => (
        <label key={f.name} className={`text-xs text-white/60 ${f.type === 'textarea' ? 'col-span-full w-full' : ''}`}>
          {f.label}
          {f.type === 'textarea' ? (
            <textarea name={f.name} className="input mt-1" rows={3} required={f.required} minLength={f.minLength} maxLength={f.maxLength} defaultValue={f.defaultValue ?? ''} />
          ) : f.type === 'select' ? (
            <select name={f.name} className="input mt-1" required={f.required} defaultValue={f.defaultValue ?? ''}>
              <option value="">Select…</option>
              {f.options?.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          ) : (
            <input name={f.name} type={f.type ?? 'text'} className="input mt-1" required={f.required} min={f.min} max={f.max} step={f.step ?? (f.type === 'number' ? 'any' : undefined)}
              minLength={f.minLength} maxLength={f.maxLength} accept={f.accept} placeholder={f.placeholder} defaultValue={f.defaultValue ?? undefined} />
          )}
        </label>
      ))}
      <div className={inline ? 'flex items-center gap-3' : 'col-span-full flex flex-wrap items-center gap-3'}>
        <button className="btn-primary" disabled={busy || !ready}>{busy ? 'Working…' : submit}</button>
        {!ready && <span className="text-xs text-white/45">Online submissions are not open yet.</span>}
        {msg && <span role="status" className={`text-sm ${msg.ok ? 'text-emerald-400' : 'text-red-400'}`}>{msg.text}</span>}
      </div>
    </form>
  );
}
