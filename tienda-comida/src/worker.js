import { DurableObject } from 'cloudflare:workers';
import { CONFIG, PRODUCTOS } from './inicial.js';
import { claseGoogle, hayApple, hayGoogle, linkGoogle, paseApple, puntosGoogle } from './wallet.js';
import { Falla, ahoraChile, buscarCupon, armarPedido, disponible, estadoLocal, limpiarConfig, limpiarProducto, nuevosPrecios, reordenar, texto } from './reglas.js';

const json = (d, status = 200, h = {}) => new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...h } });
const azar = n => { const L = 'abcdefghijkmnpqrstuvwxyz23456789'; return [...crypto.getRandomValues(new Uint8Array(n))].map(v => L[v % 32]).join(''); };
const hex = b => [...new Uint8Array(b)].map(v => v.toString(16).padStart(2, '0')).join('');
const enc = new TextEncoder();
const firmar = async (clave, dato) => hex(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', enc.encode(clave), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), enc.encode(dato)));
const iguales = (a, b) => { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; };
const SESION = 30 * 864e5;
// a qué estados se puede pasar desde cada uno
const PASOS = { pago: ['nuevo', 'rechazado'], nuevo: ['preparando', 'rechazado'], preparando: ['listo', 'rechazado'], listo: ['camino', 'entregado', 'preparando'], camino: ['entregado', 'listo'], entregado: ['listo'], rechazado: [] };

/** Al compartir el link por WhatsApp o Instagram se ve el nombre y la foto del local. */
async function portada(req, env, tienda) {
  const r = await env.ASSETS.fetch(req);
  if (r.status !== 200 || req.method !== 'GET') return r;
  let M; try { M = await (await tienda.fetch(new Request(new URL('/api/menu', req.url)))).json(); } catch { return r; }
  const t = M.tienda, o = new URL(req.url).origin, p = M.productos.find(z => z.destacado && z.foto) || M.productos.find(z => z.foto), desc = [t.frase, 'Mira la carta y pide en línea.'].filter(Boolean).join('. ');
  const meta = { 'og:title': t.nombre, 'og:description': desc, 'og:url': o + '/', ...(p ? { 'og:image': o + (p.foto.startsWith('ej-') ? `/ejemplo/${p.foto.slice(3)}.webp` : '/api/foto/' + p.foto) } : {}) };
  return new HTMLRewriter().on('title', { element: e => { e.setInnerContent(t.nombre); } }).on('meta[name=description]', { element: e => { e.setAttribute('content', desc); } })
    .on('head', { element: e => { for (const [k, v] of Object.entries(meta)) e.append(`<meta property="${k}" content="${v.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')}">`, { html: true }); } }).transform(r);
}

export default {
  fetch(req, env) {
    const tienda = env.TIENDA.get(env.TIENDA.idFromName('principal')), { pathname } = new URL(req.url);
    return pathname === '/' ? portada(req, env, tienda) : pathname.startsWith('/api/') ? tienda.fetch(req) : env.ASSETS.fetch(req);
  },
};

export class Tienda extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS config(k TEXT PRIMARY KEY, v TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS productos(id TEXT PRIMARY KEY, v TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS pedidos(id TEXT PRIMARY KEY, num INTEGER NOT NULL, clave TEXT UNIQUE, t INTEGER NOT NULL, dia TEXT NOT NULL, estado TEXT NOT NULL, total INTEGER NOT NULL, v TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS pedidos_dia ON pedidos(dia);
      CREATE INDEX IF NOT EXISTS pedidos_estado ON pedidos(estado);
      CREATE TABLE IF NOT EXISTS fotos(id TEXT PRIMARY KEY, tipo TEXT NOT NULL, datos BLOB NOT NULL);
      CREATE TABLE IF NOT EXISTS tarjetas(id TEXT PRIMARY KEY, corto TEXT UNIQUE NOT NULL, t INTEGER NOT NULL, puntos INTEGER NOT NULL DEFAULT 0, total INTEGER NOT NULL DEFAULT 0, premios INTEGER NOT NULL DEFAULT 0, ultimo TEXT NOT NULL DEFAULT '');
      CREATE TABLE IF NOT EXISTS usos(quien TEXT NOT NULL, t INTEGER NOT NULL);`);
    if (!this.fila("SELECT v FROM config WHERE k='tienda'")) {
      this.sql.exec("INSERT INTO config VALUES('tienda',?)", JSON.stringify(CONFIG));
      for (const p of PRODUCTOS) this.sql.exec('INSERT INTO productos VALUES(?,?)', p.id, JSON.stringify(p));
    }
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  fila(q, ...a) { return this.sql.exec(q, ...a).toArray()[0]; }
  get config() { return { ...CONFIG, ...JSON.parse(this.fila("SELECT v FROM config WHERE k='tienda'").v) }; }
  get productos() { return this.sql.exec('SELECT v FROM productos').toArray().map(r => ({ etiquetas: [], antes: 0, opciones: { titulo: '', lista: [] }, ...JSON.parse(r.v) })).sort((a, b) => a.orden - b.orden); }
  pedido(id) { const r = this.fila('SELECT * FROM pedidos WHERE id=?', id); return r && this.leer(r); }
  leer(r) { return { ...JSON.parse(r.v), id: r.id, num: r.num, t: r.t, estado: r.estado, total: r.total }; }
  guardar(o) { const { id, num, t, estado, total, ...v } = o; this.sql.exec('UPDATE pedidos SET estado=?, v=? WHERE id=?', estado, JSON.stringify(v), id); this.avisar('pedido:' + id); this.avisar('panel'); }
  avisar(canal) { for (const w of this.ctx.getWebSockets(canal)) try { w.send(canal.split(':')[0]); } catch {} }

  /** Límite simple por origen: evita abusos y ataques a la clave. */
  frenar(quien, max, min, msg) {
    const d = Date.now() - min * 6e4;
    this.sql.exec('DELETE FROM usos WHERE t<?', Date.now() - 36e5);
    if (this.fila('SELECT count(*) n FROM usos WHERE quien=? AND t>?', quien, d).n >= max) throw new Falla(msg, 429);
    this.sql.exec('INSERT INTO usos VALUES(?,?)', quien, Date.now());
  }

  get cocina() { return this.fila("SELECT v FROM config WHERE k='cocina'")?.v || ''; }
  firma(rol, vence) { return firmar(this.env.CLAVE_PANEL, `sesion.${rol}.${vence}${rol === 'c' ? '.' + this.cocina : ''}`); }
  /** 'd' dueño, 'c' cocina o '' sin sesión. Al cambiar la clave de cocina, sus sesiones dejan de servir. */
  async rol(req) {
    const m = /(?:^|;\s*)sesion=([dc])\.(\d+)\.([0-9a-f]{64})/.exec(req.headers.get('cookie') || '');
    if (!m || !this.env.CLAVE_PANEL || +m[2] <= Date.now() || (m[1] === 'c' && !this.cocina)) return '';
    return iguales(m[3], await this.firma(m[1], +m[2])) ? m[1] : '';
  }

  async fetch(req) {
    try { return await this.ruta(req, new URL(req.url)); } catch (e) {
      if (e instanceof Falla) return json({ error: e.message, ...e.extra }, e.codigo);
      console.error(e.stack || e);
      return json({ error: 'Algo falló de nuestro lado. Intenta de nuevo.' }, 500);
    }
  }

  async ruta(req, url) {
    const [, , a, id, accion] = url.pathname.split('/'), post = req.method === 'POST', ip = req.headers.get('cf-connecting-ip') || 'local';
    if (a === 'mp' && post) return this.avisoMP(req, url);
    if (post && a !== 'apple' && req.headers.get('origin') !== url.origin) throw new Falla('Origen no permitido.', 403);
    const cuerpo = async () => { const t = await req.text(); if (t.length > 6e4) throw new Falla('Demasiados datos.', 413); try { const v = JSON.parse(t); if (v && typeof v === 'object') return v; } catch {} throw new Falla('Datos inválidos.'); };

    if (a === 'menu') return json(this.menu());
    if (a === 'foto' && id) {
      const f = this.fila('SELECT tipo, datos FROM fotos WHERE id=?', id);
      return f ? new Response(f.datos, { headers: { 'content-type': f.tipo, 'cache-control': 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' } }) : new Response('No encontrada', { status: 404 });
    }
    if (a === 'ws') return this.conectar(req, url);
    if (a === 'pedido' && post && !id) return this.crear(await cuerpo(), ip, url);
    if (a === 'tarjeta') {
      const c = this.config; if (!c.puntos) throw new Falla('La tarjeta de puntos no está activa.', 404);
      if (post && !id) { this.frenar('tarjeta:' + ip, 20, 60, 'Espera un momento.'); return json(this.nuevaTarjeta()); }
      const k = this.tarjeta(id); if (!k) throw new Falla('No encontramos esa tarjeta.', 404);
      if (post && accion === 'google') {
        if (!hayGoogle(this.env) || !c.logo) throw new Falla('Google Wallet no está conectado.', 503);
        this.frenar('wallet:' + ip, 20, 10, 'Espera un momento.');
        try { return json({ link: await linkGoogle(this.env, k, c, this.color(c)[0], url.origin) }); } catch (e) { console.error(e.message); throw new Falla('Google Wallet no está respondiendo. Tu tarjeta sigue guardada aquí.', 502); }
      }
      if (accion === 'apple') { this.frenar('wallet:' + ip, 20, 10, 'Espera un momento.'); return this.pase(k, url); }
      return json(k);
    }
    // el iPhone pide aquí la tarjeta al día cuando la persona la actualiza (servicio web de Apple Wallet)
    if (a === 'apple') {
      const p = url.pathname.split('/').slice(4); // /api/apple/v1/passes/<tipo>/<serie>
      if (p[0] === 'passes' && !post) { const k = this.tarjeta(p[2]); return k && req.headers.get('authorization') === 'ApplePass ' + k.id ? this.pase(k, url) : new Response('', { status: 401 }); }
      return new Response('', { status: p[0] === 'devices' && !post ? 204 : 200 });
    }
    if (a === 'cupon' && post) {
      const b = await cuerpo(); this.frenar('cupon:' + ip, 40, 10, 'Demasiados intentos. Espera unos minutos.');
      const { codigo, tipo, valor, minimo } = buscarCupon(b.codigo, this.config, Number(b.subtotal) || 0);
      return json({ codigo, tipo, valor, minimo });
    }
    if (a === 'pedido' && id) {
      let o = this.pedido(id);
      if (!o) throw new Falla('No encontramos ese pedido.', 404);
      if (post && accion === 'cuenta') { if (o.tipo !== 'mesa') throw new Falla('Solo para pedidos en la mesa.'); if (!o.cuenta) this.guardar({ ...o, cuenta: Date.now() }); }
      if (post && accion === 'tarjeta') {
        const k = this.tarjeta((await cuerpo()).tarjeta); if (!k || !this.config.puntos) throw new Falla('No encontramos esa tarjeta.', 404);
        o = this.pedido(id); if (!o.tarjeta && o.estado !== 'rechazado') this.guardar(this.sellar({ ...o, tarjeta: k.id }));
      }
      if (post && accion === 'opinion') {
        const b = await cuerpo(), e = Number(b.estrellas);
        if (o.estado !== 'entregado') throw new Falla('Podrás opinar cuando recibas tu pedido.');
        if (![1, 2, 3, 4, 5].includes(e)) throw new Falla('Elige de 1 a 5 estrellas.');
        if (!o.estrellas) { this.guardar({ ...o, estrellas: e, opinion: texto(b.opinion, 300) }); this._res = null; }
      }
      if (post && accion === 'verificar' && o.estado === 'pago') { this.frenar('ver:' + ip, 30, 10, 'Espera un momento.'); await this.buscarPago(o); }
      return json(this.publico(this.pedido(id)));
    }
    if (a === 'entrar' && post) {
      if (!this.env.CLAVE_PANEL) throw new Falla('Falta crear el secreto CLAVE_PANEL en Cloudflare.', 503);
      const b = await cuerpo(), k = 'comparar';
      this.frenar('entrar:' + ip, 8, 10, 'Demasiados intentos. Espera 10 minutos.');
      const h = await firmar(k, String(b.clave ?? ''));
      const rol = iguales(h, await firmar(k, this.env.CLAVE_PANEL)) ? 'd' : this.cocina && iguales(await firmar(this.env.CLAVE_PANEL, 'cocina.' + String(b.clave ?? '')), this.cocina) ? 'c' : '';
      if (!rol) throw new Falla('Clave incorrecta.', 401);
      this.sql.exec('DELETE FROM usos WHERE quien=?', 'entrar:' + ip);
      const v = Date.now() + SESION;
      return json({ ok: true }, 200, { 'set-cookie': this.cookie(`${rol}.${v}.${await this.firma(rol, v)}`, SESION / 1000, url) });
    }
    if (a === 'salir' && post) return json({ ok: true }, 200, { 'set-cookie': this.cookie('', 0, url) });
    if (a === 'panel') {
      const rol = await this.rol(req);
      if (!rol) throw new Falla('Entra con tu clave.', 401);
      const dueno = () => { if (rol !== 'd') throw new Falla('Eso lo puede hacer solo el dueño.', 403); };
      if (!post) { if (id === 'reporte') { dueno(); return this.reporte(url.searchParams); } return json(this.panelDe(rol)); }
      const b = id === 'foto' ? req : await cuerpo();
      // la cocina solo avanza pedidos, avisa demoras y marca stock
      if (!['estado', 'demora', 'stock'].includes(id) || (id === 'estado' && b.estado === 'rechazado')) dueno();
      if (id === 'clave') return this.claveCocina(b);
      const r = await this.cambiar(id, b, url.origin);
      return rol === 'd' ? r : json(this.panelDe(rol));
    }
    throw new Falla('No encontrado.', 404);
  }
  cookie(v, seg, url) { return `sesion=${v}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${seg}${url.protocol === 'https:' ? '; Secure' : ''}`; }

  menu() {
    const { cupones, ...c } = this.config, hoy = ahoraChile().fecha;
    c.portadas = (c.portadas || []).filter(x => !x.hasta || x.hasta >= hoy);
    return { tienda: c, wallet: { google: hayGoogle(this.env) && !!c.logo, apple: hayApple(this.env) && !!c.logo }, ...this.resumen(), local: estadoLocal(c), ahora: ahoraChile(), online: !!this.env.MP_TOKEN, productos: this.productos.map((p, _, L) => ({ ...p, on: disponible(p, L) })) };
  }
  /** Lo más pedido del último mes y la nota promedio, con pedidos reales. Se recalcula cada 5 minutos. */
  resumen() {
    if (this._res && Date.now() - this._res.t < 3e5) return this._res.d;
    const m = {};
    for (const r of this.sql.exec("SELECT v FROM pedidos WHERE estado NOT IN ('pago','rechazado') AND t>? ORDER BY t DESC LIMIT 500", Date.now() - 30 * 864e5)) for (const x of JSON.parse(r.v).items) m[x.id] = (m[x.id] || 0) + x.n;
    const e = this.fila("SELECT count(*) n, avg(json_extract(v,'$.estrellas')) p FROM pedidos WHERE estado='entregado' AND json_extract(v,'$.estrellas') IS NOT NULL");
    const d = { top: Object.entries(m).filter(x => x[1] >= 3).sort((a, b) => b[1] - a[1]).slice(0, 6).map(x => x[0]), nota: e.n >= 5 ? { n: e.n, prom: Math.round(e.p * 10) / 10 } : null };
    this._res = { t: Date.now(), d };
    return d;
  }
  /* ---- tarjeta de puntos ---- */
  tarjeta(id) { return /^[a-z0-9]{20}$/.test(id || '') ? this.fila('SELECT * FROM tarjetas WHERE id=?', id) : undefined; }
  nuevaTarjeta() {
    for (;;) { const id = azar(20), corto = azar(6).toUpperCase(); if (this.fila('SELECT id FROM tarjetas WHERE corto=?', corto)) continue; this.sql.exec('INSERT INTO tarjetas(id,corto,t) VALUES(?,?,?)', id, corto, Date.now()); return this.tarjeta(id); }
  }
  /** Un punto por día y por tarjeta: pedir tres veces en la misma mesa es una sola visita. */
  sumar(k) {
    const hoy = ahoraChile().fecha; if (!k || k.ultimo === hoy) return false;
    this.sql.exec('UPDATE tarjetas SET puntos=puntos+1, total=total+1, ultimo=? WHERE id=?', hoy, k.id); this.alWallet(k.id); return true;
  }
  sellar(o) {
    const c = this.config;
    if (!c.puntos || o.estado !== 'entregado' || !o.tarjeta || o.sellado || o.total - (o.envio || 0) - (o.propina || 0) < c.puntosMinimo) return o;
    return { ...o, sellado: this.sumar(this.tarjeta(o.tarjeta)) ? 1 : 2 }; // 2 = ya había sumado hoy
  }
  alWallet(id) { this.avisar('tarjeta:' + id); if (hayGoogle(this.env)) this.ctx.waitUntil(puntosGoogle(this.env, this.tarjeta(id), this.config).catch(e => console.error(e.message))); }
  color(c) { const t = { brasa: ['#c2251a', '#ffe9c4'], noche: ['#2a211c', '#ff9b3d'], huerta: ['#1f5c38', '#ffe04a'], mar: ['#0b4f8a', '#d8f1ff'], dulce: ['#b81f5c', '#ffe9d2'], cafe: ['#4a2615', '#f6dfb8'] }; return t[c.tema] || t.brasa; }
  pase(k, url) {
    const c = this.config, i = c.logo && this.fila('SELECT datos FROM fotos WHERE id=?', c.logo);
    if (!hayApple(this.env) || !i) throw new Falla('Apple Wallet no está conectado.', 503);
    return new Response(paseApple(this.env, k, c, ...this.color(c), url.origin, new Uint8Array(i.datos)), { headers: { 'content-type': 'application/vnd.apple.pkpass', 'content-disposition': 'attachment; filename="puntos.pkpass"', 'cache-control': 'no-store', 'last-modified': new Date().toUTCString() } });
  }
  publico(o) { const { clave, mp, boletaRef, ...v } = o; return v; }

  async conectar(req, url) {
    if (req.headers.get('upgrade') !== 'websocket') throw new Falla('Se esperaba websocket.', 426);
    if (req.headers.get('origin') !== url.origin) throw new Falla('Origen no permitido.', 403);
    const c = url.searchParams.get('canal') || 'menu', canales = ['menu'];
    if (c === 'panel') { if (!await this.rol(req)) throw new Falla('Entra con tu clave.', 401); canales.push('panel'); }
    else for (const i of c.split(',').slice(0, 8)) if (/^t-[a-z0-9]{20}$/.test(i)) canales.push('tarjeta:' + i.slice(2)); else if (/^[a-z0-9]{20}$/.test(i)) canales.push('pedido:' + i);
    const [cli, srv] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(srv, canales);
    return new Response(null, { status: 101, webSocket: cli });
  }
  webSocketMessage() {}
  webSocketClose(w, codigo) { try { w.close(codigo === 1005 || codigo === 1006 ? 1000 : codigo); } catch {} }

  async crear(b, ip, url) {
    if (!/^[a-z0-9-]{16,64}$/i.test(b.clave)) throw new Falla('Vuelve a cargar la página e intenta de nuevo.');
    // si el cliente toca dos veces o se corta internet, se devuelve el mismo pedido
    const ya = () => { const r = this.fila('SELECT * FROM pedidos WHERE clave=?', b.clave); return r && this.leer(r); };
    let o = ya();
    if (!o) {
      if (b.cupon) this.frenar('cupon:' + ip, 40, 10, 'Demasiados intentos. Espera unos minutos.');
      const v_ = {}, c = this.config, n = armarPedido(b, c, this.productos, !!this.env.MP_TOKEN);
      if (n.cupon && c.cupones.find(k => k.codigo === n.cupon).unico && this.fila("SELECT id FROM pedidos WHERE estado<>'rechazado' AND json_extract(v,'$.cupon')=? AND json_extract(v,'$.telefono')=?", n.cupon, n.telefono)) throw new Falla('Ya usaste ese cupón.', 400, { cupon: true });
      this.frenar('pedir:' + ip, 20, 10, 'Hiciste muchos pedidos seguidos. Espera unos minutos.');
      const tj = c.puntos ? this.tarjeta(b.tarjeta) : undefined;
      if (n.premio) { if (!tj || tj.puntos < c.puntosMeta) throw new Falla('Todavía no juntas los puntos para el premio.', 409, { premio: true }); this.sql.exec('UPDATE tarjetas SET puntos=puntos-?, premios=premios+1 WHERE id=?', c.puntosMeta, tj.id); v_.costo = c.puntosMeta; this.alWallet(tj.id); }
      if (tj) v_.tarjeta = tj.id;
      const id = azar(20), num = (this.fila('SELECT max(num) n FROM pedidos').n || 100) + 1, t = Date.now(), { total, ...v } = n;
      this.sql.exec('INSERT INTO pedidos VALUES(?,?,?,?,?,?,?,?)', id, num, b.clave, t, ahoraChile(t).fecha, n.pago === 'online' ? 'pago' : 'nuevo', total, JSON.stringify({ ...v, ...v_, pagado: false, ...(n.hora ? {} : { estimada: t + (n.tipo === 'delivery' ? c.minutosDelivery : c.minutos) * 6e4 }) }));
      o = this.pedido(id);
      this.avisar('panel');
    }
    if (o.estado === 'pago' && !o.link) {
      try { o.link = await this.linkMP(o, url); this.guardar({ ...this.pedido(o.id), link: o.link }); } catch (e) {
        console.error('Mercado Pago', e.message);
        // sin link no hay cómo pagar: se borra para que pueda elegir otra forma
        this.sql.exec("DELETE FROM pedidos WHERE id=? AND estado='pago'", o.id); this.avisar('panel');
        throw new Falla('El pago en línea no está respondiendo. Elige otra forma de pago o intenta de nuevo.', 502);
      }
    }
    return json(this.publico(this.pedido(o.id)));
  }

  /* ---- Mercado Pago (Checkout Pro) ---- */
  async mp(ruta, body) {
    const r = await fetch((this.env.MP_API || 'https://api.mercadopago.com') + ruta, { method: body ? 'POST' : 'GET', headers: { authorization: 'Bearer ' + this.env.MP_TOKEN, 'content-type': 'application/json' }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(12000) });
    if (!r.ok) throw new Error(`${ruta.split('?')[0]} respondió ${r.status}`);
    return r.json();
  }
  async linkMP(o, url) {
    const vuelta = `${url.origin}/?pedido=${o.id}`;
    const p = await this.mp('/checkout/preferences', {
      items: [{ id: String(o.num), title: `Pedido ${o.num} en ${this.config.nombre}`, quantity: 1, currency_id: 'CLP', unit_price: o.total }],
      external_reference: o.id, back_urls: { success: vuelta, pending: vuelta, failure: vuelta },
      ...(url.protocol === 'https:' ? { auto_return: 'approved', notification_url: `${url.origin}/api/mp` } : {}),
    });
    if (!/^https?:\/\//.test(p.init_point || '')) throw new Error('sin link de pago');
    return p.init_point;
  }
  /** El aviso no se cree tal cual: se le pregunta a Mercado Pago por ese pago. */
  async avisoMP(req, url) {
    if (!this.env.MP_TOKEN) return json({ ok: true });
    let b = {}; try { b = JSON.parse((await req.text()).slice(0, 2e4)); } catch {}
    const tipo = b?.type || url.searchParams.get('type') || url.searchParams.get('topic'), id = String(b?.data?.id || url.searchParams.get('data.id') || url.searchParams.get('id') || '');
    if (tipo !== 'payment' || !/^\d{1,30}$/.test(id)) return json({ ok: true });
    this.frenar('mp', 600, 10, 'Espera un momento.');
    this.aplicarPago(await this.mp('/v1/payments/' + id));
    return json({ ok: true });
  }
  async buscarPago(o) {
    if (!this.env.MP_TOKEN) return;
    try { for (const p of (await this.mp('/v1/payments/search?external_reference=' + o.id)).results || []) this.aplicarPago(p); } catch (e) { console.error('Mercado Pago', e.message); }
  }
  aplicarPago(p) {
    const o = this.pedido(String(p.external_reference || ''));
    if (!o || o.pago !== 'online' || o.pagado || p.status !== 'approved' || p.currency_id !== 'CLP' || p.transaction_amount < o.total) return;
    this.guardar({ ...o, estado: o.estado === 'pago' ? 'nuevo' : o.estado, pagado: true, mp: String(p.id) });
  }

  /* ---- panel ---- */
  panel() {
    const hoy = ahoraChile().fecha;
    const lista = this.sql.exec("SELECT * FROM pedidos WHERE dia=? OR estado IN ('nuevo','preparando','listo','camino') ORDER BY t DESC LIMIT 600", hoy).toArray().map(r => ({ ...this.publico(this.leer(r)), boletaRef: JSON.parse(r.v).boletaRef, dia: r.dia }));
    const dias = this.sql.exec("SELECT dia, sum(total - coalesce(json_extract(v,'$.propina'),0)) total, count(*) n FROM pedidos WHERE estado NOT IN ('pago','rechazado') GROUP BY dia ORDER BY dia DESC LIMIT 14").toArray();
    const c = this.config, usos = Object.fromEntries(this.sql.exec("SELECT json_extract(v,'$.cupon') k, count(*) n FROM pedidos WHERE estado NOT IN ('pago','rechazado') AND json_extract(v,'$.cupon') IS NOT NULL GROUP BY k").toArray().map(r => [r.k, r.n]));
    const opiniones = this.sql.exec("SELECT * FROM pedidos WHERE json_extract(v,'$.estrellas') IS NOT NULL ORDER BY t DESC LIMIT 30").toArray().map(r => { const o = this.leer(r); return { num: o.num, t: o.t, nombre: o.nombre, estrellas: o.estrellas, opinion: o.opinion }; });
    const tarjetas = this.fila('SELECT count(*) n, coalesce(sum(total),0) puntos, coalesce(sum(premios),0) premios FROM tarjetas');
    return { ...this.menu(), productos: this.productos, rol: 'd', cocina: !!this.cocina, tienda: c, tarjetas, conectado: { google: hayGoogle(this.env), apple: hayApple(this.env) }, usos, opiniones, hoy, pedidos: lista, dias };
  }
  /** La cocina ve qué preparar y a quién entregar, sin precios ni ventas. */
  panelDe(rol) {
    const P = this.panel();
    if (rol === 'd') return P;
    const pedidos = P.pedidos.filter(o => ['nuevo', 'preparando', 'listo', 'camino'].includes(o.estado)).map(({ total, subtotal, envio, propina, descuento, cupon, premio, costo, vuelto, pago, pagado, boleta, boletaRef, tarjeta, cuenta, link, estrellas, opinion, items, ...o }) => ({ ...o, items: items.map(({ precio, ...x }) => x) }));
    const { nombre, tema, color, pausada } = P.tienda, tienda = { nombre, tema, color, pausada };
    return { rol, hoy: P.hoy, local: P.local, tienda, pedidos, productos: P.productos.map(({ precio, antes, extras, opciones, ...p }) => p) };
  }
  async claveCocina(b) {
    const k = String(b.clave ?? '');
    if (!k) this.sql.exec("DELETE FROM config WHERE k='cocina'");
    else {
      if (k.length < 6 || k.length > 60) throw new Falla('La clave de cocina necesita al menos 6 letras o números.');
      if (k === this.env.CLAVE_PANEL) throw new Falla('Usa una clave distinta de la tuya.');
      this.sql.exec("INSERT INTO config VALUES('cocina',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v", await firmar(this.env.CLAVE_PANEL, 'cocina.' + k));
    }
    return json(this.panel());
  }
  /** Ventas entre dos fechas, pedido por pedido, para verlas o bajarlas a Excel. */
  reporte(q) {
    const f = k => /^\d{4}-\d\d-\d\d$/.test(q.get(k)) ? q.get(k) : '', desde = f('desde'), hasta = f('hasta');
    if (!desde || !hasta || desde > hasta) throw new Falla('Revisa las fechas.');
    const L = this.sql.exec("SELECT * FROM pedidos WHERE dia BETWEEN ? AND ? AND estado NOT IN ('pago','rechazado') ORDER BY t LIMIT 5001", desde, hasta).toArray();
    return json({ desde, hasta, cortado: L.length > 5000, pedidos: L.slice(0, 5000).map(r => { const o = this.leer(r); return { num: o.num, dia: r.dia, t: o.t, tipo: o.tipo, nombre: o.nombre, pago: o.pago, pagado: o.pagado, total: o.total, propina: o.propina || 0, envio: o.envio || 0, descuento: o.descuento || 0, items: o.items.map(x => ({ nombre: x.nombre, n: x.n, precio: x.precio })) }; }) });
  }
  async cambiar(que, b, origen) {
    if (que === 'estado') {
      const o = this.pedido(String(b.id));
      if (!o) throw new Falla('Ese pedido no existe.', 404);
      if (o.estado !== b.estado) {
        if (!PASOS[o.estado].includes(b.estado)) throw new Falla('Ese pedido ya cambió. Actualizamos la lista.', 409);
        if (b.estado === 'rechazado' && o.costo && this.tarjeta(o.tarjeta)) { this.sql.exec('UPDATE tarjetas SET puntos=puntos+?, premios=premios-1 WHERE id=?', o.costo, o.tarjeta); this.alWallet(o.tarjeta); }
        this.guardar(this.sellar({ ...o, estado: b.estado, motivo: b.estado === 'rechazado' ? String(b.motivo ?? '').slice(0, 120) : o.motivo }));
      }
    } else if (que === 'puntos') {
      const c = this.config, k = this.fila('SELECT * FROM tarjetas WHERE corto=?', texto(b.corto, 12).toUpperCase().replace(/[^A-Z0-9]/g, ''));
      if (!k) throw new Falla('No existe una tarjeta con ese código.', 404);
      if (b.accion === 'sumar' && !this.sumar(k)) throw new Falla('Esa tarjeta ya sumó su punto de hoy.', 409);
      if (b.accion === 'premio') { if (k.puntos < c.puntosMeta) throw new Falla('Todavía no junta los puntos.', 409); this.sql.exec('UPDATE tarjetas SET puntos=puntos-?, premios=premios+1 WHERE id=?', c.puntosMeta, k.id); this.alWallet(k.id); }
      const { id, ...v } = this.tarjeta(k.id); return json(v);
    } else if (que === 'demora') {
      const o = this.pedido(String(b.id));
      if (!o || !o.estimada || !['nuevo', 'preparando', 'listo', 'camino'].includes(o.estado)) throw new Falla('Ese pedido ya cambió. Actualizamos la lista.', 409);
      this.guardar({ ...o, estimada: Math.max(o.estimada, Date.now()) + 6e5 });
    } else if (que === 'pagado') {
      const o = this.pedido(String(b.id));
      if (!o) throw new Falla('Ese pedido no existe.', 404);
      if (o.pago === 'online') throw new Falla('Los pagos en línea los confirma Mercado Pago.');
      this.guardar({ ...o, pagado: !!b.pagado });
    } else if (que === 'boleta') {
      const o = this.pedido(String(b.id));
      if (!o) throw new Falla('Ese pedido no existe.', 404);
      this.guardar({ ...o, boleta: !!b.boleta, boletaRef: b.boleta ? texto(b.ref, 200) : '' });
    } else if (que === 'stock') {
      for (const id of [].concat(b.id).slice(0, 500)) { const p = this.productos.find(z => z.id === id); if (p) this.sql.exec('UPDATE productos SET v=? WHERE id=?', JSON.stringify({ ...p, on: !!b.on, agotado: b.on ? 0 : Date.now() }), p.id); }
      this.avisar('menu');
    } else if (que === 'producto') {
      const ps = this.productos, v = ps.find(z => z.id === b.id);
      if (!v && ps.length >= 300) throw new Falla('Llegaste al máximo de 300 productos.');
      const foto = /^ej-p[0-8]$/.test(b.foto) ? b.foto : /^[a-z0-9]{16}$/.test(b.foto) && this.fila('SELECT id FROM fotos WHERE id=?', b.foto) ? b.foto : '';
      const p = limpiarProducto({ ...b, orden: v ? v.orden : Math.max(0, ...ps.map(z => z.orden)) + 1 }, v ? v.id : azar(10), foto);
      if (p.combo.length) {
        const partes = p.combo.map(x => ps.find(z => z.id === x.id));
        if (partes.some(z => !z || z.combo?.length)) throw new Falla('Un combo lleva productos de la carta, no otros combos.');
        if (ps.some(z => z.combo?.some(x => x.id === p.id))) throw new Falla('Este producto está dentro de un combo.');
        if (!p.desc) p.desc = texto(partes.map((z, i) => (p.combo[i].n > 1 ? p.combo[i].n + ' × ' : '') + z.nombre).join(' + '), 110);
      }
      if (p.destacado) for (const z of ps) if (z.destacado && z.id !== p.id) this.sql.exec('UPDATE productos SET v=? WHERE id=?', JSON.stringify({ ...z, destacado: false }), z.id);
      this.sql.exec('INSERT INTO productos VALUES(?,?) ON CONFLICT(id) DO UPDATE SET v=excluded.v', p.id, JSON.stringify(p));
      if (v?.foto && v.foto !== foto) this.sql.exec('DELETE FROM fotos WHERE id=?', v.foto);
      this.avisar('menu');
    } else if (que === 'borrar') {
      const p = this.productos.find(z => z.id === b.id), en = this.productos.find(z => z.combo?.some(x => x.id === b.id));
      if (en) throw new Falla(`Primero quítalo del combo ${en.nombre}.`, 400);
      if (p) { this.sql.exec('DELETE FROM productos WHERE id=?', p.id); if (p.foto) this.sql.exec('DELETE FROM fotos WHERE id=?', p.foto); }
      this.avisar('menu');
    } else if (que === 'orden') {
      for (const p of reordenar(this.productos, b)) this.sql.exec('UPDATE productos SET v=? WHERE id=?', JSON.stringify(p), p.id);
      this.avisar('menu');
    } else if (que === 'precios') {
      for (const p of nuevosPrecios(this.productos, b)) this.sql.exec('UPDATE productos SET v=? WHERE id=?', JSON.stringify(p), p.id);
      this.avisar('menu');
    } else if (que === 'foto') {
      const d = new Uint8Array(await b.arrayBuffer()), c = (...v) => v.every((x, i) => d[i] === x);
      if (d.length > 1.5e6) throw new Falla('La foto es muy pesada.', 413);
      const tipo = c(0xff, 0xd8, 0xff) ? 'image/jpeg' : c(0x89, 0x50, 0x4e, 0x47) ? 'image/png' : c(0x52, 0x49, 0x46, 0x46) && d[8] === 0x57 ? 'image/webp' : '';
      if (!tipo) throw new Falla('Usa una foto JPG, PNG o WebP.');
      const id = azar(16);
      this.sql.exec('INSERT INTO fotos VALUES(?,?,?)', id, tipo, d);
      return json({ id });
    } else if (que === 'config') {
      const antes = this.config, nueva = limpiarConfig(b, antes), sigue = new Set((nueva.portadas || []).map(x => x.foto));
      this.sql.exec("UPDATE config SET v=? WHERE k='tienda'", JSON.stringify(nueva));
      for (const x of antes.portadas || []) if (x.foto && !sigue.has(x.foto)) this.sql.exec('DELETE FROM fotos WHERE id=?', x.foto);
      this.avisar('menu');
      const c = this.config; if (c.puntos && c.logo && hayGoogle(this.env)) this.ctx.waitUntil(claseGoogle(this.env, c, this.color(c)[0], origen).catch(e => console.error(e.message)));
    } else throw new Falla('No encontrado.', 404);
    return json(this.panel());
  }
}
