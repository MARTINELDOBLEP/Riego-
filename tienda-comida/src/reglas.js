// Reglas puras (sin base de datos): se usan en el servidor y en las pruebas.
export class Falla extends Error {
  constructor(msg, codigo = 400, extra = {}) { super(msg); this.codigo = codigo; this.extra = extra; }
}
export const texto = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max);
export const entero = (v, min, max) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min; };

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
    if (!p || !p.on) { agotados.push(String(x?.id)); continue; }
    const extras = [...new Set(Array.isArray(x.extras) ? x.extras : [])].map(n => {
      const e = p.extras.find(z => z.nombre === n);
      if (!e) throw new Falla(`Cambió una opción de ${p.nombre}. Vuelve a agregarlo.`, 409, { cambio: true });
      return { nombre: e.nombre, precio: e.precio };
    });
    const n = Number(x.n);
    if (!Number.isInteger(n) || n < 1 || n > 30) throw new Falla('Revisa las cantidades.');
    items.push({ id: p.id, nombre: p.nombre, n, precio: p.precio + extras.reduce((a, e) => a + e.precio, 0), extras: extras.map(e => e.nombre), nota: texto(x.nota, 140) });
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
    o.zona = z.nombre; o.envio = z.costo; o.direccion = texto(b.direccion, 160); o.referencia = texto(b.referencia, 120);
    if (o.direccion.length < 5) throw new Falla('Escribe tu dirección completa.');
    if (subtotal < c.minimo) throw new Falla(`El mínimo para delivery es $${c.minimo.toLocaleString('es-CL')}.`);
  }
  o.pago = b.pago;
  if (!(b.pago === 'online' ? conPagoOnline : ['efectivo', 'tarjeta', 'transferencia'].includes(b.pago) && c[b.pago])) throw new Falla('Elige cómo vas a pagar.');
  o.total = subtotal + o.envio;
  if (b.pago === 'efectivo' && b.vuelto) { o.vuelto = entero(b.vuelto, 0, 9999999); if (o.vuelto < o.total) throw new Falla('El monto para el vuelto es menor que el total.'); }
  if (Number(b.total) !== o.total) throw new Falla('Cambió un precio mientras pedías. Revisa el total y confirma de nuevo.', 409, { cambio: true });
  return o;
}

export function limpiarProducto(b, id, foto) {
  const p = {
    id, nombre: texto(b.nombre, 40), precio: entero(b.precio, 0, 9999999), cat: texto(b.cat, 30) || 'Otros', desc: texto(b.desc, 110),
    dibujo: /^[a-z]{1,20}$/.test(b.dibujo) ? b.dibujo : 'clasica', color: /^#[0-9a-f]{6}$/i.test(b.color) ? b.color : '',
    foto, on: b.on !== false, destacado: !!b.destacado, orden: entero(b.orden, 0, 9999),
    extras: (Array.isArray(b.extras) ? b.extras : []).slice(0, 20).map(e => ({ nombre: texto(e?.nombre, 40), precio: entero(e?.precio, 0, 999999) })).filter((e, i, a) => e.nombre && a.findIndex(z => z.nombre === e.nombre) === i),
  };
  if (!p.nombre) throw new Falla('Escribe el nombre del producto.');
  if (!p.precio) throw new Falla('Escribe el precio.');
  return p;
}

export function limpiarConfig(b, v) {
  const h = s => /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
  const c = {
    nombre: texto(b.nombre, 40) || v.nombre, frase: texto(b.frase, 70), color: /^#[0-9a-f]{6}$/i.test(b.color) ? b.color : v.color,
    whatsapp: b.whatsapp ? celular(b.whatsapp) : '', direccion: texto(b.direccion, 120), aviso: texto(b.aviso, 140), pausada: !!b.pausada,
    retiro: !!b.retiro, delivery: !!b.delivery, mesa: !!b.mesa, mesas: entero(b.mesas, 1, 200), minutos: entero(b.minutos, 5, 240), minutosDelivery: entero(b.minutosDelivery, 5, 240), minimo: entero(b.minimo, 0, 999999),
    zonas: (Array.isArray(b.zonas) ? b.zonas : []).slice(0, 40).map((z, i) => ({ id: /^[a-z0-9]{1,12}$/.test(z?.id) ? z.id : 'z' + Date.now().toString(36) + i, nombre: texto(z?.nombre, 50), costo: entero(z?.costo, 0, 99999) })).filter(z => z.nombre),
    efectivo: !!b.efectivo, tarjeta: !!b.tarjeta, transferencia: !!b.transferencia, datosTransferencia: String(b.datosTransferencia ?? '').slice(0, 400),
    horario: v.horario.map((x, i) => { const n = b.horario?.[i]; return n && h(n.de) && h(n.a) ? { on: !!n.on, de: n.de, a: n.a } : x; }),
  };
  if (b.whatsapp && !c.whatsapp) throw new Falla('El WhatsApp debe ser un celular chileno de 9 dígitos.');
  if (c.delivery && !c.zonas.length) throw new Falla('Agrega al menos una zona de reparto o apaga el delivery.');
  if (c.transferencia && !c.datosTransferencia.trim()) throw new Falla('Escribe los datos para transferir o apaga la transferencia.');
  return c;
}
