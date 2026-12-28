// Integration + negative-permission tests against the local stack (real GoTrue, PostgREST, Postgres RLS).
// TEST FIXTURES ONLY. Every record created here is synthetic, lives in the throwaway `app` database
// and is never loaded by the migrations or the application. Run tests/local-stack/start.sh first.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createClient } from '@supabase/supabase-js';

const env = Object.fromEntries(fs.readFileSync(process.env.ENV_FILE || '/tmp/stack/env.local', 'utf8').trim().split('\n').map((l) => l.split(/=(.*)/s).slice(0, 2)));
const URL_ = env.NEXT_PUBLIC_SUPABASE_URL, ANON = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const MAIL = '/tmp/stack/mail';
const sql = (q) => execFileSync('sudo', ['-u', 'postgres', 'psql', '-qtAX', '-v', 'ON_ERROR_STOP=1', '-d', 'app', '-c', q], { encoding: 'utf8' }).trim();
const client = () => createClient(URL_, ANON, { auth: { persistSession: false, autoRefreshToken: false } });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PASSWORD = 'Test-only-passw0rd!';
const pdf = () => new Blob(['%PDF-1.4 test fixture'], { type: 'application/pdf' });

async function mailLink(to) {
  for (let i = 0; i < 50; i++) {
    for (const f of fs.readdirSync(MAIL).sort().reverse()) {
      const raw = fs.readFileSync(`${MAIL}/${f}`, 'utf8');
      if (!raw.startsWith(`X-To: ${to}\n`)) continue;
      const body = raw.replace(/=\r?\n/g, '').replace(/=3D/g, '=');
      const m = body.match(/https?:\/\/[^"\s<>]*verify\?[^"\s<>]+/);
      if (m) { fs.unlinkSync(`${MAIL}/${f}`); return m[0].replace(/&amp;/g, '&'); }
    }
    await sleep(100);
  }
  throw new Error(`no mail for ${to}`);
}
async function register(email, role) {
  const c = client();
  const { error } = await c.auth.signUp({ email, password: PASSWORD, options: { data: { role, full_name: `Fixture ${email}` } } });
  assert.ifError(error);
  const r = await fetch(await mailLink(email), { redirect: 'manual' });
  assert.equal(r.status, 303);
  const s = await c.auth.signInWithPassword({ email, password: PASSWORD });
  assert.ifError(s.error);
  c.uid = s.data.user.id; c.email = email;
  return c;
}
const ok = async (p) => { const { data, error } = await p; assert.ifError(error); return data; };
const denied = async (p, pattern = /permission|denied|policy|not allowed|violates|required|only/i) => {
  const { data, error } = await p;
  assert.ok(error, `expected an error, got ${JSON.stringify(data)}`);
  assert.match(error.message, pattern);
};
/** A write that RLS filters returns success with zero rows. */
const noRows = async (p) => { const { data, error } = await p; if (!error) assert.deepEqual(data, []); };

const u = {};
let property, building, floor, apartment, offer, application;

test('schema: every public table has RLS enabled and all required tables exist', () => {
  assert.equal(sql("select count(*) from pg_tables where schemaname='public' and not rowsecurity"), '0');
  const have = sql("select string_agg(tablename,',') from pg_tables where schemaname='public'").split(',');
  for (const t of 'users profiles roles kyc_records properties buildings floors apartments rooms property_assets property_documents investment_offers investment_applications ownership_records token_allocations wallets wallet_transactions payment_requests withdrawal_requests seller_commissions notifications support_tickets audit_logs'.split(' '))
    assert.ok(have.includes(t), t);
});

test('migrations load no listings or people', () => {
  assert.equal(sql('select (select count(*) from properties)+(select count(*) from users)+(select count(*) from investment_offers)'), '0');
});

test('email registration needs verification before sign-in', async () => {
  const c = client();
  await ok(c.auth.signUp({ email: 'unverified@example.test', password: PASSWORD }));
  await denied(c.auth.signInWithPassword({ email: 'unverified@example.test', password: PASSWORD }), /not confirmed/i);
});

