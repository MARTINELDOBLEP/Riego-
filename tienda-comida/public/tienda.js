import { $, esc, money, api, enVivo, hora, ESTADOS, PAGOS, CAPAS, mini, gigante, flotantes, colores, tinta } from './comun.js';

const leer = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const anotar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const Q = new URLSearchParams(location.search);
let M = null, carro = leer('carro', []), datos = leer('datos', {}), mios = leer('mios', []), P = {}, actual = null, abierto = false, dir = 1;
let vista = null, el = null, clave = leer('clave', ''), enviando = false, dividir = 2, viendo = '', corta, tt;
const mesaQR = +Q.get('mesa') || 0;

const prod = id => M.productos.find(p => p.id === id);
const extrasDe = l => (prod(l.id)?.extras || []).filter(e => l.extras.includes(e.nombre));
const precio = l => (prod(l.id)?.precio || 0) + extrasDe(l).reduce((a, e) => a + e.precio, 0);
const sirve = l => { const p = prod(l.id); return p && p.on && l.extras.every(n => p.extras.some(e => e.nombre === n)); };
const subtotal = () => carro.filter(sirve).reduce((a, l) => a + precio(l) * l.n, 0);
const cantidad = () => carro.reduce((a, l) => a + l.n, 0);
const parecido = p => { const A = M.productos.filter(z => z.on && z.id !== p.id), C = A.filter(z => z.cat === p.cat); return (C.length ? C : A).sort((a, b) => Math.abs(a.precio - p.precio) - Math.abs(b.precio - p.precio))[0]; };
const avisar = t => { $('toast').hidden = false; $('toast').textContent = t; clearTimeout(tt); tt = setTimeout(() => $('toast').hidden = true, 3500); };
// la clave identifica este pedido: si se corta internet y se reintenta, no se duplica
const cambioCarro = () => { anotar('carro', carro); clave = ''; anotar('clave', ''); barra(); };
const nuevaClave = () => crypto.randomUUID?.() || [...crypto.getRandomValues(new Uint8Array(16))].map(v => v.toString(16).padStart(2, '0')).join('');

