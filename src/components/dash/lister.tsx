'use client';
import { db } from '@/lib/supabase';
import { date, money } from '@/lib/format';
import { Badge, Card, Loaded, Shell, Stat, Table, must, openPrivate, rpc, uid, useLoad, Act, type Row, type Tab } from './kit';
import { PropertyList } from './properties';
import { ListerOverview, ListerPricing } from './engines';
import { Kyc, Leads, Notifications, Profile, SalesOffers, Support } from './shared';

function Commissions() {
  const q = useLoad(async () => must(db().from('seller_commissions').select('*,sales_offers(amount,properties(title))').eq('seller_id', await uid()).order('created_at', { ascending: false })) as Promise<Row[]>);
  return <Card><Loaded q={q}>{(rows) => <Table rows={rows} empty="No commissions recorded." cols={[['Date', (r) => date(r.created_at)], ['Property', (r) => r.sales_offers?.properties?.title ?? '—'], ['Sale amount', (r) => money(r.sales_offers?.amount, r.currency)], ['Rate', (r) => `${r.rate_percent}%`], ['Commission', (r) => money(r.amount, r.currency)], ['Status', (r) => <Badge v={r.status} />]]} />}</Loaded></Card>;
}

function Documents() {
  const q = useLoad(async () => must(db().from('property_documents').select('*,properties!inner(title,owner_id)').eq('properties.owner_id', await uid()).order('created_at', { ascending: false })) as Promise<Row[]>);
  return <Card><p className="mb-2 text-xs text-white/50">Upload documents from a listing under My listings.</p><Loaded q={q}>{(rows) => <Table rows={rows} empty="No documents yet." cols={[['Uploaded', (r) => date(r.created_at)], ['Property', (r) => r.properties.title], ['Type', (r) => r.doc_type], ['Title', (r) => r.title], ['', (r) => <Act label="View" run={() => openPrivate('property-documents', r.storage_path)} />]]} />}</Loaded></Card>;
}

const common: Tab[] = [
  { key: 'kyc', group: 'Account', label: 'KYC', render: () => <Kyc /> },
  { key: 'notifications', group: 'Account', label: 'Notifications', render: () => <Notifications /> },
  { key: 'support', group: 'Account', label: 'Support', render: () => <Support /> },
  { key: 'profile', group: 'Account', label: 'Profile', render: () => <Profile /> },
];

export function OwnerDashboard() {
  return <Shell title="Property owner" tabs={[
    { key: 'overview', group: 'Dashboard', label: 'Overview', render: () => <ListerOverview /> },
    { key: 'properties', group: 'Listings', label: 'My properties', render: () => <PropertyList /> },
    { key: 'pricing', group: 'Listings', label: 'Pricing & valuations', render: () => <ListerPricing /> },
    { key: 'enquiries', group: 'Deals', label: 'Enquiries', render: () => <Leads /> },
    { key: 'offers', group: 'Deals', label: 'Purchase offers', render: () => <SalesOffers as="lister" /> },
    ...common,
  ]} />;
}

export function SellerDashboard() {
  return <Shell title="Seller / Broker" tabs={[
    { key: 'overview', group: 'Dashboard', label: 'Overview', render: () => <ListerOverview /> },
    { key: 'properties', group: 'Listings', label: 'My listings', render: () => <PropertyList /> },
    { key: 'pricing', group: 'Listings', label: 'Pricing & valuations', render: () => <ListerPricing /> },
    { key: 'leads', group: 'Deals', label: 'Enquiries & leads', render: () => <Leads /> },
    { key: 'offers', group: 'Deals', label: 'Offers & negotiation', render: () => <SalesOffers as="lister" /> },
    { key: 'sales', group: 'Deals', label: 'Sales history', render: () => <SalesOffers as="lister" acceptedOnly /> },
    { key: 'commissions', group: 'Deals', label: 'Commissions', render: () => <Commissions /> },
    { key: 'documents', group: 'Listings', label: 'Documents', render: () => <Documents /> },
    ...common,
  ]} />;
}