test('register all roles; privileged roles cannot be self-selected', async () => {
  for (const [k, role] of [['investor', 'investor'], ['investor2', 'investor'], ['owner', 'owner'], ['owner2', 'owner'], ['seller', 'seller'], ['admin', 'super_admin'], ['staff', 'admin_staff']]) {
    u[k] = await register(`${k}@example.test`, role);
  }
  const rows = sql("select role_key from users where email in ('admin@example.test','staff@example.test') order by 1");
  assert.equal(rows, 'investor\ninvestor');
  // documented one-time bootstrap of the first super admin
  sql(`update users set role_key='super_admin', status='approved' where id='${u.admin.uid}'`);
});

test('users cannot escalate role/status or read others', async () => {
  await denied(u.investor.from('users').update({ role_key: 'super_admin' }).eq('id', u.investor.uid));
  await denied(u.investor.from('users').update({ status: 'approved' }).eq('id', u.investor.uid));
  await denied(u.investor.from('users').insert({ id: u.investor.uid }));
  await denied(u.investor.rpc('admin_set_account_status', { target: u.investor.uid, new_status: 'approved' }));
  await denied(u.investor.rpc('admin_set_staff', { target: u.investor.uid, perms: ['wallet.manage'] }));
  await denied(u.investor.from('staff_permissions').insert({ user_id: u.investor.uid, permission: 'wallet.manage' }));
  assert.equal((await ok(u.investor.from('users').select('id'))).length, 1);
  assert.equal((await ok(u.investor.from('profiles').select('user_id'))).length, 1);
  await noRows(u.investor.from('profiles').update({ full_name: 'hijack' }).eq('user_id', u.owner.uid).select());
  await denied(client().from('users').select('*'));
  await ok(u.investor.from('profiles').update({ full_name: 'Test Investor', country: 'India' }).eq('user_id', u.investor.uid));
});

test('staff get only the permissions granted', async () => {
  await ok(u.admin.rpc('admin_set_staff', { target: u.staff.uid, perms: ['kyc.review'] }));
  await denied(u.staff.rpc('admin_set_account_status', { target: u.owner.uid, new_status: 'approved' }), /permission denied/);
  await denied(u.staff.rpc('admin_report'), /permission denied/);
  await denied(u.staff.rpc('admin_set_staff', { target: u.investor.uid, perms: ['wallet.manage'] }), /super admin/);
  assert.equal((await ok(u.staff.from('audit_logs').select('id'))).length, 0);
});

test('KYC: private upload, submission and review', async () => {
  const path = `${u.investor.uid}/passport.pdf`;
  await denied(u.investor2.storage.from('kyc-documents').upload(path, pdf()), /row-level security|policy/i);
  await ok(u.investor.storage.from('kyc-documents').upload(path, pdf()));
  await denied(u.investor.storage.from('kyc-documents').upload(`${u.investor.uid}/x.txt`, new Blob(['x'], { type: 'text/plain' })), /mime/);
  await denied(u.investor2.storage.from('kyc-documents').createSignedUrl(path, 60), /not found/i);
  await ok(u.staff.storage.from('kyc-documents').createSignedUrl(path, 60));
  await denied(u.investor2.rpc('submit_kyc', { p_legal_name: 'Fixture Two', p_document_type: 'passport', p_document_path: path }), /own folder/);
  const id = await ok(u.investor.rpc('submit_kyc', { p_legal_name: 'Fixture One', p_document_type: 'passport', p_document_path: path }));
  await denied(u.investor.rpc('review_kyc', { p_id: id, p_decision: 'approved' }), /permission denied/);
  await denied(u.investor.from('kyc_records').update({ status: 'approved' }).eq('id', id));
  assert.equal((await ok(u.investor2.from('kyc_records').select('*'))).length, 0);
  await ok(u.staff.rpc('review_kyc', { p_id: id, p_decision: 'approved' }));
});

