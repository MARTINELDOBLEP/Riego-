// Recorre la tienda y el panel en un navegador real. Uso: node pruebas/pantallas.mjs [carpeta para capturas]
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { levantar } from './base.mjs';
const { chromium } = createRequire(import.meta.url)('playwright'), S = process.argv[2];
const T = await levantar(8795), b = await chromium.launch();
const foto = (p, n) => S && p.screenshot({ path: `${S}/${n}.png` });
const nueva = async (o, ruta) => { const p = await (await b.newContext({ locale: 'es-CL', timezoneId: 'America/Santiago', ...o })).newPage(); p.setDefaultTimeout(6000); p.on('pageerror', e => { console.log('ERROR', ruta, e.message); process.exitCode = 1; }); p.on('console', m => { if (m.type() === 'error' && !/401|409|ERR_|400/.test(m.text())) console.log('consola', m.text()); }); await p.goto(T.url + ruta, { waitUntil: 'domcontentloaded' }); return p; };
const texto = async (p, s) => (await p.locator(s).first().innerText()).replace(/\s+/g, ' ');
try {
  const pa = await nueva({ viewport: { width: 1280, height: 860 } }, '/panel');
  await pa.fill('#clave', 'clave-de-prueba'); await pa.click('#entrar button'); await pa.waitForSelector('.nt'); await foto(pa, 'p0');
  await pa.click('[data-tab=ajustes]'); await pa.fill('#a-nombre', 'Brasa Burger'); await pa.fill('#a-whatsapp', '9 8765 4321'); await pa.fill('#a-direccion', 'Av. Ejemplo 123'); await pa.check('#a-transferencia'); await pa.fill('#a-datosTransferencia', 'Banco de Ejemplo\nCuenta 555');
  await pa.fill('#a-gratisDesde', '20.000'); await pa.click('[data-mcup]'); await pa.fill('[data-k=codigo]', 'hola10'); await pa.fill('[data-k=valor]', '10');
  await pa.check('#a-puntos'); await pa.fill('#a-lugar', 'https://www.google.com/maps/@-33.44890,-70.66930,17z'); await pa.fill('#a-puntosMensaje', '¿Una Doble Brasa?');
  for (let i = 0; i < 7; i++) { await pa.fill('#h-de' + i, '00:00'); await pa.fill('#h-a' + i, '00:00'); }
  await foto(pa, 'p1'); await pa.click('#fa .guardar button'); await pa.waitForFunction(() => document.querySelector('#nom').textContent === 'Brasa Burger'); await pa.click('#abrir'); await pa.waitForSelector('#abrir[aria-checked=true]'); await pa.click('[data-tab=pedidos]');
  const m = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, c = await nueva(m, '/');
  await c.waitForSelector('.pr'); await c.waitForTimeout(400); await foto(c, 'c0'); assert.ok(await c.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'sin desborde');
  await c.click('[data-a=puntos]'); await c.waitForSelector('.qr svg'); assert.equal(await c.locator('.wal').count(), 2); const corto = await texto(c, '.tarj > b'); await foto(c, 'k0'); await c.click('[data-a=x]');
  await c.click('#info button'); await c.check('[data-ex="0"]'); await c.fill('#pnota', 'sin cebolla <b>'); await foto(c, 'c1'); await c.click('#pb'); await c.click('#barra'); await c.click('[data-a=editar]'); assert.equal(await c.inputValue('#pnota'), 'sin cebolla <b>'); assert.ok(await c.isChecked('[data-ex="0"]')); await c.click('#pb');
  assert.match(await texto(c, '.gra'), /10\.300/); await c.click('[data-a=sumar][data-id=p5]'); await foto(c, 'c2');
  assert.match(await texto(c, '.sm.t'), /12\.900/); await c.click('[data-a=datos]'); await c.click('#env'); assert.match(await texto(c, '#err'), /nombre.*celular/i);
  await c.click('.tres .op:nth-child(2)'); await c.fill('#d-nombre', 'Ana Prueba'); await c.fill('#d-telefono', '9 1234 5678'); await c.fill('#d-direccion', 'Los Aromos 55, Ñuñoa'); await foto(c, 'c3');
  await c.fill('#cup', 'nada'); await c.click('[data-a=cupon]'); await c.waitForSelector('#cuer .er'); await c.fill('#cup', 'hola10'); await c.click('[data-a=cupon]'); await c.waitForSelector('.ah'); await c.click('.op:has([name=propina][value="10"])'); await c.locator('h3:has-text("Resumen")').scrollIntoViewIfNeeded(); await foto(c, 'c3b');
  await c.context().setOffline(true); await c.click('#env'); await c.waitForSelector('.er'); assert.match(await texto(c, '#err'), /no se perdió/); await c.context().setOffline(false);
  await c.click('#env'); await c.waitForSelector('.ps'); await foto(c, 'c4'); assert.match(await texto(c, '.sm.t'), /14\.771/); assert.match(await texto(c, '.hr'), /Llega cerca de las \d\d:\d\d/); assert.match(decodeURIComponent(await c.getAttribute('a.bt', 'href')), /wa\.me\/56987654321.*pedido 101.*Los Aromos/s);
  await pa.waitForSelector('.c.nuevo'); assert.match(await texto(pa, '.c.nuevo'), /Ana Prueba.*sin cebolla <b>/); await foto(pa, 'p2');
  await pa.click('[data-est=preparando]'); await c.waitForFunction(() => document.querySelector('.ya')?.textContent === 'Preparando'); const h0 = await texto(c, '.hr'); await pa.click('[data-dem]'); await c.waitForFunction(h => document.querySelector('.hr').innerText.replace(/\s+/g, ' ') !== h, h0);
  await pa.click('[data-est=listo]'); await pa.click('[data-est=camino]'); await pa.click('.c.camino [data-est=entregado]'); await c.click('[data-a=estrella][data-n="5"]'); await c.fill('#otxt', 'Muy rica'); await c.click('[data-a=opinar]'); await c.waitForSelector('.nt:has-text("★★★★★")');
  assert.match(await texto(c, '#hc'), /Sumaste un punto. Te faltan 9 puntos para Papas/); await foto(c, 'k1');
  await pa.locator('[data-bol]').first().click(); await pa.fill('#b-ref', 'N° 15'); await foto(pa, 'k4'); await pa.click('#fb .v'); await pa.waitForSelector('[data-bol].bh');
  await pa.click('[data-tab=puntos]'); await pa.fill('#k-corto', corto); await pa.click('#fk button'); await pa.waitForSelector('[data-kacc=sumar]'); assert.match(await texto(pa, '#kres'), /1 de 10/); await pa.click('[data-kacc=sumar]'); await pa.waitForFunction(() => /ya sumó/.test(document.querySelector('#toast').textContent)); await foto(pa, 'k2');
  // se acaba un producto que el cliente ya tiene en el carro
  await c.click('[data-a=x]'); assert.match(await texto(c, '#otra'), /Doble Brasa, 1 × Papas/); await foto(c, 'c0b');
  await c.fill('#busca', 'POLLOS'); assert.equal(await c.locator('.cat .pr:visible').count(), 1); await c.fill('#busca', 'sushi'); assert.ok(await c.isVisible('#nada')); await c.fill('#busca', '');
  await c.click('.cat [data-a=rapido][data-id=p5]'); await c.click('.cat [data-a=rapido][data-id=p5]'); assert.equal(await texto(c, '.cat [data-a=rapido][data-id=p5]'), '2'); await c.click('.cat [data-a=rapido][data-id=p7]'); await c.click('.op:has-text("1 litro")'); assert.match(await texto(c, '#pb'), /2\.700/); await c.click('#pb'); await c.evaluate(() => { localStorage.carro = '[]'; }); await c.reload(); await c.waitForSelector('.pr');
  await c.click('.cat [data-ver=p1]'); await c.click('#pb'); await pa.click('[data-tab=carta]'); await pa.click('#w-p1'); await foto(pa, 'p3'); await c.waitForSelector('.cat .pr.no [data-ver=p1]'); await c.click('#barra'); await foto(c, 'c5'); await c.click('[data-a=cambiar]'); assert.match(await texto(c, '.ln'), /Veggie/);
  // mesa por QR
  const q = await nueva(m, '/?mesa=7'); await q.click('#info button'); await q.click('#pb'); await q.click('#barra'); await q.click('[data-a=datos]'); assert.equal(await q.inputValue('#d-mesa'), '7'); await q.click('#env'); await q.click('[data-a=cuenta]'); await q.waitForSelector('[data-a=cuenta]:disabled'); await foto(q, 'c6');
  await pa.click('[data-tab=pedidos]'); await pa.waitForSelector('.et.cu');
  // pago en línea
  await c.click('[data-a=datos]'); await c.click('.tres .op:nth-child(1)'); await c.check('[value=online]'); await c.route('**/pagar*', r => r.fulfill({ body: 'pagar' })); await c.click('#env'); await c.waitForURL('**/pagar*');
  const id = new URL(c.url()).searchParams.get('ref'), { pagos } = await import('./base.mjs'); await c.goto(`${T.url}/?pedido=${id}`); await c.waitForSelector('[data-a=verificar]'); pagos[9] = { id: 9, status: 'approved', currency_id: 'CLP', transaction_amount: 6700, external_reference: id }; await c.click('[data-a=verificar]'); await c.waitForSelector('.ps');
  // producto con foto
  await pa.click('[data-tab=carta]'); await pa.click('[data-prod=""]'); await pa.fill('#f-nombre', 'Completo italiano'); await pa.fill('#f-precio', '2.500'); const png = await pa.locator('#nom').screenshot(); await pa.setInputFiles('#f-foto', { name: 'a.png', mimeType: 'image/png', buffer: png }); await pa.waitForSelector('#fver img'); await pa.click('[data-mlin=ext]'); await pa.fill('#ext .lin input', 'Palta'); await pa.fill('#ext .lin input:nth-child(2)', '700'); await foto(pa, 'p4'); await pa.click('#fp .guardar button:last-child'); await pa.waitForSelector('.pr:has-text("Completo italiano") img'); assert.match(await pa.locator('main').innerText(), /Completo italiano\s*\$2\.500/);
  await pa.click('[data-tab=cierre]'); await foto(pa, 'p5'); assert.match(await texto(pa, '.kp'), /\$29\.210.*\$1\.161 Propinas/); assert.match(await pa.locator('main').innerText(), /★★★★★ Ana Prueba/);
  await pa.evaluate(() => window.print = () => {}); await pa.click('[data-tab=ajustes]'); await pa.click('[data-qr]'); assert.equal(await pa.locator('#imp svg').count(), 10);
  const e = await nueva({ viewport: { width: 1360, height: 860 } }, '/'); await e.waitForSelector('.pr'); await e.click('[data-a=capas]'); await e.waitForTimeout(900); await foto(e, 'e0');
  await e.evaluate(() => scrollTo(0, 620)); await e.waitForTimeout(500); await foto(e, 'e1'); assert.ok(await e.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'sin desborde');
  // colores: cada tema se aplica en vivo en la tienda abierta
  for (const k of ['noche', 'huerta', 'mar', 'dulce', 'cafe']) { await pa.evaluate(async k => { const d = await (await fetch('/api/panel')).json(); await fetch('/api/panel/config', { method: 'POST', body: JSON.stringify({ ...d.tienda, tema: k }) }); }, k); await q.evaluate(() => document.querySelector('#hoja').close()); await q.waitForFunction(k => document.documentElement.style.getPropertyValue('--bg') === { noche: '#14110f', huerta: '#f6f8ec', mar: '#f1f8fb', dulce: '#fff4f6', cafe: '#faf4ea' }[k], k); await q.waitForTimeout(600); await foto(q, 't-' + k); if (k === 'noche') { await q.click('#info button'); await foto(q, 't-noche2'); await q.click('[data-a=x]'); } }
  await pa.click('[data-tab=pedidos]'); await pa.click('[data-tab=ajustes]'); await pa.locator('.temas').scrollIntoViewIfNeeded(); await foto(pa, 'p6'); await pa.locator('#cupones').scrollIntoViewIfNeeded(); await foto(pa, 'p7'); assert.equal(await pa.inputValue('#a-lugar'), '-33.4489, -70.6693'); await pa.locator('#a-puntos').scrollIntoViewIfNeeded(); await pa.evaluate(() => scrollBy(0, 400)); await foto(pa, 'k3');
  console.log('OK: recorrido completo');
} catch (e) { console.error(e.message.slice(0, 900), e.stack.split('\n').filter(l => /pantallas/.test(l))[0]); process.exitCode = 1; } finally { await b.close(); T.cerrar(); }
