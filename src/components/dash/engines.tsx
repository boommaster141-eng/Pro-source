'use client';
import Link from 'next/link';
import { useState } from 'react';
import { db } from '@/lib/supabase';
import { date, money } from '@/lib/format';
import { Form } from '@/components/ui/Form';
import { Act, Badge, Bars, Card, CsvButton, Loaded, Stat, Table, must, rpc, uid, useLoad, type Row } from './kit';

const METHODS: [string, string][] = [['independent_appraisal', 'Independent appraisal'], ['comparable_sales', 'Comparable sales'], ['income', 'Income approach'], ['cost', 'Cost approach'], ['other', 'Other']];
const method = (m: string | null) => METHODS.find(([k]) => k === m)?.[1] ?? '—';
const pct = (v: unknown) => (v === null || v === undefined ? '—' : `${Number(v).toFixed(2)}%`);
const optional = (v: string) => (v === '' || v === undefined ? null : Number(v));
/** Totals are never added across currencies; rows without a figure are left out, not counted as zero. */
function sum(rows: Row[], key: string) {
  const m = new Map<string, number>();
  rows.forEach((r) => { if (r[key] !== null) m.set(r.currency, (m.get(r.currency) ?? 0) + Number(r[key])); });
  return [...m].map(([c, v]) => money(v, c)).join(' · ') || '—';
}
const positions = () => rpc('my_portfolio', {}) as unknown as Promise<Row[]>;
const NOTE = 'Sandbox records. Values come from valuations recorded by an administrator, not from a market price. Units are not legal title and returns are not guaranteed.';
const Note = () => <p className="rounded-xl border border-gold/30 bg-gold/[0.07] px-4 py-3 text-xs text-gold">{NOTE}</p>;

/* ------------------------------------------------------------------ investor */
export function InvestorOverview() {
  const q = useLoad(async () => {
    const me = await uid();
    const [pos, wallets, kyc, notes] = await Promise.all([
      positions(),
      must(db().from('wallets').select('*').eq('user_id', me)) as Promise<Row[]>,
      must(db().from('kyc_records').select('status').eq('user_id', me).order('created_at', { ascending: false }).limit(1)) as Promise<Row[]>,
      must(db().from('notifications').select('id').is('read_at', null)) as Promise<Row[]>,
    ]);
    return { pos, wallets, kyc: kyc[0]?.status ?? 'not submitted', unread: notes.length };
  });
  return (
    <Loaded q={q}>{(d) => {
      const unvalued = d.pos.filter((p) => p.units > 0 && p.current_value === null).length;
      return (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Stat label="Invested (cost)" value={sum(d.pos, 'cost')} hint={`${d.pos.filter((p) => p.units > 0).length} holding(s)`} href="/investor?tab=holdings" />
            <Stat label="Current value" value={sum(d.pos, 'current_value')} hint={unvalued ? `${unvalued} holding(s) not yet valued` : 'From recorded valuations'} />
            <Stat label="Distributions received" value={sum(d.pos, 'distributions')} hint="Recorded rental income" href="/investor?tab=rental" />
            <Stat label="Total return" value={sum(d.pos, 'total_return')} hint="Value change plus distributions" href="/investor?tab=returns" />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Stat label="Wallet (test funds)" value={d.wallets.map((w) => money(w.balance, w.currency)).join(' · ') || money(0)} href="/investor?tab=wallet" />
            <Stat label="KYC status" value={<Badge v={d.kyc} />} href="/investor?tab=kyc" />
            <Stat label="Unread notifications" value={d.unread} href="/investor?tab=notifications" />
          </div>
          <Card title="Cost by property">{d.pos.length ? <Bars data={d.pos.filter((p) => p.units > 0).map((p) => [`${p.property_title} (${p.currency})`, Number(p.cost)])} format={(n) => n.toLocaleString('en')} /> : <p className="text-sm text-white/50">No holdings yet. <Link className="text-gold underline" href="/investor?tab=invest">See open offers</Link></p>}</Card>
          <Note />
        </>
      );
    }}</Loaded>
  );
}