test('unapproved owner cannot list; admin approves accounts', async () => {
  const listing = { destination_slug: 'dubai', title: 'TEST FIXTURE Tower', currency: 'USD', total_valuation: 1000000 };
  await denied(u.owner.from('properties').insert(listing));
  for (const k of ['investor', 'owner', 'owner2', 'seller']) await ok(u.admin.rpc('admin_set_account_status', { target: u[k].uid, new_status: 'approved' }));
  await denied(u.investor.from('properties').insert(listing));
  await denied(u.owner.from('properties').insert({ ...listing, status: 'approved' }));
  property = await ok(u.owner.from('properties').insert(listing).select().single());
  assert.equal(property.status, 'draft');
});

test('owner builds hierarchy; others cannot see or touch a draft', async () => {
  const pid = property.id;
  building = await ok(u.owner.from('buildings').insert({ property_id: pid, name: 'Block A' }).select().single());
  floor = await ok(u.owner.from('floors').insert({ property_id: pid, building_id: building.id, level: 1 }).select().single());
  apartment = await ok(u.owner.from('apartments').insert({ property_id: pid, floor_id: floor.id, unit_number: '101', area_sqm: 90, price: 250000 }).select().single());
  await ok(u.owner.from('rooms').insert({ property_id: pid, apartment_id: apartment.id, name: 'Living', type: 'living', x: 0, z: 0, width: 5, depth: 4 }));
  for (const c of [client(), u.owner2, u.investor]) assert.equal((await ok(c.from('properties').select('id'))).length, 0);
  assert.equal((await ok(client().from('apartments').select('id'))).length, 0);
  await denied(u.owner2.from('buildings').insert({ property_id: pid, name: 'Intruder' }));
  await noRows(u.owner2.from('apartments').update({ price: 1 }).eq('id', apartment.id).select());
  await noRows(u.owner2.from('properties').delete().eq('id', pid).select());
  // composite FK stops cross-property grafting
  const other = await ok(u.owner2.from('properties').insert({ destination_slug: 'rome', title: 'TEST FIXTURE Other' }).select().single());
  await denied(u.owner2.from('floors').insert({ property_id: other.id, building_id: building.id, level: 5 }), /foreign key/);
});

test('documents and media storage, submission and verification', async () => {
  const pid = property.id, doc = `${pid}/title.pdf`;
  await denied(u.owner.rpc('submit_property', { p_id: pid }), /document/);
  await denied(u.owner2.storage.from('property-documents').upload(doc, pdf()), /row-level security|policy/i);
  await ok(u.owner.storage.from('property-documents').upload(doc, pdf()));
  await ok(u.owner.from('property_documents').insert({ property_id: pid, doc_type: 'title', title: 'Fixture doc', storage_path: doc }));
  await denied(u.owner.from('property_assets').insert({ property_id: pid, kind: 'panorama', storage_path: `${pid}/p.jpg` }), /check constraint/);
  await denied(u.owner.from('properties').update({ status: 'approved' }).eq('id', pid));
  await denied(u.owner2.rpc('submit_property', { p_id: pid }), /not allowed/);
  await ok(u.owner.rpc('submit_property', { p_id: pid }));
  await noRows(u.owner.from('properties').update({ title: 'changed after submit' }).eq('id', pid).select());
  await denied(u.owner.rpc('review_property', { p_id: pid, p_decision: 'approved' }), /permission denied/);
  await ok(u.admin.rpc('review_property', { p_id: pid, p_decision: 'approved' }));
  assert.equal((await ok(client().from('properties').select('id'))).length, 1);
  assert.equal((await ok(client().from('apartments').select('id'))).length, 1);
  await denied(client().from('property_documents').select('*'));
  assert.equal((await ok(u.investor.from('property_documents').select('*'))).length, 0);
  await denied(u.investor.storage.from('property-documents').createSignedUrl(doc, 60), /not found/i);
  await noRows(u.owner.from('apartments').update({ price: 1 }).eq('id', apartment.id).select());
  await denied(u.owner2.rpc('set_apartment_availability', { p_id: apartment.id, p_value: 'sold' }), /not allowed/);
  await ok(u.owner.rpc('set_apartment_availability', { p_id: apartment.id, p_value: 'available' }));
});

