// Levanta la tienda en local con un Mercado Pago simulado.
import { execFileSync, spawn } from 'node:child_process';
import { generateKeyPairSync } from 'node:crypto';
import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { globSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
export const pagos = {}, wallet = [];
/** Certificados de mentira con la misma forma que los de Apple, para probar la firma. */
function certificados() {
  const d = mkdtempSync(tmpdir() + '/cert-'), o = (...a) => execFileSync('openssl', a, { cwd: d, stdio: 'pipe' });
  writeFileSync(d + '/ext', 'basicConstraints=CA:TRUE');
  o('req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', 'ca.key', '-out', 'ca.pem', '-subj', '/CN=Prueba WWDR', '-days', '9');
  o('req', '-newkey', 'rsa:2048', '-nodes', '-keyout', 'p.key', '-out', 'p.csr', '-subj', '/UID=pass.cl.prueba/CN=Pass/OU=EQUIPO1234'); o('x509', '-req', '-in', 'p.csr', '-CA', 'ca.pem', '-CAkey', 'ca.key', '-CAcreateserial', '-out', 'p.pem', '-days', '9');
  return { ca: d + '/ca.pem', vars: { APPLE_CERT: readFileSync(d + '/p.pem', 'utf8'), APPLE_LLAVE: readFileSync(d + '/p.key', 'utf8'), APPLE_WWDR: readFileSync(d + '/ca.pem', 'utf8') } };
}
export async function levantar(puerto) {
  const cert = certificados(), { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
  const mp = createServer((q, r) => {
    let b = ''; q.on('data', d => b += d).on('end', () => {
      const u = new URL(q.url, 'http://x'); let o = {};
      if (u.pathname === '/checkout/preferences') { const p = JSON.parse(b); pagos.pref = p; o = { init_point: `http://127.0.0.1:${puerto + 1}/pagar?ref=${p.external_reference}` }; }
      else if (u.pathname.endsWith('/search')) o = { results: Object.values(pagos).filter(p => p.external_reference === u.searchParams.get('external_reference') && p.id) };
      else if (u.pathname === '/token') o = { access_token: 'tok' };
      else if (u.pathname.startsWith('/walletobjects/')) { const d = JSON.parse(b), ya = wallet.some(w => w.m === 'POST' && w.d.id === d.id); wallet.push({ m: q.method, r: u.pathname.split('/v1/')[1], d }); if (q.method === 'POST' && ya) r.statusCode = 409; }
      else o = pagos[u.pathname.split('/').pop()] || {};
      r.setHeader('content-type', 'application/json'); r.end(JSON.stringify(o));
    });
  }).listen(puerto + 1, '127.0.0.1');
  const guarda = mkdtempSync(tmpdir() + '/tienda-'), env = { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: '1' };
  for (const k of Object.keys(env)) if (/_proxy$/i.test(k)) delete env[k];
  const p = spawn('node_modules/.bin/wrangler', ['dev', '--port', puerto, '--ip', '127.0.0.1', '--inspector-port', puerto + 2, '--persist-to', guarda, '--var', 'CLAVE_PANEL:clave-de-prueba', '--var', 'MP_TOKEN:prueba', '--var', `MP_API:http://127.0.0.1:${puerto + 1}`, '--var', `GOOGLE_API:http://127.0.0.1:${puerto + 1}`, '--var', 'GOOGLE_EMISOR:338800', '--var', 'GOOGLE_CUENTA:' + JSON.stringify({ client_email: 'x@prueba', private_key: privateKey }), ...Object.entries(cert.vars).flatMap(([k, v]) => ['--var', k + ':' + v])], { env, detached: true, cwd: new URL('..', import.meta.url).pathname });
  let log = ''; p.stdout.on('data', d => log += d); p.stderr.on('data', d => log += d);
  const url = `http://127.0.0.1:${puerto}`;
  for (let i = 0; ; i++) { try { if ((await fetch(url + '/api/menu')).ok) break; } catch {} if (i > 60) throw new Error('No partió:\n' + log); await new Promise(r => setTimeout(r, 400)); }
  let cookie = '';
  const pedir = async (ruta, body, h = {}) => { const r = await fetch(url + '/api/' + ruta, { method: body === undefined ? 'GET' : 'POST', headers: { origin: url, cookie, ...h }, body: body === undefined ? undefined : body instanceof Uint8Array ? body : JSON.stringify(body) }); const c = r.headers.get('set-cookie'); if (c) cookie = c.split(';')[0]; return { s: r.status, d: r.headers.get('content-type')?.includes('json') ? await r.json() : await r.arrayBuffer() }; };
  return { url, pedir, ca: cert.ca, sql: q => { const f = globSync(guarda + '/**/*.sqlite').filter(x => !/metadata/.test(x)); for (const x of f) { const d = new DatabaseSync(x); try { d.exec('PRAGMA busy_timeout=3000'); d.exec(q); return; } catch (e) { if (!/no such table/.test(e.message)) throw e; } finally { d.close(); } } throw new Error('sin base'); }, log: () => log, sinSesion: () => cookie = '', cerrar: () => { mp.close(); try { process.kill(-p.pid); } catch {} } };
}