export function Holdings() {
  const q = useLoad(positions);
  return (
    <Loaded q={q}>{(rows) => (
      <>
        <Note />
        <Card title="Unit holdings" action={<span className="flex gap-2"><CsvButton name="holdings-statement.csv" rows={rows.map(({ offer_id: _o, property_id: _p, ...r }) => ({ ...r, legal_title: 'No - allocation record only', mode: 'SANDBOX' }))} /><button className="btn-ghost !py-1 text-xs" onClick={() => window.print()}>Print / PDF</button></span>}>
          <Table rows={rows} empty="No units allocated yet." cols={[
            ['Property', (h) => <Link className="text-gold underline" href={`/properties/${h.property_id}`}>{h.property_title}</Link>], ['Offer', (h) => h.offer_title],
            ['Units', (h) => `${h.units} of ${h.total_units}`], ['Cost', (h) => money(h.cost, h.currency)], ['Value per unit', (h) => money(h.unit_value, h.currency)],
            ['Current value', (h) => money(h.current_value, h.currency)], ['Valued on', (h) => (h.valuation_date ? `${date(h.valuation_date)} · ${method(h.valuation_method)}` : 'not yet valued')]]} />
        </Card>
      </>
    )}</Loaded>
  );
}

function Scenario() {
  const [out, setOut] = useState<Row[] | null>(null);
  return (
    <Card title="Illustrative scenario">
      <p className="mb-3 text-xs text-white/55">Enter your own assumptions. This is arithmetic on your inputs, <strong className="text-gold">not a forecast, offer or guarantee</strong>. Fees and taxes are ignored; distributions are not reinvested; you can lose money.</p>
      <Form keep submit="Calculate scenario" success="Illustration calculated." fields={[
        { name: 'amount', label: 'Amount', type: 'number', required: true, min: 1, max: 1000000000 }, { name: 'yield', label: 'Assumed yearly distribution %', type: 'number', required: true, min: 0, max: 30 },
        { name: 'growth', label: 'Assumed yearly value change %', type: 'number', required: true, min: -50, max: 30 }, { name: 'years', label: 'Years', type: 'number', required: true, min: 1, max: 30, step: '1' }]}
        onSubmit={async (v) => { setOut(await rpc('illustrative_scenario', { p_amount: +v.amount, p_yield_pct: +v.yield, p_growth_pct: +v.growth, p_years: +v.years }) as unknown as Row[]); }} />
      {out && <div className="mt-4"><p className="mb-2 text-xs text-gold">Illustrative only</p><Table rows={out} cols={[['Year', (r) => r.year], ['Assumed value', (r) => Number(r.value).toLocaleString('en')], ['Distributions to date', (r) => Number(r.distributions_to_date).toLocaleString('en')], ['Total', (r) => Number(r.total).toLocaleString('en')]]} /></div>}
    </Card>
  );
}

export function Returns() {
  const q = useLoad(positions);
  return (
    <>
      <Card title="Recorded returns">
        <Loaded q={q}>{(rows) => <Table rows={rows} empty="No positions yet." cols={[
          ['Property', (r) => r.property_title], ['Cost', (r) => money(r.cost, r.currency)], ['Unrealised change', (r) => money(r.unrealised_gain, r.currency)], ['Distributions', (r) => money(r.distributions, r.currency)],
          ['Total return', (r) => money(r.total_return, r.currency)], ['Return %', (r) => pct(r.total_return_pct)], ['Annualised', (r) => (r.annualised_pct === null ? (r.holding_days !== null && r.holding_days < 365 ? 'after 1 year' : '—') : pct(r.annualised_pct))]]} />}</Loaded>
        <p className="mt-3 text-xs text-white/45">Computed on the server from approved allocations, recorded distributions and the latest valuation. A dash means the data needed has not been recorded. Past results do not indicate future results.</p>
      </Card>
      <Scenario />
    </>
  );
}