test('offers cannot open without legal verification', async () => {
  const args = { p_property: property.id, p_title: 'TEST FIXTURE offer', p_total_units: 100, p_unit_price: 100, p_min_units: 5, p_structure: 'Fixture SPV description' };
  await denied(u.owner.rpc('create_offer', args), /permission denied/);
  offer = await ok(u.admin.rpc('create_offer', args));
  assert.equal((await ok(client().from('investment_offers').select('id'))).length, 0);
  await denied(u.admin.rpc('open_offer', { p_id: offer, p_legal_reference: '' }), /legal verification/);
  assert.throws(() => sql(`update investment_offers set status='open' where id='${offer}'`), /check constraint/);
  await ok(u.admin.rpc('open_offer', { p_id: offer, p_legal_reference: 'FIXTURE-REF-1' }));
  assert.equal((await ok(client().from('investment_offers').select('id'))).length, 1);
});

test('sandbox wallet: deposit needs verified investor and admin approval', async () => {
  await denied(u.investor2.rpc('request_deposit', { p_amount: 100, p_currency: 'USD' }), /approved investor|KYC/);
  await denied(u.investor.rpc('request_deposit', { p_amount: -5, p_currency: 'USD' }), /check constraint/);
  const id = await ok(u.investor.rpc('request_deposit', { p_amount: 5000, p_currency: 'USD', p_reference: 'fixture' }));
  assert.equal((await ok(u.investor.from('wallets').select('*'))).length, 0);
  await denied(u.investor.rpc('review_deposit', { p_id: id, p_decision: 'approved' }), /permission denied/);
  await denied(u.investor.from('wallets').insert({ user_id: u.investor.uid, currency: 'USD', balance: 9999 }));
  await ok(u.admin.rpc('review_deposit', { p_id: id, p_decision: 'approved' }));
  await denied(u.admin.rpc('review_deposit', { p_id: id, p_decision: 'approved' }), /no pending/);
  await denied(u.investor.from('wallets').update({ balance: 1e6 }).eq('user_id', u.investor.uid));
  assert.equal(Number((await ok(u.investor.from('wallets').select('*').single())).balance), 5000);
  assert.equal((await ok(u.investor2.from('wallets').select('*'))).length, 0);
});

test('application holds funds; approval allocates units; ledger is immutable', async () => {
  await denied(u.investor.rpc('apply_investment', { p_offer: offer, p_units: 2 }), /minimum/);
  await denied(u.investor.rpc('apply_investment', { p_offer: offer, p_units: 80 }), /insufficient/);
  await denied(u.owner.rpc('apply_investment', { p_offer: offer, p_units: 10 }), /investor account/);
  application = await ok(u.investor.rpc('apply_investment', { p_offer: offer, p_units: 10 }));
  let w = await ok(u.investor.from('wallets').select('*').single());
  assert.deepEqual([Number(w.balance), Number(w.held)], [4000, 1000]);
  await denied(u.investor.rpc('review_application', { p_id: application, p_decision: 'approved' }), /permission denied/);
  await denied(u.investor.from('ownership_records').insert({ offer_id: offer, investor_id: u.investor.uid, units: 99 }));
  await ok(u.admin.rpc('review_application', { p_id: application, p_decision: 'approved' }));
  const own = await ok(u.investor.from('ownership_records').select('*').single());
  assert.equal(own.units, 10); assert.equal(own.is_legal_title, false);
  assert.equal((await ok(u.investor2.from('token_allocations').select('*'))).length, 0);
  assert.equal((await ok(u.owner.from('investment_applications').select('*'))).length, 0, 'owners see no investor identities');
  assert.equal(Number((await ok(u.owner.rpc('property_interest')))[0].units_requested), 10);
  assert.throws(() => sql('update token_allocations set units=1000'), /append-only/);
  assert.throws(() => sql('delete from wallet_transactions'), /append-only/);
  assert.throws(() => sql('update ownership_records set is_legal_title=true'), /check constraint/);
  assert.throws(() => sql("update system_settings set value='live' where key='payments_mode'"), /check constraint/);
  assert.throws(() => sql('update wallets set is_sandbox=false'), /check constraint/);
});

