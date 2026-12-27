'use client';
import Link from 'next/link';
import { db } from '@/lib/supabase';
import { date, money } from '@/lib/format';
import { Form } from '@/components/ui/Form';
import { Act, Badge, Bars, Card, CsvButton, Loaded, Shell, Stat, Table, must, rpc, uid, useLoad, type Row } from './kit';
import { Kyc, Notifications, Profile, SalesOffers, Support } from './shared';

async function portfolio() {
  const me = await uid();
  const [holdings, wallets, tx, apps, rent, kyc, notes] = await Promise.all([
    must(db().from('ownership_records').select('*,investment_offers(title,unit_price,currency,total_units,property_id,properties(title,code))').eq('investor_id', me).gt('units', 0)),
    must(db().from('wallets').select('*').eq('user_id', me)),
    must(db().from('wallet_transactions').select('*').eq('user_id', me).order('created_at', { ascending: false })),
    must(db().from('investment_applications').select('*,investment_offers(title)').eq('investor_id', me).order('created_at', { ascending: false })),
    must(db().from('rental_income_records').select('*,investment_offers(title)').eq('investor_id', me).order('period', { ascending: false })),
    must(db().from('kyc_records').select('status').eq('user_id', me).order('created_at', { ascending: false }).limit(1)),
    must(db().from('notifications').select('id').is('read_at', null)),
  ]) as Row[][];
  return { holdings, wallets, tx, apps, rent, kyc: kyc[0]?.status ?? 'not submitted', unread: notes.length };
}
const value = (h: Row) => h.units * Number(h.investment_offers?.unit_price ?? 0);
/** Totals are never added across currencies. */
const byCurrency = (rows: Row[], amount: (r: Row) => number, currency: (r: Row) => string) => {
  const m = new Map<string, number>();
  rows.forEach((r) => m.set(currency(r), (m.get(currency(r)) ?? 0) + amount(r)));
  return [...m].map(([c, v]) => money(v, c)).join(' · ') || money(0);
};

function Overview() {
  const q = useLoad(portfolio);
  return (
    <Loaded q={q}>{(d) => {
      const months = new Map<string, number>();
      [...d.tx].reverse().forEach((t) => { const k = `${t.created_at.slice(0, 7)} ${t.currency} ${t.type}`; months.set(k, (months.get(k) ?? 0) + Number(t.amount)); });
      return (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Stat label="Portfolio (at unit price)" value={byCurrency(d.holdings, value, (h) => h.investment_offers?.currency ?? 'USD')} hint="Not a market valuation · sandbox" />
            <Stat label="Available balance" value={byCurrency(d.wallets, (w) => Number(w.balance), (w) => w.currency)} hint="Test funds" />
            <Stat label="Rental income recorded" value={byCurrency(d.rent, (r) => Number(r.amount), (r) => r.currency)} />
            <Stat label="KYC status" value={<Badge v={d.kyc} />} hint={`${d.unread} unread notifications`} />
          </div>
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <Card title="Allocation by property"><Bars data={d.holdings.map((h) => [`${h.investment_offers?.properties?.title ?? 'Property'} (${h.investment_offers?.currency})`, value(h)])} format={(n) => n.toLocaleString('en')} /></Card>
            <Card title="Cash activity by month"><Bars data={[...months]} format={(n) => n.toLocaleString('en')} /></Card>
          </div>
        </>
      );
    }}</Loaded>
  );
}

function Holdings() {
  const q = useLoad(portfolio);
  return (
    <Loaded q={q}>{(d) => {
      const rows = d.holdings.map((h) => ({ property: h.investment_offers?.properties?.title, property_code: h.investment_offers?.properties?.code, offer: h.investment_offers?.title, units: h.units, eligible_units: h.investment_offers?.total_units, unit_price: h.investment_offers?.unit_price, currency: h.investment_offers?.currency, updated: h.updated_at, legal_title: 'No - allocation record only', mode: 'SANDBOX' }));
      return (
        <Card title="Unit holdings" action={<span className="flex gap-2"><CsvButton name="holdings-statement.csv" rows={rows} /><button className="btn-ghost !py-1 text-xs" onClick={() => window.print()}>Print / PDF</button></span>}>
          <p className="mb-3 text-xs text-gold">Ownership records show allocated units only. They are not legal title to any property.</p>
          <Table rows={d.holdings} empty="No units allocated yet." cols={[
            ['Property', (h) => h.investment_offers?.properties?.title ?? '—'], ['Offer', (h) => h.investment_offers?.title], ['Units', (h) => `${h.units} of ${h.investment_offers?.total_units}`],
            ['Share of eligible', (h) => `${((100 * h.units) / h.investment_offers?.total_units).toFixed(2)}%`], ['At unit price', (h) => money(value(h), h.investment_offers?.currency)],
            ['', (h) => <Link className="text-gold underline" href={`/properties/${h.investment_offers?.property_id}`}>View</Link>]]} />
        </Card>
      );
    }}</Loaded>
  );
}

