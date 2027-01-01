import { $, esc, money, api, enVivo, hora, ESTADOS, PAGOS, TEMAS, ETIQUETAS, ponerTema, conCapas, mini, gigante, flotantes, colores, tinta, urlFoto } from './comun.js';

const leer = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const anotar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const Q = new URLSearchParams(location.search);
let M = null, carro = leer('carro', []), datos = leer('datos', {}), mios = leer('mios', []), P = {}, actual = null, abierto = false, dir = 1;
let vista = null, el = null, clave = leer('clave', ''), enviando = false, dividir = 2, viendo = '', corta, tt, cupon = null, editando = -1, nota = 0, pct = 0, K = null, premio = false;
const mesaQR = +Q.get('mesa') || 0;

const prod = id => M.productos.find(p => p.id === id);
const extrasDe = l => (prod(l.id)?.extras || []).filter(e => l.extras.includes(e.nombre));
const opDe = l => prod(l.id)?.opciones.lista.find(o => o.nombre === l.op);
const precio = l => (prod(l.id)?.precio || 0) + (opDe(l)?.precio || 0) + extrasDe(l).reduce((a, e) => a + e.precio, 0);
const sirve = l => { const p = prod(l.id); return p && p.on && (p.opciones.lista.length ? !!opDe(l) : !l.op) && l.extras.every(n => p.extras.some(e => e.nombre === n)); };
const subtotal = () => carro.filter(sirve).reduce((a, l) => a + precio(l) * l.n, 0);
const cantidad = () => carro.reduce((a, l) => a + l.n, 0);
const parecido = p => { const A = M.productos.filter(z => z.on && z.id !== p.id), C = A.filter(z => z.cat === p.cat); return (C.length ? C : A).sort((a, b) => Math.abs(a.precio - p.precio) - Math.abs(b.precio - p.precio))[0]; };
const avisar = t => { $('toast').hidden = false; $('toast').textContent = t; clearTimeout(tt); tt = setTimeout(() => $('toast').hidden = true, 3500); };
// la clave identifica este pedido: si se corta internet y se reintenta, no se duplica
const cambioCarro = () => { anotar('carro', carro); clave = ''; anotar('clave', ''); barra(); otraVez(); document.querySelectorAll('.pr .mas').forEach(b => { const n = carro.filter(l => l.id === b.dataset.id).reduce((a, l) => a + l.n, 0); b.textContent = n || '+'; b.classList.toggle('hay', !!n); }); };
const nuevaClave = () => crypto.randomUUID?.() || [...crypto.getRandomValues(new Uint8Array(16))].map(v => v.toString(16).padStart(2, '0')).join('');