test('over-allocation is impossible under concurrency', async () => {
  const o2 = await ok(u.admin.rpc('create_offer', { p_property: property.id, p_title: 'TEST tiny', p_total_units: 10, p_unit_price: 10, p_min_units: 1, p_structure: 'fixture' }));
  await ok(u.admin.rpc('open_offer', { p_id: o2, p_legal_reference: 'FIXTURE-2' }));
  const a = await ok(u.investor.rpc('apply_investment', { p_offer: o2, p_units: 7 }));
  const b = await ok(u.investor.rpc('apply_investment', { p_offer: o2, p_units: 7 }));
  const res = await Promise.all([a, b].map((p_id) => u.admin.rpc('review_application', { p_id, p_decision: 'approved' })));
  assert.equal(res.filter((r) => r.error).length, 1);
  assert.match(res.find((r) => r.error).error.message, /exceed/);
  assert.equal(sql(`select sum(units) from ownership_records where offer_id='${o2}'`), '7');
  await ok(u.investor.rpc('cancel_application', { p_id: res[0].error ? a : b }));
});

test('rental income, refund and withdrawal keep the books balanced', async () => {
  await ok(u.admin.rpc('record_rental_income', { p_offer: offer, p_period: '2026-11', p_total: 500 }));
  await denied(u.admin.rpc('record_rental_income', { p_offer: offer, p_period: '2026-11', p_total: 500 }), /duplicate/);
  assert.equal(Number((await ok(u.investor.from('rental_income_records').select('*').single())).amount), 50);
  await ok(u.admin.rpc('refund_application', { p_id: application }));
  await denied(u.admin.rpc('refund_application', { p_id: application }), /only approved/);
  const wid = await ok(u.investor.rpc('request_withdrawal', { p_amount: 100, p_currency: 'USD', p_destination: 'fixture account' }));
  await denied(u.investor.rpc('request_withdrawal', { p_amount: 1e6, p_currency: 'USD', p_destination: 'fixture account' }), /insufficient/);
  await ok(u.admin.rpc('review_withdrawal', { p_id: wid, p_decision: 'approved' }));
  const w = await ok(u.investor.from('wallets').select('*').single());
  const tx = sql(`select sum(amount) from wallet_transactions where user_id='${u.investor.uid}'`);
  assert.equal(Number(w.held), 0);
  assert.equal(Number(w.balance), Number(tx), 'balance equals transaction history');
});

test('enquiries, negotiation and commission', async () => {
  const s = await ok(u.seller.from('properties').insert({ destination_slug: 'tokyo', title: 'TEST FIXTURE Broker listing', currency: 'JPY' }).select().single());
  const b = await ok(u.seller.from('buildings').insert({ property_id: s.id, name: 'B' }).select().single());
  const f = await ok(u.seller.from('floors').insert({ property_id: s.id, building_id: b.id, level: 2 }).select().single());
  const a = await ok(u.seller.from('apartments').insert({ property_id: s.id, floor_id: f.id, unit_number: '201', area_sqm: 40, price: 1000 }).select().single());
  await ok(u.seller.storage.from('property-documents').upload(`${s.id}/d.pdf`, pdf()));
  await ok(u.seller.from('property_documents').insert({ property_id: s.id, doc_type: 'permit', title: 'doc', storage_path: `${s.id}/d.pdf` }));
  await ok(u.seller.rpc('submit_property', { p_id: s.id }));
  await denied(client().rpc('submit_enquiry', { p_property: s.id, p_name: 'Visitor', p_email: 'v@example.test', p_message: 'Hello there' }), /not available/);
  await ok(u.admin.rpc('review_property', { p_id: s.id, p_decision: 'approved' }));
  await ok(client().rpc('submit_enquiry', { p_property: s.id, p_name: 'Visitor', p_email: 'v@example.test', p_message: 'Hello there' }));
  await denied(client().rpc('submit_enquiry', { p_property: s.id, p_name: 'V', p_email: 'bad', p_message: 'x' }), /check constraint/);
  await denied(client().from('enquiries').select('*'));
  assert.equal((await ok(u.owner.from('enquiries').select('*'))).length, 0);
  assert.equal((await ok(u.seller.from('enquiries').select('*'))).length, 1);
  const so = await ok(u.investor.rpc('make_sales_offer', { p_apartment: a.id, p_amount: 900 }));
  await denied(u.investor.rpc('respond_sales_offer', { p_id: so, p_action: 'accept' }), /not allowed/);
  await denied(u.owner.rpc('respond_sales_offer', { p_id: so, p_action: 'accept' }), /not allowed/);
  await ok(u.seller.rpc('respond_sales_offer', { p_id: so, p_action: 'counter', p_amount: 950 }));
  await ok(u.investor.rpc('respond_sales_offer', { p_id: so, p_action: 'accept_counter' }));
  await denied(u.seller.rpc('record_commission', { p_sales_offer: so, p_rate: 2 }), /permission denied/);
  await ok(u.admin.rpc('record_commission', { p_sales_offer: so, p_rate: 2 }));
  assert.equal(Number((await ok(u.seller.from('seller_commissions').select('*').single())).amount), 19);
});

