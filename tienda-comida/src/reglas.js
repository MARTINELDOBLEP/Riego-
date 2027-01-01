// Reglas puras (sin base de datos): se usan en el servidor y en las pruebas.
import { Falla, entero, nuevosPrecios } from '../public/precios.js';
export { Falla, entero, nuevosPrecios };
export const texto = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max);

export function ahoraChile(t = Date.now()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(t).map(x => [x.type, x.value]));
  const fecha = `${p.year}-${p.month}-${p.day}`;
  return { fecha, min: +p.hour * 60 + +p.minute, dia: new Date(fecha + 'T12:00:00Z').getUTCDay() };
}
const aMin = h => { const [a, b] = h.split(':'); return +a * 60 + +b; };

/** Devuelve { abierta, motivo, hasta } — `hasta` en minutos desde las 00:00 de hoy (puede pasar de 1440). */
export function estadoLocal(c, t = Date.now()) {
  if (c.pausada) return { abierta: false, motivo: 'La tienda no está recibiendo pedidos en este momento.' };
  const n = ahoraChile(t);
  // un horario como 18:00 a 02:00 sigue abierto en la madrugada del día siguiente
  const ayer = c.horario[(n.dia + 6) % 7];
  if (ayer.on && aMin(ayer.a) <= aMin(ayer.de) && n.min < aMin(ayer.a)) return { abierta: true, motivo: '', hasta: aMin(ayer.a) };
  const hoy = c.horario[n.dia];
  if (hoy.on) {
    const de = aMin(hoy.de), a = aMin(hoy.a) + (aMin(hoy.a) <= aMin(hoy.de) ? 1440 : 0);
    if (n.min >= de && n.min < a) return { abierta: true, motivo: '', hasta: a };
    if (n.min < de) return { abierta: false, motivo: `Abrimos hoy a las ${hoy.de}.` };
  }
  for (let i = 1; i <= 7; i++) {
    const h = c.horario[(n.dia + i) % 7];
    if (h.on) return { abierta: false, motivo: `Abrimos ${i === 1 ? 'mañana' : 'el ' + ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'][(n.dia + i) % 7]} a las ${h.de}.` };
  }
  return { abierta: false, motivo: 'La tienda está cerrada.' };
}

export function celular(v) {
  const d = String(v ?? '').replace(/\D/g, '').replace(/^56(?=9\d{8}$)/, '');
  return /^9\d{8}$/.test(d) ? '56' + d : '';
}

export const codigoCupon = v => texto(v, 20).toUpperCase().replace(/[^A-Z0-9]/g, '');
export const rebaja = (k, subtotal) => Math.min(subtotal, k.tipo === 'pct' ? Math.round(subtotal * k.valor / 100) : k.valor);
export function buscarCupon(codigo, c, subtotal, t = Date.now()) {
  const q = codigoCupon(codigo), k = q && c.cupones.find(z => z.codigo === q && z.on), no = (m, x) => { throw new Falla(m, 400, { cupon: true, ...x }); };
  if (!k) no('Ese cupón no existe.');
  if (k.hasta && ahoraChile(t).fecha > k.hasta) no('Ese cupón ya venció.');
  if (subtotal < k.minimo) no(`Ese cupón es para compras desde $${k.minimo.toLocaleString('es-CL')}.`);
  return k;
}

/** Un combo se puede vender solo si están disponibles todos sus productos. */
export const disponible = (p, productos) => p.on && (p.combo || []).every(x => productos.find(z => z.id === x.id)?.on);
const incluye = (p, productos) => p.combo.map(x => `${x.n} × ${productos.find(z => z.id === x.id).nombre}`);

