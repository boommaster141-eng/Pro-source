// LOCAL TEST ONLY: a stand-in for Supabase's API gateway and Storage service.
// Auth is real GoTrue, data is real PostgREST. Storage is an emulator that enforces the
// migration's storage.objects RLS policies and keeps bytes on disk.
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';

const SECRET = process.env.JWT_SECRET;
const DIR = process.env.STORAGE_DIR || '/tmp/stack/files';
const pool = new pg.Pool({ connectionString: 'postgres://authenticator:local@127.0.0.1:5432/app' });
const b64 = (b) => Buffer.from(b).toString('base64url');
const sign = (p) => { const d = `${b64('{"alg":"HS256","typ":"JWT"}')}.${b64(JSON.stringify(p))}`; return `${d}.${crypto.createHmac('sha256', SECRET).update(d).digest('base64url')}`; };
function verify(token) {
  const [h, p, s] = String(token || '').split('.');
  if (!s || crypto.createHmac('sha256', SECRET).update(`${h}.${p}`).digest('base64url') !== s) return null;
  const c = JSON.parse(Buffer.from(p, 'base64url'));
  return c.exp && c.exp < Date.now() / 1000 ? null : c;
}
async function asUser(claims, fn) {
  const c = await pool.connect();
  try {
    await c.query('begin');
    await c.query(`set local role ${claims?.role === 'authenticated' ? 'authenticated' : 'anon'}`);
    await c.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(claims || {})]);
    const out = await fn(c);
    await c.query('commit');
    return out;
  } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); }
}
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' };
const json = (res, code, body) => { res.writeHead(code, { ...cors, 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
const readBody = async (req) => { const a = []; for await (const c of req) a.push(c); return Buffer.concat(a); };
const fileOf = (bucket, name) => { const f = path.join(DIR, bucket, name); if (!f.startsWith(path.join(DIR, bucket) + path.sep)) throw new Error('bad path'); return f; };
const visible = (claims, bucket, name) => asUser(claims, async (c) => (await c.query('select 1 from storage.objects where bucket_id=$1 and name=$2', [bucket, name])).rowCount > 0);
const send = (res, f) => { res.writeHead(200, { ...cors, 'content-type': f.endsWith('.glb') ? 'model/gltf-binary' : f.endsWith('.png') ? 'image/png' : f.endsWith('.pdf') ? 'application/pdf' : 'image/jpeg' }); fs.createReadStream(f).pipe(res); };

async function storage(req, res, url) {
  const claims = verify(req.headers.authorization?.replace('Bearer ', ''));
  const parts = decodeURIComponent(url.pathname.replace('/storage/v1/object/', '')).split('/');
  if (parts[0] === 'public') {
    const [, bucket, ...rest] = parts;
    const pub = (await pool.query('set role anon; reset role')) && bucket === 'property-media';
    return pub && fs.existsSync(fileOf(bucket, rest.join('/'))) ? send(res, fileOf(bucket, rest.join('/'))) : json(res, 404, { message: 'not found' });
  }
  if (parts[0] === 'sign') {
    const [, bucket, ...rest] = parts; const name = rest.join('/');
    if (req.method === 'GET') {
      const t = verify(url.searchParams.get('token'));
      return t && t.url === `${bucket}/${name}` ? send(res, fileOf(bucket, name)) : json(res, 400, { message: 'invalid token' });
    }
    if (!(await visible(claims, bucket, name))) return json(res, 404, { message: 'Object not found' });
    return json(res, 200, { signedURL: `/object/sign/${bucket}/${name}?token=${sign({ url: `${bucket}/${name}`, exp: Math.floor(Date.now() / 1000) + 60 })}` });
  }
  const [bucket, ...rest] = parts; const name = rest.join('/');
  if (req.method === 'POST') {
    let body = await readBody(req);
    let type = req.headers['content-type'] || '';
    if (type.startsWith('multipart/form-data')) {
      const form = await new Response(body, { headers: { 'content-type': type } }).formData();
      const file = [...form.values()].find((v) => typeof v !== 'string');
      body = Buffer.from(await file.arrayBuffer()); type = file.type;
    }
    const b = (await pool.query('select 1')) && (await asUser(claims, async (c) => (await c.query('select * from storage.buckets where id=$1', [bucket])).rows[0]));
    if (!b) return json(res, 404, { message: 'Bucket not found' });
    if (body.length > Number(b.file_size_limit)) return json(res, 413, { message: 'The object exceeded the maximum allowed size' });
    if (!b.allowed_mime_types.includes(type.split(';')[0])) return json(res, 415, { message: `mime type ${type} is not supported` });
    try { await asUser(claims, (c) => c.query('insert into storage.objects(bucket_id,name) values ($1,$2)', [bucket, name])); }
    catch (e) { return json(res, 403, { statusCode: '403', message: e.message }); }
    fs.mkdirSync(path.dirname(fileOf(bucket, name)), { recursive: true });
    fs.writeFileSync(fileOf(bucket, name), body);
    return json(res, 200, { Key: `${bucket}/${name}`, Id: crypto.randomUUID() });
  }
  return json(res, 404, { message: 'not implemented in local emulator' });
}

function proxy(req, res, port, p) {
  const headers = { ...req.headers, host: `127.0.0.1:${port}` };
  // supabase-js sends the anon key as apikey; forward it as the bearer when signed out
  if (!headers.authorization && headers.apikey) headers.authorization = `Bearer ${headers.apikey}`;
  const up = http.request({ host: '127.0.0.1', port, path: p, method: req.method, headers }, (r) => {
    res.writeHead(r.statusCode, { ...r.headers, ...cors }); r.pipe(res);
  });
  up.on('error', (e) => json(res, 502, { message: e.message }));
  req.pipe(up);
}

http.createServer((req, res) => {
  if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
  const url = new URL(req.url, 'http://x');
  if (url.pathname.startsWith('/auth/v1')) return proxy(req, res, 9999, req.url.slice('/auth/v1'.length));
  if (url.pathname.startsWith('/rest/v1')) return proxy(req, res, 3001, req.url.slice('/rest/v1'.length));
  if (url.pathname.startsWith('/storage/v1/object/')) return storage(req, res, url).catch((e) => json(res, 500, { message: e.message }));
  json(res, 404, { message: 'not available locally' });
}).listen(54321, () => console.log('gateway :54321'));