/* ---- carta ---- */
function pintar() {
  const t = M.tienda, S = document.documentElement.style;
  document.title = t.nombre; $('nom').textContent = t.nombre;
  S.setProperty('--c', t.color); S.setProperty('--on', tinta(t.color));
  const av = !M.local.abierta ? M.local.motivo : t.aviso; $('aviso').hidden = !av; $('aviso').textContent = av;
  $('mis').hidden = !mios.length;
  const cats = [...new Set(M.productos.map(p => p.cat))];
  $('cats').innerHTML = cats.map((c, i) => `<a href="#c${i}">${esc(c)}</a>`).join('');
  $('lista').innerHTML = cats.map((c, i) => `<section id="c${i}"><h2>${esc(c)}</h2><div class="gr">${M.productos.filter(p => p.cat === c).map(p => `<button class="pr${p.on ? '' : ' no'}" data-ver="${esc(p.id)}"${p.on ? '' : ' aria-disabled="true"'}><span class="im" style="--x:${colores(p)[0]}">${mini(p)}</span><span><strong>${esc(p.nombre)}</strong><small>${esc(p.desc)}</small><b>${money(p.precio)}</b></span>${p.on ? '<span class="mas" aria-hidden="true">+</span>' : '<span class="st">SIN STOCK</span>'}</button>`).join('')}</div></section>`).join('') || '<p class="carga">Todavía no hay productos en la carta.</p>';
  $('pie').innerHTML = `<p><strong>${esc(t.nombre)}</strong>${t.frase ? '. ' + esc(t.frase) : ''}</p>${t.direccion ? `<p>${esc(t.direccion)}</p>` : ''}${horario(t.horario)}${t.whatsapp ? `<p><a href="https://wa.me/${t.whatsapp}" target="_blank" rel="noopener">WhatsApp +${t.whatsapp}</a></p>` : ''}<p>Usamos tu nombre, teléfono y dirección solo para entregar tu pedido.</p>`;
  heroe(); barra();
}
function horario(h) {
  const D = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'], o = [1, 2, 3, 4, 5, 6, 0], G = [];
  for (const i of o) { const k = h[i].on ? (h[i].de === h[i].a ? '24 horas' : `${h[i].de} a ${h[i].a}`) : 'cerrado', u = G.at(-1); if (u?.k === k) u.b = D[i]; else G.push({ a: D[i], b: '', k }); }
  return `<p>${G.map(g => `${g.a}${g.b ? ' a ' + g.b : ''}: ${g.k}`).join(' · ')}</p>`;
}
const vitrina = () => M.productos.filter(p => p.on);
function heroe() {
  const V = vitrina(), p = V.find(z => z.id === actual) || V.find(z => z.destacado) || V[0];
  $('hero').hidden = !p; if (!p) return;
  const [b, w] = colores(p), S = document.documentElement.style, pl = $('plato'), k = p.id + p.foto + p.dibujo;
  actual = p.id; S.setProperty('--b', b); S.setProperty('--w', w); S.setProperty('--dir', dir);
  const capas = !p.foto && !!CAPAS[p.dibujo]; if (!capas) abierto = false;
  const W = p.nombre.split(/\s+/).sort((x, y) => y.length - x.length)[0].replace(/^./, c => c.toUpperCase());
  $('palabra').textContent = W; $('palabra').style.fontSize = innerWidth > 760 ? `min(${Math.min(15, 88 / (W.length * .84))}vw,150px)` : `${Math.min(17, 90 / (W.length * .84))}vw`;
  if (pl._k !== k) {
    const primera = !pl._k; pl._k = k; pl.classList.remove('in');
    pl.innerHTML = flotantes(p).map((f, i) => { const q = [[4, 22], [9, 62], [19, 2], [74, 5], [86, 30], [83, 66]][i]; return `<span class="fl" style="left:${q[0]}%;top:${q[1]}%;animation-delay:-${i * 1.3}s">${f}</span>`; }).join('') + gigante(p);
    if (!primera) { void pl.offsetWidth; pl.classList.add('in'); }
  }
  $('hero').classList.toggle('opn', abierto);
  pl.querySelectorAll('[data-a]').forEach(g => g.style.transform = abierto ? g.dataset.b : g.dataset.a);
  $('info').innerHTML = `<h2>${esc(p.nombre)}</h2><p>${esc(p.desc)}</p><b>${money(p.precio)}</b><button data-ver="${esc(p.id)}">Pedir</button>`;
  $('flechas').innerHTML = `${capas ? `<button class="gh" data-a="capas">${abierto ? 'Cerrar' : 'Ver por dentro'}</button>` : '<span></span>'}<span style="display:flex;gap:8px"><button class="gh ar" data-a="ant" aria-label="Anterior">←</button><button class="gh ar" data-a="sig" aria-label="Siguiente">→</button></span>`;
}
function mover(d) { const V = vitrina(), i = V.findIndex(p => p.id === actual); if (!V.length) return; dir = d; abierto = false; actual = V[(i + d + V.length) % V.length].id; heroe(); }
function barra() { const n = cantidad(); $('barra').hidden = !n; if (n) $('barra').innerHTML = `<span>Ver mi pedido (${n})</span><span>${money(subtotal())}</span>`; }

/* ---- hoja: producto, carro, datos, pedido ---- */
const cab = t => `<header><h2 id="ht">${t}</h2><button class="gh" data-a="x">Cerrar</button></header>`;
function mostrar(v, h) { const nueva = vista !== v; vista = v; $('hc').innerHTML = h; if (!$('hoja').open) $('hoja').showModal(); if (nueva) $('hoja').scrollTop = 0; }
function cerrar() { corta?.(); corta = null; vista = null; if ($('hoja').open) $('hoja').close(); if (Q.has('pedido')) { Q.delete('pedido'); history.replaceState(null, '', location.pathname + (Q.size ? '?' + Q : '')); } }

function verProducto(id) {
  const p = prod(id); if (!p) return;
  if (!p.on) { const s = parecido(p); return avisar(`${p.nombre} se acabó.${s ? ` Prueba ${s.nombre}.` : ''}`); }
  el = { id, n: 1, extras: [], nota: '' };
  mostrar('producto', `${cab(esc(p.nombre))}<div class="foto" style="--x:${colores(p)[0]}">${mini(p)}</div><p>${esc(p.desc)}</p>${p.extras.length ? `<h3>Agrégale algo</h3>${p.extras.map((e, i) => `<label class="op"><input type="checkbox" data-ex="${i}"><span>${esc(e.nombre)}</span><b>+ ${money(e.precio)}</b></label>`).join('')}` : ''}<h3>¿Alguna indicación?</h3><label class="cp"><input id="pnota" maxlength="140" placeholder="Ej.: sin cebolla" aria-label="Indicaciones"></label><div class="fin"><span class="cant"><button class="gh" data-a="n-" aria-label="Quitar uno">−</button><b id="pn">1</b><button class="gh" data-a="n+" aria-label="Agregar uno">+</button></span><button class="ppal" data-a="agregar" id="pb"></button></div>`);
  precioHoja();
}
const precioHoja = () => { $('pn').textContent = el.n; $('pb').textContent = `Agregar ${money(precio(el) * el.n)}`; };

