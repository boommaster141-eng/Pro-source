'use client';
import { db } from '@/lib/supabase';
import { date, money } from '@/lib/format';
import { Form } from '@/components/ui/Form';
import { Act, Badge, Bars, Card, CsvButton, Loaded, Shell, Stat, Table, must, openPrivate, rpc, useLoad, type Row, type Tab } from './kit';
import { PropertyList } from './properties';
import { Leads, Profile, Support } from './shared';
import { AdminOverview, Portfolios, Pricing, Valuations } from './engines';

const rows = (table: string, select = '*', order = 'created_at') => must(db().from(table).select(select).order(order, { ascending: false }).limit(500)) as unknown as Promise<Row[]>;
const who = (r: Row) => r.users?.email ?? r.users?.phone ?? '—';

/** A review list: load rows, show columns, offer actions. */
function List({ load, cols, csv, deps = [] }: { load: () => Promise<Row[]>; cols: (reload: () => void) => [string, (r: Row) => React.ReactNode][]; csv?: string; deps?: unknown[] }) {
  const q = useLoad(load, deps);
  return <Card action={csv ? <CsvButton name={csv} rows={(q.data ?? []).map(({ users: _u, ...r }) => r)} /> : undefined}><Loaded q={q}>{(d) => <Table rows={d} cols={cols(q.reload)} />}</Loaded></Card>;
}

const Users = ({ role }: { role: string }) => (
  <List deps={[role]} csv={`${role}s.csv`} load={() => must(db().from('users').select('*,profiles(full_name,company_name,country)').eq('role_key', role).order('created_at', { ascending: false })) as Promise<Row[]>}
    cols={(reload) => [['Joined', (r) => date(r.created_at)], ['Name', (r) => r.profiles?.full_name || '—'], ['Contact', (r) => r.email || r.phone], ['Status', (r) => <Badge v={r.status} />],
      ['', (r) => <span className="flex flex-wrap gap-1">{r.status !== 'approved' && <Act label="Approve" done={reload} run={() => rpc('admin_set_account_status', { target: r.id, new_status: 'approved' })} />}
        {r.status === 'pending' && <Act label="Reject" ask="Reason" done={reload} run={(n) => rpc('admin_set_account_status', { target: r.id, new_status: 'rejected', reason: n })} />}
        {r.status === 'approved' && <Act label="Suspend" ask="Reason" done={reload} run={(n) => rpc('admin_set_account_status', { target: r.id, new_status: 'suspended', reason: n })} />}</span>]]} />
);

const PERMS = ['users.manage', 'kyc.review', 'properties.review', 'offers.manage', 'applications.review', 'wallet.manage', 'commissions.manage', 'support.manage', 'content.manage', 'settings.manage', 'audit.read', 'reports.read'];
function Staff() {
  const q = useLoad(async () => must(db().from('users').select('id,email,role_key,status,staff_permissions(permission)').order('email')) as Promise<Row[]>);
  return (
    <Loaded q={q}>{(all) => (
      <>
        <Card title="Admin staff"><Table rows={all.filter((u) => u.role_key === 'admin_staff')} cols={[['Email', (r) => r.email], ['Status', (r) => <Badge v={r.status} />], ['Permissions', (r) => r.staff_permissions.map((p: Row) => p.permission).join(', ') || 'none']]} /></Card>
        <Card title="Grant staff access"><p className="mb-2 text-xs text-white/50">Converts the chosen account into admin staff and replaces its permissions.</p>
          <form className="space-y-3" onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            try { await rpc('admin_set_staff', { target: f.get('user'), perms: f.getAll('perm') }); await q.reload(); } catch (err) { alert((err as Error).message); }
          }}>
            <select name="user" className="input" required aria-label="Account"><option value="">Select account…</option>{all.filter((u) => u.role_key !== 'super_admin').map((u) => <option key={u.id} value={u.id}>{u.email} ({u.role_key})</option>)}</select>
            <div className="grid grid-cols-1 gap-1 sm:grid-cols-3">{PERMS.map((p) => <label key={p} className="text-sm"><input type="checkbox" name="perm" value={p} className="mr-2" />{p}</label>)}</div>
            <button className="btn-primary">Save staff permissions</button>
          </form></Card>
      </>
    )}</Loaded>
  );
}

