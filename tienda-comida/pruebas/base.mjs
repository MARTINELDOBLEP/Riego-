// Levanta la tienda en local con un Mercado Pago simulado.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
export const pagos = {};
export async function levantar(puerto) {
  const mp = createServer((q, r) => {
    let b = ''; q.on('data', d => b += d).on('end', () => {
      const u = new URL(q.url, 'http://x'); let o = {};
      if (u.pathname === '/checkout/preferences') { const p = JSON.parse(b); pagos.pref = p; o = { init_point: `http://127.0.0.1:${puerto + 1}/pagar?ref=${p.external_reference}` }; }
      else if (u.pathname.endsWith('/search')) o = { results: Object.values(pagos).filter(p => p.external_reference === u.searchParams.get('external_reference') && p.id) };
      else o = pagos[u.pathname.split('/').pop()] || {};
      r.setHeader('content-type', 'application/json'); r.end(JSON.stringify(o));
    });
  }).listen(puerto + 1, '127.0.0.1');
  const env = { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: '1' };
  for (const k of Object.keys(env)) if (/_proxy$/i.test(k)) delete env[k];
  const p = spawn('npx', ['wrangler', 'dev', '--port', puerto, '--ip', '127.0.0.1', '--inspector-port', puerto + 2, '--persist-to', mkdtempSync(tmpdir() + '/tienda-'), '--var', 'CLAVE_PANEL:clave-de-prueba', '--var', 'MP_TOKEN:prueba', '--var', `MP_API:http://127.0.0.1:${puerto + 1}`], { env, detached: true });
  let log = ''; p.stdout.on('data', d => log += d); p.stderr.on('data', d => log += d);
  const url = `http://127.0.0.1:${puerto}`;
  for (let i = 0; ; i++) { try { if ((await fetch(url + '/api/menu')).ok) break; } catch {} if (i > 60) throw new Error('No partió:\n' + log); await new Promise(r => setTimeout(r, 400)); }
  let cookie = '';
  const pedir = async (ruta, body, h = {}) => { const r = await fetch(url + '/api/' + ruta, { method: body === undefined ? 'GET' : 'POST', headers: { origin: url, cookie, ...h }, body: body === undefined ? undefined : body instanceof Uint8Array ? body : JSON.stringify(body) }); const c = r.headers.get('set-cookie'); if (c) cookie = c.split(';')[0]; return { s: r.status, d: r.headers.get('content-type')?.includes('json') ? await r.json() : await r.arrayBuffer() }; };
  return { url, pedir, log: () => log, sinSesion: () => cookie = '', cerrar: () => { mp.close(); try { process.kill(-p.pid); } catch {} } };
}