/** Arma el pedido con los precios del servidor. Nunca confía en los precios que manda el cliente. */
export function armarPedido(b, c, productos, conPagoOnline, t = Date.now()) {
  const loc = estadoLocal(c, t);
  if (!loc.abierta) throw new Falla(loc.motivo, 409, { cerrada: true });
  const tipo = b.tipo;
  if (!['retiro', 'delivery', 'mesa'].includes(tipo) || !c[tipo]) throw new Falla('Elige cómo quieres recibir tu pedido.');
  if (!Array.isArray(b.items) || !b.items.length) throw new Falla('Tu pedido está vacío.');
  if (b.items.length > 40) throw new Falla('El pedido tiene demasiados productos. Llámanos para hacerlo.');

  const agotados = [], items = [];
  for (const x of b.items) {
    const p = productos.find(z => z.id === x?.id);
    if (!p || !disponible(p, productos)) { agotados.push(String(x?.id)); continue; }
    const extras = [...new Set(Array.isArray(x.extras) ? x.extras : [])].map(n => {
      const e = p.extras.find(z => z.nombre === n);
      if (!e) throw new Falla(`Cambió una opción de ${p.nombre}. Vuelve a agregarlo.`, 409, { cambio: true });
      return { nombre: e.nombre, precio: e.precio };
    });
    const L = p.opciones?.lista || [];
    if (L.length || x.op) {
      const e = L.find(z => z.nombre === x.op);
      if (!e) throw new Falla(`Elige una opción de ${p.nombre}. Vuelve a agregarlo.`, 409, { cambio: true });
      extras.unshift({ nombre: e.nombre, precio: e.precio });
    }
    const n = Number(x.n);
    if (!Number.isInteger(n) || n < 1 || n > 30) throw new Falla('Revisa las cantidades.');
    items.push({ id: p.id, nombre: p.nombre, n, precio: p.precio + extras.reduce((a, e) => a + e.precio, 0), extras: extras.map(e => e.nombre), nota: texto(x.nota, 140), ...(p.combo?.length ? { incluye: incluye(p, productos) } : {}) });
  }
  if (agotados.length) throw new Falla('Se acabó un producto de tu pedido.', 409, { agotados });

  const subtotal = items.reduce((a, x) => a + x.precio * x.n, 0);
  const o = { tipo, items, subtotal, envio: 0, nombre: texto(b.nombre, 60), telefono: celular(b.telefono), nota: texto(b.nota, 200), hora: '' };
  if (tipo === 'mesa') {
    o.mesa = Number(b.mesa);
    if (!Number.isInteger(o.mesa) || o.mesa < 1 || o.mesa > c.mesas) throw new Falla('Elige tu mesa.');
  } else {
    if (o.nombre.length < 2) throw new Falla('Escribe tu nombre.');
    if (!o.telefono) throw new Falla('Escribe un celular chileno de 9 dígitos, por ejemplo 9 1234 5678.');
    if (b.hora) { if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(b.hora)) throw new Falla('Revisa la hora.'); o.hora = b.hora; }
  }
  if (tipo === 'delivery') {
    const z = c.zonas.find(q => q.id === b.zona);
    if (!z) throw new Falla('Elige tu zona de reparto.');
    o.zona = z.nombre; o.envio = c.gratisDesde && subtotal >= c.gratisDesde ? 0 : z.costo; o.direccion = texto(b.direccion, 160); o.referencia = texto(b.referencia, 120);
    if (o.direccion.length < 5) throw new Falla('Escribe tu dirección completa.');
    if (subtotal < c.minimo) throw new Falla(`El mínimo para delivery es $${c.minimo.toLocaleString('es-CL')}.`);
  }
  o.pago = b.pago;
  if (!(b.pago === 'online' ? conPagoOnline : ['efectivo', 'tarjeta', 'transferencia'].includes(b.pago) && c[b.pago])) throw new Falla('Elige cómo vas a pagar.');
  if (b.premio) { if (!c.puntos) throw new Falla('Los premios no están activos.'); if (b.cupon) throw new Falla('Usa tu premio o un cupón, no los dos.'); if (b.pago === 'online') throw new Falla('Para usar tu premio, elige pagar al recibir.'); o.premio = c.puntosPremio; o.descuento = Math.min(subtotal, c.puntosValor); }
  if (b.cupon) { const k = buscarCupon(b.cupon, c, subtotal, t); o.cupon = k.codigo; o.descuento = rebaja(k, subtotal); if (k.unico && !o.telefono) throw new Falla('Ese cupón es solo para retiro o delivery.', 400, { cupon: true }); }
  if (c.propina && tipo !== 'retiro' && [5, 10, 15].includes(b.propina)) o.propina = Math.round((subtotal - (o.descuento || 0)) * b.propina / 100);
  o.total = subtotal - (o.descuento || 0) + o.envio + (o.propina || 0);
  if (b.pago === 'online' && o.total < 1) throw new Falla('Este pedido queda gratis: elige pagar al recibir.');
  if (b.pago === 'efectivo' && b.vuelto) { o.vuelto = entero(b.vuelto, 0, 9999999); if (o.vuelto < o.total) throw new Falla('El monto para el vuelto es menor que el total.'); }
  if (Number(b.total) !== o.total) throw new Falla('Cambió un precio mientras pedías. Revisa el total y confirma de nuevo.', 409, { cambio: true });
  return o;
}

