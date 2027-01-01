// Portada, combos, orden, precios, reporte y clave de cocina.
import assert from 'node:assert/strict';
import { levantar } from './base.mjs';
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const T = await levantar(8795);
try {
  const { pedir } = T, clave = () => crypto.randomUUID();
  ok((await pedir('panel/reporte?desde=2027-01-01&hasta=2027-01-31')).s === 401);
  ok((await pedir('entrar', { clave: 'clave-de-prueba' })).s === 200);
  let P = (await pedir('panel')).d; ok(P.rol === 'd' && P.cocina === false);
  const cfg = { ...P.tienda, pausada: false, horario: P.tienda.horario.map(() => ({ on: true, de: '00:00', a: '00:00' })) };
  // portada
  const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]), f = (await pedir('panel/foto', png)).d.id;
  P = (await pedir('panel/config', { ...cfg, portadas: [{ foto: f, titulo: 'Hoy 2x1', texto: 'En todo' }, { titulo: 'Vieja', hasta: '2020-01-01' }, {}] })).d;
  ok(P.tienda.portadas.length === 2, 'las vacías no se guardan');
  let M = (await pedir('menu')).d; ok(M.tienda.portadas.length === 1 && M.tienda.portadas[0].titulo === 'Hoy 2x1', 'las vencidas no se muestran');
  P = (await pedir('panel/config', { ...P.tienda, portadas: [] })).d; ok((await pedir('foto/' + f)).s === 404, 'la foto quitada se borra');
  // combos
  const [a, b] = P.productos;
  P = (await pedir('panel/producto', { nombre: 'Combo', precio: 5000, cat: 'Combos', combo: [{ id: a.id, n: 2 }, { id: b.id, n: 1 }] })).d;
  const c = P.productos.find(p => p.nombre === 'Combo'); ok(c.combo.length === 2 && c.desc.includes('2 × ' + a.nombre), 'describe lo que trae');
  ok((await pedir('panel/producto', { nombre: 'Otro', precio: 100, combo: [{ id: c.id, n: 1 }] })).s === 400, 'sin combos dentro de combos');
  ok((await pedir('panel/producto', { nombre: 'Malo', precio: 100, combo: [{ id: 'nada', n: 1 }] })).s === 400);
  ok((await pedir('panel/borrar', { id: a.id })).s === 400, 'no se borra lo que está en un combo');
  const base = { tipo: 'retiro', nombre: 'Ana', telefono: '912345678', pago: 'efectivo', items: [{ id: c.id, n: 1, extras: [] }], total: 5000 };
  const o = await pedir('pedido', { ...base, clave: clave() }); ok(o.s === 200 && o.d.items[0].incluye[0] === '2 × ' + a.nombre, 'la cocina ve lo que trae');
  await pedir('panel/stock', { id: a.id, on: false });
  ok((await pedir('menu')).d.productos.find(p => p.id === c.id).on === false, 'combo sin stock si falta algo');
  ok((await pedir('pedido', { ...base, clave: clave() })).d.agotados[0] === c.id);
  await pedir('panel/stock', { id: a.id, on: true });
  // orden
  const cats = L => [...new Set(L.map(p => p.cat))];
  P = (await pedir('panel/orden', { id: b.id, dir: -1 })).d; ok(P.productos[0].id === b.id, 'sube un producto');
  const antes = cats(P.productos); P = (await pedir('panel/orden', { cat: antes[1], dir: -1 })).d; ok(cats(P.productos)[0] === antes[1], 'sube una categoría'); ok(P.productos.length === antes.length && false || new Set(P.productos.map(p => p.orden)).size === P.productos.length, 'sin órdenes repetidos');
  // precios
  const cat = a.cat, previo = new Map(P.productos.map(p => [p.id, p.precio]));
  P = (await pedir('panel/precios', { cat, tipo: 'pct', valor: 10, redondeo: 100 })).d;
  ok(P.productos.every(p => p.precio === (p.cat === cat ? Math.round(previo.get(p.id) * 1.1 / 100) * 100 : previo.get(p.id))), 'solo esa categoría, redondeado');
  ok((await pedir('panel/precios', { tipo: 'monto', valor: -999999, redondeo: 1 })).s === 400, 'no deja precios en cero');
  ok((await pedir('panel/precios', { tipo: 'pct', valor: 0 })).s === 400);
  // reporte
  const r = (await pedir(`panel/reporte?desde=${P.hoy}&hasta=${P.hoy}`)).d; ok(r.pedidos.length === 1 && r.pedidos[0].total === 5000 && !('telefono' in r.pedidos[0]));
  ok((await pedir('panel/reporte?desde=2027-02-01&hasta=2027-01-01')).s === 400);
  // cocina
  ok((await pedir('panel/clave', { clave: '123' })).s === 400); ok((await pedir('panel/clave', { clave: 'clave-de-prueba' })).s === 400);
  P = (await pedir('panel/clave', { clave: 'cocina-1' })).d; ok(P.cocina === true && !JSON.stringify(P).includes('cocina-1'));
  ok(!JSON.stringify((await pedir('menu')).d).includes('cocina'), 'la clave no sale al público');
  T.sinSesion(); ok((await pedir('entrar', { clave: 'cocina-1' })).s === 200);
  let K = (await pedir('panel')).d; ok(K.rol === 'c' && !K.dias && !K.opiniones && !K.usos);
  ok(!/"(total|precio|subtotal|pago|pagado|descuento|propina|envio|antes)":/.test(JSON.stringify(K)), 'sin plata');
  ok(!('cupones' in K.tienda) && !('datosTransferencia' in K.tienda));
  for (const [q, x] of [['producto', { nombre: 'X', precio: 1 }], ['precios', { tipo: 'pct', valor: 50 }], ['orden', { id: a.id, dir: 1 }], ['config', cfg], ['borrar', { id: b.id }], ['pagado', { id: o.d.id, pagado: true }], ['clave', { clave: '' }], ['puntos', {}], ['boleta', { id: o.d.id }], ['foto', {}]]) ok((await pedir('panel/' + q, x)).s === 403, q);
  ok((await pedir(`panel/reporte?desde=${K.hoy}&hasta=${K.hoy}`)).s === 403);
  ok((await pedir('panel/estado', { id: o.d.id, estado: 'rechazado' })).s === 403, 'no rechaza');
  const e = await pedir('panel/estado', { id: o.d.id, estado: 'preparando' }); ok(e.s === 200 && e.d.rol === 'c' && !/"total":/.test(JSON.stringify(e.d)));
  ok((await pedir('panel/stock', { id: a.id, on: false })).d.rol === 'c');
  // al cambiar la clave, la cocina queda fuera
  const vieja = async () => (await pedir('panel')).s;
  T.sinSesion(); await pedir('entrar', { clave: 'clave-de-prueba' }); await pedir('panel/clave', { clave: '' }); T.sinSesion();
  ok((await pedir('entrar', { clave: 'cocina-1' })).s === 401); ok(await vieja() === 401);
  console.log(`OK: ${n} comprobaciones`);
} catch (e) { console.error(e, T.log().slice(-1500)); process.exitCode = 1; } finally { T.cerrar(); }