const KycReview = () => (
  <List load={() => rows('kyc_records', '*,users!kyc_records_user_id_fkey(email,phone)')} cols={(reload) => [
    ['Submitted', (r) => date(r.created_at)], ['Account', who], ['Legal name', (r) => r.legal_name], ['Type', (r) => r.document_type], ['Status', (r) => <Badge v={r.status} />],
    ['Document', (r) => <Act label="View" run={() => openPrivate('kyc-documents', r.document_path)} />],
    ['', (r) => r.status === 'pending' && <span className="flex gap-1"><Act label="Approve" done={reload} run={() => rpc('review_kyc', { p_id: r.id, p_decision: 'approved' })} /><Act label="Reject" ask="Reason" done={reload} run={(n) => rpc('review_kyc', { p_id: r.id, p_decision: 'rejected', p_note: n })} /></span>]]} />
);

function Offers() {
  const q = useLoad(async () => ({ offers: await rows('investment_offers', '*,properties(title)'), props: await must(db().from('properties').select('id,title,currency').eq('status', 'approved')) as Row[] }));
  return (
    <Loaded q={q}>{(d) => (
      <>
        <Card title="Offers"><Table rows={d.offers} cols={[['Property', (r) => r.properties?.title], ['Offer', (r) => r.title], ['Units', (r) => r.total_units], ['Unit price', (r) => money(r.unit_price, r.currency)], ['Minimum', (r) => r.min_units], ['Status', (r) => <Badge v={r.status} />], ['Legal reference', (r) => r.legal_reference ?? 'not verified'],
          ['', (r) => <>{r.status === 'draft' && <Act label="Record legal verification & open" ask="Legal verification reference (opinion, approval or filing number)" done={q.reload} run={(ref) => rpc('open_offer', { p_id: r.id, p_legal_reference: ref })} />}{r.status === 'open' && <Act label="Close" done={q.reload} run={() => rpc('close_offer', { p_id: r.id })} />}</>]]} /></Card>
        <Card title="Create offer (draft)"><Form submit="Create draft offer" fields={[
          { name: 'property', label: 'Approved property', type: 'select', required: true, options: d.props.map((p) => [p.id, `${p.title} (${p.currency})`]) }, { name: 'title', label: 'Offer title', required: true },
          { name: 'units', label: 'Total eligible units', type: 'number', required: true, min: 1, step: '1' }, { name: 'price', label: 'Unit price', type: 'number', required: true, min: 0.01, step: '0.01' },
          { name: 'min', label: 'Minimum units (where legally permitted)', type: 'number', required: true, min: 1, step: '1', defaultValue: 1 }, { name: 'structure', label: 'Approved investment structure', type: 'textarea', required: true }]}
          onSubmit={async (v) => { await rpc('create_offer', { p_property: v.property, p_title: v.title, p_total_units: +v.units, p_unit_price: +v.price, p_min_units: +v.min, p_structure: v.structure }); await q.reload(); }} /></Card>
      </>
    )}</Loaded>
  );
}

const Applications = () => (
  <List csv="applications.csv" load={() => rows('investment_applications', '*,users!investment_applications_investor_id_fkey(email,phone),investment_offers(title)')} cols={(reload) => [
    ['Date', (r) => date(r.created_at)], ['Investor', who], ['Offer', (r) => r.investment_offers?.title], ['Units', (r) => r.units], ['Amount', (r) => money(r.amount, r.currency)], ['Status', (r) => <Badge v={r.status} />],
    ['', (r) => <span className="flex gap-1">{r.status === 'pending' && <><Act label="Approve & allocate" done={reload} run={() => rpc('review_application', { p_id: r.id, p_decision: 'approved' })} /><Act label="Reject" ask="Reason" done={reload} run={(n) => rpc('review_application', { p_id: r.id, p_decision: 'rejected', p_note: n })} /></>}
      {r.status === 'approved' && <Act label="Refund" ask="Refund reason" done={reload} run={(n) => rpc('refund_application', { p_id: r.id, p_note: n })} />}</span>]]} />
);