test('pricing: only admins set prices; every change is logged', async () => {
  const a = sql(`select id from apartments where property_id='${property.id}' limit 1`);
  await denied(u.owner.rpc('admin_set_apartment_pricing', { p_id: a, p_price: 1000, p_selling: 1100, p_reason: 'fixture' }), /permission denied/);
  await denied(u.admin.rpc('admin_set_apartment_pricing', { p_id: a, p_price: 1000, p_selling: 1100, p_reason: '' }), /reason/);
  await ok(u.admin.rpc('admin_set_apartment_pricing', { p_id: a, p_price: 1000, p_selling: 1100, p_reason: 'fixture reprice' }));
  assert.equal(sql(`select price||'/'||selling_price from apartments where id='${a}'`), '1000.00/1100.00');
  assert.ok((await ok(u.owner.from('price_history').select('*').eq('apartment_id', a))).length >= 2);
  assert.equal((await ok(u.investor.from('price_history').select('*'))).length, 0);
  await denied(u.investor.from('price_history').insert({ property_id: property.id, field: 'unit_price' }));
  await denied(u.admin.rpc('admin_set_offer_price', { p_offer: offer, p_price: 120, p_reason: 'fixture' }), /legal verification/);
  await ok(u.admin.rpc('admin_set_offer_price', { p_offer: offer, p_price: 120, p_reason: 'fixture', p_legal_reference: 'FIXTURE-REF-3' }));
  await denied(u.investor.rpc('admin_set_offer_price', { p_offer: offer, p_price: 1, p_reason: 'fixture' }), /permission denied/);
});

test('owner cannot set the selling price on their own draft', async () => {
  const draft = await ok(u.owner.from('properties').insert({ destination_slug: 'dubai', title: 'TEST pricing draft', currency: 'USD' }).select().single());
  const b = await ok(u.owner.from('buildings').insert({ property_id: draft.id, name: 'B' }).select().single());
  const f = await ok(u.owner.from('floors').insert({ property_id: draft.id, building_id: b.id, level: 1 }).select().single());
  const row = { property_id: draft.id, floor_id: f.id, unit_number: '1', area_sqm: 50, price: 10 };
  await denied(u.owner.from('apartments').insert({ ...row, selling_price: 12 }), /administrator/);
  const a = await ok(u.owner.from('apartments').insert(row).select().single());
  await denied(u.owner.from('apartments').update({ selling_price: 12 }).eq('id', a.id), /administrator/);
  await ok(u.owner.from('properties').delete().eq('id', draft.id));
});