function Invest() {
  const q = useLoad(async () => must(db().from('investment_offers').select('*,properties(title,legal_structure)').eq('status', 'open')) as Promise<Row[]>);
  return (
    <Loaded q={q}>{(rows) => rows.length === 0 ? <Card><p className="text-white/60">No offers are open.</p></Card> : <>{rows.map((o) => (
      <Card key={o.id} title={`${o.properties?.title} — ${o.title}`}>
        <p className="text-sm text-white/70">{money(o.unit_price, o.currency)} per unit · minimum {o.min_units} · {o.total_units} eligible units</p>
        <p className="mt-2 text-sm text-white/60">{o.structure_description}</p>
        <p className="mt-2 text-xs text-gold">Sandbox application. Funds are test balances. Units are not legal title; returns are not guaranteed.</p>
        <div className="mt-3"><Form inline submit="Apply" success="Application submitted; funds are held until review." fields={[{ name: 'units', label: 'Units', type: 'number', required: true, min: o.min_units, max: o.total_units, step: '1' }]}
          onSubmit={async (v) => { await rpc('apply_investment', { p_offer: o.id, p_units: Number(v.units) }); }} /></div>
      </Card>))}</>}</Loaded>
  );
}

function Applications() {
  const q = useLoad(portfolio);
  return (
    <Card title="Applications"><Loaded q={q}>{(d) => <Table rows={d.apps} empty="No applications yet." cols={[
      ['Date', (a) => date(a.created_at)], ['Offer', (a) => a.investment_offers?.title ?? '—'], ['Units', (a) => a.units], ['Amount', (a) => money(a.amount, a.currency)], ['Status', (a) => <Badge v={a.status} />], ['Note', (a) => a.note || '—'],
      ['', (a) => a.status === 'pending' && <Act label="Cancel" done={q.reload} confirm="Cancel and release held funds?" run={() => rpc('cancel_application', { p_id: a.id })} />]]} />}</Loaded></Card>
  );
}

function Wallet() {
  const q = useLoad(async () => {
    const me = await uid();
    const [wallets, deposits, withdrawals] = await Promise.all([
      must(db().from('wallets').select('*').eq('user_id', me)),
      must(db().from('payment_requests').select('*').eq('user_id', me).order('created_at', { ascending: false })),
      must(db().from('withdrawal_requests').select('*').eq('user_id', me).order('created_at', { ascending: false })),
    ]) as Row[][];
    return { wallets, deposits, withdrawals };
  });
  const money_ = [{ name: 'amount', label: 'Amount', type: 'number' as const, required: true, min: 0.01, step: '0.01' }, { name: 'currency', label: 'Currency', type: 'select' as const, required: true, options: ['USD', 'AED', 'EUR', 'JPY', 'CNY', 'INR'].map((c) => [c, c] as [string, string]) }];
  return (
    <>
      <p className="rounded-xl border border-gold/40 bg-gold/10 p-3 text-sm">Sandbox wallet. No card or bank details are collected and no money moves.</p>
      <Loaded q={q}>{(d) => (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">{d.wallets.length === 0 ? <Stat label="Balance" value={money(0)} /> : d.wallets.map((w) => <Stat key={w.id} label={`${w.currency} available`} value={money(w.balance, w.currency)} hint={`${money(w.held, w.currency)} held`} />)}</div>
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <Card title="Request test deposit"><Form submit="Request deposit" success="Recorded. Awaiting admin approval." fields={[...money_, { name: 'reference', label: 'Reference (optional)', maxLength: 200 }]}
              onSubmit={async (v) => { await rpc('request_deposit', { p_amount: Number(v.amount), p_currency: v.currency, p_reference: v.reference }); await q.reload(); }} /></Card>
            <Card title="Request test withdrawal"><Form submit="Request withdrawal" success="Recorded. Funds are held until review." fields={[...money_, { name: 'destination', label: 'Destination note (never enter card numbers)', required: true, minLength: 3, maxLength: 200 }]}
              onSubmit={async (v) => { await rpc('request_withdrawal', { p_amount: Number(v.amount), p_currency: v.currency, p_destination: v.destination }); await q.reload(); }} /></Card>
          </div>
          <Card title="Payment status"><Table rows={[...d.deposits.map((r) => ({ ...r, kind: 'deposit' })), ...d.withdrawals.map((r) => ({ ...r, kind: 'withdrawal' }))].sort((a: Row, b: Row) => b.created_at.localeCompare(a.created_at))} cols={[
            ['Date', (r) => date(r.created_at)], ['Type', (r) => r.kind], ['Amount', (r) => money(r.amount, r.currency)], ['Status', (r) => <Badge v={r.status} />], ['Note', (r) => r.review_note || '—']]} /></Card>
        </>
      )}</Loaded>
    </>
  );
}

