'use client';
import { db } from '@/lib/supabase';
import { date, money } from '@/lib/format';
import { Badge, Card, Loaded, Shell, Stat, Table, must, openPrivate, rpc, uid, useLoad, Act, type Row, type Tab } from './kit';
import { PropertyList } from './properties';
import { Kyc, Leads, Notifications, Profile, SalesOffers, Support } from './shared';

function Overview() {
  const q = useLoad(async () => {
    const [interest, props, me] = await Promise.all([
      rpc('property_interest', {}),
      must(db().from('properties').select('id,status').eq('owner_id', await uid())),
      must(db().from('users').select('status').eq('id', await uid()).single()),
    ]) as [Row[], Row[], Row];
    return { interest, props, status: me.status as string };
  });
  return (
    <Loaded q={q}>{(d) => (
      <>
        {d.status !== 'approved' && <p className="rounded-xl border border-gold/40 bg-gold/10 p-3 text-sm">Your account is {d.status}. An administrator must approve it before you can create listings.</p>}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">{['draft', 'submitted', 'approved', 'rejected'].map((s) => <Stat key={s} label={s} value={d.props.filter((p) => p.status === s).length} />)}</div>
        <Card title="Interest by property"><p className="mb-2 text-xs text-white/50">Investor identities are not disclosed.</p><Table rows={d.interest} cols={[['Property', (r) => r.title], ['Enquiries', (r) => r.enquiries], ['Applications', (r) => r.applications], ['Units requested', (r) => r.units_requested], ['Purchase offers', (r) => r.sales_offers]]} /></Card>
      </>
    )}</Loaded>
  );
}

function Commissions() {
  const q = useLoad(async () => must(db().from('seller_commissions').select('*,sales_offers(amount,properties(title))').eq('seller_id', await uid()).order('created_at', { ascending: false })) as Promise<Row[]>);
  return <Card><Loaded q={q}>{(rows) => <Table rows={rows} empty="No commissions recorded." cols={[['Date', (r) => date(r.created_at)], ['Property', (r) => r.sales_offers?.properties?.title ?? '—'], ['Sale amount', (r) => money(r.sales_offers?.amount, r.currency)], ['Rate', (r) => `${r.rate_percent}%`], ['Commission', (r) => money(r.amount, r.currency)], ['Status', (r) => <Badge v={r.status} />]]} />}</Loaded></Card>;
}

function Documents() {
  const q = useLoad(async () => must(db().from('property_documents').select('*,properties!inner(title,owner_id)').eq('properties.owner_id', await uid()).order('created_at', { ascending: false })) as Promise<Row[]>);
  return <Card><p className="mb-2 text-xs text-white/50">Upload documents from a listing under My listings.</p><Loaded q={q}>{(rows) => <Table rows={rows} empty="No documents yet." cols={[['Uploaded', (r) => date(r.created_at)], ['Property', (r) => r.properties.title], ['Type', (r) => r.doc_type], ['Title', (r) => r.title], ['', (r) => <Act label="View" run={() => openPrivate('property-documents', r.storage_path)} />]]} />}</Loaded></Card>;
}

const common: Tab[] = [
  { key: 'kyc', label: 'KYC', render: () => <Kyc /> },
  { key: 'notifications', label: 'Notifications', render: () => <Notifications /> },
  { key: 'support', label: 'Support', render: () => <Support /> },
  { key: 'profile', label: 'Profile', render: () => <Profile /> },
];

export function OwnerDashboard() {
  return <Shell title="Property owner" tabs={[
    { key: 'overview', label: 'Overview', render: () => <Overview /> },
    { key: 'properties', label: 'My properties', render: () => <PropertyList /> },
    { key: 'enquiries', label: 'Enquiries', render: () => <Leads /> },
    { key: 'offers', label: 'Purchase offers', render: () => <SalesOffers as="lister" /> },
    ...common,
  ]} />;
}

export function SellerDashboard() {
  return <Shell title="Seller / Broker" tabs={[
    { key: 'overview', label: 'Overview', render: () => <Overview /> },
    { key: 'properties', label: 'My listings', render: () => <PropertyList /> },
    { key: 'leads', label: 'Enquiries & leads', render: () => <Leads /> },
    { key: 'offers', label: 'Offers & negotiation', render: () => <SalesOffers as="lister" /> },
    { key: 'sales', label: 'Sales history', render: () => <SalesOffers as="lister" acceptedOnly /> },
    { key: 'commissions', label: 'Commissions', render: () => <Commissions /> },
    { key: 'documents', label: 'Documents', render: () => <Documents /> },
    ...common,
  ]} />;
}