/* ------------------------------------------------------------------ admin */
export function AdminOverview({ can }: { can: (p: string) => boolean }) {
  const q = useLoad(async () => {
    const [report, pending] = await Promise.all([
      rpc('admin_report', {}) as unknown as Promise<Row>,
      can('properties.review') ? must(db().from('properties').select('id,code,title,destination_slug,created_at').eq('status', 'submitted').order('created_at')) as Promise<Row[]> : Promise.resolve(null),
    ]);
    return { report, pending };
  });
  const target: Record<string, string> = { kyc: 'kyc', properties: 'properties', applications: 'applications', deposits: 'deposits', withdrawals: 'withdrawals', accounts: 'investors', tickets: 'support' };
  return (
    <Loaded q={q}>{({ report: d, pending }) => (
      <>
        <p className="eyebrow">Waiting for you</p>
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">{Object.entries(d.pending as Record<string, number>).map(([k, v]) => <Stat key={k} label={`Pending ${k}`} value={v} href={target[k] ? `/admin?tab=${target[k]}` : undefined} />)}</div>
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">{(['users_by_role', 'properties_by_status', 'applications_by_status'] as const).map((k) => <Card key={k} title={k.replace(/_/g, ' ')}><Bars data={Object.entries(d[k] as Record<string, number>)} /></Card>)}</div>
        {pending && <Card title="Listings awaiting review" action={<Link className="btn-ghost !py-1 text-xs" href="/admin?tab=properties">Open properties</Link>}>
          <Table rows={pending} empty="No listings are waiting." cols={[['ID', (r) => r.code], ['Name', (r) => r.title], ['Destination', (r) => r.destination_slug], ['Created', (r) => date(r.created_at)]]} /></Card>}
        <Portfolios />
      </>
    )}</Loaded>
  );
}

export function Portfolios() {
  const q = useLoad(async () => rpc('platform_portfolio', {}) as unknown as Promise<Row[]>);
  return (
    <Card title="Investor portfolio totals" action={<CsvButton name="portfolio-totals.csv" rows={q.data ?? []} />}>
      <Loaded q={q}>{(rows) => <Table rows={rows} empty="No allocations have been approved yet." cols={[
        ['Currency', (r) => r.currency], ['Investors', (r) => r.investors], ['Holdings', (r) => r.positions_held], ['Cost', (r) => money(r.cost, r.currency)], ['Cost of valued', (r) => money(r.valued_cost, r.currency)],
        ['Value of valued', (r) => money(r.valued_value, r.currency)], ['Unvalued holdings', (r) => r.unvalued_positions], ['Distributions', (r) => money(r.distributions, r.currency)]]} />}</Loaded>
    </Card>
  );
}

const history = () => must(db().from('price_history').select('*,properties(title)').order('created_at', { ascending: false }).limit(200)) as unknown as Promise<Row[]>;
const HistoryTable = ({ rows }: { rows: Row[] }) => <Table rows={rows} empty="No price changes recorded." cols={[['When', (r) => date(r.created_at)], ['Property', (r) => r.properties?.title ?? '—'], ['Field', (r) => r.field.replace(/_/g, ' ')], ['From', (r) => r.old_value ?? '—'], ['To', (r) => r.new_value ?? '—'], ['Reason', (r) => r.reason || '—']]} />;
// apartments reach their property through floor and building
const units = async () => (await must(db().from('apartments').select('*,floors(level,buildings(name,properties(title,currency)))').order('unit_number').limit(500)) as unknown as Row[])
  .map((r) => ({ ...r, properties: r.floors?.buildings?.properties }) as Row);
const unitCols: [string, (r: Row) => React.ReactNode][] = [['Property', (r) => r.properties?.title], ['Unit', (r) => `${r.floors?.buildings?.name} · floor ${r.floors?.level} · ${r.unit_number}`], ['Area', (r) => `${r.area_sqm} m²`], ['Unit price', (r) => money(r.price, r.properties?.currency)], ['Selling price', (r) => money(r.selling_price, r.properties?.currency)]];

