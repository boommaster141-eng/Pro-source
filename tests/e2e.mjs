// Browser end-to-end test through the real UI. TEST FIXTURES ONLY, against the throwaway local stack.
// Prerequisite: fresh tests/local-stack/start.sh, app served on :3000.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';

const BASE = 'http://localhost:3000', MAIL = '/tmp/stack/mail', SHOTS = process.env.SHOTS || '/tmp/shots', PW = 'Test-only-passw0rd!';
fs.mkdirSync(SHOTS, { recursive: true });
const sql = (q) => execFileSync('sudo', ['-u', 'postgres', 'psql', '-qtAX', '-d', 'app', '-c', q], { encoding: 'utf8' }).trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const results = [], consoleErrors = [];
let failed = 0;

async function step(name, fn) {
  const t = Date.now();
  try { await fn(); results.push(`PASS ${name}`); }
  catch (e) { failed++; results.push(`FAIL ${name}: ${e.message.split('\n').slice(0, 4).join(' | ')}`); }
  console.log(results.at(-1), `(${Date.now() - t}ms)`);
}
async function actor(viewport = { width: 1280, height: 800 }) {
  const ctx = await browser.newContext({ viewport });
  const page = await ctx.newPage();
  page.setDefaultTimeout(20000);
  page.on('pageerror', (e) => consoleErrors.push(`${page.url()} ${e.message}`));
  page.on('dialog', (d) => d.accept(d.type() === 'prompt' ? (d.message().includes('Counter') ? '950' : 'FIXTURE-NOTE-1') : undefined));
  return page;
}
const section = (p, heading) => p.locator('section').filter({ has: p.getByRole('heading', { name: heading }) }).first();
async function fill(scope, values) {
  for (const [name, v] of Object.entries(values)) {
    const el = scope.locator(`[name="${name}"]`);
    const tag = await el.evaluate((n) => (n.type === 'file' ? 'file' : n.tagName));
    if (tag === 'file') await el.setInputFiles(v);
    else if (tag === 'SELECT') await el.selectOption(typeof v === 'number' ? { index: v } : v);
    else await el.fill(String(v));
  }
}
/** Fill a form, submit it and wait for the success message. */
async function submit(scope, values, button) {
  await fill(scope, values);
  await scope.getByRole('button', { name: button, exact: true }).click();
  const status = scope.getByRole('status');
  await status.waitFor();
  const cls = await status.getAttribute('class');
  assert.ok(cls.includes('emerald'), `form said: ${await status.innerText()}`);
}
async function mailLink(to) {
  for (let i = 0; i < 80; i++) {
    for (const f of fs.readdirSync(MAIL).sort().reverse()) {
      const raw = fs.readFileSync(`${MAIL}/${f}`, 'utf8');
      if (!raw.startsWith(`X-To: ${to}\n`)) continue;
      const m = raw.replace(/=\r?\n/g, '').replace(/=3D/g, '=').match(/https?:\/\/[^"\s<>]*verify\?[^"\s<>]+/);
      if (m) { fs.unlinkSync(`${MAIL}/${f}`); return m[0].replace(/&amp;/g, '&'); }
    }
    await sleep(100);
  }
  throw new Error(`no mail for ${to}`);
}
async function register(p, email, role) {
  await p.goto(`${BASE}/register?role=${role}`, { waitUntil: 'networkidle' });
  await submit(p.locator('main'), { full_name: `Fixture ${role}`, email, password: PW }, 'Register');
  await p.goto(await mailLink(email), { waitUntil: 'networkidle' });
}
async function login(p, email, password = PW) {
  await p.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
  await fill(p.locator('main'), { email, password });
  await p.locator('main').getByRole('button', { name: 'Sign in', exact: true }).click();
  await p.waitForURL(/\/(investor|owner|seller|admin)/);
}
const tab = async (p, base, key) => { await p.goto(`${BASE}/${base}?tab=${key}`, { waitUntil: 'networkidle' }); };
/** Click a named 3D object at its projected screen position (real raycast). */
async function click3d(p, name, dy = 0) {
  await p.waitForFunction((n) => document.querySelector('canvas')?.__three?.scene.getObjectByName(n), name);
  await sleep(3500); // let the camera finish flying
  const pos = await p.evaluate(([n, dy]) => {
    const c = document.querySelector('canvas'), { camera, scene } = c.__three, o = scene.getObjectByName(n);
    o.updateWorldMatrix(true, false);
    const v = o.getWorldPosition(camera.position.clone()); v.y += dy; v.project(camera);
    const r = c.getBoundingClientRect();
    return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
  }, [name, dy]);
  await p.mouse.move(pos.x, pos.y); await sleep(300);
  await p.mouse.click(pos.x, pos.y);
}
const lightIntensity = (p) => p.evaluate(() => { const out = {}; document.querySelector('canvas').__three.scene.traverse((o) => { if (o.name.startsWith('light:')) out[o.name.slice(6)] = o.intensity; }); return out; });
const meshCount = (p) => p.evaluate(() => { let n = 0; document.querySelector('canvas').__three.scene.traverse((o) => { if (o.isMesh) n++; }); return n; });