function Allocations() {
  const q = useLoad(async () => ({ offers: await must(db().from('investment_offers').select('id,title').neq('status', 'draft')) as Row[] }));
  return (
    <>
      <List csv="allocations.csv" load={() => rows('token_allocations', '*,users!token_allocations_investor_id_fkey(email,phone),investment_offers(title)')} cols={() => [['Date', (r) => date(r.created_at)], ['Investor', who], ['Offer', (r) => r.investment_offers?.title], ['Entry', (r) => <Badge v={r.entry_type} />], ['Units', (r) => r.units]]} />
      <Card title="Record rental income (pro rata, sandbox)"><Loaded q={q}>{(d) => <Form submit="Distribute" success="Distribution recorded." fields={[
        { name: 'offer', label: 'Offer', type: 'select', required: true, options: d.offers.map((o) => [o.id, o.title]) }, { name: 'period', label: 'Month', type: 'month', required: true }, { name: 'total', label: 'Total for all eligible units', type: 'number', required: true, min: 0.01, step: '0.01' }]}
        onSubmit={async (v) => { const n = await rpc('record_rental_income', { p_offer: v.offer, p_period: v.period, p_total: +v.total }); return `Recorded for ${n} holder(s).`; }} />}</Loaded></Card>
    </>
  );
}

const Requests = ({ table, fn, label }: { table: 'payment_requests' | 'withdrawal_requests'; fn: string; label: string }) => (
  <List deps={[table]} csv={`${label}.csv`} load={() => rows(table, `*,users!${table}_user_id_fkey(email,phone)`)} cols={(reload) => [
    ['Date', (r) => date(r.created_at)], ['Account', who], ['Amount', (r) => money(r.amount, r.currency)], ['Reference', (r) => r.reference || r.destination_note || '—'], ['Status', (r) => <Badge v={r.status} />],
    ['', (r) => r.status === 'pending' && <span className="flex gap-1"><Act label="Approve" done={reload} run={() => rpc(fn, { p_id: r.id, p_decision: 'approved' })} /><Act label="Reject" ask="Reason" done={reload} run={(n) => rpc(fn, { p_id: r.id, p_decision: 'rejected', p_note: n })} /></span>]]} />
);
const Wallets = () => <List csv="wallets.csv" load={() => must(db().from('wallets').select('*,users!wallets_user_id_fkey(email,phone)')) as Promise<Row[]>} cols={() => [['Account', who], ['Currency', (r) => r.currency], ['Available', (r) => money(r.balance, r.currency)], ['Held', (r) => money(r.held, r.currency)]]} />;
const Transactions = () => <List csv="transactions.csv" load={() => rows('wallet_transactions', '*,users!wallet_transactions_user_id_fkey(email,phone)')} cols={() => [['Date', (r) => date(r.created_at)], ['Account', who], ['Type', (r) => <Badge v={r.type} />], ['Amount', (r) => money(r.amount, r.currency)]]} />;

function Commissions() {
  const q = useLoad(async () => ({
    list: await rows('seller_commissions', '*,users!seller_commissions_seller_id_fkey(email,phone)'),
    accepted: await must(db().from('sales_offers').select('id,amount,properties(title,currency),seller_commissions(id)').eq('status', 'accepted')) as Row[],
  }));
  return (
    <Loaded q={q}>{(d) => (
      <>
        <Card title="Commissions"><Table rows={d.list} cols={[['Seller', who], ['Rate', (r) => `${r.rate_percent}%`], ['Amount', (r) => money(r.amount, r.currency)], ['Status', (r) => <Badge v={r.status} />],
          ['', (r) => <span className="flex gap-1">{r.status === 'pending' && <Act label="Approve" done={q.reload} run={() => rpc('set_commission_status', { p_id: r.id, p_status: 'approved' })} />}{r.status === 'approved' && <Act label="Mark paid" done={q.reload} run={() => rpc('set_commission_status', { p_id: r.id, p_status: 'paid' })} />}{(r.status === 'pending' || r.status === 'approved') && <Act label="Cancel" done={q.reload} run={() => rpc('set_commission_status', { p_id: r.id, p_status: 'cancelled' })} />}</span>]]} /></Card>
        <Card title="Record commission on an accepted offer"><Form submit="Record" fields={[
          { name: 'offer', label: 'Accepted offer', type: 'select', required: true, options: d.accepted.filter((a) => !a.seller_commissions || (Array.isArray(a.seller_commissions) && !a.seller_commissions.length)).map((a) => [a.id, `${a.properties?.title} · ${money(a.amount, a.properties?.currency)}`]) },
          { name: 'rate', label: 'Rate %', type: 'number', required: true, min: 0.01, max: 20, step: '0.01' }]}
          onSubmit={async (v) => { await rpc('record_commission', { p_sales_offer: v.offer, p_rate: +v.rate }); await q.reload(); }} /></Card>
      </>
    )}</Loaded>
  );
}