export function Pricing({ apartments, offers }: { apartments: boolean; offers: boolean }) {
  const [unit, setUnit] = useState<Row | null>(null);
  const [offer, setOffer] = useState<Row | null>(null);
  const q = useLoad(async () => ({
    units: apartments ? await units() : [],
    offers: offers ? await must(db().from('investment_offers').select('*,properties(title)').neq('status', 'closed')) as Row[] : [],
    history: await history(),
  }));
  return (
    <Loaded q={q}>{(d) => (
      <>
        {apartments && <Card title="Apartment prices">
          {unit && <div className="mb-4 rounded-xl border border-gold/40 p-4"><p className="mb-2 text-sm">{unit.properties?.title} · unit {unit.unit_number} ({unit.properties?.currency})</p>
            <Form key={unit.id} submit="Save prices" keep fields={[{ name: 'price', label: 'Unit price', type: 'number', min: 0.01, step: '0.01', defaultValue: unit.price }, { name: 'selling', label: 'Selling price', type: 'number', min: 0.01, step: '0.01', defaultValue: unit.selling_price }, { name: 'reason', label: 'Reason for change', required: true, minLength: 3, maxLength: 300 }]}
              onSubmit={async (v) => { await rpc('admin_set_apartment_pricing', { p_id: unit.id, p_price: optional(v.price), p_selling: optional(v.selling), p_reason: v.reason }); await q.reload(); setUnit(null); }} /></div>}
          <Table rows={d.units} empty="No apartments have been added yet. Listers add them under their properties." cols={[...unitCols, ['', (r) => <button type="button" className="btn-ghost !px-3 !py-1 text-xs" onClick={() => setUnit(r)}>Change prices</button>]]} />
        </Card>}
        {offers && <Card title="Investment unit prices">
          {offer && <div className="mb-4 rounded-xl border border-gold/40 p-4"><p className="mb-2 text-sm">{offer.properties?.title} · {offer.title} ({offer.currency}). Existing applications keep their original amount.</p>
            <Form key={offer.id} submit="Save unit price" keep fields={[{ name: 'price', label: 'New price per unit', type: 'number', required: true, min: 0.01, step: '0.01', defaultValue: offer.unit_price }, { name: 'reason', label: 'Reason for change', required: true, minLength: 3, maxLength: 300 },
              ...(offer.status === 'open' ? [{ name: 'ref', label: 'New legal verification reference', required: true, minLength: 3 }] : [])]}
              onSubmit={async (v) => { await rpc('admin_set_offer_price', { p_offer: offer.id, p_price: +v.price, p_reason: v.reason, p_legal_reference: v.ref ?? null }); await q.reload(); setOffer(null); }} /></div>}
          <Table rows={d.offers} empty="No offers yet." cols={[['Property', (r) => r.properties?.title], ['Offer', (r) => r.title], ['Price per unit', (r) => money(r.unit_price, r.currency)], ['Status', (r) => <Badge v={r.status} />], ['', (r) => <button type="button" className="btn-ghost !px-3 !py-1 text-xs" onClick={() => setOffer(r)}>Change unit price</button>]]} />
        </Card>}
        <Card title="Price change history" action={<CsvButton name="price-history.csv" rows={d.history.map(({ properties, ...r }) => ({ property: properties?.title, ...r }))} />}><HistoryTable rows={d.history} /></Card>
      </>
    )}</Loaded>
  );
}

const valuations = () => must(db().from('valuations').select('*,properties(title)').order('valuation_date', { ascending: false }).order('created_at', { ascending: false }).limit(500)) as unknown as Promise<Row[]>;
const valuationCols: [string, (r: Row) => React.ReactNode][] = [['Date', (r) => date(r.valuation_date)], ['Property', (r) => r.properties?.title ?? '—'], ['Value', (r) => money(r.value, r.currency)], ['Method', (r) => method(r.method)], ['Source', (r) => r.source], ['State', (r) => (r.voided_at ? <span title={r.void_reason}><Badge v="cancelled" /></span> : <Badge v="approved" />)]];
const perUnitCols: [string, (r: Row) => React.ReactNode][] = [['Property', (r) => r.property_title], ['Offer', (r) => r.offer_title], ['Units', (r) => r.total_units], ['Share of property', (r) => (r.property_share_pct === null ? 'not set' : `${Number(r.property_share_pct)}%`)], ['Issue price', (r) => money(r.unit_price, r.currency)], ['Value per unit', (r) => money(r.unit_value, r.currency)], ['Valued on', (r) => (r.unit_value === null ? '—' : date(r.valuation_date))]];

