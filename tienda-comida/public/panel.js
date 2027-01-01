import { nuevosPrecios } from './precios.js';
import { $, esc, money, api, enVivo, hora, PAGOS, TIPOS, ESTADOS, DIBUJOS, TEMAS, ETIQUETAS, ponerTema, tinta, urlFoto, mini, colores } from './comun.js';
let rep = null, D = null, tab = 'pedidos', soltar = null, tt, audio = null, foto = '', sucio = false, trayendo = null;
const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const dueno = () => D.rol !== 'c';
const avisar = t => { $('toast').hidden = false; $('toast').textContent = t; clearTimeout(tt); tt = setTimeout(() => $('toast').hidden = true, 3500); };
const val = i => $(i).type === 'checkbox' ? $(i).checked : $(i).value.trim();

/* ---- sesión y datos ---- */
function salida() { soltar?.(); soltar = null; D = null; $('app').hidden = true; $('entrar').hidden = false; $('clave').focus(); }
async function traer() {
  if (trayendo) return trayendo;
  trayendo = api('panel').then(d => { D = d; pintar(); }).catch(e => { if (e.codigo === 401) salida(); else if (!D) avisar(e.message); }).finally(() => trayendo = null);
  return trayendo;
}
async function mandar(que, b, bien) { try { D = await api('panel/' + que, b); pintar(); if (bien) avisar(bien); return true; } catch (e) { if (e.codigo === 401) salida(); avisar(e.message); if (e.codigo === 409) traer(); return false; } }
async function partir() {
  try { D = await api('panel'); } catch (e) { if (e.codigo === 401) return salida(); avisar(e.message); return setTimeout(partir, 4000); }
  $('entrar').hidden = true; $('app').hidden = false; pintar();
  let otra = false;
  soltar = enVivo('panel', async () => { if (trayendo) { otra = true; await trayendo; if (!otra) return; otra = false; } traer(); }, ok => $('red').hidden = ok);
  $('sonido').hidden = audio?.state === 'running';
  despierto();
}
$('entrar').onsubmit = async e => { e.preventDefault(); $('eerr').hidden = true; oir(); try { await api('entrar', { clave: $('clave').value }); $('clave').value = ''; partir(); } catch (x) { $('eerr').hidden = false; $('eerr').textContent = x.message; } };

/* ---- sonido: insiste cada 6 segundos mientras haya pedidos sin aceptar ---- */
function oir() { try { audio ??= new AudioContext(); audio.resume().then(() => $('sonido').hidden = true); } catch {} }
function tocar() { if (audio?.state !== 'running') return; [0, .18, .36].forEach((d, i) => { const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + d; o.frequency.value = [880, 1175, 1568][i]; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.5, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + .3); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .32); }); }
const nuevos = () => D ? D.pedidos.filter(o => o.estado === 'nuevo').length : 0;
let ultimoN = 0; setInterval(() => { if (nuevos()) tocar(); }, 6000);
$('sonido').onclick = () => { oir(); setTimeout(tocar, 200); };
let luz; async function despierto() { try { if (!document.hidden && D) luz = await navigator.wakeLock?.request('screen'); } catch {} }
document.addEventListener('visibilitychange', () => { despierto(); if (audio?.state === 'suspended') audio.resume().catch(() => {}); });