test('valuation, portfolio and returns use recorded data only', async () => {
  const mine = async () => (await ok(u.investor.rpc('my_portfolio'))).find((r) => r.offer_id === offer);
  const units = Number(sql(`select coalesce(sum(units),0) from ownership_records where offer_id='${offer}' and investor_id='${u.investor.uid}'`));
  // earlier test refunded this position, so allocate a fresh one (10 units at 120)
  await ok(u.investor.rpc('request_deposit', { p_amount: 5000, p_currency: 'USD' }));
  await ok(u.admin.rpc('review_deposit', { p_id: sql("select id from payment_requests where status='pending' limit 1"), p_decision: 'approved' }));
  const app = await ok(u.investor.rpc('apply_investment', { p_offer: offer, p_units: 10 }));
  await ok(u.admin.rpc('review_application', { p_id: app, p_decision: 'approved' }));
  let p = await mine();
  assert.equal(p.units, units + 10);
  assert.equal(p.current_value, null, 'no valuation means no value');
  assert.equal(p.total_return_pct, null);

  const v = { p_property: property.id, p_value: 20000, p_date: '2026-01-15', p_method: 'independent_appraisal', p_source: 'FIXTURE valuer report 1' };
  await denied(u.owner.rpc('record_valuation', v), /permission denied/);
  await denied(u.admin.rpc('record_valuation', { ...v, p_date: '2999-01-01' }), /future/);
  const first = await ok(u.admin.rpc('record_valuation', v));
  assert.equal((await mine()).current_value, null, 'no property share means no value');
  await ok(u.admin.rpc('set_offer_share', { p_offer: offer, p_pct: 80 }));
  await denied(u.admin.rpc('set_offer_share', { p_offer: sql(`select id from investment_offers where id<>'${offer}' limit 1`), p_pct: 30 }), /100%/);
  p = await mine();
  const cost = Number(sql(`select sum(amount) from investment_applications where offer_id='${offer}' and investor_id='${u.investor.uid}' and status='approved'`));
  const dist = Number(sql(`select coalesce(sum(amount),0) from rental_income_records where offer_id='${offer}' and investor_id='${u.investor.uid}'`));
  assert.equal(Number(p.unit_value), 160); // 20000 * 80% / 100 units
  assert.equal(Number(p.cost), cost);
  assert.equal(Number(p.current_value), 160 * p.units);
  assert.equal(Number(p.total_return), 160 * p.units - cost + dist);
  assert.equal(Number(p.total_return_pct), Math.round((10000 * (160 * p.units - cost + dist)) / cost) / 100);
  assert.equal(p.annualised_pct, null, 'held under a year');
  sql(`update investment_applications set reviewed_at = now() - interval '730 days' where id='${app}'`);
  p = await mine();
  assert.ok(Math.abs(Number(p.annualised_pct) - (Math.pow((Number(p.current_value) + dist) / cost, 365 / p.holding_days) - 1) * 100) < 0.01);

  const second = await ok(u.admin.rpc('record_valuation', { ...v, p_value: 25000, p_date: '2026-06-15' }));
  assert.equal(Number((await mine()).unit_value), 200);
  await ok(u.admin.rpc('void_valuation', { p_id: second, p_reason: 'fixture error' }));
  assert.equal(Number((await mine()).unit_value), 160);
  await denied(u.admin.rpc('void_valuation', { p_id: second, p_reason: 'again' }), /already voided/);
  assert.throws(() => sql(`update valuations set value=1 where id='${first}'`), /append-only/);
  assert.throws(() => sql(`delete from valuations where id='${first}'`), /append-only/);

  const listed = await ok(u.investor.rpc('offer_values'));
  assert.equal(Number(listed.find((o) => o.offer_id === offer).unit_value), 160);
  await denied(client().rpc('offer_values'), /permission denied/);
  assert.equal((await ok(u.owner.rpc('my_portfolio'))).length, 0);
  await denied(client().rpc('my_portfolio'), /permission denied/);
  await denied(u.investor.rpc('positions', { p_investor: u.investor.uid }), /permission denied/);
  await denied(u.investor.rpc('platform_portfolio'), /permission denied/);
  const totals = await ok(u.admin.rpc('platform_portfolio'));
  assert.ok(Number(totals.find((t) => t.currency === 'USD').valued_value) >= Number(p.current_value));
});