export function Valuations({ record, share }: { record: boolean; share: boolean }) {
  const q = useLoad(async () => ({
    list: await valuations(),
    values: await rpc('offer_values', {}) as unknown as Row[],
    props: await must(db().from('properties').select('id,title,currency').in('status', ['approved', 'suspended']).order('title')) as Row[],
  }));
  return (
    <Loaded q={q}>{(d) => (
      <>
        <Card title="Derived value per unit">
          <p className="mb-3 text-xs text-white/50">Latest valuation × share of the property covered by the offer ÷ units. Nothing is shown until both are recorded.</p>
          <Table rows={d.values} empty="No investment offers yet." cols={perUnitCols} />
          {share && d.values.length > 0 && <div className="mt-4"><Form inline submit="Set share" fields={[{ name: 'offer', label: 'Offer', type: 'select', required: true, options: d.values.map((o) => [o.offer_id, `${o.property_title} · ${o.offer_title}`]) }, { name: 'pct', label: 'Share of property covered %', type: 'number', required: true, min: 0.0001, max: 100 }]}
            onSubmit={async (v) => { await rpc('set_offer_share', { p_offer: v.offer, p_pct: +v.pct }); await q.reload(); }} /></div>}
        </Card>
        {record && <Card title="Record a valuation">
          {d.props.length === 0 ? <p className="text-sm text-white/50">A property must be verified before it can be valued.</p> : <Form submit="Record valuation" success="Valuation recorded." fields={[
            { name: 'property', label: 'Verified property', type: 'select', required: true, options: d.props.map((p) => [p.id, `${p.title} (${p.currency})`]) }, { name: 'value', label: 'Value of whole property', type: 'number', required: true, min: 1, step: '0.01' },
            { name: 'date', label: 'Valuation date', type: 'date', required: true }, { name: 'method', label: 'Method', type: 'select', required: true, options: METHODS },
            { name: 'source', label: 'Valuer / report reference', required: true, minLength: 3, maxLength: 300 }, { name: 'note', label: 'Note', type: 'textarea', maxLength: 2000 }]}
            onSubmit={async (v) => { await rpc('record_valuation', { p_property: v.property, p_value: +v.value, p_date: v.date, p_method: v.method, p_source: v.source, p_note: v.note }); await q.reload(); }} />}
        </Card>}
        <Card title="Valuation history" action={<CsvButton name="valuations.csv" rows={d.list.map(({ properties, ...r }) => ({ property: properties?.title, ...r }))} />}>
          <Table rows={d.list} empty="No valuations recorded." cols={[...valuationCols, ['', (r) => record && !r.voided_at && <Act label="Void" ask="Why is this valuation wrong?" done={q.reload} run={(n) => rpc('void_valuation', { p_id: r.id, p_reason: n })} />]]} />
        </Card>
      </>
    )}</Loaded>
  );
}

/* ------------------------------------------------------------------ owner / seller */
export function ListerOverview() {
  const q = useLoad(async () => {
    const me = await uid();
    const [interest, props, user] = await Promise.all([
      rpc('property_interest', {}),
      must(db().from('properties').select('id,status').eq('owner_id', me)),
      must(db().from('users').select('status,role_key').eq('id', me).single()),
    ]) as [Row[], Row[], Row];
    return { interest, props, user };
  });
  return (
    <Loaded q={q}>{(d) => (
      <>
        {d.user.status !== 'approved' && <p className="rounded-xl border border-gold/40 bg-gold/10 p-3 text-sm">Your account is {d.user.status}. An administrator must approve it before you can create listings.</p>}
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">{['draft', 'submitted', 'approved', 'rejected'].map((s) => <Stat key={s} label={s} value={d.props.filter((p) => p.status === s).length} href={`/${d.user.role_key}?tab=properties`} />)}</div>
        <Card title="Interest by property"><p className="mb-2 text-xs text-white/50">Investor identities are not disclosed.</p><Table rows={d.interest} empty="No properties yet." cols={[['Property', (r) => r.title], ['Enquiries', (r) => r.enquiries], ['Applications', (r) => r.applications], ['Units requested', (r) => r.units_requested], ['Purchase offers', (r) => r.sales_offers]]} /></Card>
      </>
    )}</Loaded>
  );
}

export function ListerPricing() {
  const q = useLoad(async () => {
    const me = await uid();
    const mine = (await must(db().from('properties').select('id').eq('owner_id', me)) as Row[]).map((p) => p.id);
    const own = (rows: Row[]) => rows.filter((r) => mine.includes(r.property_id));
    return { units: own(await units()), list: own(await valuations()), history: own(await history()) };
  });
  return (
    <Loaded q={q}>{(d) => (
      <>
        <Card title="Unit and selling prices"><p className="mb-3 text-xs text-white/50">You set unit prices while a listing is a draft. The selling price is set by an administrator.</p><Table rows={d.units} empty="No apartments yet." cols={unitCols} /></Card>
        <Card title="Valuations of my properties"><Table rows={d.list} empty="No valuations recorded." cols={valuationCols} /></Card>
        <Card title="Price change history"><HistoryTable rows={d.history} /></Card>
      </>
    )}</Loaded>
  );
}