function Notify() {
  const q = useLoad(async () => must(db().from('users').select('id,email,phone').order('email')) as Promise<Row[]>);
  return <Card title="Send a notification"><Loaded q={q}>{(users) => <Form submit="Send" success="Sent." fields={[{ name: 'user', label: 'Recipient', type: 'select', required: true, options: users.map((u) => [u.id, u.email ?? u.phone]) }, { name: 'title', label: 'Title', required: true, minLength: 2 }, { name: 'body', label: 'Message', type: 'textarea', required: true }]}
    onSubmit={async (v) => { await rpc('admin_send_notification', { p_user: v.user, p_title: v.title, p_body: v.body }); }} />}</Loaded></Card>;
}

const PAGES = ['how-it-works', 'investment', 'property-owners', 'sellers', 'about', 'faqs', 'privacy', 'terms', 'risk'];
function ContentAdmin() {
  const q = useLoad(async () => must(db().from('site_content').select('*')) as Promise<Row[]>);
  return (
    <>
      <Card title="Override a public page"><p className="mb-2 text-xs text-white/50">Plain text; blank lines separate paragraphs. Delete the override to restore built-in copy.</p>
        <Form submit="Publish text" fields={[{ name: 'key', label: 'Page', type: 'select', required: true, options: PAGES.map((p) => [p, p]) }, { name: 'title', label: 'Heading', required: true }, { name: 'body', label: 'Body', type: 'textarea', required: true }]}
          onSubmit={async (v) => { await must(db().from('site_content').upsert({ key: v.key, title: v.title, body: v.body })); await q.reload(); }} /></Card>
      <Card title="Current overrides"><Loaded q={q}>{(d) => <Table rows={d} empty="All pages use built-in copy." cols={[['Page', (r) => r.key], ['Heading', (r) => r.title], ['', (r) => <Act label="Delete" confirm="Restore built-in text?" done={q.reload} run={() => must(db().from('site_content').delete().eq('key', r.key))} />]]} />}</Loaded></Card>
    </>
  );
}

function Settings() {
  const q = useLoad(async () => must(db().from('system_settings').select('*').order('key')) as Promise<Row[]>);
  return (
    <Card><p className="mb-3 text-sm text-gold">payments_mode is locked to “sandbox” by a database constraint.</p>
      <Loaded q={q}>{(d) => <><Table rows={d} cols={[['Key', (r) => r.key], ['Value', (r) => r.value || '—'], ['Public', (r) => (r.is_public ? 'yes' : 'no')]]} />
        <div className="mt-4"><Form inline submit="Save setting" fields={[{ name: 'key', label: 'Key', required: true }, { name: 'value', label: 'Value', required: true }]}
          onSubmit={async (v) => { await must(db().from('system_settings').upsert({ key: v.key, value: v.value })); await q.reload(); }} /></div></>}</Loaded></Card>
  );
}

const Audit = () => <List csv="audit.csv" load={() => rows('audit_logs')} cols={() => [['When', (r) => new Date(r.created_at).toLocaleString()], ['Actor', (r) => r.actor_id?.slice(0, 8) ?? 'system'], ['Action', (r) => r.action], ['Table', (r) => r.table_name], ['Row', (r) => r.row_id?.slice(0, 8)], ['Change', (r) => <details><summary>data</summary><pre className="max-w-md overflow-auto text-[10px]">{JSON.stringify({ old: r.old_data, new: r.new_data }, null, 1)}</pre></details>]]} />;