export const ETIQUETAS = ['nuevo', 'picante', 'vegetariano', 'vegano', 'singluten'];
export const TEMAS = ['brasa', 'noche', 'huerta', 'mar', 'dulce', 'cafe'];
export function limpiarProducto(b, id, foto) {
  const p = {
    id, nombre: texto(b.nombre, 40), precio: entero(b.precio, 0, 9999999), cat: texto(b.cat, 30) || 'Otros', desc: texto(b.desc, 110),
    dibujo: /^[a-z]{1,20}$/.test(b.dibujo) ? b.dibujo : 'clasica', color: /^#[0-9a-f]{6}$/i.test(b.color) ? b.color : '',
    foto, antes: entero(b.antes, 0, 9999999), etiquetas: ETIQUETAS.filter(e => Array.isArray(b.etiquetas) && b.etiquetas.includes(e)), on: b.on !== false, destacado: !!b.destacado, orden: entero(b.orden, 0, 9999),
    extras: (Array.isArray(b.extras) ? b.extras : []).slice(0, 20).map(e => ({ nombre: texto(e?.nombre, 40), precio: entero(e?.precio, 0, 999999) })).filter((e, i, a) => e.nombre && a.findIndex(z => z.nombre === e.nombre) === i),
  };
  const L = (Array.isArray(b.opciones?.lista) ? b.opciones.lista : []).slice(0, 12).map(e => ({ nombre: texto(e?.nombre, 40), precio: entero(e?.precio, 0, 999999) })).filter((e, i, a) => e.nombre && a.findIndex(z => z.nombre === e.nombre) === i);
  p.opciones = { titulo: L.length ? texto(b.opciones.titulo, 30) || 'Elige una opción' : '', lista: L };
  p.combo = (Array.isArray(b.combo) ? b.combo : []).slice(0, 8).map(x => ({ id: texto(x?.id, 20), n: entero(x?.n, 1, 20) })).filter((x, i, a) => x.id && x.id !== id && a.findIndex(z => z.id === x.id) === i);
  if (p.antes && p.antes <= p.precio) throw new Falla('El precio de antes debe ser mayor que el precio actual.');
  if (!p.nombre) throw new Falla('Escribe el nombre del producto.');
  if (!p.precio) throw new Falla('Escribe el precio.');
  return p;
}