/* ---- pantalla ---- */
function pintar() {
  if (!D) return; ponerTema(D.tienda.tema);
  const n = nuevos(); if (n > ultimoN) tocar(); ultimoN = n;
  document.title = (n ? `(${n}) ` : '') + 'Panel ' + D.tienda.nombre; $('nom').textContent = D.tienda.nombre;
  $('abrir').textContent = D.tienda.pausada ? 'Cerrada' : D.local.abierta ? 'Recibiendo pedidos' : 'Fuera de horario'; $('abrir').setAttribute('aria-checked', !D.tienda.pausada); $('abrir').disabled = !dueno(); $('abrir').setAttribute('aria-label', 'Recibir pedidos: ' + $('abrir').textContent);
  if (!dueno() && !['pedidos', 'carta'].includes(tab)) tab = 'pedidos';
  $('tabs').innerHTML = (dueno() ? [['pedidos', 'Pedidos'], ['carta', 'Carta y stock'], ['cierre', 'Ventas'], ...(D.tienda.puntos ? [['puntos', 'Puntos']] : []), ['ajustes', 'Ajustes']] : [['pedidos', 'Pedidos'], ['carta', 'Stock'], ['salir', 'Salir']]).map(t => `<button data-tab="${t[0]}"${tab === t[0] ? ' aria-current="page"' : ''}>${t[1]}${t[0] === 'pedidos' && n ? `<i>${n}</i>` : ''}</button>`).join('');
  if (tab === 'ajustes') { if (!$('fa')) { $('v').innerHTML = ajustes(); sucio = false; } return; } // no borrar lo que se está escribiendo
  const f = document.activeElement?.id, h = ({ pedidos, carta, cierre, puntos }[tab] || pedidos)(); if ($('v')._h !== h || $('fa')) { $('v').innerHTML = h; $('v')._h = h; if (f) $(f)?.focus({ preventScroll: true }); }
}
const SIG = { nuevo: ['preparando', 'Aceptar y preparar'], preparando: ['listo', 'Está listo'], listo: ['entregado', 'Entregado'], camino: ['entregado', 'Entregado'] };
const paso = o => o.estado === 'listo' && o.tipo === 'delivery' ? ['camino', 'Salió a reparto'] : SIG[o.estado];
const botonBoleta = o => o.estado === 'rechazado' ? '' : `<button class="g${o.boleta ? ' bh' : ''}" data-bol="${o.id}">${o.boleta ? '✓ Boleta hecha' : 'Boleta'}</button>`;
/** La boleta la emite el local (SII o el voucher de la tarjeta). Aquí queda el detalle a mano y el registro de que se hizo. */
const detalle = o => [`${D.tienda.nombre}, pedido ${o.num}`, ...o.items.map(x => `${x.n} × ${x.nombre}${x.extras.length ? ` (${x.extras.join(', ')})` : ''}: ${money(x.precio * x.n)}`), o.envio ? `Envío: ${money(o.envio)}` : '', o.descuento ? `Descuento: -${money(o.descuento)}` : '', o.propina ? `Propina (no va en la boleta): ${money(o.propina)}` : '', `Total boleta: ${money(o.total - (o.propina || 0))}`, `Pago: ${PAGOS[o.pago]}`].filter(Boolean).join('\n');
const avisoBoleta = (o, ref) => `https://wa.me/${o.telefono}?text=${encodeURIComponent(`Hola ${o.nombre}, esta es la boleta de tu pedido ${o.num} en ${D.tienda.nombre}${ref ? ': ' + ref : '.'}`)}`;
function verBoleta(id) {
  const o = D.pedidos.find(z => z.id === id); if (!o) return;
  $('dc').innerHTML = `<form id="fb" data-id="${o.id}"><h2>Boleta del pedido ${o.num}</h2><pre id="b-det">${esc(detalle(o))}</pre><div class="bs"><button type="button" class="g" data-copiar>Copiar detalle</button><a class="g" href="https://eboleta.sii.cl/" target="_blank" rel="noopener">Abrir e-Boleta del SII</a></div>
  <label class="cp">Número o enlace de la boleta (opcional)<input id="b-ref" maxlength="200" value="${esc(o.boletaRef || '')}"></label>
  <div class="bs"><button class="v">${o.boleta ? 'Guardar' : 'Marcar boleta hecha'}</button>${o.telefono ? '<button type="button" class="g" data-bwa>Enviar por WhatsApp</button>' : ''}${o.boleta ? '<button type="button" class="r" data-bno>Aún no está hecha</button>' : ''}<button type="button" class="g" data-x>Cerrar</button></div></form>`;
  $('dlg').showModal();
}
const pagoBoton = o => o.pago !== 'online' ? `<button class="g" id="p-${o.id}" data-pag="${o.pagado ? '' : 1}" data-id="${o.id}">${o.pagado ? 'Marcar por cobrar' : 'Marcar pagado'}</button>` : '';
function tarjeta(o) {
  const s = paso(o);
  return `<article class="c ${o.estado}"><div class="fila"><h3>${o.num} · ${o.tipo === 'mesa' ? 'Mesa ' + o.mesa : esc(o.nombre)}</h3><small>${hora(o.t)}</small></div>
  <span class="et">${TIPOS[o.tipo]}</span>${o.hora ? `<span class="et mal">Para las ${esc(o.hora)}</span>` : ''}${dueno() ? `<span class="et ${o.pagado ? 'ok' : 'mal'}">${o.pagado ? 'Pagado' : 'Por cobrar'}</span>` : ''}${o.estimada && ['nuevo', 'preparando', 'listo', 'camino'].includes(o.estado) ? `<span class="et">Prometido ${hora(o.estimada)}</span>` : ''}${o.cuenta && !o.pagado ? '<span class="et cu">Pide la cuenta</span>' : ''}
  <ul>${o.items.map(x => `<li>${x.n} × ${esc(x.nombre)}${x.incluye ? `<small>${esc(x.incluye.join(', '))}</small>` : ''}${x.extras.length ? `<small>+ ${esc(x.extras.join(', '))}</small>` : ''}${x.nota ? `<small>${esc(x.nota)}</small>` : ''}</li>`).join('')}</ul>
  ${o.nota ? `<p><strong>Comentario:</strong> ${esc(o.nota)}</p>` : ''}${o.tipo === 'mesa' && o.nombre ? `<p>${esc(o.nombre)}</p>` : ''}${o.tipo === 'delivery' ? `<p><a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(o.direccion)}" target="_blank" rel="noopener">${esc(o.direccion)}</a>${o.referencia ? ', ' + esc(o.referencia) : ''} (${esc(o.zona)})</p>` : ''}
  ${o.telefono ? `<p><a href="tel:+${o.telefono}">+${o.telefono}</a> · <a href="https://wa.me/${o.telefono}?text=${encodeURIComponent(`Hola ${o.nombre}, te escribimos de ${D.tienda.nombre} por tu pedido ${o.num}.`)}" target="_blank" rel="noopener">WhatsApp</a></p>` : ''}
  ${dueno() ? `<p class="tot">${money(o.total)} · ${PAGOS[o.pago]}</p>` : ''}${o.descuento || o.propina ? `<p>${[o.descuento && `${o.premio ? 'Premio ' + esc(o.premio) : 'Cupón ' + esc(o.cupon)}: −${money(o.descuento)}`, o.propina && `Propina: ${money(o.propina)}`].filter(Boolean).join(' · ')}</p>` : ''}${o.vuelto ? `<p>Paga con ${money(o.vuelto)}, vuelto ${money(o.vuelto - o.total)}</p>` : ''}
  <div class="bs">${s ? `<button class="p v" id="s-${o.id}" data-est="${s[0]}" data-id="${o.id}">${s[1]}</button>` : ''}${dueno() ? `${pagoBoton(o)}` : ''}<button class="g" data-imp="${o.id}">Imprimir comanda</button>${dueno() ? botonBoleta(o) : ''}${o.estimada && ['nuevo', 'preparando'].includes(o.estado) ? `<button class="g" id="d-${o.id}" data-dem="${o.id}">+10 min</button>` : ''}${dueno() && ['nuevo', 'preparando'].includes(o.estado) ? `<button class="r" data-rech="${o.id}">Rechazar</button>` : ''}</div></article>`;
}
function pedidos() {
  const P = D.pedidos, G = [['nuevo', 'Nuevos'], ['preparando', 'Preparando'], ['listo', 'Listos'], ['camino', 'En camino']], abiertas = P.filter(o => o.tipo === 'mesa' && o.estado === 'entregado' && !o.pagado), esp = P.filter(o => o.estado === 'pago' && Date.now() - o.t < 72e5), fin = P.filter(o => ['entregado', 'rechazado'].includes(o.estado) && o.dia === D.hoy && !abiertas.includes(o));
  const sinB = P.filter(o => o.estado === 'entregado' && o.dia === D.hoy && !o.boleta).length;
  const h = G.map(([e, t]) => { const L = P.filter(o => o.estado === e).reverse(); return L.length ? `<h2>${t}</h2><div class="cols">${L.map(tarjeta).join('')}</div>` : ''; }).join('');
  return (dueno() ? faltan() : '') + (sinB && dueno() ? `<p class="er">Faltan ${sinB === 1 ? '1 boleta' : sinB + ' boletas'} de pedidos entregados hoy.</p>` : '') + (h || `<div class="vacio"><h3>No hay pedidos pendientes</h3><p>Deja esta pantalla abierta. Cuando entre uno, suena y aparece aquí.</p></div>`)
    + (dueno() && abiertas.length ? `<h2>Mesas por cobrar</h2><div class="cols">${abiertas.map(tarjeta).join('')}</div>` : '')
    + (esp.length ? `<h2>Esperando el pago en línea</h2>${esp.map(o => `<p>${o.num} · ${esc(o.nombre || 'Mesa ' + o.mesa)} · ${money(o.total)} · ${hora(o.t)}</p>`).join('')}` : '')
    + (dueno() && fin.length ? `<h2>Terminados hoy</h2><div class="rk">${fin.slice(0, 100).map(o => `<div class="fila"><span>${o.num} · ${esc(o.tipo === 'mesa' ? 'Mesa ' + o.mesa : o.nombre)} · ${ESTADOS[o.estado]}${o.estado === 'rechazado' && o.pagado ? ' <strong>(devolver el pago en Mercado Pago)</strong>' : ''}</span><b>${money(o.total)}</b>${botonBoleta(o)}</div>`).join('')}</div>` : '');
}
function faltan() {
  const t = D.tienda, F = []; if (!t.pausada) return '';
  if (t.nombre === 'Mi Tienda') F.push('Escribe el nombre de tu tienda en Ajustes.'); if (!t.whatsapp) F.push('Agrega tu WhatsApp en Ajustes.'); if (!t.direccion && t.retiro) F.push('Agrega la dirección para los retiros.');
  if (D.productos.some(p => /^p\d$/.test(p.id))) F.push('Revisa la carta: los productos, precios y fotos de inicio son de ejemplo. Cámbialos por los tuyos.');
  return `<div class="nt"><strong>La tienda está cerrada y no recibe pedidos.</strong>${F.length ? `<p>Antes de abrir:</p><ul>${F.map(x => `<li>${x}</li>`).join('')}</ul>` : ''}<p>Para abrir, toca “Cerrada” arriba a la derecha.</p></div>`;
}
const flechas = (tipo, v, nombre) => `<span class="fl"><button class="g" data-mover="-1" data-${tipo}="${esc(v)}" aria-label="Subir ${esc(nombre)}">↑</button><button class="g" data-mover="1" data-${tipo}="${esc(v)}" aria-label="Bajar ${esc(nombre)}">↓</button></span>`;
let ordenando = false;
function carta() {
  const cs = [...new Set(D.productos.map(p => p.cat))], z = D.productos.filter(p => !p.on), o = ordenando && dueno();
  return `<div class="fila" style="flex-wrap:wrap"><p>${z.length ? `${z.length} sin stock` : 'Todo disponible'}</p><span class="bs" style="margin:0">${z.length ? '<button class="g" data-todo="1">Reponer todo</button>' : ''}${dueno() ? `<button class="g" data-ordenar aria-pressed="${o}">${o ? 'Listo' : 'Ordenar'}</button><button class="g" data-precios>Cambiar precios</button><button class="g" data-combo>Agregar combo</button><button data-prod="">Agregar producto</button>` : ''}</span></div>` + cs.map(c => `<div class="fila"><h2>${esc(c)}</h2>${o ? flechas('cat', c, c) : ''}</div><div class="cols">${D.productos.filter(p => p.cat === c).map(p => `<div class="pr${p.on ? '' : ' no'}"><span class="im" style="--x:${colores(p)[0]}">${mini(p)}</span>${dueno() ? `<button class="ed" id="e-${p.id}" data-prod="${p.id}" aria-label="Editar ${esc(p.nombre)}">` : '<div>'}<strong>${esc(p.nombre)}</strong>${dueno() ? money(p.precio) : ''}${p.antes ? ` · <s>${money(p.antes)}</s>` : ''}${p.on ? '' : ` · <em>Sin stock${p.agotado ? ' desde ' + hora(p.agotado) : ''}</em>`}${dueno() ? '</button>' : '</div>'}${o ? flechas('id', p.id, p.nombre) : `<button class="sw" id="w-${p.id}" data-stock="${p.id}" role="switch" aria-checked="${p.on}" aria-label="${esc(p.nombre)} disponible"><i></i></button>`}</div>`).join('')}</div>`).join('');
}
/* ---- cambiar varios precios ---- */
function verPrecios() {
  $('dc').innerHTML = `<form id="fx"><h2>Cambiar precios</h2><label class="cp">Qué cambiar<select id="x-cat"><option value="">Toda la carta</option>${[...new Set(D.productos.map(p => p.cat))].map(c => `<option>${esc(c)}</option>`).join('')}</select></label><div class="dos"><label class="cp">Subir o bajar<select id="x-signo"><option value="1">Subir</option><option value="-1">Bajar</option></select></label><label class="cp">Cuánto<input id="x-valor" inputmode="numeric" maxlength="6" required></label></div><div class="dos"><label class="cp">En<select id="x-tipo"><option value="pct">Porcentaje (%)</option><option value="monto">Pesos ($)</option></select></label><label class="cp">Redondear a<select id="x-red"><option value="100">$100</option><option value="50">$50</option><option value="500">$500</option><option value="1">Sin redondear</option></select></label></div><p id="x-ver" role="status">Los agregados y tamaños no cambian.</p><div class="guardar"><button type="button" class="g" data-x>Cancelar</button><button>Cambiar precios</button></div></form>`;
  $('dlg').showModal();
}
const pedidoPrecios = () => ({ cat: val('x-cat'), tipo: val('x-tipo'), valor: +val('x-signo') * (+val('x-valor').replace(/\D/g, '') || 0), redondeo: +val('x-red') });
function muestraPrecios() {
  try { const L = nuevosPrecios(D.productos, pedidoPrecios()); $('x-ver').innerHTML = `Cambian ${L.length}. Por ejemplo: ${L.slice(0, 3).map(p => `${esc(p.nombre)} ${money(D.productos.find(z => z.id === p.id).precio)} → <strong>${money(p.precio)}</strong>`).join(', ')}`; } catch (e) { $('x-ver').textContent = e.message; }
}
/* ---- reporte de ventas ---- */
const masDias = (f, n) => new Date(Date.parse(f + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
function rango(k) {
  const h = D.hoy, lunes = masDias(h, -((new Date(h + 'T12:00:00Z').getUTCDay() + 6) % 7)), mes = h.slice(0, 8) + '01';
  return k === 'semana' ? [lunes, h] : k === 'mes' ? [mes, h] : [masDias(mes, -1).slice(0, 8) + '01', masDias(mes, -1)];
}
async function traerReporte(desde, hasta) {
  try { rep = await api(`panel/reporte?desde=${desde}&hasta=${hasta}`); pintar(); } catch (e) { if (e.codigo === 401) return salida(); avisar(e.message); }
}
const dia = f => f.split('-').reverse().join('-');
function reporte() {
  let h = `<h2>Reporte de ventas</h2><div class="c"><div class="bs" style="margin:0 0 12px"><button class="g" data-rango="semana">Esta semana</button><button class="g" data-rango="mes">Este mes</button><button class="g" data-rango="pasado">Mes pasado</button></div><div class="dos" style="max-width:520px"><label class="cp">Desde<input type="date" id="r-desde" value="${rep?.desde || rango('semana')[0]}"></label><label class="cp">Hasta<input type="date" id="r-hasta" value="${rep?.hasta || D.hoy}"></label></div><button data-verrep>Ver ese período</button>`;
  if (rep) {
    const L = rep.pedidos, T = L.reduce((a, o) => a + o.total - o.propina, 0), m = {}; L.forEach(o => o.items.forEach(x => m[x.nombre] = (m[x.nombre] || 0) + x.n));
    h += `<h3 style="margin-top:16px">Del ${dia(rep.desde)} al ${dia(rep.hasta)}</h3><p class="tot">${money(T)} en ${L.length} pedidos</p>${rep.cortado ? '<p class="er">Son demasiados pedidos: elige un período más corto.</p>' : ''}<div class="rk">${Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 10).map(x => `<div class="fila"><span>${esc(x[0])}</span><b>${x[1]}</b></div>`).join('')}</div>${L.length ? '<div class="bs"><button class="v" data-excel>Descargar para Excel</button></div>' : ''}`;
  }
  return h + '</div>';
}
function bajarExcel() {
  // un nombre que empiece con = o + no debe ejecutarse como fórmula
  const celda = v => { const s = String(v ?? ''), t = typeof v !== 'number' && /^[=+\-@\t]/.test(s) ? "'" + s : s; return `"${t.replace(/"/g, '""')}"`; };
  const filas = [['Fecha', 'Hora', 'Pedido', 'Tipo', 'Cliente', 'Productos', 'Pago', 'Pagado', 'Envío', 'Descuento', 'Propina', 'Total'], ...rep.pedidos.map(o => [dia(o.dia), hora(o.t), o.num, TIPOS[o.tipo], o.nombre || '', o.items.map(x => `${x.n} x ${x.nombre}`).join(', '), PAGOS[o.pago], o.pagado ? 'Sí' : 'No', o.envio, o.descuento, o.propina, o.total])];
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + filas.map(f => f.map(celda).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' })); a.download = `ventas ${rep.desde} a ${rep.hasta}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
function cierre() {
  const O = D.pedidos.filter(o => o.dia === D.hoy && !['pago', 'rechazado'].includes(o.estado)), prop = O.reduce((a, o) => a + (o.propina || 0), 0), T = O.reduce((a, o) => a + o.total, 0) - prop, m = {}, g = {}; O.forEach(o => { g[o.pago] = (g[o.pago] || 0) + o.total; o.items.forEach(x => m[x.nombre] = (m[x.nombre] || 0) + x.n); });
  const R = Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 12), mx = Math.max(1, ...D.dias.map(d => d.total));
  return `<h2>Hoy</h2><div class="kp"><div><b>${money(T)}</b>Vendido</div><div><b>${O.length}</b>Pedidos</div><div><b>${money(O.length ? T / O.length : 0)}</b>Promedio por pedido</div><div><b>${money(O.filter(o => !o.pagado).reduce((a, o) => a + o.total, 0))}</b>Por cobrar</div>${prop ? `<div><b>${money(prop)}</b>Propinas</div>` : ''}</div>${D.opiniones.length ? `<h2>Opiniones de clientes: ★ ${(D.opiniones.reduce((a, o) => a + o.estrellas, 0) / D.opiniones.length).toFixed(1).replace('.', ',')}</h2><div class="rk">${D.opiniones.slice(0, 10).map(o => `<div><strong>${'★'.repeat(o.estrellas)}${'☆'.repeat(5 - o.estrellas)}</strong> ${esc(o.nombre || 'Mesa')}, pedido ${o.num}${o.opinion ? `<br>${esc(o.opinion)}` : ''}</div>`).join('')}</div>` : ''}${R.length ? `<h2>Lo más vendido: ${esc(R[0][0])}</h2><div class="rk">${R.map(r => `<div><div class="fila"><span>${esc(r[0])}</span><b>${r[1]}</b></div><i style="width:${r[1] / R[0][1] * 100}%"></i></div>`).join('')}</div><h2>Por forma de pago${prop ? ', con propinas' : ''}</h2><div class="rk">${Object.entries(g).map(x => `<div class="fila"><span>${PAGOS[x[0]]}</span><b>${money(x[1])}</b></div>`).join('')}</div>` : ''}${D.dias.length ? `<h2>Últimos días con ventas</h2><div class="rk">${D.dias.map(d => `<div><div class="fila"><span>${d.dia.split('-').reverse().join('-')} · ${d.n} pedidos</span><b>${money(d.total)}</b></div><i style="width:${d.total / mx * 100}%"></i></div>`).join('')}</div>` : ''}` + reporte();
}
const dosDe = k => `${k.puntos} de ${D.tienda.puntosMeta}`;
function puntos() {
  const t = D.tienda, k = D.tarjetas;
  return `<h2>Tarjeta de puntos</h2><div class="kp"><div><b>${k.n}</b>Tarjetas</div><div><b>${k.puntos}</b>Puntos dados</div><div><b>${k.premios}</b>Premios usados</div></div><h2>Cliente en el local</h2><form id="fk" class="c" style="max-width:520px"><p>Pide que muestre su tarjeta y escribe el código de 6 letras o números. Los pedidos en línea suman solos.</p><div class="bs"><input id="k-corto" aria-label="Código de la tarjeta" placeholder="Ej.: K7M2QX" maxlength="8" autocapitalize="characters" autocomplete="off"><button>Buscar</button>${'BarcodeDetector' in window ? '<button type="button" class="g" data-escanear>Escanear</button>' : ''}</div><video id="cam" playsinline muted hidden></video><div id="kres" role="status"></div></form><p>Premio: ${esc(t.puntosPremio)}, al juntar ${t.puntosMeta}.</p>`;
}
const verTarjeta = k => $('kres').innerHTML = `<p class="tot">${esc(k.corto)}: ${dosDe(k)} puntos</p><div class="bs"><button type="button" class="v" data-kacc="sumar" data-k2="${esc(k.corto)}">Sumar un punto</button>${k.puntos >= D.tienda.puntosMeta ? `<button type="button" data-kacc="premio" data-k2="${esc(k.corto)}">Entregar premio: ${esc(D.tienda.puntosPremio)}</button>` : ''}</div>`;
async function tarjeta2(corto, accion) { try { const k = await api('panel/puntos', { corto, accion }); verTarjeta(k); if (accion) avisar(accion === 'sumar' ? 'Punto sumado' : 'Premio entregado'); } catch (e) { if (e.codigo === 401) return salida(); if (accion) avisar(e.message); else $('kres').innerHTML = `<p class="er">${esc(e.message)}</p>`; } }
async function escanear() {
  const v = $('cam'); let s; try { s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); } catch { return avisar('No pudimos abrir la cámara. Escribe el código.'); }
  v.srcObject = s; v.hidden = false; await v.play(); const d = new BarcodeDetector({ formats: ['qr_code'] }), fin = Date.now() + 30000;
  while (v.isConnected && Date.now() < fin) { const r = (await d.detect(v).catch(() => []))[0]; if (r) { $('k-corto').value = r.rawValue; tarjeta2(r.rawValue); break; } await new Promise(x => setTimeout(x, 250)); }
  s.getTracks().forEach(x => x.stop()); v.hidden = true;
}
/** Ícono de la tarjeta: el logo que subas, o la inicial con tus colores. */
async function hacerLogo(nombre, color, archivo) {
  const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = c.height = 480; x.fillStyle = color; x.fillRect(0, 0, 480, 480);
  if (archivo) { const i = await createImageBitmap(archivo), k = Math.min(480 / i.width, 480 / i.height); x.drawImage(i, (480 - i.width * k) / 2, (480 - i.height * k) / 2, i.width * k, i.height * k); }
  else { x.fillStyle = tinta(color); x.font = '800 300px Figtree,Arial,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(nombre[0].toUpperCase(), 240, 255); }
  return (await api('panel/foto', await new Promise(r => c.toBlob(r, 'image/png')))).id;
}
const lugar = s => { const m = /(-?\d{1,2}\.\d{3,})[,\s]+(-?\d{1,3}\.\d{3,})/.exec(s); return m ? { lat: +m[1], lng: +m[2] } : { lat: 0, lng: 0 }; };
const cp = (i, l, v, a = '') => `<label class="cp">${l}<input id="${i}" value="${esc(v)}" ${a}></label>`, ck = (i, l, v) => `<label class="ck"><input type="checkbox" id="${i}"${v ? ' checked' : ''}>${l}</label>`;
const lin = (n = '', p = '', id = '', ph = 'Nombre') => `<div class="lin" data-id="${esc(id)}"><input value="${esc(n)}" placeholder="${ph}" aria-label="${ph}" maxlength="50"><input value="${esc(p)}" placeholder="Precio" aria-label="Precio" inputmode="numeric" maxlength="7"><button type="button" class="g" data-qlin aria-label="Quitar">×</button></div>`;
const lineas = c => [...$(c).querySelectorAll('.lin')].map(l => { const [a, b] = l.querySelectorAll('input'); return { id: l.dataset.id, nombre: a.value.trim(), n: +b.value.replace(/\D/g, '') || 0 }; }).filter(x => x.nombre);
function ajustes() {
  const t = D.tienda;
  return `<form id="fa"><h2>Tu tienda</h2><div class="cols"><div>${cp('a-nombre', 'Nombre', t.nombre, 'maxlength="40" required')}${cp('a-frase', 'Frase', t.frase, 'maxlength="70"')}</div><div>${cp('a-whatsapp', 'WhatsApp del local', t.whatsapp ? '+' + t.whatsapp : '', 'type="tel" placeholder="9 1234 5678"')}${cp('a-direccion', 'Dirección', t.direccion, 'maxlength="120"')}</div><div>${cp('a-aviso', 'Aviso para los clientes (opcional)', t.aviso, 'maxlength="140" placeholder="Ej.: hoy el delivery demora un poco más"')}${cp('a-instagram', 'Instagram (opcional)', t.instagram ? '@' + t.instagram : '', 'maxlength="120" placeholder="@tulocal"')}</div></div>
  <h2>Portada: fotos y promos</h2><div class="c"><p>Aparecen arriba en tu tienda. Puedes poner solo un texto, solo una foto, o las dos.</p><div id="portadas">${(t.portadas || []).map(portada).join('')}</div><button type="button" class="g" data-mport>Agregar foto o promo</button></div>
  <h2>Colores</h2><div class="temas" role="radiogroup" aria-label="Colores de la tienda">${Object.entries(TEMAS).map(([k, x]) => `<label style="background:${x.bg};color:${x.ink}"><input type="radio" name="tema" value="${k}"${k === t.tema ? ' checked' : ''}><span class="mu">${x.h.slice(0, 4).map(h => `<i style="background:${h[0]}"></i>`).join('')}</span><span class="bo" style="background:${x.c}"></span><strong>${x.nombre}</strong></label>`).join('')}</div><div class="dos" style="max-width:520px;align-items:end">${ck('a-usacolor', 'Usar otro color en los botones', t.color)}${cp('a-color', 'Color', t.color || TEMAS[t.tema].c, 'type="color"')}</div><p><a href="/" target="_blank" rel="noopener">Ver la tienda como la ve un cliente</a></p>
  <h2>Cómo pueden pedir</h2><div class="cols"><div class="c">${ck('a-retiro', 'Retiro en el local', t.retiro)}${cp('a-minutos', 'Minutos de preparación', t.minutos, 'type="number" min="5" max="240"')}</div><div class="c">${ck('a-delivery', 'Delivery', t.delivery)}<div class="dos">${cp('a-minutosDelivery', 'Minutos', t.minutosDelivery, 'type="number" min="5" max="240"')}${cp('a-minimo', 'Pedido mínimo', t.minimo, 'inputmode="numeric"')}</div>${cp('a-gratisDesde', 'Envío gratis desde (0 = nunca)', t.gratisDesde, 'inputmode="numeric"')}<strong>Zonas y costo de envío</strong><div id="zonas">${t.zonas.map(z => lin(z.nombre, z.costo, z.id, 'Zona o comuna')).join('')}</div><button type="button" class="g" data-mlin="zonas">Agregar zona</button></div><div class="c">${ck('a-mesa', 'En la mesa', t.mesa)}${cp('a-mesas', 'Cantidad de mesas', t.mesas, 'type="number" min="1" max="200"')}<button type="button" class="g" data-qr>Imprimir los QR de las mesas</button></div></div>
  <h2>Cómo pueden pagar</h2><div class="c">${ck('a-efectivo', 'Efectivo', t.efectivo)}${ck('a-tarjeta', 'Tarjeta al recibir', t.tarjeta)}${ck('a-transferencia', 'Transferencia', t.transferencia)}${ck('a-propina', 'Ofrecer dejar propina (en la mesa y en delivery)', t.propina)}<label class="cp">Datos para transferir<textarea id="a-datosTransferencia" rows="4" maxlength="400" placeholder="Nombre, RUT, banco, tipo y número de cuenta, correo">${esc(t.datosTransferencia)}</textarea></label><p>Pago en línea con Mercado Pago: <strong>${D.online ? 'activo' : 'sin conectar'}</strong>${D.online ? '' : '. Se conecta con el secreto MP_TOKEN, como explica la guía.'}</p></div>
  <h2>Cupones</h2><div class="c"><div id="cupones">${t.cupones.map(cupon).join('')}</div><button type="button" class="g" data-mcup>Agregar cupón</button></div>
  <h2>Tarjeta de puntos</h2><div class="c">${ck('a-puntos', 'Dar un punto por cada día de compra', t.puntos)}<div class="cols"><div>${cp('a-puntosMeta', 'Puntos para ganar', t.puntosMeta, 'type="number" min="2" max="50"')}${cp('a-puntosMinimo', 'Compra mínima para sumar', t.puntosMinimo, 'inputmode="numeric"')}</div><div>${cp('a-puntosPremio', 'Premio', t.puntosPremio, 'maxlength="40"')}${cp('a-puntosValor', 'Valor del premio en pesos', t.puntosValor, 'inputmode="numeric"')}</div><div><label class="cp">Logo de la tarjeta <small>(si no subes, usamos tu inicial)</small><input type="file" id="a-logof" accept="image/*"></label>${t.logo ? `<span class="im"><img src="${urlFoto(t.logo)}" alt="Logo actual"></span>` : ''}</div></div>
  <strong>Aviso cuando el cliente pasa cerca</strong><p>Funciona si guardó la tarjeta en la Wallet de su celular. Google Wallet: <strong>${D.conectado.google ? 'conectado' : 'sin conectar'}</strong>. Apple Wallet: <strong>${D.conectado.apple ? 'conectado' : 'sin conectar'}</strong>. Cómo conectarlos está en la guía.</p>${cp('a-lugar', 'Ubicación del local', t.lat ? `${t.lat}, ${t.lng}` : '', 'placeholder="-33.44890, -70.66930"')}<button type="button" class="g" data-aqui>Estoy en el local: usar mi ubicación</button>${cp('a-puntosMensaje', 'Mensaje al pasar cerca (solo iPhone)', t.puntosMensaje, 'maxlength="100" placeholder="Estás cerca. ¿Una Doble Brasa?" style="margin-top:12px"')}<p>En Android el aviso también aparece, pero el texto lo pone Google.</p></div>
  <h2>Horario</h2><div class="c">${[1, 2, 3, 4, 5, 6, 0].map(i => `<div class="hr">${ck('h-on' + i, DIAS[i], t.horario[i].on)}<input type="time" id="h-de${i}" value="${t.horario[i].de}" aria-label="${DIAS[i]}, abre" required><input type="time" id="h-a${i}" value="${t.horario[i].a}" aria-label="${DIAS[i]}, cierra" required></div>`).join('')}<p>Si cierras después de medianoche, pon la hora tal cual, por ejemplo 18:00 a 02:00.</p></div>
  <div class="guardar"><button>Guardar ajustes</button></div></form>
  <form id="fc" class="c"><h2 style="margin-top:0">Clave para la cocina</h2><p>Quien entre con esta clave ve los pedidos y marca stock, pero no ve precios ni ventas, ni cambia la carta. ${D.cocina ? '<strong>Hay una clave activa.</strong>' : 'Todavía no hay una.'}</p><label class="cp">${D.cocina ? 'Nueva clave' : 'Clave'} (6 o más)<input id="c-clave" type="password" minlength="6" maxlength="60" autocomplete="new-password" required></label><div class="bs"><button>Guardar clave de cocina</button>${D.cocina ? '<button type="button" class="r" data-sincocina>Quitar clave</button>' : ''}</div></form><button class="r" data-salir>Cerrar sesión</button>`;
}
const cupon = (k = { codigo: '', tipo: 'pct', valor: '', minimo: '', hasta: '', unico: true, on: true }) => `<div class="cupon"><label class="cp">Código<input data-k="codigo" value="${esc(k.codigo)}" maxlength="20" placeholder="HOLA10"></label><label class="cp">Descuento<input data-k="valor" value="${esc(k.valor)}" inputmode="numeric" maxlength="6"></label><label class="cp">Tipo<select data-k="tipo"><option value="pct">% del pedido</option><option value="monto"${k.tipo === 'monto' ? ' selected' : ''}>Pesos</option></select></label><label class="cp">Compra mínima<input data-k="minimo" value="${esc(k.minimo)}" inputmode="numeric" maxlength="7"></label><label class="cp">Vence (opcional)<input data-k="hasta" type="date" value="${esc(k.hasta)}"></label><div><label class="ck"><input type="checkbox" data-k="unico"${k.unico ? ' checked' : ''}>Una vez por cliente</label><label class="ck"><input type="checkbox" data-k="on"${k.on ? ' checked' : ''}>Activo</label></div><p>${D.usos[k.codigo] ? `Usado ${D.usos[k.codigo]} ${D.usos[k.codigo] === 1 ? 'vez' : 'veces'}` : 'Sin usos'}</p><button type="button" class="r" data-qcup>Quitar</button></div>`;
const portada = (x = { foto: '', titulo: '', texto: '', hasta: '' }) => `<div class="cupon portada" data-foto="${esc(x.foto)}"><div class="pv">${x.foto ? `<img src="${urlFoto(x.foto)}" alt="">` : ''}</div><label class="cp">Foto<input type="file" data-pfoto accept="image/*"></label><label class="cp">Título<input data-p="titulo" value="${esc(x.titulo)}" maxlength="40" placeholder="Hoy 2x1"></label><label class="cp">Texto<input data-p="texto" value="${esc(x.texto)}" maxlength="90" placeholder="En todas las clásicas"></label><label class="cp">Hasta (opcional)<input data-p="hasta" type="date" value="${esc(x.hasta)}"></label><button type="button" class="r" data-qport>Quitar</button></div>`;
const leerPortadas = () => [...document.querySelectorAll('.portada')].map(c => ({ foto: c.dataset.foto, ...Object.fromEntries([...c.querySelectorAll('[data-p]')].map(i => [i.dataset.p, i.value.trim()])) }));
const leerCupones = () => [...document.querySelectorAll('.cupon')].map(c => Object.fromEntries([...c.querySelectorAll('[data-k]')].map(i => [i.dataset.k, i.type === 'checkbox' ? i.checked : /valor|minimo/.test(i.dataset.k) ? +i.value.replace(/\D/g, '') : i.value.trim()])));
const leerAjustes = () => ({ ...D.tienda, ...Object.fromEntries(['nombre', 'frase', 'whatsapp', 'direccion', 'aviso', 'instagram', 'propina', 'puntos', 'puntosMeta', 'puntosPremio', 'puntosMensaje', 'retiro', 'delivery', 'mesa', 'mesas', 'minutos', 'minutosDelivery', 'efectivo', 'tarjeta', 'transferencia', 'datosTransferencia'].map(k => [k, val('a-' + k)])), tema: document.querySelector('[name=tema]:checked').value, color: val('a-usacolor') ? val('a-color') : '', cupones: leerCupones(), portadas: leerPortadas(), ...lugar(val('a-lugar')), puntosMinimo: +val('a-puntosMinimo').replace(/\D/g, ''), puntosValor: +val('a-puntosValor').replace(/\D/g, ''), gratisDesde: +val('a-gratisDesde').replace(/\D/g, ''), minimo: +val('a-minimo').replace(/\D/g, ''), zonas: lineas('zonas').map(z => ({ id: z.id, nombre: z.nombre, costo: z.n })), horario: DIAS.map((_, i) => ({ on: val('h-on' + i), de: val('h-de' + i), a: val('h-a' + i) })) });

/* ---- producto ---- */
const parte = (x = { id: '', n: 1 }) => `<div class="lin comb"><select aria-label="Producto del combo"><option value="">Elige un producto</option>${D.productos.filter(p => !p.combo?.length).map(p => `<option value="${p.id}"${p.id === x.id ? ' selected' : ''}>${esc(p.nombre)} (${money(p.precio)})</option>`).join('')}</select><input value="${x.n}" aria-label="Cantidad" inputmode="numeric" maxlength="2"><button type="button" class="g" data-qlin aria-label="Quitar">×</button></div>`;
const leerCombo = () => [...document.querySelectorAll('.comb')].map(l => ({ id: l.querySelector('select').value, n: +l.querySelector('input').value || 1 })).filter(x => x.id);
function editar(id, combo) {
  const p = D.productos.find(z => z.id === id) || { combo: combo ? [{ id: '', n: 1 }, { id: '', n: 1 }] : [], id: '', nombre: '', precio: '', cat: combo ? 'Combos' : D.productos[0]?.cat || '', desc: '', extras: [], dibujo: 'clasica', foto: '', color: '', on: true, orden: D.productos.length, antes: 0, etiquetas: [], opciones: { titulo: '', lista: [] } }; foto = p.foto;
  const esCombo = !!p.combo?.length;
  $('dc').innerHTML = `<form id="fp" data-id="${p.id}"><h2>${esCombo ? (p.id ? 'Editar combo' : 'Combo nuevo') : p.id ? 'Editar producto' : 'Producto nuevo'}</h2>${esCombo ? `<strong>Qué trae</strong><div id="partes">${p.combo.map(parte).join('')}</div><button type="button" class="g" data-mparte style="margin-bottom:16px">Agregar otro producto</button>` : ''}<div class="dos">${cp('f-nombre', 'Nombre', p.nombre, 'maxlength="40" required')}${cp('f-precio', 'Precio', p.precio, 'inputmode="numeric" maxlength="8" required')}</div>${cp('f-antes', 'Precio de antes, si está en oferta (opcional)', p.antes || '', 'inputmode="numeric" maxlength="8"')}${cp('f-desc', 'Descripción', p.desc, 'maxlength="110"')}${cp('f-cat', 'Categoría', p.cat, 'maxlength="30" list="cs" required')}<datalist id="cs">${[...new Set(D.productos.map(z => z.cat))].map(c => `<option value="${esc(c)}">`).join('')}</datalist>
  <label class="cp">Foto <small>(ideal: de frente y sin fondo)</small><input type="file" id="f-foto" accept="image/*"></label><div id="fver"></div>
  <label class="cp">Dibujo, si no hay foto<select id="f-dibujo">${DIBUJOS.map(d => `<option value="${d[0]}"${d[0] === p.dibujo ? ' selected' : ''}>${d[1]}</option>`).join('')}</select></label>${ck('f-usa', 'Elegir el color de fondo', p.color)}${cp('f-color', 'Color', p.color || colores(p)[0], 'type="color"')}
  <strong>Etiquetas</strong><div class="ets">${Object.entries(ETIQUETAS).map(([k, v]) => `<label class="ck"><input type="checkbox" name="eti" value="${k}"${p.etiquetas.includes(k) ? ' checked' : ''}>${v}</label>`).join('')}</div>
  <div${esCombo ? ' hidden' : ''}><strong>Tamaños o variedades</strong><p>El cliente elige una. El precio es lo que se suma al precio base (0 si cuesta lo mismo).</p>${cp('f-optit', 'Título', p.opciones.titulo, 'maxlength="30" placeholder="Ej.: Tamaño"')}<div id="ops">${p.opciones.lista.map(e => lin(e.nombre, e.precio, '', 'Ej.: mediana')).join('')}</div><button type="button" class="g" data-mlin="ops" style="margin-bottom:16px">Agregar tamaño</button><br>
  <strong>Agregados con precio</strong><div id="ext">${p.extras.map(e => lin(e.nombre, e.precio, '', 'Ej.: extra queso')).join('')}</div><button type="button" class="g" data-mlin="ext">Agregar opción</button></div>${ck('f-dest', 'Mostrar primero en la tienda', p.destacado)}<p id="ferr" class="er" role="alert" hidden></p><div class="guardar"><button type="button" class="g" data-x>Cancelar</button><button>Guardar</button></div>${p.id ? `<button type="button" class="r" data-borrar="${p.id}">Eliminar producto</button>` : ''}</form>`;
  verFoto(); $('dlg').showModal();
}
const verFoto = () => $('fver').innerHTML = foto ? `<div class="fila" style="margin-bottom:12px"><span class="im" style="--x:#ece6e3;width:96px;height:96px"><img src="${urlFoto(foto)}" alt="Foto actual"></span><button type="button" class="g" data-sinfoto>Quitar foto</button></div>` : '';
/** Achica la foto en el celular antes de subirla (mantiene la transparencia). */
async function achicar(f) {
  const u = URL.createObjectURL(f), i = new Image(); i.src = u;
  try { await i.decode(); } catch { throw new Error('No pudimos leer esa foto. Prueba con un JPG o PNG.'); }
  for (const lado of [1000, 800, 600]) {
    const k = Math.min(1, lado / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(i.naturalWidth * k); c.height = Math.round(i.naturalHeight * k); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height);
    const b = await new Promise(r => c.toBlob(r, /jpe?g|heic/i.test(f.type) ? 'image/jpeg' : 'image/webp', .85)); if (b && b.size < 1.4e6) { URL.revokeObjectURL(u); return b; }
  }
  throw new Error('La foto es muy pesada.');
}

/* ---- imprimir ---- */
function imprimir(h) { $('imp').innerHTML = h; setTimeout(() => print(), 60); }
const boleta = o => dueno() ? comanda(o) : comanda(o).replace(/<p><strong>\$[\s\S]*$/, '').replace(/<p>(Cupón|Premio|Propina)[^<]*<\/p>/g, '');
const comanda = o => `<h1>Pedido ${o.num}</h1><p><strong>${o.tipo === 'mesa' ? 'Mesa ' + o.mesa : TIPOS[o.tipo] + ', ' + esc(o.nombre)}</strong> · ${hora(o.t)}${o.hora ? ' · para las ' + esc(o.hora) : ''}</p>${o.items.map(x => `<p><strong>${x.n} × ${esc(x.nombre)}</strong>${x.incluye ? '<br>' + esc(x.incluye.join(', ')) : ''}${x.extras.length ? '<br>+ ' + esc(x.extras.join(', ')) : ''}${x.nota ? '<br>* ' + esc(x.nota) : ''}</p>`).join('')}${o.nota ? `<p>Comentario: ${esc(o.nota)}</p>` : ''}${o.tipo === 'delivery' ? `<p>${esc(o.direccion)} ${esc(o.referencia)}<br>${esc(o.zona)} · +${o.telefono}</p>` : ''}${o.descuento ? `<p>${o.premio ? 'Premio ' + esc(o.premio) : 'Cupón ' + esc(o.cupon)}: −${money(o.descuento)}</p>` : ''}${o.propina ? `<p>Propina: ${money(o.propina)}</p>` : ''}<p><strong>${money(o.total)}</strong> · ${PAGOS[o.pago]}, ${o.pagado ? 'pagado' : 'por cobrar'}${o.vuelto ? `<br>Paga con ${money(o.vuelto)}, vuelto ${money(o.vuelto - o.total)}` : ''}</p>`;
const qr = u => { const q = window.qrcode(0, 'M'); q.addData(u); q.make(); return q.createSvgTag({ cellSize: 6, margin: 12, scalable: true }); };

/* ---- eventos ---- */
$('abrir').onclick = () => { const p = !D.tienda.pausada; mandar('config', { ...D.tienda, pausada: p }, p ? 'Tienda cerrada: no entran pedidos' : 'Tienda abierta'); };
document.addEventListener('click', e => {
  if (audio?.state !== 'running') oir();
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.tab === 'salir') api('salir', {}).catch(() => {}).then(() => { tab = 'pedidos'; salida(); });
  else if (d.tab) { if (tab === 'ajustes' && sucio && d.tab !== 'ajustes' && !confirm('Hay ajustes sin guardar. ¿Salir igual?')) return; tab = d.tab; $('v').innerHTML = ''; $('v')._h = ''; pintar(); scrollTo(0, 0); }
  else if ('mover' in d) mandar('orden', { id: d.id, cat: d.cat, dir: +d.mover });
  else if ('ordenar' in d) { ordenando = !ordenando; pintar(); }
  else if ('precios' in d) verPrecios();
  else if ('combo' in d) editar('', true);
  else if ('mparte' in d) $('partes').insertAdjacentHTML('beforeend', parte());
  else if (d.rango) traerReporte(...rango(d.rango));
  else if ('verrep' in d) traerReporte(val('r-desde'), val('r-hasta'));
  else if ('excel' in d) bajarExcel();
  else if ('mport' in d) { if (document.querySelectorAll('.portada').length >= 5) return avisar('Máximo 5.'); $('portadas').insertAdjacentHTML('beforeend', portada()); sucio = true; }
  else if ('qport' in d) { b.closest('.portada').remove(); sucio = true; }
  else if ('sincocina' in d) mandar('clave', { clave: '' }, 'Clave de cocina quitada').then(ok => { if (ok) { $('v').innerHTML = ''; pintar(); } });
  else if (d.est) { b.disabled = true; mandar('estado', { id: d.id, estado: d.est }).then(() => b.disabled = false); }
  else if ('pag' in d) mandar('pagado', { id: d.id, pagado: !!d.pag });
  else if (d.imp) imprimir(boleta(D.pedidos.find(o => o.id === d.imp)));
  else if (d.bol) verBoleta(d.bol);
  else if ('copiar' in d) navigator.clipboard?.writeText($('b-det').textContent).then(() => avisar('Detalle copiado'), () => avisar('Mantén apretado el texto para copiarlo'));
  else if ('bwa' in d) window.open(avisoBoleta(D.pedidos.find(o => o.id === $('fb').dataset.id), val('b-ref')), '_blank', 'noopener');
  else if ('bno' in d) { mandar('boleta', { id: $('fb').dataset.id, boleta: false }); $('dlg').close(); }
  else if (d.rech) { const o = D.pedidos.find(z => z.id === d.rech); $('dc').innerHTML = `<form id="fr" data-id="${o.id}"><h2>Rechazar el pedido ${o.num}</h2><label class="cp">Motivo, lo verá el cliente<input id="r-m" maxlength="120" list="ms"></label><datalist id="ms"><option value="Se acabó un producto."><option value="Estamos con mucha demora."><option value="Tu dirección está fuera de la zona de reparto."></datalist>${o.pagado ? '<p class="er">Este pedido ya está pagado. Debes devolver el dinero.</p>' : ''}<div class="guardar"><button type="button" class="g" data-x>Volver</button><button>Rechazar pedido</button></div></form>`; $('dlg').showModal(); }
  else if (d.stock) { const p = D.productos.find(z => z.id === d.stock); mandar('stock', { id: p.id, on: !p.on }, p.on ? `${p.nombre}: sin stock` : `${p.nombre}: disponible`); }
  else if (d.todo) mandar('stock', { id: D.productos.filter(p => !p.on).map(p => p.id), on: true }, 'Todo disponible');
  else if ('prod' in d) editar(d.prod); else if ('x' in d) $('dlg').close();
  else if (d.borrar) { if (confirm('¿Eliminar este producto de la carta?')) { $('dlg').close(); mandar('borrar', { id: d.borrar }, 'Producto eliminado'); } }
  else if ('sinfoto' in d) { foto = ''; verFoto(); }
  else if (d.mlin) { $(d.mlin).insertAdjacentHTML('beforeend', lin('', '', '', { zonas: 'Zona o comuna', ops: 'Ej.: mediana', ext: 'Ej.: extra queso' }[d.mlin])); $(d.mlin).lastElementChild.querySelector('input').focus(); sucio = sucio || d.mlin === 'zonas'; }
  else if (d.kacc) tarjeta2(d.k2, d.kacc);
  else if ('escanear' in d) escanear();
  else if ('aqui' in d) navigator.geolocation?.getCurrentPosition(p => { $('a-lugar').value = `${p.coords.latitude.toFixed(5)}, ${p.coords.longitude.toFixed(5)}`; sucio = true; }, () => avisar('No pudimos leer tu ubicación. Cópiala desde Google Maps.'), { enableHighAccuracy: true, timeout: 15000 });
  else if ('mcup' in d) { $('cupones').insertAdjacentHTML('beforeend', cupon()); $('cupones').lastElementChild.querySelector('input').focus(); sucio = true; }
  else if ('qcup' in d) { b.closest('.cupon').remove(); sucio = true; }
  else if (d.dem) mandar('demora', { id: d.dem }, 'Le avisamos al cliente: 10 minutos más');
  else if ('qlin' in d) { b.closest('.lin').remove(); sucio = sucio || !!$('fa'); }
  else if ('qr' in d) imprimir(`<div class="qr">${Array.from({ length: D.tienda.mesas }, (_, i) => `<div><h1>Mesa ${i + 1}</h1>${qr(`${location.origin}/?mesa=${i + 1}`)}<p><strong>${esc(D.tienda.nombre)}</strong><br>Escanea y pide desde tu celular</p></div>`).join('')}</div>`);
  else if ('salir' in d) api('salir', {}).catch(() => {}).then(salida);
});
document.addEventListener('input', e => { if (e.target.closest('#fa')) sucio = true; if (e.target.closest('#fx')) muestraPrecios(); });
document.addEventListener('change', async e => {
  if (!('pfoto' in e.target.dataset) || !e.target.files[0]) return;
  const c = e.target.closest('.portada'), g = document.querySelector('#fa .guardar button'); g.disabled = true;
  try { avisar('Subiendo la foto…'); c.dataset.foto = (await api('panel/foto', await achicar(e.target.files[0]))).id; c.querySelector('.pv').innerHTML = `<img src="${urlFoto(c.dataset.foto)}" alt="">`; sucio = true; avisar('Foto lista. Falta guardar los ajustes.'); } catch (x) { avisar(x.message); }
  g.disabled = false;
});
document.addEventListener('change', async e => { if (e.target.id !== 'f-foto' || !e.target.files[0]) return; const s = document.querySelector('#fp .guardar button:last-child'); s.disabled = true; try { avisar('Subiendo la foto…'); foto = (await api('panel/foto', await achicar(e.target.files[0]))).id; verFoto(); avisar('Foto lista'); } catch (x) { avisar(x.message); } s.disabled = false; });
document.addEventListener('submit', async e => {
  if (e.target.id === 'entrar') return; e.preventDefault();
  if (e.target.id === 'fb') { if (await mandar('boleta', { id: e.target.dataset.id, boleta: true, ref: val('b-ref') }, 'Boleta anotada')) $('dlg').close(); return; }
  if (e.target.id === 'fk') return tarjeta2(val('k-corto'));
  if (e.target.id === 'fa') {
    const a = leerAjustes(), v = D.tienda, f = $('a-logof').files[0];
    if (val('a-lugar') && !a.lat) return avisar('No entendimos la ubicación. Ejemplo: -33.44890, -70.66930');
    if (a.puntos && (f || !v.logo || v.logoDe !== 'foto' && (a.nombre !== v.nombre || a.tema !== v.tema || a.color !== v.color))) try { a.logo = await hacerLogo(a.nombre, a.color || TEMAS[a.tema].c, f); a.logoDe = f ? 'foto' : ''; } catch (x) { return avisar(x.message || 'No pudimos leer el logo.'); }
    if (await mandar('config', a, 'Ajustes guardados')) { sucio = false; $('v').innerHTML = ''; pintar(); }
  }
  if (e.target.id === 'fr' && await mandar('estado', { id: e.target.dataset.id, estado: 'rechazado', motivo: val('r-m') }, 'Pedido rechazado')) $('dlg').close();
  if (e.target.id === 'fp' && $('partes') && leerCombo().length < 1) return avisar('Elige qué trae el combo.');
  if (e.target.id === 'fx') { if (confirm(`¿Seguro? ${$('x-ver').textContent}`) && await mandar('precios', pedidoPrecios(), 'Precios cambiados')) $('dlg').close(); return; }
  if (e.target.id === 'fc') { if (await mandar('clave', { clave: val('c-clave') }, 'Clave de cocina guardada')) { $('v').innerHTML = ''; pintar(); } return; }
  if (e.target.id === 'fp') { const v = D.productos.find(p => p.id === e.target.dataset.id); if (await mandar('producto', { id: v?.id, on: v?.on ?? true, nombre: val('f-nombre'), precio: +val('f-precio').replace(/\D/g, ''), desc: val('f-desc'), cat: val('f-cat'), dibujo: val('f-dibujo'), color: val('f-usa') ? val('f-color') : '', destacado: val('f-dest'), foto, antes: +val('f-antes').replace(/\D/g, ''), etiquetas: [...document.querySelectorAll('[name=eti]:checked')].map(x => x.value), opciones: { titulo: val('f-optit'), lista: lineas('ops').map(x => ({ nombre: x.nombre, precio: x.n })) }, extras: lineas('ext').map(x => ({ nombre: x.nombre, precio: x.n })), combo: leerCombo() }, 'Guardado')) $('dlg').close(); }
});
addEventListener('beforeunload', e => { if (sucio) e.preventDefault(); });
partir();