function verCarro() {
  const s = subtotal(), malo = carro.some(l => !sirve(l)), ex = vitrina().find(p => /acompa|bebida|postre|dulce/i.test(p.cat) && !carro.some(l => l.id === p.id));
  mostrar('carro', cab('Tu pedido') + (carro.map((l, i) => {
    const p = prod(l.id), ok = sirve(l), q = !ok && p && parecido(p);
    return `<div class="ln"><div><span><strong>${esc(p?.nombre || 'Producto')}</strong>${l.extras.length ? `<small>${esc(l.extras.join(', '))}</small>` : ''}${l.nota ? `<small>“${esc(l.nota)}”</small>` : ''}</span><b>${ok ? money(precio(l) * l.n) : ''}</b></div>${ok ? `<div><span class="cant"><button class="gh" data-a="c-" data-i="${i}" aria-label="Quitar uno">−</button><b>${l.n}</b><button class="gh" data-a="c+" data-i="${i}" aria-label="Agregar uno">+</button></span></div>` : `<p class="er">Ya no está disponible.</p><div>${q ? `<button data-a="cambiar" data-i="${i}">Cambiar por ${esc(q.nombre)}</button>` : ''}<button class="gh" data-a="quitar" data-i="${i}">Quitar</button></div>`}</div>`;
  }).join('') || '<p>Aún no agregas nada.</p>') + (carro.length && ex ? `<div class="nt" style="display:flex;justify-content:space-between;align-items:center;gap:8px"><span>¿Le sumas ${esc(ex.nombre)}?</span><button data-a="sumar" data-id="${esc(ex.id)}">+ ${money(ex.precio)}</button></div>` : '') + (carro.length ? `<div class="sm t"><span>Subtotal</span><span>${money(s)}</span></div>${M.local.abierta ? '' : `<p class="er">${esc(M.local.motivo)}</p>`}<button class="ppal" data-a="datos"${malo || !M.local.abierta ? ' disabled' : ''}>Continuar</button>` : ''));
}