/* ---- carta ---- */
/** Fotos y promos que sube el local. */
function pintarPortadas() {
  const L = M.tienda.portadas || [];
  $('portadas').hidden = !L.length;
  $('portadas').innerHTML = L.map(x => `<article class="pt${x.foto ? '' : ' sola'}">${x.foto ? `<img src="${urlFoto(x.foto)}" alt="${esc(x.titulo || 'Foto de ' + M.tienda.nombre)}">` : ''}${x.titulo || x.texto ? `<div>${x.titulo ? `<strong>${esc(x.titulo)}</strong>` : ''}${x.texto ? `<span>${esc(x.texto)}</span>` : ''}</div>` : ''}</article>`).join('');
}
function pintar() {
  pintarPortadas();
  const t = M.tienda, S = document.documentElement.style;
  document.title = t.nombre; $('nom').textContent = t.nombre;
  const T = ponerTema(t.tema), c = t.color || T.c;
  for (const k of ['bg', 'sf', 'ink', 'mut', 'ln', 'ac']) S.setProperty('--' + k, T[k]);
  S.setProperty('--c', c); S.setProperty('--on', tinta(c)); S.colorScheme = tinta(T.bg) === '#fff' ? 'dark' : 'light';
  $('icono').href = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="${c}"/><text x="32" y="46" text-anchor="middle" font-family="Arial" font-weight="900" font-size="40" fill="${tinta(c)}">${esc(t.nombre[0] || '')}</text></svg>`);
  $('est').innerHTML = `<i class="${M.local.abierta ? 'si' : 'no'}"></i>${M.local.abierta ? 'Abierto' : 'Cerrado'}${M.nota ? ` · ★ ${String(M.nota.prom).replace('.', ',')} (${M.nota.n})` : ''}`;
  pintarDatos(); otraVez(); pintarPuntos();
  const av = !M.local.abierta ? M.local.motivo : t.aviso; $('aviso').hidden = !av; $('aviso').textContent = av;
  $('mis').hidden = !mios.length;
  const cats = [...new Set(M.productos.map(p => p.cat))];
  const top = M.top.map(prod).filter(p => p?.on);
  $('cats').innerHTML = (top.length > 1 ? '<a href="#top">Lo más pedido</a>' : '') + cats.map((c, i) => `<a href="#c${i}">${esc(c)}</a>`).join('');
  $('lista').innerHTML = (top.length > 1 ? `<section id="top"><h2>Lo más pedido</h2><div class="fila">${top.map(p => tarjeta(p, 1)).join('')}</div></section>` : '') + (cats.map((c, i) => `<section id="c${i}" class="cat"><h2>${esc(c)}</h2><div class="gr">${M.productos.filter(p => p.cat === c).map(p => tarjeta(p)).join('')}</div></section>`).join('') || '<p class="carga">Todavía no hay productos en la carta.</p>') + '<p id="nada" class="carga" hidden></p>';
  filtrar(); espiar();
  $('pie').innerHTML = `<p><strong>${esc(t.nombre)}</strong>${t.frase ? '. ' + esc(t.frase) : ''}</p>${t.direccion ? `<p><a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(t.direccion)}" target="_blank" rel="noopener">${esc(t.direccion)}</a></p>` : ''}${horario(t.horario)}${t.instagram ? `<p><a href="https://www.instagram.com/${esc(t.instagram)}" target="_blank" rel="noopener">Instagram @${esc(t.instagram)}</a></p>` : ''}${t.whatsapp ? `<p><a href="https://wa.me/${t.whatsapp}" target="_blank" rel="noopener">WhatsApp +${t.whatsapp}</a></p>` : ''}<p>Usamos tu nombre, teléfono y dirección solo para entregar tu pedido.</p>`;
  heroe(); barra();
}
const valor = p => `${p.antes ? `<s>${money(p.antes)}</s> ` : ''}${p.opciones.lista.some(o => o.precio) ? '<small class="ds">Desde</small> ' : ''}<b>${money(p.precio + (p.opciones.lista.length ? Math.min(...p.opciones.lista.map(o => o.precio)) : 0))}</b>`;
const etiquetas = p => (p.antes ? [`-${Math.round((1 - p.precio / p.antes) * 100)}%`] : []).concat(p.etiquetas.map(e => ETIQUETAS[e])).map(e => `<span class="eq">${e}</span>`).join('');
function tarjeta(p, alta) {
  const n = carro.filter(l => l.id === p.id).reduce((a, l) => a + l.n, 0), eq = etiquetas(p);
  return `<article class="pr${alta ? ' alta' : ''}${p.on ? '' : ' no'}"><span class="im" style="--x:${colores(p)[0]}">${mini(p)}${p.on ? '' : '<span class="st">SIN STOCK</span>'}</span><div><strong>${esc(p.nombre)}</strong>${alta ? '' : `<small>${esc(p.desc)}</small>`}${eq && !alta ? `<span class="eqs">${eq}</span>` : ''}<span class="va">${valor(p)}</span></div><button class="ver" data-ver="${esc(p.id)}"${p.on ? '' : ' aria-disabled="true"'} aria-label="${esc(p.nombre)}, ${money(p.precio)}${p.on ? '' : ', sin stock'}"></button>${p.on ? `<button class="mas${n ? ' hay' : ''}" data-a="rapido" data-id="${esc(p.id)}" aria-label="Agregar ${esc(p.nombre)}${n ? `, llevas ${n}` : ''}">${n || '+'}</button>` : ''}</article>`;
}
/** Costos y tiempos a la vista antes de empezar: nadie se lleva sorpresas al pagar. */
function pintarDatos() {
  const t = M.tienda, zs = t.zonas.map(z => z.costo), mn = Math.min(...zs), D = [];
  if (t.retiro) D.push(['Retiro', `${t.minutos} min`]);
  if (t.delivery) { D.push(['Delivery', `${t.minutosDelivery} min`]); D.push(['Envío', `${zs.some(z => z !== mn) ? 'desde ' : ''}${mn ? money(mn) : 'gratis'}`]); if (t.gratisDesde) D.push(['Envío gratis', `desde ${money(t.gratisDesde)}`]); if (t.minimo) D.push(['Mínimo delivery', money(t.minimo)]); }
  if (mesaQR && t.mesa && mesaQR <= t.mesas) D.splice(0, 9, ['Estás en la', `mesa ${mesaQR}`], ['Te llega en', `${t.minutos} min`]);
  $('datos').innerHTML = D.map(d => `<li>${d[0]} <b>${d[1]}</b></li>`).join('');
}
function otraVez() {
  const L = leer('ultimo', []).filter(sirve), ya = !L.length || carro.length;
  $('otra').innerHTML = ya ? '' : `<div><span><strong>¿Lo mismo de la otra vez?</strong><small>${esc(L.map(l => `${l.n} × ${prod(l.id).nombre}`).join(', '))}</small></span><button data-a="repetir">Repetir por ${money(L.reduce((a, l) => a + precio(l) * l.n, 0))}</button></div>`;
}
/* ---- tarjeta de puntos ---- */
const timbres = () => { const m = M.tienda.puntosMeta, n = K ? Math.min(K.puntos, m) : 0; return `<span class="tim" style="--n:${m > 12 ? 10 : Math.ceil(m / (m > 6 ? 2 : 1))}" role="img" aria-label="${n} de ${m} puntos">${Array.from({ length: m }, (_, i) => `<i class="${i < n ? 'si' : ''}">${i < n ? '✓' : i + 1}</i>`).join('')}</span>`; };
const gano = () => !!K && K.puntos >= M.tienda.puntosMeta;
const lleva = () => gano() ? `Ya ganaste: ${esc(M.tienda.puntosPremio)}` : K ? `Te ${M.tienda.puntosMeta - K.puntos === 1 ? 'falta 1 punto' : `faltan ${M.tienda.puntosMeta - K.puntos} puntos`} para ${esc(M.tienda.puntosPremio)}` : `Junta ${M.tienda.puntosMeta} puntos y gana ${esc(M.tienda.puntosPremio)}`;
function pintarPuntos() {
  $('puntos').hidden = !M.tienda.puntos; if (!M.tienda.puntos) return;
  $('puntos').innerHTML = `<div><span><strong>${lleva()}</strong><small>${K ? 'Sumas uno cada día que compras' : 'Tarjeta gratis, sin registrarte'}</small></span>${timbres()}<button data-a="puntos">${K ? 'Ver mi tarjeta' : 'Quiero mi tarjeta'}</button></div>`;
}
async function traerTarjeta() {
  const id = leer('tarjeta', ''); if (!M?.tienda.puntos || !id) return;
  try { const n = await api('tarjeta/' + id), cambio = JSON.stringify(n) !== JSON.stringify(K); K = n; if (cambio) { pintarPuntos(); if (vista === 'puntos') verPuntos(); } } catch (e) { if (e.codigo === 404) { K = null; anotar('tarjeta', ''); pintarPuntos(); } }
}
async function crearTarjeta() { if (!K) { K = await api('tarjeta', {}); anotar('tarjeta', K.id); pintarPuntos(); } return K; }
const pideQR = () => window.qrcode ? Promise.resolve() : new Promise((r, j) => { const s = document.createElement('script'); s.src = 'qrcode.js'; s.onload = r; s.onerror = j; document.head.append(s); });
async function verPuntos() {
  try { await crearTarjeta(); await pideQR(); } catch (e) { return avisar(e.message || 'No hay conexión. Intenta de nuevo.'); }
  const t = M.tienda, q = window.qrcode(0, 'M'), ios = /iPhone|iPad/.test(navigator.userAgent) || navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent), and = /Android/.test(navigator.userAgent); q.addData(K.corto); q.make();
  const g = M.wallet.google && !ios, a = M.wallet.apple && !and;
  mostrar('puntos', `${cab('Tu tarjeta')}<div class="tarj"><strong>${esc(t.nombre)}</strong>${timbres()}<p>${lleva()}</p><div class="qr">${q.createSvgTag({ cellSize: 5, margin: 8, scalable: true })}</div><b>${esc(K.corto)}</b></div>
  ${g ? '<button class="wal" data-a="google">Guardar en Google Wallet</button>' : ''}${a ? `<a class="wal" href="/api/tarjeta/${K.id}/apple">Guardar en Apple Wallet</a>` : ''}${(g || a) && t.lat ? '<p class="chico">Si la guardas, tu celular puede avisarte cuando pases cerca del local. Tu ubicación no sale de tu teléfono hacia la tienda.</p>' : ''}
  <h3>Cómo funciona</h3><p>Ganas un punto cada día que compras${t.puntosMinimo ? ` ${money(t.puntosMinimo)} o más` : ''}, aquí o en el local mostrando este código. Con ${t.puntosMeta} puntos, el premio se usa al pagar tu pedido.</p>${g || a ? '' : '<p>La tarjeta queda guardada en este celular.</p>'}`);
}
const simple = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function filtrar() {
  const q = simple($('busca').value.trim()).split(/\s+/).filter(Boolean); let n = 0;
  document.querySelectorAll('.cat').forEach(s => { let k = 0; s.querySelectorAll('.pr').forEach(c => { const p = prod(c.querySelector('.ver').dataset.ver), t = simple([p.nombre, p.desc, p.cat, ...p.etiquetas.map(e => ETIQUETAS[e])].join(' ')), si = q.every(w => t.includes(w) || t.includes(w.replace(/s$/, ''))); c.hidden = !si; k += si; }); s.hidden = !k; n += k; });
  if ($('top')) $('top').hidden = !!q.length;
  $('nada').hidden = !!n || !M.productos.length; $('nada').textContent = `No encontramos “${$('busca').value.trim()}” en la carta.`;
}
let ojo; function espiar() {
  ojo?.disconnect(); ojo = new IntersectionObserver(E => { for (const e of E) if (e.isIntersecting) { const a = $('cats').querySelector(`[href="#${e.target.id}"]`); $('cats').querySelectorAll('[aria-current]').forEach(x => x.removeAttribute('aria-current')); if (a) { a.setAttribute('aria-current', 'true'); $('cats').scrollTo({ left: a.offsetLeft - 16, behavior: 'smooth' }); } } }, { rootMargin: '-25% 0px -70% 0px' });
  document.querySelectorAll('#lista section').forEach(x => ojo.observe(x));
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
  const [b, w] = colores(p), S = document.documentElement.style, pl = $('plato'), capas = conCapas(p); if (!capas) abierto = false;
  const dib = capas && (abierto || !p.foto), k = p.id + p.foto + p.dibujo + dib;
  actual = p.id; S.setProperty('--b', b); S.setProperty('--w', w); S.setProperty('--dir', dir);
  const W = p.nombre.split(/\s+/).sort((x, y) => y.length - x.length)[0].replace(/^./, c => c.toUpperCase());
  $('palabra').textContent = W; $('palabra').style.fontSize = innerWidth > 760 ? `min(${Math.min(15, 88 / (W.length * .84))}vw,150px)` : `${Math.min(17, 90 / (W.length * .84))}vw`;
  if (pl._k !== k) {
    const primera = !pl._k; pl._k = k; pl.classList.remove('in');
    pl.innerHTML = flotantes({ ...p, foto: dib ? '' : p.foto }).map((f, i) => { const q = [[4, 22], [9, 62], [19, 2], [74, 5], [86, 30], [83, 66]][i]; return `<span class="fl" style="left:${q[0]}%;top:${q[1]}%;animation-delay:-${i * 1.3}s">${f}</span>`; }).join('') + gigante(p, dib);
    if (!primera) { void pl.offsetWidth; pl.classList.add('in'); }
  }
  $('hero').classList.toggle('opn', abierto);
  if (abierto) void pl.offsetWidth; // parte armada y se abre
  pl.querySelectorAll('[data-a]').forEach(g => g.style.transform = abierto ? g.dataset.b : g.dataset.a);
  $('info').innerHTML = `<h2>${esc(p.nombre)}</h2><p>${esc(p.desc)}</p><div>${valor(p)}</div><button data-ver="${esc(p.id)}">Pedir</button>`;
  $('flechas').innerHTML = `${capas ? `<button class="gh" data-a="capas">${abierto ? 'Cerrar' : 'Ver por dentro'}</button>` : '<span></span>'}<span style="display:flex;gap:8px"><button class="gh ar" data-a="ant" aria-label="Anterior">←</button><button class="gh ar" data-a="sig" aria-label="Siguiente">→</button></span>`;
}
function mover(d) { const V = vitrina(), i = V.findIndex(p => p.id === actual); if (!V.length) return; dir = d; abierto = false; actual = V[(i + d + V.length) % V.length].id; heroe(); }
function barra() { const n = cantidad(); $('barra').hidden = !n; if (n) $('barra').innerHTML = `<span>Ver mi pedido (${n})</span><span>${money(subtotal())}</span>`; }

/* ---- hoja: producto, carro, datos, pedido ---- */
const cab = t => `<header><h2 id="ht">${t}</h2><button class="gh" data-a="x">Cerrar</button></header>`;
function mostrar(v, h) { const nueva = vista !== v; vista = v; $('hc').innerHTML = h; if (!$('hoja').open) $('hoja').showModal(); if (nueva) $('hoja').scrollTop = 0; }
function cerrar() { corta?.(); corta = null; vista = null; if ($('hoja').open) $('hoja').close(); if (Q.has('pedido')) { Q.delete('pedido'); history.replaceState(null, '', location.pathname + (Q.size ? '?' + Q : '')); } }

function verProducto(id, i = -1) {
  const p = prod(id); if (!p) return;
  if (!p.on) { const s = parecido(p); return avisar(`${p.nombre} se acabó.${s ? ` Prueba ${s.nombre}.` : ''}`); }
  const O = p.opciones.lista; editando = i;
  el = i >= 0 ? structuredClone(carro[i]) : { id, n: 1, extras: [], nota: '' };
  if (O.length && !opDe(el)) el.op = O[0].nombre; if (!O.length) delete el.op;
  vista = ''; mostrar('producto', `${cab(esc(p.nombre))}<div class="foto" style="--x:${colores(p)[0]}">${mini(p)}</div><p>${esc(p.desc)}</p><p class="eqs">${etiquetas(p)}</p>${p.combo?.length ? `<h3>Incluye</h3><ul>${p.combo.map(x => `<li>${x.n} × ${esc(prod(x.id)?.nombre || '')}</li>`).join('')}</ul>` : ''}${O.length ? `<h3>${esc(p.opciones.titulo)}</h3>${O.map(o => `<label class="op"><input type="radio" name="op" value="${esc(o.nombre)}"${o.nombre === el.op ? ' checked' : ''}><span>${esc(o.nombre)}</span><b>${money(p.precio + o.precio)}</b></label>`).join('')}` : ''}${p.extras.length ? `<h3>Agrégale algo</h3>${p.extras.map((e, k) => `<label class="op"><input type="checkbox" data-ex="${k}"${el.extras.includes(e.nombre) ? ' checked' : ''}><span>${esc(e.nombre)}</span><b>+ ${money(e.precio)}</b></label>`).join('')}` : ''}<h3>¿Alguna indicación?</h3><label class="cp"><input id="pnota" maxlength="140" placeholder="Ej.: sin cebolla" aria-label="Indicaciones" value="${esc(el.nota)}"></label><div class="fin"><span class="cant"><button class="gh" data-a="n-" aria-label="Quitar uno">−</button><b id="pn">1</b><button class="gh" data-a="n+" aria-label="Agregar uno">+</button></span><button class="ppal" data-a="agregar" id="pb"></button></div>`);
  precioHoja();
}
const precioHoja = () => { $('pn').textContent = el.n; $('pb').textContent = `${editando >= 0 ? 'Guardar' : 'Agregar'} ${money(precio(el) * el.n)}`; };

function verCarro() {
  const s = subtotal(), malo = carro.some(l => !sirve(l)), cs = new Set(carro.map(l => prod(l.id)?.cat)), ex = vitrina().filter(p => !carro.some(l => l.id === p.id) && (!cs.has(p.cat) || /acompa|bebida|postre|dulce|salsa/i.test(p.cat))).sort((a, b) => cs.has(a.cat) - cs.has(b.cat) || (M.top.indexOf(a.id) + 1 || 99) - (M.top.indexOf(b.id) + 1 || 99)).slice(0, 4), g = M.tienda.delivery && M.tienda.gratisDesde;
  mostrar('carro', cab('Tu pedido') + (carro.map((l, i) => {
    const p = prod(l.id), ok = sirve(l), q = !ok && p && parecido(p);
    return `<div class="ln"><div><span><strong>${esc(p?.nombre || 'Producto')}</strong>${l.op || l.extras.length ? `<small>${esc([l.op, ...l.extras].filter(Boolean).join(', '))}</small>` : ''}${l.nota ? `<small>“${esc(l.nota)}”</small>` : ''}</span><b>${ok ? money(precio(l) * l.n) : ''}</b></div>${ok ? `<div><span class="cant"><button class="gh" data-a="c-" data-i="${i}" aria-label="Quitar uno">−</button><b>${l.n}</b><button class="gh" data-a="c+" data-i="${i}" aria-label="Agregar uno">+</button></span><button class="tx" data-a="editar" data-i="${i}">Editar</button></div>` : `<p class="er">Ya no está disponible.</p><div>${q ? `<button data-a="cambiar" data-i="${i}">Cambiar por ${esc(q.nombre)}</button>` : ''}<button class="gh" data-a="quitar" data-i="${i}">Quitar</button></div>`}</div>`;
  }).join('') || '<p>Aún no agregas nada.</p>') + (carro.length && g ? `<div class="gra"><span>${s >= g ? 'El envío te sale gratis' : `Te faltan ${money(g - s)} para el envío gratis`}</span><i style="--p:${Math.min(100, s / g * 100)}%"></i></div>` : '') + (carro.length && ex.length ? `<h3>¿Le sumas algo?</h3><div class="sug">${ex.map(p => `<button data-a="sumar" data-id="${esc(p.id)}"><span class="im" style="--x:${colores(p)[0]}">${mini(p)}</span><span>${esc(p.nombre)}</span><b>+ ${money(p.precio)}</b></button>`).join('')}</div>` : '') + (carro.length ? `<div class="sm t"><span>Subtotal</span><span>${money(s)}</span></div>${M.local.abierta ? '' : `<p class="er">${esc(M.local.motivo)}</p>`}<button class="ppal" data-a="datos"${malo || !M.local.abierta ? ' disabled' : ''}>Continuar</button>` : ''));
}

const envio = () => datos.tipo !== 'delivery' ? 0 : M.tienda.gratisDesde && subtotal() >= M.tienda.gratisDesde ? 0 : M.tienda.zonas.find(z => z.id === datos.zona)?.costo || 0;
const usaPremio = () => premio && gano() && M.tienda.puntos && datos.pago !== 'online';
const rebaja = () => usaPremio() ? Math.min(subtotal(), M.tienda.puntosValor) : !cupon || subtotal() < cupon.minimo ? 0 : Math.min(subtotal(), cupon.tipo === 'pct' ? Math.round(subtotal() * cupon.valor / 100) : cupon.valor);
const propina = () => M.tienda.propina && datos.tipo !== 'retiro' ? Math.round((subtotal() - rebaja()) * pct / 100) : 0;
const total = () => subtotal() - rebaja() + envio() + propina();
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
  ${t.propina && k !== 'retiro' ? `<h3>¿Quieres dejar propina?</h3><div class="tres">${[0, 5, 10, 15].map(x => `<label class="op"><input type="radio" name="propina" value="${x}"${x === pct ? ' checked' : ''}>${x ? x + '%' : 'No'}</label>`).join('')}</div>` : ''}
  ${t.puntos && gano() && datos.pago !== 'online' ? `<h3>Tu tarjeta de puntos</h3><label class="op"><input type="checkbox" name="premio"${premio ? ' checked' : ''}><span>Usar mi premio: ${esc(t.puntosPremio)}<small>Descuenta hasta ${money(t.puntosValor)} de este pedido</small></span></label>` : ''}
  ${usaPremio() ? '' : '<h3>¿Tienes un cupón?</h3>'}${usaPremio() ? '' : cupon ? `<div class="cu"><span><strong>${esc(cupon.codigo)}</strong> ${rebaja() ? 'aplicado' : `es desde ${money(cupon.minimo)}`}</span><button type="button" class="tx" data-a="sincupon">Quitar</button></div>` : '<div class="cu"><input id="cup" maxlength="20" autocapitalize="characters" autocomplete="off" placeholder="Código" aria-label="Código del cupón"><button type="button" class="gh" data-a="cupon">Aplicar</button></div><div id="cuer" role="alert"></div>'}
  <h3>Resumen</h3><div class="sm"><span>Subtotal</span><span>${money(subtotal())}</span></div>${rebaja() ? `<div class="sm ah"><span>${usaPremio() ? `Premio: ${esc(t.puntosPremio)}` : `Cupón ${esc(cupon.codigo)}`}</span><span>−${money(rebaja())}</span></div>` : ''}${k === 'delivery' ? `<div class="sm"><span>Envío</span><span>${datos.zona ? envio() ? money(envio()) : 'Gratis' : 'Elige tu zona'}</span></div>` : ''}${propina() ? `<div class="sm"><span>Propina</span><span>${money(propina())}</span></div>` : ''}<div class="sm t"><span>Total</span><span>${money(total())}</span></div>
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
    const o = await api('pedido', { ...datos, mesa: +datos.mesa, vuelto: datos.pago === 'efectivo' ? +String(datos.vuelto || '').replace(/\D/g, '') : 0, clave, tarjeta: K?.id || '', premio: usaPremio(), cupon: rebaja() && !usaPremio() ? cupon.codigo : '', propina: propina() ? pct : 0, total: total(), items: carro.map(({ id, n, extras, nota, op }) => ({ id, n, extras, nota, op })) });
    enviando = false; mios = [o.id, ...mios.filter(i => i !== o.id)].slice(0, 20); anotar('mios', mios); P[o.id] = o;
    anotar('ultimo', carro); cupon = null; pct = 0; premio = false; traerTarjeta();
    if (o.estado === 'pago' && o.link) { location.href = o.link; return; }
    carro = []; datos.nota = datos.vuelto = ''; cambioCarro(); $('mis').hidden = false; seguir(o.id);
  } catch (e) {
    enviando = false;
    if (e.red) return verDatos('No hay conexión. Tu pedido no se perdió: toca de nuevo y no se va a duplicar.');
    clave = ''; anotar('clave', '');
    if (e.agotados || e.cambio || e.cerrada) await cargar();
    if (e.agotados) { verCarro(); return avisar(e.message); }
    if (e.cupon) cupon = null;
    if (e.premio) { premio = false; await traerTarjeta(); }
    verDatos(e.message);
  }
}

/* ---- seguimiento ---- */
function seguir(id) {
  corta?.(); vista = null; let vivo = true; // si se cierra la hoja, una respuesta atrasada no la vuelve a abrir
  const traer = async () => { try { const o = await api('pedido/' + id); P[id] = o; if (o.sellado && o.estado === 'entregado') await traerTarjeta(); if (vivo && !document.activeElement?.matches('#otxt')) verPedido(id); } catch (e) { if (vivo && e.codigo === 404) { mios = mios.filter(i => i !== id); anotar('mios', mios); cerrar(); avisar(e.message); } } };
  if (P[id]) verPedido(id); else mostrar('pedido', cab('Tu pedido') + '<p>Cargando…</p>');
  const fin = enVivo(id, traer); corta = () => { vivo = false; fin(); };
}
function verPedido(id) {
  viendo = id;
  const o = P[id], t = M.tienda, F = ['nuevo', 'preparando', 'listo', ...(o.tipo === 'delivery' ? ['camino'] : []), 'entregado'], i = F.indexOf(o.estado);
  const lineas = o.items.map(x => `<div class="sm"><span>${x.n} × ${esc(x.nombre)}${x.incluye ? ` <small>(${esc(x.incluye.join(', '))})</small>` : ''}${x.extras.length ? ` <small>(${esc(x.extras.join(', '))})</small>` : ''}</span><span>${money(x.precio * x.n)}</span></div>`).join('');
  const wa = t.whatsapp && o.estado !== 'pago' && `https://wa.me/${t.whatsapp}?text=${encodeURIComponent(textoWa(o))}`;
  mostrar('pedido', cab(`Pedido ${o.num}`) + (o.estado === 'pago' ? `<p class="nt">Falta el pago. Apenas se confirme, el local empieza a prepararlo.</p><a class="bt" href="${esc(o.link || '')}">Pagar ${money(o.total)}</a><button class="gh" style="width:100%;margin-top:8px" data-a="verificar" data-id="${id}">Ya pagué</button>`
    : o.estado === 'rechazado' ? `<p class="er">El local no pudo tomar tu pedido.${o.motivo ? ' ' + esc(o.motivo) : ''}${o.pagado ? ' Te contactarán para devolver tu pago.' : ''}</p>`
      : `<ul class="ps">${F.map((f, k) => `<li class="${k <= i ? 'ok' : ''}${k === i ? ' ya' : ''}"${k === i ? ' aria-current="step"' : ''}>${f === 'entregado' && o.tipo === 'retiro' ? 'Retirado' : f === 'listo' && o.tipo === 'retiro' ? 'Listo para retirar' : ESTADOS[f]}</li>`).join('')}</ul>${o.estimada && !['entregado', 'listo'].includes(o.estado) ? `<p class="hr">${o.tipo === 'delivery' ? 'Llega' : 'Está listo'} cerca de las <b>${hora(o.estimada)}</b></p>` : ''}${(o.estado === 'entregado' ? opinar(o) : '') + sello(o)}`)
    + `<p>${o.tipo === 'mesa' ? `Mesa ${o.mesa}` : o.tipo === 'delivery' ? `Va a ${esc(o.direccion)}` : `Retiras en ${esc(t.direccion || 'el local')}`}${o.hora ? `, a las ${esc(o.hora)}` : ''}. Pedido a las ${hora(o.t)}.</p><h3>Detalle</h3>${lineas}${o.descuento ? `<div class="sm ah"><span>${o.premio ? `Premio: ${esc(o.premio)}` : `Cupón ${esc(o.cupon)}`}</span><span>−${money(o.descuento)}</span></div>` : ''}${o.tipo === 'delivery' ? `<div class="sm"><span>Envío</span><span>${o.envio ? money(o.envio) : 'Gratis'}</span></div>` : ''}${o.propina ? `<div class="sm"><span>Propina</span><span>${money(o.propina)}</span></div>` : ''}<div class="sm t"><span>Total</span><span>${money(o.total)}</span></div><p>${PAGOS[o.pago]}${o.pagado ? ', pagado' : ''}</p>`
    + (o.pago === 'transferencia' && !o.pagado && t.datosTransferencia && o.estado !== 'rechazado' ? `<div class="nt"><strong>Transfiere ${money(o.total)} a:</strong>\n${esc(t.datosTransferencia)}\nEn el comentario pon: Pedido ${o.num}</div>` : '')
    + (o.tipo === 'mesa' && !['pago', 'rechazado'].includes(o.estado) ? mesaHtml(o) : '')
    + (wa ? `<a class="bt" href="${esc(wa)}" target="_blank" rel="noopener">Enviarlo también por WhatsApp</a>` : ''));
}
const sello = o => !M.tienda.puntos ? '' : o.tarjeta ? o.sellado === 1 && K ? `<div class="nt">Sumaste un punto. ${lleva()}.</div>` : '' : `<div class="nt" style="display:flex;justify-content:space-between;align-items:center;gap:10px"><span>Suma un punto con este pedido y gana ${esc(M.tienda.puntosPremio)}</span><button data-a="sumarpunto" data-id="${o.id}">Sumar</button></div>`;
const opinar = o => o.estrellas ? `<p class="nt">Gracias por tu opinión: ${'★'.repeat(o.estrellas)}</p>` : `<div class="opi"><strong>¿Qué tal estuvo?</strong><div>${[1, 2, 3, 4, 5].map(n => `<button class="${n <= nota ? 'on' : ''}" data-a="estrella" data-n="${n}" aria-label="${n} de 5"${n === nota ? ' aria-pressed="true"' : ''}>★</button>`).join('')}</div>${nota ? `<label class="cp"><input id="otxt" maxlength="300" placeholder="Cuéntale al local (opcional)" aria-label="Comentario"></label><button data-a="opinar" data-id="${o.id}">Enviar</button>` : ''}</div>`;
function mesaHtml(o) {
  const A = mios.map(i => P[i]).filter(x => x && x.tipo === 'mesa' && x.mesa === o.mesa && !x.pagado && !['pago', 'rechazado'].includes(x.estado) && Date.now() - x.t < 432e5), T = A.reduce((a, x) => a + x.total, 0);
  return `<div class="nt" style="white-space:normal"><div class="sm"><strong>Lo que has pedido en la mesa ${o.mesa}</strong><strong>${money(T)}</strong></div><div class="sm" style="align-items:center"><span class="cant">Entre <button class="gh" data-a="d-" aria-label="Menos personas">−</button><b>${dividir}</b><button class="gh" data-a="d+" aria-label="Más personas">+</button></span><b style="font-size:21px">${money(Math.ceil(T / dividir))} c/u</b></div></div><div class="fin"><button class="gh" data-a="x">Pedir algo más</button><button data-a="cuenta" data-id="${o.id}"${o.cuenta ? ' disabled' : ''}>${o.cuenta ? 'Cuenta pedida' : 'Pedir la cuenta'}</button></div>`;
}
const textoWa = o => [`Hola, hice el pedido ${o.num}`, ...o.items.map(x => `${x.n} x ${x.nombre}${x.extras.length ? ` (${x.extras.join(', ')})` : ''}${x.nota ? `, ${x.nota}` : ''}`), o.descuento && `${o.premio ? 'Premio ' + o.premio : 'Cupón ' + o.cupon}: -${money(o.descuento)}`, o.propina && `Propina: ${money(o.propina)}`, `Total: ${money(o.total)} (${PAGOS[o.pago]})`, o.tipo === 'mesa' ? `Mesa ${o.mesa}` : o.tipo === 'delivery' ? `Delivery a ${o.direccion}${o.referencia ? `, ${o.referencia}` : ''} (${o.zona})` : 'Retiro en el local', o.hora && `Para las ${o.hora}`, o.nombre && `Nombre: ${o.nombre}`, o.nota && `Comentario: ${o.nota}`].filter(Boolean).join('\n');
async function verMios() {
  mostrar('mios', cab('Mis pedidos') + '<p>Cargando…</p>');
  await Promise.all(mios.slice(0, 10).map(async i => { try { P[i] = await api('pedido/' + i); } catch {} }));
  if (vista === 'mios') mostrar('mios', cab('Mis pedidos') + (mios.filter(i => P[i]).map(i => `<button class="pe" data-a="seguir" data-id="${i}"><span>Pedido ${P[i].num}</span><span>${ESTADOS[P[i].estado]}</span></button>`).join('') || '<p>No pudimos cargar tus pedidos.</p>'));
}

