import assert from 'node:assert/strict';
import { estadoLocal } from '../src/reglas.js';
import { CONFIG } from '../src/inicial.js';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { levantar, pagos, wallet } from './base.mjs';
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
// horario: 18:00 a 02:00 todos los días (Santiago está en UTC-3 en enero)
{ const c = { ...CONFIG, pausada: false, horario: CONFIG.horario.map(() => ({ on: true, de: '18:00', a: '02:00' })) };
  ok(estadoLocal(c, Date.parse('2027-01-10T04:30:00Z')).abierta, '01:30 abierta'); ok(!estadoLocal(c, Date.parse('2027-01-10T05:30:00Z')).abierta, '02:30 cerrada');
  ok(estadoLocal(c, Date.parse('2027-01-10T23:00:00Z')).abierta, '20:00 abierta'); ok(/hoy a las 18:00/.test(estadoLocal(c, Date.parse('2027-01-10T15:00:00Z')).motivo)); }
const T = await levantar(8791);
try {
  const { pedir } = T, clave = () => crypto.randomUUID(), doble = (n = 1, x = {}) => ({ id: 'p0', n, extras: [], nota: '', ...x });
  const base = { tipo: 'retiro', nombre: 'Ana', telefono: '9 1234 5678', pago: 'efectivo', items: [doble()], total: 8900 };
  ok((await pedir('pedido', { ...base, clave: clave() })).d.cerrada, 'parte cerrada');
  ok((await pedir('panel')).s === 401); ok((await pedir('panel/stock', { id: 'p0', on: false })).s === 401); ok((await pedir('entrar', { clave: 'mala' })).s === 401);
  ok((await pedir('entrar', { clave: 'clave-de-prueba' })).s === 200);
  ok((await pedir('panel/stock', { id: 'p0', on: false }, { origin: 'https://otro.cl' })).s === 403, 'otro origen');
  let P = (await pedir('panel')).d;
  const cfg = { ...P.tienda, pausada: false, horario: P.tienda.horario.map(() => ({ on: true, de: '00:00', a: '00:00' })), whatsapp: '+56 9 8765 4321', minimo: 5000 };
  P = (await pedir('panel/config', cfg)).d; ok(P.local.abierta && P.tienda.whatsapp === '56987654321', '24 horas');
  ok((await pedir('panel/config', { ...cfg, whatsapp: '123' })).s === 400);
  // pedido normal, repetido y con trampas
  const k = clave(), a = await pedir('pedido', { ...base, clave: k }), b = await pedir('pedido', { ...base, clave: k });
  ok(a.s === 200 && a.d.num === 101 && a.d.estado === 'nuevo' && a.d.telefono === '56912345678'); ok(b.d.id === a.d.id, 'doble toque = un pedido'); ok(!('clave' in a.d));
  for (const [m, x] of [['precio falso', { total: 1 }], ['cantidad', { items: [doble(0)] }], ['negativa', { items: [doble(-3)] }], ['decimal', { items: [doble(1.5)] }], ['extra falso', { items: [doble(1, { extras: ['Gratis'] })] }], ['teléfono', { telefono: '123' }], ['nombre', { nombre: '' }], ['pago apagado', { pago: 'transferencia' }], ['mesa 99', { tipo: 'mesa', mesa: 99 }], ['delivery sin zona', { tipo: 'delivery', direccion: 'Calle 123' }], ['vuelto', { vuelto: 100 }], ['vacío', { items: [] }]])
    ok((await pedir('pedido', { ...base, ...x, clave: clave() })).s >= 400, m);
  const ex = await pedir('pedido', { ...base, clave: clave(), items: [doble(2, { extras: ['Extra queso'], nota: 'sin cebolla' })], total: 19400 }); ok(ex.d.total === 19400 && ex.d.items[0].precio === 9700, 'extras');
  const de = await pedir('pedido', { ...base, clave: clave(), tipo: 'delivery', zona: 'z1', direccion: 'Av. Siempre Viva 742', total: 10900, vuelto: 20000 }); ok(de.d.envio === 2000 && de.d.vuelto === 20000);
  ok(/mínimo/.test((await pedir('pedido', { ...base, clave: clave(), tipo: 'delivery', zona: 'z1', direccion: 'Av. Siempre Viva 742', items: [{ id: 'p5', n: 1 }], total: 5200 })).d.error));
  const me = await pedir('pedido', { ...base, clave: clave(), tipo: 'mesa', mesa: 4, nombre: '', telefono: '' }); ok(me.d.mesa === 4); ok((await pedir(`pedido/${me.d.id}/cuenta`, {})).d.cuenta > 0);
  // cupones, propina, envío gratis, tamaños y ofertas
  ok((await pedir('panel/config', { ...cfg, cupones: [{ codigo: 'a', valor: 5 }] })).s === 400); ok((await pedir('panel/config', { ...cfg, cupones: [{ codigo: 'XXX', valor: 5 }, { codigo: 'xxx', valor: 9 }] })).s === 400, 'cupón repetido');
  const cu = { tipo: 'pct', valor: 10, minimo: 5000, on: true };
  P = (await pedir('panel/config', { ...cfg, tema: 'mar', color: '', gratisDesde: 15000, propina: true, instagram: 'https://www.instagram.com/mi.local/?x=1', cupones: [{ ...cu, codigo: 'hola 10', unico: true }, { ...cu, codigo: 'VIEJO', hasta: '2020-01-01' }, { ...cu, codigo: 'APAGADO', on: false }, { ...cu, codigo: 'FIJO', tipo: 'monto', valor: 999999, minimo: 0 }] })).d;
  ok(P.tienda.tema === 'mar' && P.tienda.instagram === 'mi.local' && P.tienda.cupones[0].codigo === 'HOLA10'); ok((await pedir('panel/config', { ...P.tienda, tema: 'x' })).d.tienda.tema === 'mar');
  ok(!('cupones' in (await pedir('menu')).d.tienda) && !/HOLA10/.test(JSON.stringify((await pedir('menu')).d)), 'los cupones no se filtran');
  ok((await pedir('cupon', { codigo: 'hola10', subtotal: 8900 })).d.valor === 10); for (const c of ['NADA', 'VIEJO', 'APAGADO', '']) ok((await pedir('cupon', { codigo: c, subtotal: 8900 })).s === 400, c); ok(/desde \$5\.000/.test((await pedir('cupon', { codigo: 'HOLA10', subtotal: 100 })).d.error));
  const otro = { telefono: '987654321' };
  ok((await pedir('pedido', { ...base, ...otro, clave: clave(), cupon: 'HOLA10' })).d.cambio, 'total sin descuento no pasa');
  const uc = await pedir('pedido', { ...base, ...otro, clave: clave(), cupon: 'hola10', total: 8010 }); ok(uc.d.descuento === 890 && uc.d.total === 8010); ok(/Ya usaste/.test((await pedir('pedido', { ...base, ...otro, clave: clave(), cupon: 'HOLA10', total: 8010 })).d.error), 'una vez por cliente');
  ok((await pedir('pedido', { ...base, clave: clave(), tipo: 'mesa', mesa: 2, telefono: '', cupon: 'HOLA10', total: 8010 })).d.cupon === true, 'en la mesa pide teléfono');
  const gr = await pedir('pedido', { ...base, ...otro, clave: clave(), tipo: 'delivery', zona: 'z1', direccion: 'Calle Uno 123', items: [doble(2)], propina: 10, total: 19580 }); ok(gr.d.envio === 0 && gr.d.propina === 1780, 'envío gratis y propina');
  ok((await pedir('pedido', { ...base, clave: clave(), propina: 10 })).d.propina === undefined, 'retiro sin propina'); ok((await pedir('pedido', { ...base, clave: clave(), tipo: 'mesa', mesa: 1, propina: 900, total: 8900 })).d.propina === undefined, 'propina rara no cuenta');
  const ce = await pedir('pedido', { ...base, clave: clave(), cupon: 'FIJO', total: 0 }); ok(ce.d.total === 0 && ce.d.descuento === 8900, 'nunca queda negativo'); ok((await pedir('pedido', { ...base, clave: clave(), cupon: 'FIJO', total: 0, pago: 'online' })).s === 400);
  const beb = { id: 'p7', n: 1, extras: [] }; ok((await pedir('pedido', { ...base, clave: clave(), items: [beb], total: 1800 })).d.cambio, 'falta el tamaño'); ok((await pedir('pedido', { ...base, clave: clave(), items: [{ ...beb, op: 'Gigante' }], total: 1800 })).s === 409);
  const bo = await pedir('pedido', { ...base, clave: clave(), items: [{ ...beb, op: '1 litro' }], total: 2700 }); ok(bo.d.items[0].precio === 2700 && bo.d.items[0].extras[0] === '1 litro');
  ok((await pedir('panel/producto', { ...P.productos[0], antes: 100 })).s === 400, 'oferta al revés'); const of = (await pedir('panel/producto', { ...P.productos[0], antes: 9900, etiquetas: ['picante', 'malo'] })).d.productos[0]; ok(of.antes === 9900 && of.etiquetas.join() === 'picante' && of.foto === 'ej-p0');
  const de0 = bo.d.estimada, de1 = (await pedir('panel/demora', { id: bo.d.id })).d.pedidos.find(o => o.id === bo.d.id).estimada; ok(de1 - de0 === 6e5, 'diez minutos más');
  ok((await pedir(`pedido/${bo.d.id}/opinion`, { estrellas: 5 })).s === 400, 'opina solo si lo recibió'); for (const e of ['preparando', 'listo', 'entregado']) await pedir('panel/estado', { id: bo.d.id, estado: e });
  ok((await pedir(`pedido/${bo.d.id}/opinion`, { estrellas: 9 })).s === 400); ok((await pedir(`pedido/${bo.d.id}/opinion`, { estrellas: 4, opinion: 'Rica <b>' })).d.estrellas === 4); ok((await pedir(`pedido/${bo.d.id}/opinion`, { estrellas: 1 })).d.estrellas === 4, 'una sola opinión');
  const me2 = (await pedir('menu')).d; ok(me2.top[0] === 'p0' && me2.nota === null, 'lo más pedido es real; la nota necesita 5 opiniones'); ok((await pedir('panel')).d.opiniones[0].opinion === 'Rica <b>');
  const web = await fetch(T.url + '/'), ht = await web.text(); ok(/og:image" content="http[^"]+\/ejemplo\/p0\.webp"/.test(ht) && /<title>Mi Tienda</.test(ht), 'vista previa al compartir'); ok(/script-src 'self'/.test(web.headers.get('content-security-policy')), 'cabeceras de seguridad');
  // tarjeta de puntos
  ok((await pedir('tarjeta', {})).s === 404, 'apagada no existe'); const png0 = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'));
  const logo = (await pedir('panel/foto', png0)).d.id, cp = { ...P.tienda, puntos: true, puntosMeta: 2, puntosPremio: 'Papas gratis', puntosValor: 3200, puntosMinimo: 5000, puntosMensaje: 'Estás cerca', lat: -33.4489, lng: -70.6693, logo };
  ok((await pedir('panel/config', { ...cp, puntosValor: 0 })).s === 400); P = (await pedir('panel/config', cp)).d; ok(P.tienda.lat === -33.4489 && P.conectado.google && P.conectado.apple);
  const tj = (await pedir('tarjeta', {})).d, lleva = async () => (await pedir('tarjeta/' + tj.id)).d.puntos, entregar = async id => { for (const e of ['preparando', 'listo', 'entregado']) await pedir('panel/estado', { id, estado: e }); };
  ok(tj.puntos === 0 && /^[A-Z0-9]{6}$/.test(tj.corto)); ok((await pedir('tarjeta/' + 'a'.repeat(20))).s === 404);
  const lg = (await pedir(`tarjeta/${tj.id}/google`, {})).d.link; ok(JSON.parse(Buffer.from(lg.split('/save/')[1].split('.')[1], 'base64url')).payload.loyaltyObjects[0].id === '338800.' + tj.id, 'link de Google'); ok(wallet.find(w => w.r === 'loyaltyClass').d.merchantLocations[0].latitude === -33.4489, 'Google conoce la ubicación');
  const p1 = (await pedir('pedido', { ...base, clave: clave(), tarjeta: tj.id })).d, p2 = (await pedir('pedido', { ...base, clave: clave() })).d; ok(await lleva() === 0, 'pedir no suma'); await entregar(p1.id); ok(await lleva() === 1, 'recibirlo sí');
  await new Promise(r => setTimeout(r, 200)); ok(wallet.at(-1).m === 'PATCH' && wallet.at(-1).d.loyaltyPoints.balance.string === '1 de 2', 'la Wallet se actualiza sola');
  await pedir('panel/estado', { id: p1.id, estado: 'listo' }); await pedir('panel/estado', { id: p1.id, estado: 'entregado' }); ok(await lleva() === 1, 'no suma dos veces'); await entregar(p2.id); ok((await pedir(`pedido/${p2.id}/tarjeta`, { tarjeta: tj.id })).d.sellado === 2 && await lleva() === 1, 'un punto por día');
  const pr = { ...base, tarjeta: tj.id, premio: true, total: 5700 }; ok((await pedir('pedido', { ...pr, clave: clave() })).d.premio === true, 'sin puntos no hay premio'); ok((await pedir('panel/puntos', { corto: 'zzz' })).s === 404); ok((await pedir('panel/puntos', { corto: tj.corto.toLowerCase(), accion: 'sumar' })).s === 409); ok((await pedir('panel/puntos', { corto: tj.corto, accion: 'premio' })).s === 409);
  await pedir('panel/config', { ...cp, puntosMeta: 2, puntosMinimo: 0 }); T.sql(`UPDATE tarjetas SET puntos=2, ultimo='2020-01-01' WHERE id='${tj.id}'`); ok(await lleva() === 2, 'otro día');
  ok((await pedir('pedido', { ...pr, clave: clave(), cupon: 'HOLA10' })).s === 400, 'premio o cupón'); ok((await pedir('pedido', { ...pr, clave: clave(), pago: 'online' })).s === 400);
  const kp = clave(), co = (await pedir('pedido', { ...pr, clave: kp })).d; ok(co.total === 5700 && co.premio === 'Papas gratis' && await lleva() === 0, 'canje'); ok((await pedir('pedido', { ...pr, clave: kp })).d.id === co.id && await lleva() === 0, 'doble toque no descuenta dos veces'); ok((await pedir('pedido', { ...pr, clave: clave() })).s === 409, 'no se usa dos veces');
  await pedir('panel/estado', { id: co.id, estado: 'rechazado' }); ok(await lleva() === 2, 'si lo rechazan, vuelve el premio'); ok((await pedir('panel/puntos', { corto: tj.corto, accion: 'premio' })).d.puntos === 0 && (await pedir('panel')).d.tarjetas.premios === 1);
  // pase de Apple: se abre el zip y OpenSSL revisa la firma
  const d = mkdtempSync(tmpdir() + '/pase-'), pk = await pedir(`tarjeta/${tj.id}/apple`); writeFileSync(d + '/p.zip', Buffer.from(pk.d)); execFileSync('unzip', ['-q', 'p.zip'], { cwd: d });
  const pj = JSON.parse(readFileSync(d + '/pass.json')); ok(pj.passTypeIdentifier === 'pass.cl.prueba' && pj.teamIdentifier === 'EQUIPO1234' && pj.locations[0].relevantText === 'Estás cerca' && pj.barcodes[0].message === tj.corto);
  execFileSync('openssl', ['smime', '-verify', '-inform', 'DER', '-in', 'signature', '-content', 'manifest.json', '-CAfile', T.ca, '-purpose', 'any', '-out', 'x'], { cwd: d, stdio: 'pipe' }); ok(true, 'firma'); for (const [f, h] of Object.entries(JSON.parse(readFileSync(d + '/manifest.json')))) ok(createHash('sha1').update(readFileSync(d + '/' + f)).digest('hex') === h, f);
  ok((await pedir(`apple/v1/passes/pass.cl.prueba/${tj.id}`)).s === 401); ok((await pedir(`apple/v1/passes/pass.cl.prueba/${tj.id}`, undefined, { authorization: 'ApplePass ' + tj.id })).s === 200, 'el iPhone puede pedir la tarjeta al día');
  // boletas
  ok((await pedir('panel/boleta', { id: 'x', boleta: true })).s === 404); const bol = (await pedir('panel/boleta', { id: p1.id, boleta: true, ref: 'N° 15' })).d.pedidos.find(z => z.id === p1.id); ok(bol.boleta === true && bol.boletaRef === 'N° 15', 'boleta anotada'); ok((await pedir('pedido/' + p1.id)).d.boletaRef === undefined, 'el registro es solo del local');
  // stock
  await pedir('panel/stock', { id: 'p0', on: false }); ok((await pedir('pedido', { ...base, clave: clave() })).d.agotados[0] === 'p0'); await pedir('panel/stock', { id: ['p0'], on: true });
  // estados y aviso en vivo
  const ws = new WebSocket(T.url.replace('http', 'ws') + '/api/ws?canal=' + a.d.id, { headers: { origin: T.url } }), avisos = []; ws.onmessage = e => avisos.push(e.data); await new Promise((r, j) => { ws.onopen = r; ws.onerror = () => j(new Error('ws')); });
  ok((await pedir('panel/estado', { id: a.d.id, estado: 'entregado' })).s === 409, 'no se salta pasos');
  for (const e of ['preparando', 'listo', 'entregado']) ok((await pedir('panel/estado', { id: a.d.id, estado: e })).s === 200);
  await new Promise(r => setTimeout(r, 150)); ok(avisos.filter(x => x === 'pedido').length === 3, 'aviso en vivo al cliente'); ws.close();
  // pago en línea
  const on = await pedir('pedido', { ...base, clave: clave(), pago: 'online' }); ok(on.d.estado === 'pago' && on.d.link && pagos.pref.items[0].unit_price === 8900);
  pagos[1] = { id: 1, status: 'approved', currency_id: 'CLP', transaction_amount: 100, external_reference: on.d.id }; await pedir('mp', { type: 'payment', data: { id: '1' } }, { origin: 'https://x' }); ok((await pedir('pedido/' + on.d.id)).d.estado === 'pago', 'pago menor no vale');
  pagos[2] = { ...pagos[1], id: 2, status: 'rejected', transaction_amount: 8900 }; await pedir('mp?type=payment&data.id=2', {}); ok((await pedir('pedido/' + on.d.id)).d.estado === 'pago', 'rechazado no vale');
  pagos[3] = { ...pagos[2], id: 3, status: 'approved' }; const ve = await pedir(`pedido/${on.d.id}/verificar`, {}); ok(ve.d.estado === 'nuevo' && ve.d.pagado, 'pago confirmado'); ok(!('mp' in ve.d));
  // productos y fotos
  const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]), f = await pedir('panel/foto', png); ok(f.d.id); ok((await pedir('foto/' + f.d.id)).d.byteLength === 7); ok((await pedir('panel/foto', new TextEncoder().encode('<svg onload=x>'))).s === 400);
  P = (await pedir('panel/producto', { nombre: 'Completo', precio: 2500, cat: 'Completos', foto: f.d.id, extras: [{ nombre: 'Palta', precio: 700 }] })).d; const c = P.productos.find(p => p.nombre === 'Completo'); ok(c.foto === f.d.id && c.extras[0].precio === 700);
  P = (await pedir('panel/borrar', { id: c.id })).d; ok(!P.productos.some(p => p.id === c.id)); ok((await pedir('foto/' + f.d.id)).s === 404);
  ok(P.dias[0].n === 13 && P.dias[0].total === 8900 + 19400 + 10900 + 8900 + 8900 + 8010 + 17800 + 8900 + 8900 + 0 + 2700 + 8900 + 8900, 'ventas del día');
  T.sinSesion(); let u; for (let i = 0; i < 9; i++) u = await pedir('entrar', { clave: 'x' + i }); ok(u.s === 429, 'freno a la clave'); ok((await pedir('panel')).s === 401);
  console.log(`OK: ${n} comprobaciones`);
} catch (e) { console.error(e, T.log().slice(-1500)); process.exitCode = 1; } finally { T.cerrar(); }