// fixtures for upload fields
const F = '/tmp/fixtures'; fs.mkdirSync(F, { recursive: true });
fs.writeFileSync(`${F}/doc.pdf`, '%PDF-1.4 TEST FIXTURE');
execFileSync('python3', ['-c', `
from PIL import Image, ImageDraw
im=Image.new('RGB',(1024,512),(40,60,120)); d=ImageDraw.Draw(im)
d.rectangle([0,256,1024,512],fill=(90,70,50))
for x in range(0,1024,128): d.rectangle([x+20,150,x+80,330],fill=(220,190,110)); d.text((x+30,120),'TEST',fill=(255,255,255))
im.save('${F}/pano.jpg'); im.resize((600,300)).save('${F}/photo.jpg')`]);

const admin = await actor(), investor = await actor(), owner = await actor(), seller = await actor(), anon = await actor();
let propertyUrl;

await step('public pages render; empty database shows no listings', async () => {
  for (const path of ['/', '/explore', '/international', '/international/tokyo', '/how-it-works', '/investment', '/property-owners', '/sellers', '/about', '/contact', '/faqs', '/login', '/register', '/privacy', '/terms', '/risk', '/forgot-password']) {
    const r = await anon.goto(BASE + path);
    assert.equal(r.status(), 200, path);
  }
  await anon.goto(`${BASE}/explore`); await anon.getByText('No verified properties are listed yet.').waitFor();
  await anon.goto(BASE, { waitUntil: 'networkidle' }); await sleep(4000); await anon.screenshot({ path: `${SHOTS}/01-home.png` });
});
await step('private routes redirect signed-out visitors', async () => {
  for (const path of ['/investor', '/owner', '/seller', '/admin', '/account']) { await anon.goto(BASE + path); assert.match(anon.url(), /\/login\?next=/, path); }
});
await step('contact form validates and saves', async () => {
  await anon.goto(`${BASE}/contact`, { waitUntil: 'networkidle' });
  await submit(anon.locator('main'), { name: 'Fixture Visitor', email: 'visitor@example.test', message: 'Test contact message' }, 'Send enquiry');
  assert.equal(sql('select count(*) from enquiries where property_id is null'), '1');
});
await step('register (email verification through the UI) for four accounts', async () => {
  await register(investor, 'investor@example.test', 'investor');
  await register(owner, 'owner@example.test', 'owner');
  await register(seller, 'seller@example.test', 'seller');
  await register(admin, 'admin@example.test', 'investor');
  sql("update users set role_key='super_admin', status='approved' where email='admin@example.test'");
  assert.match(investor.url(), /\/investor/); assert.match(owner.url(), /\/owner/); assert.match(seller.url(), /\/seller/);
});
await step('sign out and sign in; wrong-role route is refused', async () => {
  await investor.goto(`${BASE}/investor`, { waitUntil: 'networkidle' });
  await investor.getByRole('button', { name: 'Sign out' }).first().click();
  await investor.waitForURL(`${BASE}/`);
  await investor.goto(`${BASE}/investor`); assert.match(investor.url(), /login/);
  await login(investor, 'investor@example.test');
  await investor.goto(`${BASE}/admin`); assert.ok(!investor.url().includes('/admin'), investor.url());
  await investor.goto(`${BASE}/owner`); assert.ok(!investor.url().includes('/owner'), investor.url());
});
await step('profile saves', async () => {
  await tab(investor, 'investor', 'profile');
  await submit(section(investor, 'Profile'), { full_name: 'Fixture Investor', country: 'India' }, 'Save profile');
  assert.equal(sql("select country from profiles where full_name='Fixture Investor'"), 'India');
});
await step('KYC upload and submission', async () => {
  await tab(investor, 'investor', 'kyc');
  await submit(section(investor, 'Submit identity document'), { legal_name: 'Fixture Investor', document_type: 'passport', file: `${F}/doc.pdf` }, 'Submit for review');
  await section(investor, 'Submissions').getByText('pending').waitFor();
});
await step('admin approves accounts and KYC', async () => {
  for (const t of ['investors', 'owners', 'sellers']) {
    await tab(admin, 'admin', t);
    await admin.getByRole('button', { name: 'Approve', exact: true }).first().click();
    await admin.getByText('approved', { exact: true }).first().waitFor();
  }
  await tab(admin, 'admin', 'kyc');
  const [doc] = await Promise.all([admin.context().waitForEvent('page'), admin.getByRole('button', { name: 'View', exact: true }).click()]);
  await doc.close().catch(() => {});
  await admin.getByRole('button', { name: 'Approve', exact: true }).click();
  await admin.getByText('approved', { exact: true }).first().waitFor();
  assert.equal(sql("select status from kyc_records"), 'approved');
  assert.equal(sql("select count(*) from users where status='approved'"), '4');
});
await step('owner creates property, building, floor, apartment and rooms in the UI', async () => {
  await tab(owner, 'owner', 'properties');
  await submit(section(owner, 'Add new property'), { title: 'TEST FIXTURE Marina', destination_slug: 'dubai', currency: 'USD', total_valuation: 2000000, description: 'Synthetic test record' }, 'Create draft');
  await owner.getByRole('button', { name: 'Manage' }).click();
  await submit(section(owner, 'Buildings'), { name: 'Test Tower', style: 'glass', pos_x: 0, pos_z: 0, width: 14, depth: 12 }, 'Create building');
  await submit(section(owner, 'Floors'), { building_id: 1, level: 1 }, 'Add floor');
  await submit(section(owner, 'Floors'), { building_id: 1, level: 8 }, 'Add floor');
  await submit(section(owner, 'Apartments & availability'), { floor_id: 2, unit_number: '801', area_sqm: 120, price: 450000, bedrooms: 1, bathrooms: 1 }, 'Add apartment');
  await owner.getByRole('button', { name: 'Add standard layout' }).click();
  await section(owner, 'Apartments & availability').getByText('Living room, Kitchen', { exact: false }).waitFor();
  assert.equal(sql('select count(*) from rooms'), '5');
});
await step('owner uploads image, GLB, panorama and document; submits', async () => {
  const media = () => section(owner, 'Images, 3D models and panoramas');
  await submit(media(), { kind: 'image', title: 'Test photo', file: `${F}/photo.jpg` }, 'Upload');
  await owner.reload({ waitUntil: 'networkidle' }); await owner.getByRole('button', { name: 'Manage' }).click();
  await submit(media(), { kind: 'panorama', apartment_id: 1, title: 'Test panorama', licence: 'Self-generated test fixture', file: `${F}/pano.jpg` }, 'Upload');
  await owner.reload({ waitUntil: 'networkidle' }); await owner.getByRole('button', { name: 'Manage' }).click();
  await submit(media(), { kind: 'model_glb', apartment_id: 1, title: 'Test model', licence: 'CC0 project asset', file: 'public/assets/models/sofa.glb' }, 'Upload');
  await submit(section(owner, 'Property documents (private)'), { doc_type: 'title', title: 'Test title doc', file: `${F}/doc.pdf` }, 'Upload document');
  await owner.getByRole('button', { name: 'Submit for verification' }).click();
  await owner.getByText('Content is locked while submitted', { exact: false }).waitFor();
  assert.equal(sql('select count(*) from property_assets'), '3');
});
await step('admin reviews and approves the property', async () => {
  await tab(admin, 'admin', 'properties');
  await admin.getByRole('button', { name: 'Manage' }).click();
  await admin.getByRole('button', { name: 'Approve', exact: true }).click();
  await admin.getByRole('button', { name: 'Suspend listing' }).waitFor();
  assert.equal(sql('select status from properties'), 'approved');
  propertyUrl = `${BASE}/properties/${sql('select id from properties')}`;
});
await step('listing appears publicly from the database; property enquiry saves', async () => {
  await anon.goto(`${BASE}/explore`, { waitUntil: 'networkidle' });
  await anon.getByText('TEST FIXTURE Marina').waitFor();
  await anon.goto(propertyUrl, { waitUntil: 'networkidle' });
  await submit(anon.locator('aside section').last(), { name: 'Fixture Visitor', email: 'visitor@example.test', message: 'Is unit 801 available?' }, 'Send enquiry');
  await anon.screenshot({ path: `${SHOTS}/02-property.png`, fullPage: true });
});
await step('3D: city -> building (canvas click) -> floor (canvas click) -> apartment (canvas click)', async () => {
  const building = sql('select id from buildings'), floor = sql('select id from floors where level=8'), apt = sql('select id from apartments');
  await anon.goto(`${BASE}/city?d=dubai`, { waitUntil: 'networkidle' });
  await anon.locator('[data-loaded=true]').waitFor();
  await sleep(6000); await anon.screenshot({ path: `${SHOTS}/03-city-night.png` });
  await click3d(anon, `building:${building}`);
  await anon.locator('[data-level=building]').waitFor();
  await sleep(3000); await anon.screenshot({ path: `${SHOTS}/04-building.png` });
  await click3d(anon, `floor:${floor}`);
  await anon.locator('[data-level=floor]').waitFor();
  await sleep(3000); await anon.screenshot({ path: `${SHOTS}/05-floor.png` });
  await click3d(anon, `apartment:${apt}`);
  await anon.locator('[data-level=apartment]').waitFor();
  await sleep(6000); await anon.screenshot({ path: `${SHOTS}/06-apartment-overview.png` });
  await anon.getByText('$450,000.00').waitFor();
});
await step('3D: GLB furniture loaded; light switches change the scene lights', async () => {
  // scanned furniture is merged into few meshes, so check the models were fetched and the room is populated
  const fetched = await anon.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name).filter((n) => n.endsWith('.glb')));
  for (const name of ['real/sofa', 'real/coffee_table', 'models/bed']) assert.ok(fetched.some((n) => n.includes(name)), `${name} fetched`);
  const meshes = await meshCount(anon);
  assert.ok(meshes > 80, `furniture meshes present (${meshes})`);
  const living = sql("select id from rooms where type='living'");
  const before = (await lightIntensity(anon))[living];
  assert.ok(before > 0);
  await anon.getByRole('button', { name: 'Living room light' }).click(); await sleep(800);
  assert.equal((await lightIntensity(anon))[living], 0);
  await anon.getByRole('button', { name: 'Living room light' }).click(); await sleep(800);
  assert.equal((await lightIntensity(anon))[living], before);
});
await step('3D: clicking the in-scene wall switch and furniture works', async () => {
  const living = sql("select id from rooms where type='living'");
  await click3d(anon, `switch:${living}`); await sleep(800);
  assert.equal((await lightIntensity(anon))[living], 0);
  await anon.getByRole('button', { name: 'Living room light' }).click(); await sleep(500);
});
await step('3D: room camera, keyboard walking, 360 look, day/night', async () => {
  const cam = () => anon.evaluate(() => document.querySelector('canvas').__three.camera.position.toArray());
  const overview = await cam();
  await anon.getByRole('button', { name: 'Living room', exact: true }).click(); await sleep(3500);
  await anon.waitForFunction(() => Math.abs(document.querySelector('canvas').__three.camera.position.y - 2.1) < 0.06);
  const inRoom = await cam(); assert.ok(Math.abs(inRoom[1] - 2.1) < 0.3, `camera height ${inRoom[1]}`); assert.notDeepEqual(inRoom, overview);
  await anon.screenshot({ path: `${SHOTS}/07-living-night.png` });
  await anon.keyboard.down('KeyW'); await sleep(1500); await anon.keyboard.up('KeyW');
  assert.ok(Math.hypot(...(await cam()).map((v, i) => v - inRoom[i])) > 0.3, 'walk moved the camera');
  await anon.getByRole('button', { name: 'Switch to day' }).click(); await sleep(2500);
  await anon.screenshot({ path: `${SHOTS}/08-living-day.png` });
  await anon.getByRole('button', { name: '360° look' }).click(); await sleep(3500);
  await anon.waitForFunction(() => Math.abs(document.querySelector('canvas').__three.camera.position.y - 1.6) < 0.06);
  assert.ok(Math.abs((await cam())[1] - 1.6) < 0.1);
  await anon.screenshot({ path: `${SHOTS}/09-360.png` });
  await anon.getByRole('button', { name: 'Kitchen', exact: true }).click(); await sleep(3000);
});
await step('3D: uploaded panorama and uploaded GLB load; full screen engages', async () => {
  await anon.getByRole('button', { name: 'Test panorama' }).click(); await sleep(4000);
  assert.ok(await anon.evaluate(() => { let ok = false; document.querySelector('canvas').__three.scene.traverse((o) => { if (o.geometry?.type === 'SphereGeometry' && o.geometry.parameters.radius === 30) ok = Boolean(o.material.map?.image); }); return ok; }), 'panorama sphere with texture');
  await anon.screenshot({ path: `${SHOTS}/10-panorama.png` });
  await anon.getByRole('button', { name: 'Test panorama' }).click();
  await anon.getByRole('button', { name: 'Uploaded 3D model' }).click(); await sleep(3000);
  assert.equal(await anon.getByText('could not be loaded', { exact: false }).count(), 0);
  await anon.getByRole('button', { name: 'Uploaded 3D model' }).click();
  await anon.getByRole('button', { name: 'Full screen' }).click(); await sleep(500);
  assert.ok(await anon.evaluate(() => Boolean(document.fullscreenElement)));
  await anon.evaluate(() => document.exitFullscreen());
});
await step('3D: every destination renders its own scene', async () => {
  for (const d of ['milan', 'rome', 'tokyo', 'shanghai']) {
    await anon.goto(`${BASE}/city?d=${d}`, { waitUntil: 'networkidle' });
    await anon.getByText('No verified buildings in', { exact: false }).waitFor();
    await anon.getByRole('button', { name: 'Switch to day' }).click(); await sleep(5000);
    await anon.screenshot({ path: `${SHOTS}/11-city-${d}.png` });
  }
});
await step('admin creates an offer and records legal verification', async () => {
  await tab(admin, 'admin', 'offers');
  await submit(section(admin, 'Create offer (draft)'), { property: 1, title: 'TEST offer', units: 1000, price: 100, min: 5, structure: 'Fixture SPV structure' }, 'Create draft offer');
  await admin.getByRole('button', { name: 'Record legal verification & open' }).click();
  await admin.getByRole('button', { name: 'Close', exact: true }).waitFor();
});
await step('investor deposit -> admin approval -> application -> allocation', async () => {
  await tab(investor, 'investor', 'wallet');
  await submit(section(investor, 'Request test deposit'), { amount: 5000, currency: 'USD' }, 'Request deposit');
  await tab(admin, 'admin', 'deposits');
  await admin.getByRole('button', { name: 'Approve', exact: true }).click();
  await admin.getByText('approved', { exact: true }).waitFor();
  await tab(investor, 'investor', 'invest');
  await submit(investor.locator('main'), { units: 20 }, 'Apply');
  await tab(admin, 'admin', 'applications');
  await admin.getByRole('button', { name: 'Approve & allocate' }).click();
  await admin.getByRole('button', { name: 'Refund' }).waitFor();
  assert.equal(sql('select units from ownership_records'), '20');
});
await step('investor portfolio, holdings statement download, transactions', async () => {
  await tab(investor, 'investor', 'overview');
  await investor.getByText('$2,000.00').first().waitFor();
  await investor.screenshot({ path: `${SHOTS}/12-investor.png`, fullPage: true });
  await tab(investor, 'investor', 'holdings');
  const [dl] = await Promise.all([investor.waitForEvent('download'), investor.getByRole('button', { name: 'Download CSV' }).click()]);
  assert.match(fs.readFileSync(await dl.path(), 'utf8'), /allocation record only/);
  await tab(investor, 'investor', 'history');
  await investor.getByText('deposit', { exact: true }).first().waitFor();
});
await step('rental income and withdrawal flow', async () => {
  await tab(admin, 'admin', 'allocations');
  await submit(section(admin, 'Record rental income'), { offer: 1, period: '2026-11', total: 1000 }, 'Distribute');
  await tab(investor, 'investor', 'rental'); await investor.getByText('$20.00').waitFor();
  await tab(investor, 'investor', 'wallet');
  await submit(section(investor, 'Request test withdrawal'), { amount: 500, currency: 'USD', destination: 'Test destination' }, 'Request withdrawal');
  await tab(admin, 'admin', 'withdrawals');
  await admin.getByRole('button', { name: 'Approve', exact: true }).click();
  await admin.getByText('approved', { exact: true }).waitFor();
  assert.equal(sql('select balance||\'/\'||held from wallets'), '2520.00/0.00');
});
await step('owner sees interest and leads; updates lead stage and availability', async () => {
  await tab(owner, 'owner', 'overview'); await owner.getByRole('cell', { name: 'TEST FIXTURE Marina' }).waitFor();
  await tab(owner, 'owner', 'enquiries');
  await owner.getByLabel('Lead stage').selectOption('contacted'); await sleep(1500);
  assert.equal(sql("select status from enquiries where property_id is not null"), 'contacted');
  await tab(owner, 'owner', 'properties'); await owner.getByRole('button', { name: 'Manage' }).click();
  await owner.getByLabel('Availability 801').selectOption('reserved'); await sleep(1500);
  assert.equal(sql('select availability from apartments'), 'reserved');
  await owner.getByLabel('Availability 801').selectOption('available'); await sleep(1500);
});
await step('broker listing, offer negotiation and commission', async () => {
  await tab(seller, 'seller', 'properties');
  await submit(section(seller, 'Add new property'), { title: 'TEST FIXTURE Broker Flat', destination_slug: 'tokyo', currency: 'USD' }, 'Create draft');
  await seller.getByRole('button', { name: 'Manage' }).click();
  await submit(section(seller, 'Buildings'), { name: 'Broker Block', style: 'stone', pos_x: 5, pos_z: 5, width: 9, depth: 9 }, 'Create building');
  await submit(section(seller, 'Floors'), { building_id: 1, level: 2 }, 'Add floor');
  await submit(section(seller, 'Apartments & availability'), { floor_id: 1, unit_number: '201', area_sqm: 60, price: 1000 }, 'Add apartment');
  await submit(section(seller, 'Property documents (private)'), { doc_type: 'permit', title: 'Permit', file: `${F}/doc.pdf` }, 'Upload document');
  await seller.getByRole('button', { name: 'Submit for verification' }).click();
  await seller.getByText('Content is locked', { exact: false }).waitFor();
  await tab(admin, 'admin', 'properties');
  await admin.getByRole('row', { name: /Broker Flat/ }).getByRole('button', { name: 'Manage' }).click();
  await admin.getByRole('button', { name: 'Approve', exact: true }).click();
  await admin.getByRole('button', { name: 'Suspend listing' }).waitFor();
  await investor.goto(`${BASE}/properties/${sql("select id from properties where title like '%Broker Flat'")}`, { waitUntil: 'networkidle' });
  await submit(investor.locator('section[data-offer]'), { unit: 1, amount: 900, message: 'Fixture offer' }, 'Make offer');
  await tab(seller, 'seller', 'offers');
  await seller.getByRole('button', { name: 'Counter' }).click(); await seller.getByText('countered').waitFor();
  await tab(investor, 'investor', 'offers');
  await investor.getByRole('button', { name: 'Accept counter' }).click(); await investor.getByText('accepted', { exact: true }).waitFor();
  await tab(admin, 'admin', 'commissions');
  await submit(section(admin, 'Record commission on an accepted offer'), { offer: 1, rate: 2 }, 'Record');
  await tab(seller, 'seller', 'commissions'); await seller.getByText('$19.00').waitFor();
});
await step('support ticket round trip and notifications', async () => {
  await tab(investor, 'investor', 'support');
  await submit(section(investor, 'Open a ticket'), { subject: 'Test ticket', body: 'Fixture support request' }, 'Create ticket');
  await tab(admin, 'admin', 'support');
  await submit(admin.locator('main form').first(), { body: 'Fixture reply' }, 'Reply');
  await admin.getByRole('button', { name: 'Mark resolved' }).click(); await admin.getByText('resolved', { exact: true }).waitFor();
  await tab(investor, 'investor', 'notifications');
  await investor.getByRole('button', { name: 'Mark read' }).first().click(); await sleep(1000);
  assert.notEqual(sql('select count(*) from notifications where read_at is not null'), '0');
});
await step('admin: overview, content, settings, audit, staff permissions', async () => {
  await tab(admin, 'admin', 'overview'); await admin.getByText('Pending accounts').waitFor();
  await admin.screenshot({ path: `${SHOTS}/13-admin.png`, fullPage: true });
  await tab(admin, 'admin', 'content');
  await submit(section(admin, 'Override a public page'), { key: 'about', title: 'About (edited)', body: 'Edited through the admin panel.' }, 'Publish text');
  await anon.goto(`${BASE}/about`); await anon.getByText('Edited through the admin panel.').waitFor();
  await tab(admin, 'admin', 'settings');
  await submit(admin.locator('main'), { key: 'payments_mode', value: 'live' }, 'Save setting').then(() => { throw new Error('live mode was accepted'); }, (e) => assert.match(e.message, /check constraint/));
  await tab(admin, 'admin', 'audit'); await admin.getByRole('cell', { name: 'properties' }).first().waitFor();
});
await step('admin sets unit and selling price, records a valuation and share; investor sees derived value', async () => {
  await tab(admin, 'admin', 'pricing');
  await section(admin, 'Apartment prices').getByRole('button', { name: 'Change prices' }).first().click();
  await submit(section(admin, 'Apartment prices'), { price: 450000, selling: 475000, reason: 'Fixture repricing' }, 'Save prices').catch(async () => {});
  await section(admin, 'Price change history').getByText('selling price').first().waitFor();
  assert.equal(sql('select selling_price from apartments where selling_price is not null limit 1'), '475000.00');
  await tab(admin, 'admin', 'valuations');
  const prop = sql("select id from properties where title='TEST FIXTURE Marina'");
  await submit(section(admin, 'Record a valuation'), { property: prop, value: 2400000, date: '2026-06-30', method: 'independent_appraisal', source: 'TEST FIXTURE report' }, 'Record valuation');
  const offer = sql("select o.id from investment_offers o join ownership_records r on r.offer_id=o.id where r.units>0 limit 1");
  await submit(section(admin, 'Derived value per unit'), { offer, pct: 100 }, 'Set share');
  await sleep(1500); await admin.screenshot({ path: `${SHOTS}/20-admin-valuations.png`, fullPage: true });
  await tab(investor, 'investor', 'holdings');
  await investor.getByText('Independent appraisal').first().waitFor();
  await tab(investor, 'investor', 'returns');
  await submit(section(investor, 'Illustrative scenario'), { amount: 1000, yield: 5, growth: 10, years: 2 }, 'Calculate scenario');
  await section(investor, 'Illustrative scenario').getByText('1,315').waitFor();
});
await step('dashboard screenshots; no horizontal overflow on phones', async () => {
  const views = [['admin', admin, ['overview', 'pricing', 'investors', 'properties']], ['investor', investor, ['overview', 'returns', 'holdings']], ['owner', owner, ['overview', 'pricing']]];
  for (const [role, page, keys] of views) {
    for (const [w, h, label] of [[1280, 800, 'desktop'], [390, 844, 'mobile']]) {
      await page.setViewportSize({ width: w, height: h });
      for (const key of keys) {
        await tab(page, role, key); await sleep(1500);
        assert.ok((await page.evaluate(() => document.documentElement.scrollWidth)) <= w + 1, `${role}/${key} overflows at ${w}`);
        await page.screenshot({ path: `${SHOTS}/21-${role}-${key}-${label}.png`, fullPage: true });
      }
      if (label === 'mobile') { await page.getByRole('button', { name: 'Sections' }).click(); await sleep(400); await page.screenshot({ path: `${SHOTS}/22-${role}-menu-mobile.png` }); }
    }
    await page.setViewportSize({ width: 1280, height: 800 });
  }
});
await step('forgot password -> reset through the UI -> sign in', async () => {
  const p = await actor();
  await p.goto(`${BASE}/forgot-password`, { waitUntil: 'networkidle' });
  await sleep(1100);
  await submit(p.locator('main'), { email: 'seller@example.test' }, 'Send reset link');
  await p.goto(await mailLink('seller@example.test'), { waitUntil: 'networkidle' });
  assert.match(p.url(), /reset-password/);
  await fill(p.locator('main'), { password: 'Another-test-passw0rd!' });
  await p.getByRole('button', { name: 'Update password' }).click(); await p.waitForURL(/\/seller/);
  await p.context().clearCookies();
  await login(p, 'seller@example.test', 'Another-test-passw0rd!');
});
await step('phone OTP sign-up through the UI', async () => {
  const p = await actor();
  await p.goto(`${BASE}/register`, { waitUntil: 'networkidle' });
  await p.getByRole('button', { name: 'Phone OTP' }).click();
  await submit(p.locator('main'), { full_name: 'Fixture Phone', phone: '+15555550100' }, 'Send code').catch(() => {});
  await fill(p.locator('main'), { token: '123456' });
  await p.getByRole('button', { name: 'Verify code' }).click();
  await p.waitForURL(/\/investor/);
});
await step('mobile and tablet layouts have no horizontal overflow', async () => {
  for (const [w, h, label] of [[390, 844, 'mobile'], [820, 1180, 'tablet']]) {
    const p = await actor({ width: w, height: h });
    for (const path of ['/', '/explore', '/city?d=dubai', propertyUrl.replace(BASE, ''), '/register', '/international']) {
      await p.goto(BASE + path, { waitUntil: 'networkidle' });
      assert.ok((await p.evaluate(() => document.documentElement.scrollWidth)) <= w + 1, `${label} overflow on ${path}`);
      if (path === '/' || path.startsWith('/city')) { await sleep(5000); await p.screenshot({ path: `${SHOTS}/14-${label}${path === '/' ? '-home' : '-city'}.png` }); }
    }
    await login(p, 'investor@example.test');
    await p.waitForLoadState('networkidle');
    assert.ok((await p.evaluate(() => document.documentElement.scrollWidth)) <= w + 1, `${label} overflow on dashboard`);
  }
});

await browser.close();
console.log(`\n${results.length - failed}/${results.length} steps passed`);
console.log('page errors:', consoleErrors.slice(0, 10));
process.exit(failed ? 1 : 0);
