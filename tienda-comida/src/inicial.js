// Lo que trae la tienda la primera vez. Después todo se cambia desde el panel.
const dia = { on: true, de: '12:00', a: '23:00' };
export const CONFIG = {
  nombre: 'Mi Tienda', frase: 'Hecho al momento', tema: 'brasa', color: '', // sin color propio: usa el del tema
  whatsapp: '', instagram: '', direccion: '', aviso: '',
  pausada: true, // parte cerrada: se abre desde el panel cuando esté todo listo
  retiro: true, delivery: true, mesa: true,
  mesas: 10, minutos: 25, minutosDelivery: 45, minimo: 0, gratisDesde: 0,
  zonas: [{ id: 'z1', nombre: 'Cerca del local', costo: 2000 }],
  efectivo: true, tarjeta: true, transferencia: false, datosTransferencia: '', propina: true,
  cupones: [],
  portadas: [],
  puntos: false, puntosMeta: 10, puntosPremio: 'Papas fritas gratis', puntosValor: 3200, puntosMinimo: 5000, puntosMensaje: '', lat: 0, lng: 0, logo: '', logoDe: '',
  horario: Array.from({ length: 7 }, () => ({ ...dia })), // 0 = domingo
};
const X = [{ nombre: 'Extra queso', precio: 800 }, { nombre: 'Extra carne', precio: 2200 }];
export const PRODUCTOS = [
  ['Doble Brasa', 8900, 'Hamburguesas', 'doble', 'Dos carnes, doble cheddar y salsa de la casa', X],
  ['Clásica', 6500, 'Hamburguesas', 'clasica', 'Lechuga, tomate y cheddar', X],
  ['Bacon Smoke', 7900, 'Hamburguesas', 'panceta', 'Tocino crocante, cebolla y cheddar', X],
  ['Pollo crispy', 6900, 'Hamburguesas', 'pollo', 'Pollo frito, lechuga y tomate', X],
  ['Veggie', 6700, 'Hamburguesas', 'veggie', 'Medallón de lentejas, tomate y cebolla', []],
  ['Papas fritas', 3200, 'Para acompañar', 'papas', 'Porción grande', []],
  ['Aros de cebolla', 3500, 'Para acompañar', 'aros', 'Ocho unidades', []],
  ['Bebida', 1800, 'Bebidas', 'gaseosa', 'Bien helada, con hielo', []],
  ['Batido de frutilla', 3900, 'Bebidas', 'batido', 'Con crema', []],
].map(([nombre, precio, cat, dibujo, desc, extras], n) => ({ id: 'p' + n, nombre, precio, cat, dibujo, desc, extras, etiquetas: { Veggie: ['vegetariano'] }[nombre] || [], antes: 0, opciones: nombre === 'Bebida' ? { titulo: 'Tamaño', lista: [{ nombre: '500 ml', precio: 0 }, { nombre: '1 litro', precio: 900 }] } : { titulo: '', lista: [] }, on: true, destacado: n === 0, orden: n, foto: 'ej-p' + n, color: '' }));
