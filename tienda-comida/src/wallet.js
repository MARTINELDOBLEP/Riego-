// Tarjeta de puntos en Google Wallet y Apple Wallet. Solo se usa si están los secretos (ver README).
import forge from 'node-forge';
const enc = new TextEncoder();
const b64u = b => { let s = ''; for (const v of typeof b === 'string' ? enc.encode(b) : new Uint8Array(b)) s += String.fromCharCode(v); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const pem = s => String(s || '').replace(/\\n/g, '\n').trim();
const estado = (k, c) => k.puntos >= c.puntosMeta ? 'Premio' : `${k.puntos} de ${c.puntosMeta}`; // Google recomienda 7 letras como máximo

/* ---- Google ---- */
let token = { v: '', hasta: 0 };
const cuenta = env => JSON.parse(env.GOOGLE_CUENTA);
export const hayGoogle = env => { try { return !!(env.GOOGLE_EMISOR && cuenta(env).private_key); } catch { return false; } };
async function jwt(env, datos) {
  const c = cuenta(env), der = Uint8Array.from(atob(pem(c.private_key).replace(/-----[^-]+-----|\s/g, '')), x => x.charCodeAt(0));
  const k = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const t = b64u(JSON.stringify({ alg: 'RS256', typ: 'JWT' })) + '.' + b64u(JSON.stringify({ iss: c.client_email, iat: Math.floor(Date.now() / 1000), ...datos }));
  return t + '.' + b64u(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', k, enc.encode(t)));
}
async function google(env, metodo, ruta, body) {
  if (token.hasta < Date.now()) {
    const ahora = Math.floor(Date.now() / 1000), assertion = await jwt(env, { scope: 'https://www.googleapis.com/auth/wallet_object.issuer', aud: 'https://oauth2.googleapis.com/token', exp: ahora + 3600 });
    const r = await fetch((env.GOOGLE_API || 'https://oauth2.googleapis.com') + '/token', { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }), signal: AbortSignal.timeout(12000) });
    if (!r.ok) throw new Error('Google no aceptó la cuenta de servicio: ' + r.status);
    token = { v: (await r.json()).access_token, hasta: Date.now() + 3e6 };
  }
  const r = await fetch((env.GOOGLE_API || 'https://walletobjects.googleapis.com') + '/walletobjects/v1/' + ruta, { method: metodo, headers: { authorization: 'Bearer ' + token.v, 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(12000) });
  if (!r.ok && r.status !== 409 && r.status !== 404) throw new Error(`Google Wallet ${metodo} ${ruta.split('/')[0]} respondió ${r.status}: ${(await r.text()).slice(0, 300)}`);
  return r.status;
}
const claseId = env => `${env.GOOGLE_EMISOR}.tienda`, objetoId = (env, k) => `${env.GOOGLE_EMISOR}.${k.id}`;
const clase = (env, c, color, origen) => ({
  id: claseId(env), issuerName: c.nombre, programName: 'Tarjeta de puntos', reviewStatus: 'UNDER_REVIEW', hexBackgroundColor: color,
  programLogo: { sourceUri: { uri: `${origen}/api/foto/${c.logo}` }, contentDescription: { defaultValue: { language: 'es', value: c.nombre } } },
  homepageUri: { uri: origen + '/', description: 'Pedir en línea' }, merchantLocations: c.lat ? [{ latitude: c.lat, longitude: c.lng }] : [],
});
const puntos = (k, c) => ({ loyaltyPoints: { label: 'Puntos', balance: { string: estado(k, c) } }, textModulesData: [{ id: 'premio', header: `Premio al juntar ${c.puntosMeta}`, body: c.puntosPremio }] });
export async function claseGoogle(env, c, color, origen) { const v = clase(env, c, color, origen); if (await google(env, 'POST', 'loyaltyClass', v) === 409) await google(env, 'PATCH', 'loyaltyClass/' + v.id, v); }
export async function linkGoogle(env, k, c, color, origen) {
  await claseGoogle(env, c, color, origen);
  const o = { id: objetoId(env, k), classId: claseId(env) }, v = { ...o, state: 'ACTIVE', accountId: k.corto, accountName: k.corto, barcode: { type: 'QR_CODE', value: k.corto, alternateText: k.corto }, ...puntos(k, c) };
  if (await google(env, 'POST', 'loyaltyObject', v) === 409) await google(env, 'PATCH', 'loyaltyObject/' + v.id, v);
  return 'https://pay.google.com/gp/v/save/' + await jwt(env, { aud: 'google', typ: 'savetowallet', origins: [origen], payload: { loyaltyObjects: [o] } });
}
/** Si la persona guardó la tarjeta, cambia sola y su celular le avisa. Si no la guardó, Google responde 404 y no pasa nada. */
export const puntosGoogle = (env, k, c) => google(env, 'PATCH', 'loyaltyObject/' + objetoId(env, k), { ...puntos(k, c), notifyPreference: 'NOTIFY_ON_UPDATE' });

/* ---- Apple ---- */
export const hayApple = env => !!(env.APPLE_CERT && env.APPLE_LLAVE && env.APPLE_WWDR);
const sha1 = b => { const m = forge.md.sha1.create(); m.update(bin(b)); return m.digest().toHex(); };
const bin = b => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return s; };
const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let i = 0; i < 8; i++) n = n & 1 ? 0xedb88320 ^ n >>> 1 : n >>> 1; return n; });
const crc = b => { let c = ~0; for (const v of b) c = CRC[(c ^ v) & 255] ^ c >>> 8; return ~c >>> 0; };
/** Zip sin compresión: lo justo para un .pkpass */
function zip(F) {
  const P = [], C = []; let pos = 0;
  for (const [n, d] of Object.entries(F)) {
    const nom = enc.encode(n), cab = new DataView(new ArrayBuffer(26)); // campos comunes a las dos cabeceras
    cab.setUint16(0, 20, true); cab.setUint16(8, 0x21, true); cab.setUint32(10, crc(d), true); cab.setUint32(14, d.length, true); cab.setUint32(18, d.length, true); cab.setUint16(22, nom.length, true);
    const c = new Uint8Array(cab.buffer), cd = new DataView(new ArrayBuffer(46)), u = new Uint8Array(cd.buffer);
    P.push(Uint8Array.of(0x50, 0x4b, 3, 4), c, nom, d); u.set([0x50, 0x4b, 1, 2, 20, 0]); u.set(c, 6); cd.setUint32(42, pos, true); C.push(u, nom);
    pos += 30 + nom.length + d.length;
  }
  const n = Object.keys(F).length, tam = C.reduce((a, x) => a + x.length, 0), f = new DataView(new ArrayBuffer(22)); f.setUint32(0, 0x06054b50, true); f.setUint16(8, n, true); f.setUint16(10, n, true); f.setUint32(12, tam, true); f.setUint32(16, pos, true);
  const T = [...P, ...C, new Uint8Array(f.buffer)], o = new Uint8Array(T.reduce((a, x) => a + x.length, 0)); let i = 0; for (const x of T) { o.set(x, i); i += x.length; } return o;
}
const rgb = h => `rgb(${[1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)).join(', ')})`;
export function paseApple(env, k, c, color, letra, origen, icono) {
  const cert = forge.pki.certificateFromPem(pem(env.APPLE_CERT)), s = t => cert.subject.attributes.find(a => a.type === t)?.value, falta = Math.max(0, c.puntosMeta - k.puntos);
  const pase = {
    formatVersion: 1, passTypeIdentifier: s('0.9.2342.19200300.100.1.1'), teamIdentifier: s('2.5.4.11'), serialNumber: k.id, organizationName: c.nombre, description: `Tarjeta de puntos de ${c.nombre}`, logoText: c.nombre,
    backgroundColor: rgb(color), foregroundColor: rgb(letra), labelColor: rgb(letra), ...(origen.startsWith('https') ? { webServiceURL: origen + '/api/apple', authenticationToken: k.id } : {}),
    ...(c.lat ? { locations: [{ latitude: c.lat, longitude: c.lng, relevantText: c.puntosMensaje || `Estás cerca de ${c.nombre}` }] } : {}),
    barcodes: [{ format: 'PKBarcodeFormatQR', message: k.corto, messageEncoding: 'iso-8859-1', altText: k.corto }],
    storeCard: { headerFields: [{ key: 'p', label: 'PUNTOS', value: `${k.puntos} de ${c.puntosMeta}`, changeMessage: 'Ahora tienes %@ puntos' }], primaryFields: [{ key: 'e', label: falta ? `Te ${falta === 1 ? 'falta' : 'faltan'} ${falta} para` : 'Ya ganaste', value: c.puntosPremio }], backFields: [{ key: 'w', label: 'Pedir en línea', value: origen + '/' }, { key: 'r', label: 'Cómo funciona', value: `Ganas un punto por día de compra. Al juntar ${c.puntosMeta}: ${c.puntosPremio}.` }] },
  };
  const F = { 'pass.json': enc.encode(JSON.stringify(pase)), 'icon.png': icono, 'icon@2x.png': icono, 'logo.png': icono, 'logo@2x.png': icono };
  F['manifest.json'] = enc.encode(JSON.stringify(Object.fromEntries(Object.entries(F).map(([n, d]) => [n, sha1(d)]))));
  const p7 = forge.pkcs7.createSignedData(); p7.content = forge.util.createBuffer(bin(F['manifest.json'])); p7.addCertificate(cert); p7.addCertificate(forge.pki.certificateFromPem(pem(env.APPLE_WWDR)));
  p7.addSigner({ key: forge.pki.privateKeyFromPem(pem(env.APPLE_LLAVE)), certificate: cert, digestAlgorithm: forge.pki.oids.sha256, authenticatedAttributes: [{ type: forge.pki.oids.contentType, value: forge.pki.oids.data }, { type: forge.pki.oids.messageDigest }, { type: forge.pki.oids.signingTime, value: new Date() }] });
  p7.sign({ detached: true }); F.signature = Uint8Array.from(forge.asn1.toDer(p7.toAsn1()).getBytes(), x => x.charCodeAt(0));
  return zip(F);
}