const total = () => subtotal() + (datos.tipo === 'delivery' ? M.tienda.zonas.find(z => z.id === datos.zona)?.costo || 0 : 0);
function horas() {
  const m = datos.tipo === 'delivery' ? M.tienda.minutosDelivery : M.tienda.minutos, H = [], fin = Math.min(M.local.hasta ?? 1440, M.ahora.min + 720);
  for (let t = Math.ceil((M.ahora.min + m + 5) / 15) * 15; t <= fin; t += 15) H.push(`${String(Math.floor(t / 60) % 24).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`);
  return H;
}
function verDatos(error = '') {
  const t = M.tienda, T = ['retiro', 'delivery', 'mesa'].filter(k => t[k]);
  if (mesaQR && t.mesa && mesaQR <= t.mesas && vista !== 'datos') { datos.tipo = 'mesa'; datos.mesa = mesaQR; }
  if (!T.includes(datos.tipo)) datos.tipo = T[0];
  const pg = ['efectivo', 'tarjeta', 'transferencia'].filter(k => t[k]).concat(M.online ? 'online' : []), k = datos.tipo, z = t.zonas.find(q => q.id === datos.zona), falta = k === 'delivery' ? t.minimo - subtotal() : 0;
  if (!z) datos.zona = t.zonas.length === 1 ? t.zonas[0].id : '';
  if (!pg.includes(datos.pago)) datos.pago = pg[0];
  const H = horas(); if (!H.includes(datos.hora)) datos.hora = '';
  const cp = (i, l, a = '') => `<label class="cp">${l}<input id="d-${i}" data-d="${i}" value="${esc(datos[i] || '')}" ${a}></label>`;
  mostrar('datos', `<form id="fd" novalidate>${cab('¿Cómo lo quieres?')}<div class="tres" role="radiogroup" aria-label="Forma de entrega">${T.map(x => `<label class="op"><input type="radio" name="tipo" value="${x}"${x === k ? ' checked' : ''}>${{ retiro: 'Retiro', delivery: 'Delivery', mesa: 'En la mesa' }[x]}</label>`).join('')}</div>
  <p style="margin:12px 0">${k === 'retiro' ? `Listo en unos ${t.minutos} minutos${t.direccion ? ', en ' + esc(t.direccion) : ''}.` : k === 'delivery' ? `Llega en unos ${t.minutosDelivery} minutos.` : 'Te lo llevamos a tu mesa.'}</p>
  ${k === 'mesa' ? `<label class="cp">Mesa<select id="d-mesa" data-d="mesa"><option value="">Elige tu mesa</option>${Array.from({ length: t.mesas }, (_, i) => `<option${+datos.mesa === i + 1 ? ' selected' : ''}>${i + 1}</option>`).join('')}</select></label>${cp('nombre', 'Tu nombre (opcional)', 'autocomplete="given-name" maxlength="60"')}`
    : cp('nombre', 'Nombre', 'autocomplete="name" maxlength="60" required') + cp('telefono', 'Celular', 'type="tel" inputmode="tel" autocomplete="tel" maxlength="18" placeholder="9 1234 5678" required')}
  ${k === 'delivery' ? `<label class="cp">Zona<select id="d-zona" data-d="zona"><option value="">Elige tu zona</option>${t.zonas.map(q => `<option value="${esc(q.id)}"${q.id === datos.zona ? ' selected' : ''}>${esc(q.nombre)} (${q.costo ? money(q.costo) : 'gratis'})</option>`).join('')}</select></label>${cp('direccion', 'Dirección', 'autocomplete="street-address" maxlength="160" placeholder="Calle, número y comuna"')}${cp('referencia', 'Depto., torre o referencia (opcional)', 'maxlength="120"')}` : ''}
  ${k !== 'mesa' ? `<label class="cp">¿Para cuándo?<select id="d-hora" data-d="hora"><option value="">Lo antes posible</option>${H.map(h => `<option${h === datos.hora ? ' selected' : ''}>${h}</option>`).join('')}</select></label>` : ''}
  ${cp('nota', 'Comentario para el local (opcional)', 'maxlength="200"')}
  <h3>¿Cómo pagas?</h3>${pg.map(x => `<label class="op"><input type="radio" name="pago" value="${x}"${x === datos.pago ? ' checked' : ''}><span>${PAGOS[x]}<small>${{ efectivo: 'Pagas al recibir', tarjeta: 'Con la máquina, al recibir', transferencia: 'Te mostramos los datos al confirmar', online: 'Tarjeta o saldo, con Mercado Pago' }[x]}</small></span></label>`).join('')}
  ${datos.pago === 'efectivo' && k !== 'mesa' ? cp('vuelto', '¿Con cuánto pagas? (opcional, para llevarte vuelto)', 'inputmode="numeric" maxlength="9"') : ''}
  <div class="sm"><span>Subtotal</span><span>${money(subtotal())}</span></div>${k === 'delivery' ? `<div class="sm"><span>Envío</span><span>${datos.zona ? money(total() - subtotal()) : 'Elige tu zona'}</span></div>` : ''}<div class="sm t"><span>Total</span><span>${money(total())}</span></div>
  ${falta > 0 ? `<p class="er">Te faltan ${money(falta)} para el mínimo de delivery.</p>` : ''}<div id="err" role="alert">${error ? `<p class="er">${esc(error)}</p>` : ''}</div>
  <button class="ppal" id="env"${enviando || falta > 0 || !pg.length ? ' disabled' : ''}>${enviando ? 'Enviando…' : datos.pago === 'online' ? `Pagar ${money(total())}` : 'Hacer el pedido'}</button><button type="button" class="gh" style="width:100%;margin-top:8px" data-a="carro">Volver al pedido</button></form>`);
  if (error) $('err').scrollIntoView({ block: 'center' });
}
function revisar() {
  const k = datos.tipo, f = [];
  if (k === 'mesa') { if (!+datos.mesa) f.push(['mesa', 'Elige tu mesa.']); } else {
    if ((datos.nombre || '').trim().length < 2) f.push(['nombre', 'Escribe tu nombre.']);
    if (!/^(56)?9\d{8}$/.test((datos.telefono || '').replace(/\D/g, ''))) f.push(['telefono', 'Escribe un celular de 9 dígitos, por ejemplo 9 1234 5678.']);
    if (k === 'delivery') { if (!datos.zona) f.push(['zona', 'Elige tu zona de reparto.']); if ((datos.direccion || '').trim().length < 5) f.push(['direccion', 'Escribe tu dirección completa.']); }
  }
  document.querySelectorAll('[data-d]').forEach(e => e.removeAttribute('aria-invalid'));
  f.forEach(x => $('d-' + x[0])?.setAttribute('aria-invalid', 'true'));
  if (f.length) { $('err').innerHTML = `<p class="er">${f.map(x => x[1]).join('<br>')}</p>`; $('d-' + f[0][0])?.focus(); }
  return !f.length;
}
async function enviar() {
  if (enviando || !revisar()) return;
  if (!clave) { clave = nuevaClave(); anotar('clave', clave); }
  anotar('datos', { ...datos, nota: '', vuelto: '', hora: '' });
  enviando = true; $('env').disabled = true; $('env').textContent = 'Enviando…';
  try {
    const o = await api('pedido', { ...datos, mesa: +datos.mesa, vuelto: datos.pago === 'efectivo' ? +String(datos.vuelto || '').replace(/\D/g, '') : 0, clave, total: total(), items: carro.map(({ id, n, extras, nota }) => ({ id, n, extras, nota })) });
    enviando = false; mios = [o.id, ...mios.filter(i => i !== o.id)].slice(0, 20); anotar('mios', mios); P[o.id] = o;
    if (o.estado === 'pago' && o.link) { location.href = o.link; return; }
    carro = []; datos.nota = datos.vuelto = ''; cambioCarro(); $('mis').hidden = false; seguir(o.id);
  } catch (e) {
    enviando = false;
    if (e.red) return verDatos('No hay conexión. Tu pedido no se perdió: toca de nuevo y no se va a duplicar.');
    clave = ''; anotar('clave', '');
    if (e.agotados || e.cambio || e.cerrada) await cargar();
    if (e.agotados) { verCarro(); return avisar(e.message); }
    verDatos(e.message);
  }
}