const porCategoria = ps => [...new Set(ps.map(p => p.cat))].map(c => [c, ps.filter(p => p.cat === c)]);
/** Sube o baja un producto dentro de su categoría, o una categoría completa. Devuelve la lista renumerada. */
export function reordenar(productos, { id, cat, dir }) {
  const G = porCategoria(productos), d = dir < 0 ? -1 : 1;
  const L = id ? G.find(g => g[1].some(p => p.id === id))?.[1] : G, i = L ? L.findIndex(x => id ? x.id === id : x[0] === cat) : -1;
  if (i < 0) throw new Falla('Eso ya no está en la carta.', 404);
  if (L[i + d]) [L[i], L[i + d]] = [L[i + d], L[i]];
  return G.flatMap(g => g[1]).map((p, k) => ({ ...p, orden: k + 1 }));
}
export function limpiarConfig(b, v) {
  const h = s => /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
  const c = {
    nombre: texto(b.nombre, 40) || v.nombre, frase: texto(b.frase, 70), tema: TEMAS.includes(b.tema) ? b.tema : v.tema, color: /^#[0-9a-f]{6}$/i.test(b.color) ? b.color : '', instagram: texto(b.instagram, 120).replace(/^.*instagram\.com\//i, '').replace(/^@/, '').replace(/[^A-Za-z0-9._].*$/, '').slice(0, 30),
    whatsapp: b.whatsapp ? celular(b.whatsapp) : '', direccion: texto(b.direccion, 120), aviso: texto(b.aviso, 140), pausada: !!b.pausada,
    retiro: !!b.retiro, delivery: !!b.delivery, mesa: !!b.mesa, mesas: entero(b.mesas, 1, 200), minutos: entero(b.minutos, 5, 240), minutosDelivery: entero(b.minutosDelivery, 5, 240), minimo: entero(b.minimo, 0, 999999), gratisDesde: entero(b.gratisDesde, 0, 9999999), propina: !!b.propina,
    cupones: (Array.isArray(b.cupones) ? b.cupones : []).slice(0, 40).map(k => ({ codigo: codigoCupon(k?.codigo), tipo: k?.tipo === 'monto' ? 'monto' : 'pct', valor: entero(k?.valor, 0, k?.tipo === 'monto' ? 999999 : 100), minimo: entero(k?.minimo, 0, 9999999), hasta: /^\d{4}-\d\d-\d\d$/.test(k?.hasta) ? k.hasta : '', unico: !!k?.unico, on: k?.on !== false })).filter(k => k.codigo),
    zonas: (Array.isArray(b.zonas) ? b.zonas : []).slice(0, 40).map((z, i) => ({ id: /^[a-z0-9]{1,12}$/.test(z?.id) ? z.id : 'z' + Date.now().toString(36) + i, nombre: texto(z?.nombre, 50), costo: entero(z?.costo, 0, 99999) })).filter(z => z.nombre),
    efectivo: !!b.efectivo, tarjeta: !!b.tarjeta, transferencia: !!b.transferencia, datosTransferencia: String(b.datosTransferencia ?? '').slice(0, 400),
    portadas: (Array.isArray(b.portadas) ? b.portadas : v.portadas || []).slice(0, 5).map(x => ({ foto: /^[a-z0-9]{16}$/.test(x?.foto) ? x.foto : '', titulo: texto(x?.titulo, 40), texto: texto(x?.texto, 90), hasta: /^\d{4}-\d\d-\d\d$/.test(x?.hasta) ? x.hasta : '' })).filter(x => x.foto || x.titulo),
    horario: v.horario.map((x, i) => { const n = b.horario?.[i]; return n && h(n.de) && h(n.a) ? { on: !!n.on, de: n.de, a: n.a } : x; }),
  };
  if (b.whatsapp && !c.whatsapp) throw new Falla('El WhatsApp debe ser un celular chileno de 9 dígitos.');
  const num = (x, m) => Number.isFinite(+x) && Math.abs(+x) <= m ? Math.round(+x * 1e6) / 1e6 : 0;
  Object.assign(c, { puntos: !!b.puntos, puntosMeta: entero(b.puntosMeta, 2, 50), puntosPremio: texto(b.puntosPremio, 40), puntosValor: entero(b.puntosValor, 0, 999999), puntosMinimo: entero(b.puntosMinimo, 0, 999999), puntosMensaje: texto(b.puntosMensaje, 100), lat: num(b.lat, 90), lng: num(b.lng, 180), logo: /^[a-z0-9]{16}$/.test(b.logo) ? b.logo : v.logo, logoDe: b.logoDe === 'foto' ? 'foto' : '' });
  if (c.puntos && !c.puntosPremio) throw new Falla('Escribe cuál es el premio de la tarjeta de puntos.');
  if (c.puntos && !c.puntosValor) throw new Falla('Escribe cuánto vale el premio en pesos.');
  for (const k of c.cupones) {
    if (k.codigo.length < 3) throw new Falla('El código de un cupón necesita al menos 3 letras o números.');
    if (!k.valor) throw new Falla(`Escribe cuánto descuenta el cupón ${k.codigo}.`);
    if (c.cupones.filter(z => z.codigo === k.codigo).length > 1) throw new Falla(`El cupón ${k.codigo} está repetido.`);
  }
  if (c.delivery && !c.zonas.length) throw new Falla('Agrega al menos una zona de reparto o apaga el delivery.');
  if (c.transferencia && !c.datosTransferencia.trim()) throw new Falla('Escribe los datos para transferir o apaga la transferencia.');
  return c;
}
