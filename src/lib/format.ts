export function money(n: number | string | null | undefined, currency = 'USD') {
  if (n === null || n === undefined || n === '') return '—';
  try { return new Intl.NumberFormat('en', { style: 'currency', currency, maximumFractionDigits: 2 }).format(Number(n)); }
  catch { return `${currency} ${Number(n).toFixed(2)}`; }
}
export const date = (s: string | null | undefined) => (s ? new Date(s).toLocaleDateString('en', { year: 'numeric', month: 'short', day: 'numeric' }) : '—');
export function toCsv(rows: Record<string, unknown>[]) {
  if (!rows.length) return '';
  const cell = (v: unknown) => {
    let s = v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
    if (/^[=+\-@\t\r]/.test(s) && Number.isNaN(Number(s))) s = `'${s}`; // block spreadsheet formula injection
    return `"${s.replace(/"/g, '""')}"`;
  };
  const keys = Object.keys(rows[0]);
  return [keys.map(cell).join(','), ...rows.map((r) => keys.map((k) => cell(r[k])).join(','))].join('\n');
}
