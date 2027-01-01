// Dibujos y utilidades que comparten la tienda y el panel.
export const $ = i => document.getElementById(i);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
export const money = n => '$' + String(Math.round(+n || 0)).replace(/\B(?=(\d{3})+$)/g, '.');
export const ESTADOS = { pago: 'Esperando el pago', nuevo: 'Recibido', preparando: 'Preparando', listo: 'Listo', camino: 'En camino', entregado: 'Entregado', rechazado: 'Cancelado' };
export const PAGOS = { efectivo: 'Efectivo', tarjeta: 'Tarjeta al recibir', transferencia: 'Transferencia', online: 'Pago en línea' };
export const TIPOS = { retiro: 'Retiro', delivery: 'Delivery', mesa: 'Mesa' };
export const hora = t => new Date(t).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Santiago' });

export async function api(ruta, body) {
  let r, d;
  try {
    r = await fetch('/api/' + ruta, body === undefined ? {} : { method: 'POST', body: body instanceof Blob ? body : JSON.stringify(body), signal: AbortSignal.timeout(25000) });
    d = await r.json();
  } catch { throw Object.assign(new Error('No hay conexión. Revisa tu internet e intenta de nuevo.'), { red: true }); }
  if (!r.ok) throw Object.assign(new Error(d.error || 'Algo falló. Intenta de nuevo.'), d, { codigo: r.status });
  return d;
}
/** Conexión en vivo: se reconecta sola y, si no puede, igual refresca cada 20 segundos. */
export function enVivo(canal, alCambiar, alEstado = () => {}) {
  let w, espera = 1000, fin = false, vuelta;
  const abrir = () => {
    w = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/ws?canal=${canal}`);
    w.onopen = () => { espera = 1000; alEstado(true); alCambiar(''); };
    w.onmessage = e => { if (e.data !== 'pong') alCambiar(e.data); };
    w.onclose = () => { if (fin) return; alEstado(false); vuelta = setTimeout(abrir, espera); espera = Math.min(15000, espera * 2); };
  };
  abrir();
  const t = setInterval(() => { if (w.readyState === 1) w.send('ping'); else alCambiar(''); }, 20000);
  const ver = () => { if (!document.hidden) alCambiar(''); };
  document.addEventListener('visibilitychange', ver);
  return () => { fin = true; clearInterval(t); clearTimeout(vuelta); document.removeEventListener('visibilitychange', ver); w.close(); };
}

/* ---- dibujos ---- */
document.body.insertAdjacentHTML('beforeend', `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><linearGradient id="gB" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f7bd5e"/><stop offset="1" stop-color="#c56f1c"/></linearGradient><linearGradient id="gM" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8a4a2c"/><stop offset="1" stop-color="#43190c"/></linearGradient><linearGradient id="gV" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a88a3c"/><stop offset="1" stop-color="#5f4a18"/></linearGradient><linearGradient id="gP" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f0b24a"/><stop offset="1" stop-color="#b9691a"/></linearGradient><linearGradient id="gQ" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd44a"/><stop offset="1" stop-color="#f6a50a"/></linearGradient></defs></svg>`);
const r=(x,y,w,h,f,q=0)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${q}" fill="${f}"/>`,p=(d,f)=>`<path d="${d}" fill="${f}"/>`,o=(x,y,a,b,f)=>`<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="${f}"/>`;
const rnd=n=>{const v=Math.sin(n*127.1)*43758.5453;return v-Math.floor(v)};
const blob=(w,h,k,sd)=>{const P=[...Array(44)].map((_,i)=>{const a=i/44*Math.PI*2,c=Math.cos(a),n=Math.sin(a);return[Math.sign(c)*Math.abs(c)**.3*w+(rnd(i+sd)-.5)*k,h/2+Math.sign(n)*Math.abs(n)**.6*h/2+(rnd(i*3+sd)-.5)*k]});return'M'+P.map((q,i)=>{const z=P[(i+1)%44];return`${i?'Q'+q.map(v=>v.toFixed(1)):''} ${((q[0]+z[0])/2).toFixed(1)} ${((q[1]+z[1])/2).toFixed(1)}`}).join('')+'Z'};
const dots=(n,w,h,a,b,f,sd)=>[...Array(n)].map((_,i)=>o(((rnd(i*7+sd)-.5)*2*w).toFixed(1),(rnd(i*5+sd)*h).toFixed(1),(a*(.5+rnd(i+sd))).toFixed(1),(b*(.5+rnd(i+sd+9))).toFixed(1),f)).join('');
const ruf=(y,a,f,sd)=>{let d=`M-140 ${y-8}Q0 ${y+2} 140 ${y-8}`;for(let i=0;i<14;i++){const x=140-i*20;d+=`Q${x+3} ${y+a+rnd(i+sd)*9} ${x-10} ${y+a*.6}T${x-20} ${y+(i%2?0:3)}`}return p(d+'Z',f)};
/* capas: [alto, nombre, dibujo] */
const LY={
panT:[88,'Pan de papa',p('M-130 88Q-140 87 -139 74C-134 18 -78 0 0 0S134 18 139 74Q140 87 130 88Q0 102 -130 88Z','url(#gB)')+p('M-108 40Q-74 10 -14 9Q-70 22 -94 52Q-106 58 -108 40Z','#fff5')+[...Array(24)].map((_,i)=>{const a=(rnd(i+3)-.5)*2,x=a*98,y=16+Math.abs(a)**2*30+rnd(i*9)*28;return`<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="5.4" ry="3" fill="#fff3d0" transform="rotate(${(a*40).toFixed()} ${x.toFixed(1)} ${y.toFixed(1)})"/>`}).join('')],
panB:[42,'Pan tostado',p('M-134 4Q-138 40 -100 44Q0 50 100 44Q138 40 134 4Z','url(#gB)')+p('M-134 4Q0 -10 134 4Q0 20 -134 4Z','#f6d394')],
carne:[30,'Carne',p(blob(134,32,7,5),'url(#gM)')+dots(34,116,24,7,3,'#2c1008',4)+dots(22,112,10,6,2,'#b06a44',11)],
veg:[28,'Lentejas',p(blob(132,30,6,8),'url(#gV)')+dots(20,114,22,5,3,'#3f6b1d',2)+dots(14,112,22,5,3,'#c9582d',21)+dots(16,112,20,4,3,'#d9b45f',31)],
pollo:[34,'Pollo',p(blob(140,36,13,12),'url(#gP)')+dots(36,122,28,9,4,'#c67b1f',3)+dots(24,118,18,7,3,'#ffd98a',14)],
queso:[9,'Cheddar',p('M-138 0Q0 9 138 0L133 11L98 15L73 38Q64 46 54 37L36 16L-18 16L-46 46Q-55 53 -64 44L-84 15L-131 11Z','url(#gQ)')+p('M-126 5Q0 13 126 5L120 9Q0 16 -118 9Z','#fff6')],
lechuga:[15,'Lechuga',ruf(8,18,'#3f8f22',7)+ruf(4,15,'#74c23a',2)+p('M-120 4Q0 12 120 4Q0 18 -120 4Z','#a9e06a')],
tomate:[15,'Tomate',[-126,-42,42].map(x=>r(x,0,86,17,'#c4200f',8)+r(x+4,2,78,8,'#ef5038',5)+r(x+12,4,30,3,'#ffa48f',2)).join('')],
panceta:[15,'Panceta',[0,8].map(y=>{const d='M-142 '+(y+4)+[...Array(7)].map((_,i)=>`q20 ${i%2?-13:13} 40 0`).join('');return`<path d="${d}" fill="none" stroke="#9c2a1f" stroke-width="13"/><path d="${d}" fill="none" stroke="#f0a78d" stroke-width="3.5"/>`}).join('')],
cebolla:[10,'Cebolla',[-118,-60,-2,56].map(x=>r(x,0,64,11,'#a24d92',5)+r(x+3,2,58,5,'#fbeaf6',3)).join('')],
salsa:[7,'Salsa',p('M-128 0Q0 8 128 0Q132 10 112 11Q104 26 94 12L20 13Q10 32 0 13L-70 12Q-80 24 -90 11Q-132 10 -128 0Z','#f08a4b')]};
export const CAPAS={clasica:['Hamburguesa',['lechuga','tomate','queso','carne','salsa']],doble:['Hamburguesa doble',['queso','carne','queso','carne','salsa']],panceta:['Hamburguesa con panceta',['panceta','queso','carne','cebolla','lechuga']],pollo:['Hamburguesa de pollo',['lechuga','tomate','pollo','salsa']],veggie:['Hamburguesa veggie',['tomate','cebolla','veg','lechuga']]};
const stack=k=>['panT',...CAPAS[k][1],'panB'];
const pile=(L,g)=>{let y=0;return L.map(l=>{const t=y;y+=LY[l][0]+g;return t})};
const burger=k=>{const L=stack(k),Y=pile(L,-2),H=Y.at(-1)+48;return`<svg viewBox="-150 ${(H-300)/2} 300 300" aria-hidden="true">${L.map((l,i)=>`<g transform="translate(0 ${Y[i]})">${LY[l][2]}</g>`).reverse().join('')}</svg>`};
function grande(k){if(!CAPAS[k])return`<svg viewBox="-6 -4 132 108" aria-hidden="true">${(ART[k]||ART.papas)[1]}</svg>`;
 const L=stack(k),A=pile(L,-2),B=pile(L,Math.min(30,(500-A.at(-1)-48)/L.length)),h=A.at(-1)+46,H=B.at(-1)+46;
 return`<svg viewBox="0 0 640 540" data-h="${h}" aria-hidden="true">${o(320,528,190,11,'#0003')}<g class="bg" data-a="translate(320px,${528-h*1.45}px) scale(1.45)" data-b="translate(320px,${524-H}px)">${L.map((l,i)=>`<g class="lay" data-a="translateY(${A[i]}px)" data-b="translateY(${B[i]}px)">${LY[l][2]}</g>`).reverse().join('')}</g><g class="lb">${L.map((l,i)=>{const y=524-H+B[i]+LY[l][0]/2+6,R=i%2===0;return`<line x1="${R?462:178}" x2="${R?484:156}" y1="${y}" y2="${y}"/><text x="${R?490:150}" y="${y+8}" text-anchor="${R?'start':'end'}">${LY[l][1]}</text>`}).join('')}</g></svg>`}
const FL={tom:o(0,0,18,18,'#c4200f')+o(0,0,14.5,14.5,'#f0634a')+[0,72,144,216,288].map(a=>`<ellipse cx="0" cy="-8" rx="3.6" ry="4.6" fill="#ffd0a0" transform="rotate(${a})"/>`).join(''),
lec:p('M-18 8Q-20 -14 0 -18Q20 -14 18 6Q14 2 10 10Q4 4 0 14Q-6 5 -10 12Q-14 4 -18 8Z','#74c23a')+p('M-2 12Q-2 -4 0 -16Q4 -4 2 12Z','#c4ef8e'),
ceb:'<ellipse rx="16" ry="12" fill="none" stroke="#a24d92" stroke-width="6"/><ellipse rx="16" ry="12" fill="none" stroke="#fbeaf6" stroke-width="3"/>',
que:p('M-16 -6L2 -14L18 -4L0 6Z','#ffe07a')+p('M-16 -6L0 6V18L-16 6Z','#ffc021')+p('M18 -4L0 6V18L18 8Z','#e39a0c'),
pep:o(0,0,17,15,'#3f7d22')+o(0,0,14,12,'#b7d968')+[0,60,120,180,240,300].map(a=>`<ellipse cx="0" cy="-6" rx="1.8" ry="3" fill="#e9f5b8" transform="rotate(${a})"/>`).join(''),
fru:p('M0 18Q-20 2 -14 -10Q0 -18 14 -10Q20 2 0 18Z','#d8182c')+[[-6,-3],[5,-4],[0,4],[-3,10],[7,3]].map(a=>o(a[0],a[1],1.3,2,'#ffe08a')).join('')+p('M-12 -10Q0 -22 12 -10Q4 -8 0 -4Q-4 -8 -12 -10Z','#4a9a2a'),
cho:p('M-14 -10L10 -14L16 6L-8 14Z','#5a2a14')+p('M-14 -10L10 -14L8 -8L-10 -5Z','#8a4a28'),
alb:p('M-16 14Q-16 -14 16 -16Q18 12 -16 14Z','#2f8a35')+p('M-16 14Q0 0 16 -16Q4 4 -16 14Z','#8fd36a'),
ace:o(0,0,14,16,'#2f3b1c')+o(-4,-6,3,4,'#8b9a5b')+o(3,8,4,3,'#c9452d'),
gra:o(0,0,10,16,'#5f3014')+'<path d="M0 -15Q-6 0 0 15" stroke="#2c1208" stroke-width="2.5" fill="none"/>',
sal:r(-9,-9,18,18,'#fff',4)+r(-5,-5,8,8,'#dfe9f2',2)};
const LK={doble:['#c9261a','#ffe2b0',['que','tom','pep','lec','que','ceb']],clasica:['#f2b90c','#4a1408',['tom','lec','que','tom','ceb','lec']],panceta:['#43286b','#f3c6d8',['ceb','que','lec','ceb','que','pep']],pollo:['#196a5e','#f7e3a1',['lec','tom','pep','lec','tom','pep']],veggie:['#8dbb2c','#1f3a0d',['tom','ceb','alb','lec','tom','ceb']],papas:['#f59a23','#5a1508',['sal','sal','sal','sal','sal','sal']],aros:['#2b4a8f','#ffd98a',['ceb','ceb','sal','ceb','ceb','sal']],gaseosa:['#f7d9c4','#a81a10',['sal','sal','sal','sal','sal','sal']],batido:['#7a1f45','#ffc2d6',['fru','fru','fru','fru','fru','fru']],cafe:['#d9b48a','#43200e',['gra','gra','gra','gra','gra','gra']],torta:['#4fb0c4','#0b2f38',['cho','fru','cho','fru','cho','fru']],cheese:['#7c1230','#ffd9a0',['fru','fru','fru','fru','fru','fru']],croissant:['#5a2a1c','#ffcf87',['gra','que','gra','que','gra','gra']],cupcake:['#f4d35e','#7a1230',['fru','fru','cho','fru','cho','fru']],galleta:['#226a70','#ffe6c4',['cho','cho','cho','cho','cho','cho']],muzza:['#b8261b','#ffe39a',['ace','que','ace','que','alb','ace']],pepperoni:['#14603a','#ffd98a',['que','alb','ace','que','alb','tom']],napo:['#f0b429','#5a1508',['tom','alb','tom','alb','tom','alb']],empanada:['#31407a','#ffd08a',['ceb','ace','ceb','ace','ceb','ace']]};
const slice=t=>p('M12 26Q60 2 108 26L60 96Z','#ffd05a')+p('M108 26L60 96L66 40Z','#f0b43a')+p('M8 28Q60 -4 112 28L107 36Q60 10 13 36Z','#d68732')+t;
const pep=[[42,38],[70,34],[58,56],[84,40],[60,76]].map(a=>o(a[0],a[1],8,7,'#c8291c')+o(a[0]-2,a[1]-2,3,2,'#e5604d')).join('');
const cup=(c,x)=>p('M34 24H86L79 92H41Z',c)+p('M70 24H86L79 92H68Z','#0002')+r(30,18,60,8,'#e4dedb',4)+r(30,24,60,2,'#0002')+x;
const ART={
papas:['Papas fritas',[34,43,52,61,70,79].map((x,i)=>r(x,[18,8,15,5,13,20][i],8,58,i%2?'#ffd04a':'#f3b62a',1)).join('')+p('M28 46Q60 60 92 46L85 94H35Z','#d8261c')+p('M76 50Q86 49 92 46L85 94H72Z','#a91710')+o(56,74,10,9,'#fff')],
aros:['Aros de cebolla',o(60,84,46,7,'#0002')+[[38,64],[80,64],[60,38]].map(a=>`<ellipse cx="${a[0]}" cy="${a[1]}" rx="19" ry="16" fill="none" stroke="#bf7420" stroke-width="13"/><ellipse cx="${a[0]-1}" cy="${a[1]-2}" rx="19" ry="16" fill="none" stroke="#e8a23c" stroke-width="8"/>`).join('')],
gaseosa:['Bebida',r(62,0,5,22,'#e0261b')+cup('#d8261c',o(56,58,13,13,'#fff')+p('M47 60Q56 48 65 58Q56 68 47 60Z','#d8261c'))],
batido:['Batido',r(68,0,5,22,'#5b1230')+o(60,18,24,14,'#ffdbe6')+o(56,9,13,9,'#ffc4d6')+o(52,2,5,5,'#d8182c')+cup('#f59ab5','')],
cafe:['Café',o(56,88,46,7,'#dcd5d2')+p('M22 34H88V56Q88 86 55 86T22 56Z','#fff')+p('M74 34H88V56Q88 86 55 86Q74 80 74 56Z','#ddd3cf')+`<path d="M88 42Q108 40 104 56T84 68" fill="none" stroke="#ddd3cf" stroke-width="7"/><path d="M22 34H88V56Q88 86 55 86T22 56Z" fill="none" stroke="#c9bcb7"/>`+o(55,34,33,8,'#5f3014')+o(50,33,14,3.5,'#c98f5c')+`<path d="M44 20Q38 14 44 8M62 20Q56 14 62 8" stroke="#b8a9a3" stroke-width="3" fill="none" stroke-linecap="round"/>`],
torta:['Porción de torta',p('M14 44L92 26L106 44V86H14Z','#7b3a1d')+p('M14 44L92 26L106 44Z','#fff0f3')+r(14,44,92,8,'#ff9cb6')+r(14,62,92,7,'#ffe3ea')+p('M14 52Q20 64 26 52Q34 60 40 52Q50 66 58 52Q66 60 74 52Q84 64 92 52Q100 60 106 52V46H14Z','#ff9cb6')+o(76,28,9,9,'#d8182c')+o(73,25,2.5,2,'#ff8d92')],
cheese:['Cheesecake',p('M14 42L92 24L106 42V86H14Z','#ffe39a')+p('M14 42L92 24L106 42V50Q98 60 90 50Q78 64 68 50Q56 60 46 50Q34 64 26 50H14Z','#c3203a')+r(14,76,92,10,'#b8712d')+[[66,34],[82,34],[52,40]].map(a=>o(a[0],a[1],5,4,'#7d0c22')).join('')],
croissant:['Medialuna',p('M8 74Q12 28 60 24T112 74Q104 82 92 72Q82 56 60 56T28 72Q16 82 8 74Z','#dc8c33')+p('M8 74Q16 82 28 72L34 62L20 46Q10 56 8 74ZM46 26L52 56L68 56L74 26Q60 22 46 26ZM112 74Q104 82 92 72L86 62L100 46Q110 56 112 74Z','#f0b058')],
cupcake:['Cupcake',p('M32 56H88L80 94H40Z','#c3203a')+[46,57,68].map(x=>r(x,56,5,38,'#8f1128')).join('')+o(60,52,34,13,'#ff9cb6')+o(60,38,25,12,'#ffb8cb')+o(60,25,15,10,'#ff9cb6')+o(60,13,7,7,'#d8182c')+[[42,50],[70,38],[56,40],[80,52],[62,25]].map(a=>r(a[0],a[1],5,2,'#fff',1)).join('')],
galleta:['Galleta',o(60,54,42,40,'#b8712d')+o(58,51,40,38,'#dc9a4c')+[[42,36],[66,30],[80,50],[56,54],[36,60],[70,72],[50,76]].map(a=>o(a[0],a[1],6,5,'#4d210e')).join('')],
muzza:['Pizza muzzarella',slice(o(46,40,9,5,'#fff1bd')+o(78,38,8,5,'#fff1bd')+o(60,62,9,6,'#fff1bd')+o(62,34,4,4,'#3d5b22')+o(56,78,4,4,'#3d5b22'))],
pepperoni:['Pizza pepperoni',slice(pep)],
napo:['Pizza napolitana',slice([[42,40],[76,38],[60,60]].map(a=>o(a[0],a[1],12,8,'#e0402a')+o(a[0],a[1],7,4.5,'#ff8262')).join('')+p('M52 74Q60 64 68 76Q60 82 52 74Z','#2f8a35')+p('M56 34Q62 26 68 36Q62 42 56 34Z','#2f8a35'))],
empanada:['Empanada',o(60,82,48,6,'#0002')+p('M10 74Q14 24 60 22T110 74Q60 90 10 74Z','#e8a23c')+[18,32,46,60,74,88,101].map(x=>o(x,77,8,6,'#c97a22')).join('')+o(46,44,10,5,'#f6c871')]};
for(const k in CAPAS)ART[k]=[CAPAS[k][0]];
export const dibujo=k=>CAPAS[k]||!ART[k]?burger(CAPAS[k]?k:'clasica'):`<svg viewBox="0 0 120 100" aria-hidden="true">${ART[k][1]}</svg>`;

export const DIBUJOS = Object.entries(ART).map(([k, v]) => [k, v[0]]);
const luz = c => { const v = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255).map(x => x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
export const tinta = c => luz(c) > .25 ? '#1c0f0a' : '#fff';
export const flotantes = p => p.foto ? [] : (LK[p.dibujo] || LK.clasica)[2].map(f => `<svg viewBox="-22 -22 44 44">${FL[f]}</svg>`);
/* Cada tema: c botones, bg página, sf tarjetas, ink texto, mut texto suave, ln bordes, ac etiquetas, h fondos de los productos [fondo, texto] */
export const TEMAS = {
  brasa: { nombre: 'Brasa', c: '#c2251a', bg: '#fff6ea', sf: '#ffffff', ink: '#23100a', mut: '#6b5248', ln: '#ecdccb', ac: '#ffc531', h: [['#c2251a', '#ffe9c4'], ['#ffc22e', '#3a1206'], ['#3b1410', '#ffcf5a'], ['#1f6b5c', '#fff0c9'], ['#f0742b', '#2a0d04']] },
  noche: { nombre: 'Noche', c: '#ff8a1f', bg: '#14110f', sf: '#221d1a', ink: '#fbf3ea', mut: '#c9bab0', ln: '#40362f', ac: '#ffd23f', h: [['#2a211c', '#ff9b3d'], ['#ff8a1f', '#1a0f07'], ['#7a1f12', '#ffe2c4'], ['#ffd23f', '#1a0f07']] },
  huerta: { nombre: 'Huerta', c: '#1f5c38', bg: '#f6f8ec', sf: '#ffffff', ink: '#12261a', mut: '#4c6152', ln: '#d9e2c8', ac: '#ffd02e', h: [['#1f5c38', '#ffe04a'], ['#ffd02e', '#173f27'], ['#cfe39a', '#173f27'], ['#0f3a2a', '#d7f08a']] },
  mar: { nombre: 'Mar', c: '#0b4f8a', bg: '#f1f8fb', sf: '#ffffff', ink: '#0c2236', mut: '#47606f', ln: '#cfe2ec', ac: '#ff9a7d', h: [['#0b4f8a', '#d8f1ff'], ['#ff8a6b', '#10243a'], ['#a9dcee', '#0b3558'], ['#0a2f4f', '#ffd9a0']] },
  dulce: { nombre: 'Dulce', c: '#b81f5c', bg: '#fff4f6', sf: '#ffffff', ink: '#35101f', mut: '#70495a', ln: '#f3d3dd', ac: '#ffd36e', h: [['#f7a8c4', '#5c0b2d'], ['#b81f5c', '#ffe9d2'], ['#ffd36e', '#5c1030'], ['#6a1b4d', '#ffd1e0']] },
  cafe: { nombre: 'Café', c: '#7a3f1d', bg: '#faf4ea', sf: '#ffffff', ink: '#2b170c', mut: '#685243', ln: '#e6d8c4', ac: '#eebd76', h: [['#4a2615', '#f6dfb8'], ['#eebd76', '#3a1c0d'], ['#7a3f1d', '#ffeccd'], ['#dcc8aa', '#3a1c0d']] },
};
let tema = TEMAS.brasa;
export const ponerTema = k => tema = TEMAS[k] || TEMAS.brasa;
export const colores = p => p.color ? [p.color, tinta(p.color)] : tema.h[(p.orden || 0) % tema.h.length];
export const ETIQUETAS = { nuevo: 'Nuevo', picante: 'Picante', vegetariano: 'Vegetariano', vegano: 'Vegano', singluten: 'Sin gluten' };
export const urlFoto = f => f.startsWith('ej-') ? `/ejemplo/${esc(f.slice(3))}.webp` : `/api/foto/${esc(f)}`; // ej- = fotos de ejemplo
export const mini = p => p.foto ? `<img src="${urlFoto(p.foto)}" alt="" loading="lazy">` : dibujo(p.dibujo);
export const conCapas = p => !!CAPAS[p.dibujo] && (!p.foto || p.foto.startsWith('ej-'));
export const gigante = (p, dib) => p.foto && !dib ? `<img src="${urlFoto(p.foto)}" alt="">` : grande(p.dibujo);