/* ---- seguimiento ---- */
function seguir(id) {
  corta?.(); vista = null;
  const traer = async () => { try { P[id] = await api('pedido/' + id); if (vista === 'pedido' || !vista) verPedido(id); } catch (e) { if (e.codigo === 404) { mios = mios.filter(i => i !== id); anotar('mios', mios); cerrar(); avisar(e.message); } } };
  if (P[id]) verPedido(id); else mostrar('pedido', cab('Tu pedido') + '<p>Cargando…</p>');
  corta = enVivo(id, traer);
}
function verPedido(id) {
  viendo = id;
  const o = P[id], t = M.tienda, F = ['nuevo', 'preparando', 'listo', ...(o.tipo === 'delivery' ? ['camino'] : []), 'entregado'], i = F.indexOf(o.estado);
  const lineas = o.items.map(x => `<div class="sm"><span>${x.n} × ${esc(x.nombre)}${x.extras.length ? ` <small>(${esc(x.extras.join(', '))})</small>` : ''}</span><span>${money(x.precio * x.n)}</span></div>`).join('');
  const wa = t.whatsapp && o.estado !== 'pago' && `https://wa.me/${t.whatsapp}?text=${encodeURIComponent(textoWa(o))}`;
  mostrar('pedido', cab(`Pedido ${o.num}`) + (o.estado === 'pago' ? `<p class="nt">Falta el pago. Apenas se confirme, el local empieza a prepararlo.</p><a class="bt" href="${esc(o.link || '')}">Pagar ${money(o.total)}</a><button class="gh" style="width:100%;margin-top:8px" data-a="verificar" data-id="${id}">Ya pagué</button>`
    : o.estado === 'rechazado' ? `<p class="er">El local no pudo tomar tu pedido.${o.motivo ? ' ' + esc(o.motivo) : ''}${o.pagado ? ' Te contactarán para devolver tu pago.' : ''}</p>`
      : `<ul class="ps">${F.map((f, k) => `<li class="${k <= i ? 'ok' : ''}${k === i ? ' ya' : ''}"${k === i ? ' aria-current="step"' : ''}>${f === 'entregado' && o.tipo === 'retiro' ? 'Retirado' : f === 'listo' && o.tipo === 'retiro' ? 'Listo para retirar' : ESTADOS[f]}</li>`).join('')}</ul>`)
    + `<p>${o.tipo === 'mesa' ? `Mesa ${o.mesa}` : o.tipo === 'delivery' ? `Va a ${esc(o.direccion)}` : `Retiras en ${esc(t.direccion || 'el local')}`}${o.hora ? `, a las ${esc(o.hora)}` : ''}. Pedido a las ${hora(o.t)}.</p><h3>Detalle</h3>${lineas}${o.envio ? `<div class="sm"><span>Envío</span><span>${money(o.envio)}</span></div>` : ''}<div class="sm t"><span>Total</span><span>${money(o.total)}</span></div><p>${PAGOS[o.pago]}${o.pagado ? ', pagado' : ''}</p>`
    + (o.pago === 'transferencia' && !o.pagado && t.datosTransferencia && o.estado !== 'rechazado' ? `<div class="nt"><strong>Transfiere ${money(o.total)} a:</strong>\n${esc(t.datosTransferencia)}\nEn el comentario pon: Pedido ${o.num}</div>` : '')
    + (o.tipo === 'mesa' && !['pago', 'rechazado'].includes(o.estado) ? mesaHtml(o) : '')
    + (wa ? `<a class="bt" href="${esc(wa)}" target="_blank" rel="noopener">Enviarlo también por WhatsApp</a>` : ''));
}
function mesaHtml(o) {
  const A = mios.map(i => P[i]).filter(x => x && x.tipo === 'mesa' && x.mesa === o.mesa && !x.pagado && !['pago', 'rechazado'].includes(x.estado) && Date.now() - x.t < 432e5), T = A.reduce((a, x) => a + x.total, 0);
  return `<div class="nt" style="white-space:normal"><div class="sm"><strong>Lo que has pedido en la mesa ${o.mesa}</strong><strong>${money(T)}</strong></div><div class="sm" style="align-items:center"><span class="cant">Entre <button class="gh" data-a="d-" aria-label="Menos personas">−</button><b>${dividir}</b><button class="gh" data-a="d+" aria-label="Más personas">+</button></span><b style="font-size:21px">${money(Math.ceil(T / dividir))} c/u</b></div></div><div class="fin"><button class="gh" data-a="x">Pedir algo más</button><button data-a="cuenta" data-id="${o.id}"${o.cuenta ? ' disabled' : ''}>${o.cuenta ? 'Cuenta pedida' : 'Pedir la cuenta'}</button></div>`;
}
const textoWa = o => [`Hola, hice el pedido ${o.num}`, ...o.items.map(x => `${x.n} x ${x.nombre}${x.extras.length ? ` (${x.extras.join(', ')})` : ''}${x.nota ? `, ${x.nota}` : ''}`), `Total: ${money(o.total)} (${PAGOS[o.pago]})`, o.tipo === 'mesa' ? `Mesa ${o.mesa}` : o.tipo === 'delivery' ? `Delivery a ${o.direccion}${o.referencia ? `, ${o.referencia}` : ''} (${o.zona})` : 'Retiro en el local', o.hora && `Para las ${o.hora}`, o.nombre && `Nombre: ${o.nombre}`, o.nota && `Comentario: ${o.nota}`].filter(Boolean).join('\n');
async function verMios() {
  mostrar('mios', cab('Mis pedidos') + '<p>Cargando…</p>');
  await Promise.all(mios.slice(0, 10).map(async i => { try { P[i] = await api('pedido/' + i); } catch {} }));
  if (vista === 'mios') mostrar('mios', cab('Mis pedidos') + (mios.filter(i => P[i]).map(i => `<button class="pe" data-a="seguir" data-id="${i}"><span>Pedido ${P[i].num}</span><span>${ESTADOS[P[i].estado]}</span></button>`).join('') || '<p>No pudimos cargar tus pedidos.</p>'));
}

