// Cuenta de precios compartida: la usa el servidor para cambiarlos y el panel para mostrar cómo quedan.
export class Falla extends Error {
  constructor(msg, codigo = 400, extra = {}) { super(msg); this.codigo = codigo; this.extra = extra; }
}
export const entero = (v, min, max) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min; };

/** Sube o baja precios de toda la carta o de una categoría. No toca los agregados. */
export function nuevosPrecios(productos, { cat, tipo, valor, redondeo }) {
  const v = entero(valor, tipo === 'pct' ? -90 : -999999, tipo === 'pct' ? 200 : 999999), r = [1, 10, 50, 100, 500].includes(+redondeo) ? +redondeo : 1;
  if (!v) throw new Falla('Escribe cuánto quieres subir o bajar.');
  const L = productos.filter(p => !cat || p.cat === cat).map(p => {
    const precio = Math.min(9999999, Math.round((tipo === 'pct' ? p.precio * (100 + v) / 100 : p.precio + v) / r) * r);
    if (precio < 1) throw new Falla(`Con esa rebaja, ${p.nombre} quedaría sin precio.`);
    return { ...p, precio, antes: p.antes > precio ? p.antes : 0 };
  });
  if (!L.length) throw new Falla('No hay productos en esa categoría.', 404);
  return L;
}