function History() {
  const q = useLoad(async () => {
    const d = await portfolio();
    const ledger = await must(db().from('token_allocations').select('*,investment_offers(title)').eq('investor_id', await uid()).order('created_at', { ascending: false })) as Row[];
    return { ...d, ledger };
  });
  return (
    <Loaded q={q}>{(d) => (
      <>
        <Card title="Wallet transactions" action={<CsvButton name="transactions-statement.csv" rows={d.tx.map((t) => ({ date: t.created_at, type: t.type, amount: t.amount, currency: t.currency, reference: t.reference_id, mode: 'SANDBOX' }))} />}>
          <Table rows={d.tx} cols={[['Date', (t) => date(t.created_at)], ['Type', (t) => <Badge v={t.type} />], ['Amount', (t) => money(t.amount, t.currency)], ['Refunds', (t) => (t.type === 'refund' ? 'Refunded to wallet' : '—')]]} />
        </Card>
        <Card title="Unit ledger" action={<CsvButton name="unit-ledger.csv" rows={d.ledger.map((l) => ({ date: l.created_at, offer: l.investment_offers?.title, entry: l.entry_type, units: l.units, mode: 'SANDBOX' }))} />}>
          <Table rows={d.ledger} cols={[['Date', (l) => date(l.created_at)], ['Offer', (l) => l.investment_offers?.title ?? '—'], ['Entry', (l) => <Badge v={l.entry_type} />], ['Units', (l) => l.units]]} />
        </Card>
      </>
    )}</Loaded>
  );
}

function Rental() {
  const q = useLoad(portfolio);
  return <Card><p className="mb-3 text-xs text-white/50">Recorded only where legally applicable. Past distributions do not indicate future income.</p><Loaded q={q}>{(d) => <Table rows={d.rent} empty="No rental income has been recorded." cols={[['Period', (r) => r.period], ['Offer', (r) => r.investment_offers?.title ?? '—'], ['Units', (r) => r.units], ['Amount', (r) => money(r.amount, r.currency)]]} />}</Loaded></Card>;
}

export function InvestorDashboard() {
  return <Shell title="Investor" tabs={[
    { key: 'overview', label: 'Overview', render: () => <Overview /> },
    { key: 'holdings', label: 'My properties & units', render: () => <Holdings /> },
    { key: 'invest', label: 'Open offers', render: () => <Invest /> },
    { key: 'applications', label: 'Applications', render: () => <Applications /> },
    { key: 'wallet', label: 'Wallet', render: () => <Wallet /> },
    { key: 'history', label: 'Transactions', render: () => <History /> },
    { key: 'rental', label: 'Rental income', render: () => <Rental /> },
    { key: 'offers', label: 'Purchase offers', render: () => <SalesOffers as="buyer" /> },
    { key: 'kyc', label: 'KYC', render: () => <Kyc /> },
    { key: 'notifications', label: 'Notifications', render: () => <Notifications /> },
    { key: 'support', label: 'Support', render: () => <Support /> },
    { key: 'profile', label: 'Profile', render: () => <Profile /> },
  ]} />;
}