/* ---- eventos ---- */
const A = {
  x: cerrar, carro: verCarro, sig: () => mover(1), ant: () => mover(-1), capas: () => { abierto = !abierto; heroe(); },
  'n+': () => { el.n = Math.min(30, el.n + 1); precioHoja(); }, 'n-': () => { el.n = Math.max(1, el.n - 1); precioHoja(); },
  agregar: () => { el.nota = $('pnota').value.trim(); const i = carro.find(l => l.id === el.id && l.nota === el.nota && l.extras.join() === el.extras.join()); if (i) i.n = Math.min(30, i.n + el.n); else carro.push(el); cambioCarro(); cerrar(); avisar('Agregado a tu pedido'); },
  'c+': d => { const l = carro[d.i]; l.n = Math.min(30, l.n + 1); cambioCarro(); verCarro(); }, 'c-': d => { if (--carro[d.i].n < 1) carro.splice(d.i, 1); cambioCarro(); verCarro(); },
  quitar: d => { carro.splice(d.i, 1); cambioCarro(); verCarro(); }, cambiar: d => { const l = carro[d.i], q = parecido(prod(l.id)); carro[d.i] = { id: q.id, n: l.n, extras: [], nota: '' }; cambioCarro(); verCarro(); },
  sumar: d => { carro.push({ id: d.id, n: 1, extras: [], nota: '' }); cambioCarro(); verCarro(); }, datos: () => verDatos(),
  seguir: d => seguir(d.id), 'd+': () => { dividir = Math.min(30, dividir + 1); verPedido(viendo); }, 'd-': () => { dividir = Math.max(1, dividir - 1); verPedido(viendo); },
  cuenta: async d => { try { P[d.id] = await api(`pedido/${d.id}/cuenta`, {}); verPedido(d.id); avisar('Avisamos al local'); } catch (e) { avisar(e.message); } },
  verificar: async d => { try { P[d.id] = await api(`pedido/${d.id}/verificar`, {}); verPedido(d.id); if (P[d.id].estado === 'pago') avisar('El pago todavía no aparece. Espera un momento y prueba de nuevo.'); } catch (e) { avisar(e.message); } },
};
document.addEventListener('click', e => { const b = e.target.closest('[data-ver],[data-a]'); if (!b || b.tagName !== 'BUTTON') return; if (b.dataset.ver) verProducto(b.dataset.ver); else if (A[b.dataset.a]) { e.preventDefault(); A[b.dataset.a](b.dataset); } });
$('barra').onclick = verCarro; $('mis').onclick = verMios;
$('hoja').addEventListener('close', () => { if (vista) cerrar(); }); $('hoja').addEventListener('click', e => { if (e.target === $('hoja')) cerrar(); });
$('hoja').addEventListener('submit', e => { e.preventDefault(); enviar(); });
$('hoja').addEventListener('input', e => { const t = e.target; if (t.dataset.d) datos[t.dataset.d] = t.value; });
$('hoja').addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.ex) { el.extras = prod(el.id).extras.filter((_, i) => $('hoja').querySelector(`[data-ex="${i}"]`)?.checked).map(x => x.nombre); precioHoja(); }
  if (t.name === 'tipo' || t.name === 'pago') { datos[t.name] = t.value; clave = ''; verDatos(); $('hoja').querySelector(`[name=${t.name}][value=${t.value}]`)?.focus({ preventScroll: true }); }
  if (t.dataset.d === 'zona') { verDatos(); $('d-zona').focus({ preventScroll: true }); }
  if (t.dataset.d) clave = '';
});
let tx = null; $('hero').addEventListener('touchstart', e => tx = e.touches[0].clientX, { passive: true }); $('hero').addEventListener('touchend', e => { const d = e.changedTouches[0].clientX - tx; if (Math.abs(d) > 50) mover(d < 0 ? 1 : -1); });
addEventListener('resize', () => M && heroe());

async function cargar() {
  const antes = JSON.stringify(M && [M.productos, M.tienda, M.local.abierta]);
  M = await api('menu');
  if (JSON.stringify([M.productos, M.tienda, M.local.abierta]) !== antes) { pintar(); if (vista === 'carro') verCarro(); }
}
async function partir() {
  try { await cargar(); } catch (e) { $('lista').innerHTML = `<p class="carga">${esc(e.message)}</p>`; return setTimeout(partir, 4000); }
  enVivo('menu', () => cargar().catch(() => {})); setInterval(() => cargar().catch(() => {}), 60000);
  const id = Q.get('pedido');
  if (/^[a-z0-9]{20}$/.test(id || '')) { try { P[id] = await api(`pedido/${id}/verificar`, {}); } catch {} if (P[id]) { if (!mios.includes(id)) { mios.unshift(id); anotar('mios', mios); $('mis').hidden = false; } if (P[id].estado !== 'pago') { carro = []; cambioCarro(); } } seguir(id); }
}
partir();