export function AdminDashboard({ role, perms }: { role: string; perms: string[] }) {
  const can = (p: string) => role === 'super_admin' || perms.includes(p);
  const all: [boolean, Tab][] = [
    [can('reports.read'), { group: 'Dashboard', key: 'overview', label: 'Overview & reports', render: () => <AdminOverview can={can} /> }],
    [can('users.manage'), { group: 'People', key: 'investors', label: 'Investors', render: () => <Users role="investor" /> }],
    [can('users.manage'), { group: 'People', key: 'owners', label: 'Owners', render: () => <Users role="owner" /> }],
    [can('users.manage'), { group: 'People', key: 'sellers', label: 'Sellers', render: () => <Users role="seller" /> }],
    [role === 'super_admin', { group: 'People', key: 'staff', label: 'Staff & permissions', render: () => <Staff /> }],
    [can('kyc.review'), { group: 'People', key: 'kyc', label: 'KYC verification', render: () => <KycReview /> }],
    [can('properties.review'), { group: 'Assets & pricing', key: 'properties', label: 'Properties, buildings & assets', render: () => <PropertyList admin /> }],
    [can('properties.review') || can('offers.manage'), { group: 'Assets & pricing', key: 'pricing', label: 'Pricing', render: () => <Pricing apartments={can('properties.review')} offers={can('offers.manage')} /> }],
    [can('properties.review') || can('offers.manage'), { group: 'Assets & pricing', key: 'valuations', label: 'Valuations', render: () => <Valuations record={can('properties.review')} share={can('offers.manage')} /> }],
    [can('reports.read'), { group: 'Investments', key: 'portfolios', label: 'Portfolio totals', render: () => <Portfolios /> }],
    [can('offers.manage'), { group: 'Investments', key: 'offers', label: 'Token offers', render: () => <Offers /> }],
    [can('applications.review'), { group: 'Investments', key: 'applications', label: 'Applications', render: () => <Applications /> }],
    [can('applications.review'), { group: 'Investments', key: 'allocations', label: 'Token allocations', render: () => <Allocations /> }],
    [can('wallet.manage'), { group: 'Sandbox money', key: 'wallets', label: 'Wallets', render: () => <Wallets /> }],
    [can('wallet.manage'), { group: 'Sandbox money', key: 'deposits', label: 'Deposit requests', render: () => <Requests table="payment_requests" fn="review_deposit" label="deposits" /> }],
    [can('wallet.manage'), { group: 'Sandbox money', key: 'withdrawals', label: 'Withdrawals', render: () => <Requests table="withdrawal_requests" fn="review_withdrawal" label="withdrawals" /> }],
    [can('wallet.manage'), { group: 'Sandbox money', key: 'transactions', label: 'Transactions', render: () => <Transactions /> }],
    [can('commissions.manage'), { group: 'Sandbox money', key: 'commissions', label: 'Commissions', render: () => <Commissions /> }],
    [can('support.manage'), { group: 'Operations', key: 'enquiries', label: 'Enquiries', render: () => <Leads staff /> }],
    [can('support.manage'), { group: 'Operations', key: 'support', label: 'Support tickets', render: () => <Support staff /> }],
    [can('support.manage'), { group: 'Operations', key: 'notify', label: 'Notifications', render: () => <Notify /> }],
    [can('content.manage'), { group: 'Operations', key: 'content', label: 'Website content', render: () => <ContentAdmin /> }],
    [can('settings.manage'), { group: 'Operations', key: 'settings', label: 'System settings', render: () => <Settings /> }],
    [can('audit.read'), { group: 'Operations', key: 'audit', label: 'Audit logs', render: () => <Audit /> }],
    [true, { group: 'Operations', key: 'profile', label: 'My profile', render: () => <Profile /> }],
  ];
  return <Shell title="Administration" tabs={all.filter(([ok]) => ok).map(([, t]) => t)} />;
}
