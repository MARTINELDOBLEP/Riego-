import assert from 'node:assert/strict';
import { estadoLocal } from '../src/reglas.js';
import { CONFIG } from '../src/inicial.js';
import { levantar, pagos } from './base.mjs';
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
  ok(/mínimo/.test((await pedir('pedido', { ...base, clave: clave(), tipo: 'delivery', zona: 'z1', direccion: 'Av. Siempre Viva 742', items: [{ id: 'p7', n: 1 }], total: 3800 })).d.error));
  const me = await pedir('pedido', { ...base, clave: clave(), tipo: 'mesa', mesa: 4, nombre: '', telefono: '' }); ok(me.d.mesa === 4); ok((await pedir(`pedido/${me.d.id}/cuenta`, {})).d.cuenta > 0);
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
  ok(P.dias[0].n === 5 && P.dias[0].total === 8900 + 19400 + 10900 + 8900 + 8900, 'ventas del día');
  T.sinSesion(); let u; for (let i = 0; i < 9; i++) u = await pedir('entrar', { clave: 'x' + i }); ok(u.s === 429, 'freno a la clave'); ok((await pedir('panel')).s === 401);
  console.log(`OK: ${n} comprobaciones`);
} catch (e) { console.error(e, T.log().slice(-1500)); process.exitCode = 1; } finally { T.cerrar(); }