/* ---- eventos ---- */
const linea = (p, n = 1) => ({ id: p.id, n, extras: [], nota: '', ...(p.opciones.lista.length ? { op: p.opciones.lista[0].nombre } : {}) });
function meter(x) { const i = carro.find(l => l.id === x.id && l.nota === x.nota && l.op === x.op && l.extras.join() === x.extras.join()); if (i) i.n = Math.min(30, i.n + x.n); else carro.push(x); cambioCarro(); }
const A = {
  x: cerrar, carro: verCarro, sig: () => mover(1), ant: () => mover(-1), capas: () => { abierto = !abierto; heroe(); },
  'n+': () => { el.n = Math.min(30, el.n + 1); precioHoja(); }, 'n-': () => { el.n = Math.max(1, el.n - 1); precioHoja(); },
  agregar: () => { el.nota = $('pnota').value.trim(); if (editando >= 0) { carro[editando] = el; cambioCarro(); return verCarro(); } meter(el); cerrar(); avisar('Agregado a tu pedido'); },
  rapido: d => { const p = prod(d.id); if (p.opciones.lista.length || p.extras.length) return verProducto(d.id); meter({ id: d.id, n: 1, extras: [], nota: '' }); avisar(`${p.nombre} agregado`); },
  editar: d => verProducto(carro[d.i].id, +d.i), repetir: () => { carro = leer('ultimo', []).filter(sirve); cambioCarro(); verCarro(); },
  cupon: async () => { const c = $('cup').value.trim(); if (!c) return $('cup').focus(); try { cupon = await api('cupon', { codigo: c, subtotal: subtotal() }); clave = ''; verDatos(); avisar('Cupón aplicado'); } catch (e) { $('cuer').innerHTML = `<p class="er">${esc(e.message)}</p>`; } },
  puntos: verPuntos, google: async () => { try { location.href = (await api(`tarjeta/${K.id}/google`, {})).link; } catch (e) { avisar(e.message); } },
  sumarpunto: async d => { try { await crearTarjeta(); P[d.id] = await api(`pedido/${d.id}/tarjeta`, { tarjeta: K.id }); await traerTarjeta(); verPedido(d.id); avisar(P[d.id].estado === 'entregado' ? 'Listo' : 'Sumarás tu punto cuando recibas el pedido'); } catch (e) { avisar(e.message); } },
  sincupon: () => { cupon = null; clave = ''; verDatos(); },
  estrella: d => { const t = $('otxt')?.value; nota = +d.n; verPedido(viendo); if (t) $('otxt').value = t; },
  opinar: async d => { try { P[d.id] = await api(`pedido/${d.id}/opinion`, { estrellas: nota, opinion: $('otxt').value }); nota = 0; verPedido(d.id); } catch (e) { avisar(e.message); } },
  'c+': d => { const l = carro[d.i]; l.n = Math.min(30, l.n + 1); cambioCarro(); verCarro(); }, 'c-': d => { if (--carro[d.i].n < 1) carro.splice(d.i, 1); cambioCarro(); verCarro(); },
  quitar: d => { carro.splice(d.i, 1); cambioCarro(); verCarro(); }, cambiar: d => { const l = carro[d.i], q = parecido(prod(l.id)); carro[d.i] = linea(q, l.n); cambioCarro(); verCarro(); },
  sumar: d => { carro.push(linea(prod(d.id))); cambioCarro(); verCarro(); }, datos: () => verDatos(),
  seguir: d => seguir(d.id), 'd+': () => { dividir = Math.min(30, dividir + 1); verPedido(viendo); }, 'd-': () => { dividir = Math.max(1, dividir - 1); verPedido(viendo); },
  cuenta: async d => { try { P[d.id] = await api(`pedido/${d.id}/cuenta`, {}); verPedido(d.id); avisar('Avisamos al local'); } catch (e) { avisar(e.message); } },
  verificar: async d => { try { P[d.id] = await api(`pedido/${d.id}/verificar`, {}); verPedido(d.id); if (P[d.id].estado === 'pago') avisar('El pago todavía no aparece. Espera un momento y prueba de nuevo.'); } catch (e) { avisar(e.message); } },
};
document.addEventListener('click', e => { const b = e.target.closest('[data-ver],[data-a]'); if (!b || b.tagName !== 'BUTTON') return; if (b.dataset.ver) verProducto(b.dataset.ver); else if (A[b.dataset.a]) { e.preventDefault(); A[b.dataset.a](b.dataset); } });
$('busca').oninput = () => { filtrar(); if ($('nav').getBoundingClientRect().top <= 0) $('lista').scrollIntoView(); }; $('barra').onclick = verCarro; $('mis').onclick = verMios;
$('hoja').addEventListener('close', () => { if (vista) cerrar(); }); $('hoja').addEventListener('click', e => { if (e.target === $('hoja')) cerrar(); });
$('hoja').addEventListener('submit', e => { e.preventDefault(); enviar(); });
$('hoja').addEventListener('input', e => { const t = e.target; if (t.dataset.d) datos[t.dataset.d] = t.value; });
$('hoja').addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.ex) { el.extras = prod(el.id).extras.filter((_, i) => $('hoja').querySelector(`[data-ex="${i}"]`)?.checked).map(x => x.nombre); precioHoja(); }
  if (t.name === 'premio') { premio = t.checked; clave = ''; verDatos(); $('hoja').querySelector('[name=premio]')?.focus({ preventScroll: true }); }
  if (t.name === 'op') { el.op = t.value; precioHoja(); }
  if (t.name === 'propina') { pct = +t.value; clave = ''; verDatos(); $('hoja').querySelector(`[name=propina][value="${pct}"]`)?.focus({ preventScroll: true }); }
  if (t.name === 'tipo' || t.name === 'pago') { datos[t.name] = t.value; clave = ''; verDatos(); $('hoja').querySelector(`[name=${t.name}][value=${t.value}]`)?.focus({ preventScroll: true }); }
  if (t.dataset.d === 'zona') { verDatos(); $('d-zona').focus({ preventScroll: true }); }
  if (t.dataset.d) clave = '';
});
let tx = null; $('hero').addEventListener('touchstart', e => tx = e.touches[0].clientX, { passive: true }); $('hero').addEventListener('touchend', e => { const d = e.changedTouches[0].clientX - tx; if (Math.abs(d) > 50) mover(d < 0 ? 1 : -1); });
addEventListener('resize', () => M && heroe());

async function cargar() {
  const antes = JSON.stringify(M && [M.productos, M.tienda, M.local.abierta, M.top, M.nota]);
  M = await api('menu'); ponerTema(M.tienda.tema); traerTarjeta();
  if (JSON.stringify([M.productos, M.tienda, M.local.abierta, M.top, M.nota]) !== antes) { pintar(); if (vista === 'carro') verCarro(); }
}
async function partir() {
  try { await cargar(); } catch (e) { $('lista').innerHTML = `<p class="carga">${esc(e.message)}</p>`; return setTimeout(partir, 4000); }
  enVivo('menu', () => cargar().catch(() => {})); setInterval(() => cargar().catch(() => {}), 60000);
  const id = Q.get('pedido');
  if (/^[a-z0-9]{20}$/.test(id || '')) { try { P[id] = await api(`pedido/${id}/verificar`, {}); } catch {} if (P[id]) { if (!mios.includes(id)) { mios.unshift(id); anotar('mios', mios); $('mis').hidden = false; } if (P[id].estado !== 'pago') { carro = []; cambioCarro(); } } seguir(id); }
}
partir();
