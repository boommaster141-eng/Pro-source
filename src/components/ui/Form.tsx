'use client';
import { useState, type FormEvent } from 'react';

export type Field = {
  name: string; label: string;
  type?: 'text' | 'email' | 'password' | 'number' | 'textarea' | 'select' | 'file' | 'tel' | 'month';
  options?: [string, string][]; required?: boolean; min?: number; max?: number; step?: string;
  minLength?: number; maxLength?: number; accept?: string; placeholder?: string; defaultValue?: string | number | null;
};
export type Values = Record<string, string> & { files?: Record<string, File> };

/** Every form validates (HTML constraints here, CHECK constraints in the database) and reports the outcome. */
export function Form({ fields, submit, onSubmit, success = 'Saved', inline, keep }: {
  fields: Field[]; submit: string; inline?: boolean; keep?: boolean; success?: string;
  onSubmit: (v: Values) => Promise<string | void>;
}) {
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
      setMsg({ ok: false, text: err instanceof Error ? err.message : String((err as { message?: string })?.message ?? err) });
    } finally { setBusy(false); }
  }
  return (
    <form onSubmit={handle} className={inline ? 'flex flex-wrap items-end gap-3' : 'grid gap-3 sm:grid-cols-2'}>
      {fields.map((f) => (
        <label key={f.name} className={`text-xs text-white/60 ${f.type === 'textarea' ? 'sm:col-span-2 w-full' : ''}`}>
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
      <div className={inline ? 'flex items-center gap-3' : 'flex items-center gap-3 sm:col-span-2'}>
        <button className="btn-primary" disabled={busy}>{busy ? 'Working…' : submit}</button>
        {msg && <span role="status" className={`text-sm ${msg.ok ? 'text-emerald-400' : 'text-red-400'}`}>{msg.text}</span>}
      </div>
    </form>
  );
}