test('illustrative scenario is bounded arithmetic on the caller inputs', async () => {
  const r = await ok(client().rpc('illustrative_scenario', { p_amount: 1000, p_yield_pct: 5, p_growth_pct: 10, p_years: 2 }));
  assert.deepEqual(r.map((x) => [Number(x.value), Number(x.distributions_to_date), Number(x.total)]), [[1100, 50, 1150], [1210, 105, 1315]]);
  await denied(client().rpc('illustrative_scenario', { p_amount: 1000, p_yield_pct: 90, p_growth_pct: 0, p_years: 2 }), /enter an amount/);
});

test('support, notifications, content, audit and suspension', async () => {
  const t = await ok(u.investor.from('support_tickets').insert({ subject: 'Fixture help', body: 'Test ticket body' }).select().single());
  await denied(u.investor2.from('support_messages').insert({ ticket_id: t.id, body: 'intrude' }));
  await ok(u.admin.from('support_messages').insert({ ticket_id: t.id, body: 'reply' }));
  await denied(u.investor.rpc('set_ticket_status', { p_id: t.id, p_status: 'closed' }), /permission denied/);
  await ok(u.admin.rpc('set_ticket_status', { p_id: t.id, p_status: 'resolved' }));
  assert.ok((await ok(u.investor.from('notifications').select('*'))).length > 0);
  await noRows(u.investor2.from('notifications').update({ read_at: new Date().toISOString() }).eq('user_id', u.investor.uid).select());
  await denied(u.investor.from('notifications').insert({ user_id: u.investor.uid, title: 'x' }));
  await denied(u.investor.from('site_content').insert({ key: 'about', title: 't', body: 'b' }));
  await ok(u.admin.from('site_content').upsert({ key: 'about', title: 'About', body: 'Edited by test' }));
  await denied(u.admin.from('system_settings').update({ value: 'live' }).eq('key', 'payments_mode'), /check constraint/);
  assert.equal((await ok(u.investor.from('audit_logs').select('id'))).length, 0);
  assert.ok((await ok(u.admin.from('audit_logs').select('id').limit(5))).length === 5);
  await denied(u.admin.from('audit_logs').delete().eq('table_name', 'users'));
  await ok(u.admin.rpc('admin_report'));
  await ok(u.admin.rpc('admin_set_account_status', { target: u.investor.uid, new_status: 'suspended' }));
  await denied(u.investor.rpc('request_deposit', { p_amount: 1, p_currency: 'USD' }), /approved investor/);
  await ok(u.admin.rpc('admin_set_account_status', { target: u.investor.uid, new_status: 'approved' }));
  await ok(u.admin.rpc('admin_set_account_status', { target: u.staff.uid, new_status: 'suspended' }));
  assert.equal((await ok(u.staff.from('kyc_records').select('*'))).length, 0, 'suspended staff lose permissions');
});

test('password reset and phone OTP', async () => {
  await sleep(1100);
  await ok(u.investor2.auth.resetPasswordForEmail('investor2@example.test'));
  const r = await fetch(await mailLink('investor2@example.test'), { redirect: 'manual' });
  const token = new URL(r.headers.get('location')).hash.match(/access_token=([^&]+)/)[1];
  const res = await fetch(`${URL_}/auth/v1/user`, { method: 'PUT', headers: { apikey: ANON, authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ password: 'New-test-passw0rd!' }) });
  assert.equal(res.status, 200);
  await ok(client().auth.signInWithPassword({ email: 'investor2@example.test', password: 'New-test-passw0rd!' }));
  const phone = client();
  await ok(phone.auth.signInWithOtp({ phone: '+15555550100' }));
  await denied(phone.auth.verifyOtp({ phone: '+15555550100', token: '000000', type: 'sms' }), /invalid|expired/i);
  const v = await ok(phone.auth.verifyOtp({ phone: '+15555550100', token: '123456', type: 'sms' }));
  assert.ok(v.session);
  assert.equal(sql(`select role_key from users where id='${v.user.id}'`), 'investor');
});
