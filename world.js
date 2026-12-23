// The park, the town, the sky, and the light that runs out as the clock does.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { toon, rimU, FANS, eyeGlow } from './kids.js';
import { L, W, GW, GH, ND } from './sim.js';

let seed = 7; const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const rr = (a, b) => a + rand() * (b - a), pick = a => a[Math.floor(rand() * a.length)];
const C = (...a) => new THREE.Color(...a), mix = (a, b, t) => a + (b - a) * t;
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const tex = (c, o = {}) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; Object.assign(t, o); return t; };

// ---------- geometry with baked colours ----------
function tint(g, col, top) { // flat colour, optional lighter top / darker foot
  g = g.index ? g.toNonIndexed() : g; const n = g.attributes.position.count, a = new Float32Array(n * 3), c = C(col), d = top ? C(top) : null, q = C();
  g.computeBoundingBox(); const y0 = g.boundingBox.min.y, y1 = g.boundingBox.max.y;
  for (let i = 0; i < n; i++) { q.copy(c); if (d) q.lerp(d, (g.attributes.position.getY(i) - y0) / (y1 - y0 || 1)); a.set([q.r, q.g, q.b], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
}
const at = (g, x, y, z, ry = 0, rx = 0, rz = 0) => g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1)));
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), cyl = (a, b, h, s = 10) => new THREE.CylinderGeometry(a, b, h, s);

// ---------- sky ----------
const SKIES = [
  { top: '#2f7fe0', mid: '#6fb9f5', low: '#d9f1fb', cl: ['#ffffff', '#e6f0fb', '#a9c4e6'], wisp: 'rgba(255,255,255,.35)' },
  { top: '#3b2f7a', mid: '#d9566a', low: '#ffb35c', cl: ['#ffcf9e', '#e8707a', '#7a3f7e'], wisp: 'rgba(255,214,170,.45)' },
  { top: '#0b1030', mid: '#1c2f5c', low: '#4f8a86', cl: ['#6f93b0', '#3f5f86', '#24385f'], wisp: 'rgba(150,165,230,.16)' },
];
function paintSky(S, big) {
  const w = big ? 4096 : 2048, h = w / 4, [c, x] = canvas(w, h); seed = 4242; const k = w / 4096;
  const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, S.top); g.addColorStop(0.55, S.mid); g.addColorStop(0.92, S.low); g.addColorStop(1, S.low); x.fillStyle = g; x.fillRect(0, 0, w, h);
  if (S === SKIES[2]) for (let i = 0; i < 700; i++) { x.fillStyle = `rgba(255,250,225,${rr(0.25, 1)})`; const r = rr(0.8, 2.6) * k; x.beginPath(); x.arc(rr(0, w), rr(0, h * 0.75), r, 0, 7); x.fill(); }
  x.lineCap = 'round'; x.strokeStyle = S.wisp; for (let i = 0; i < 46; i++) { const y = rr(h * 0.1, h * 0.7), X = rr(0, w), l = rr(120, 520) * k; x.lineWidth = rr(2, 9) * k; x.beginPath(); x.moveTo(X, y); x.quadraticCurveTo(X + l / 2, y - rr(4, 26) * k, X + l, y + rr(-8, 8) * k); x.stroke(); }
  // big heaped clouds, painted light-over-mid-over-shade
  const cloud = (cx, base, cw, ch) => {
    const W2 = Math.ceil(cw * 1.5), H2 = Math.ceil(ch * 1.6), [o, q] = canvas(W2, H2), P = [];
    const n = 34 + Math.floor(cw / (14 * k)); const lump = [rr(0, 6), rr(0, 6)];
    for (let i = 0; i < n; i++) { const u = rr(-1, 1), env = Math.pow(1 - u * u, 0.62) * (0.62 + 0.38 * Math.sin(u * 5 + lump[0]) * Math.sin(u * 9 + lump[1])), v = Math.pow(rand(), 0.7) * env; P.push([W2 / 2 + u * cw * 0.5, H2 * 0.88 - v * ch, (0.1 + 0.13 * (1 - v)) * ch * rr(0.75, 1.25) * (1 - Math.abs(u) * 0.45)]); }
    P.sort((a, b) => a[1] - b[1]); const G3 = Math.ceil(P.length / 3);
    for (let g3 = 0; g3 < 3; g3++) for (const [col, dx, dy, s] of [[S.cl[2], 0.06, 0.1, 1.04], [S.cl[1], -0.05, -0.08, 0.98], [S.cl[0], -0.16, -0.24, 0.86]]) { q.fillStyle = col; q.globalAlpha = g3 && col === S.cl[2] ? 0.28 : 1; for (const [px, py, r] of P.slice(g3 * G3, (g3 + 1) * G3)) { q.beginPath(); q.arc(px + dx * r, py + dy * r, r * s, 0, 7); q.fill(); } }
    q.globalAlpha = 1; q.globalCompositeOperation = 'source-atop'; const f = q.createLinearGradient(0, H2 * 0.45, 0, H2 * 0.95); f.addColorStop(0, S.low + '00'); f.addColorStop(1, S.low + 'dd'); q.fillStyle = f; q.fillRect(0, 0, W2, H2);
    for (const ox of [-w, 0, w]) x.drawImage(o, cx - W2 / 2 + ox, base - H2 * 0.88);
  };
  for (let i = 0; i < 15; i++) cloud((i + rr(0.1, 0.9)) * w / 15, h * rr(0.88, 0.97), rr(200, 420) * k, rr(70, 150) * k);
  for (let i = 0; i < 8; i++) cloud((i + rr(0.15, 0.85)) * w / 8, h * rr(0.86, 0.95), rr(420, 760) * k, rr(230, 400) * k);
  for (let i = 0; i < 9; i++) cloud(rr(0, w), h * rr(0.3, 0.5), rr(120, 300) * k, rr(34, 80) * k);
  return tex(c, { wrapS: THREE.RepeatWrapping, anisotropy: 1 });
}

// ---------- grass ----------
function paintGround() {
  const w = 2048, h = 1366, sx = w / 66, [c, x] = canvas(w, h), X = v => (v + 33) * sx, Y = v => (v + 22) * sx; seed = 99;
  x.fillStyle = '#6fbf3c'; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 12; i++) if (i % 2) { x.fillStyle = 'rgba(180,232,84,.26)'; x.fillRect(X(-L + i * L / 6), Y(-W), L / 6 * sx, W * 2 * sx); }
  for (let i = 0; i < 2600; i++) { const px = rr(0, w), py = rr(0, h), r = rr(6, 40), a = rr(0, 3.1); x.fillStyle = pick(['rgba(58,150,44,.10)', 'rgba(196,232,96,.10)', 'rgba(40,128,52,.09)', 'rgba(236,240,120,.07)']); x.save(); x.translate(px, py); x.rotate(a); x.beginPath(); x.ellipse(0, 0, r, r * 0.4, 0, 0, 7); x.fill(); x.restore(); }
  const worn = (a, b, r, n) => { for (let i = 0; i < n; i++) { const q = rr(0, 6.28), d = Math.pow(rand(), 0.8) * r; x.fillStyle = pick(['rgba(196,158,92,.16)', 'rgba(214,180,110,.15)', 'rgba(170,150,70,.12)']); x.beginPath(); x.ellipse(X(a + Math.cos(q) * d * 0.7), Y(b + Math.sin(q) * d), rr(8, 34), rr(6, 18), rr(0, 3), 0, 7); x.fill(); } };
  worn(-L + 1, 0, 3.2, 150); worn(L - 1, 0, 3.2, 150); worn(0, 0, 2.2, 60); worn(-L + 7, 0, 1.2, 26); worn(L - 7, 0, 1.2, 26);
  // blades
  x.lineCap = 'round'; for (let i = 0; i < 9000; i++) { const px = rr(0, w), py = rr(0, h); x.strokeStyle = pick(['rgba(46,132,44,.32)', 'rgba(214,244,120,.30)', 'rgba(86,176,54,.4)']); x.lineWidth = rr(1, 2.2); x.beginPath(); x.moveTo(px, py); x.lineTo(px + rr(-4, 4), py - rr(4, 11)); x.stroke(); }
  // hand-chalked lines
  const chalk = (f, lw = 4.6) => { for (let k = 0; k < 3; k++) { x.strokeStyle = `rgba(255,255,248,${[0.55, 0.45, 0.35][k]})`; x.lineWidth = lw * [1, 0.6, 1.5][k]; x.setLineDash([[], [23, 5, 40, 3], [7, 9, 15, 4]][k]); x.beginPath(); f(rr(-1, 1), rr(-1, 1)); x.stroke(); } x.setLineDash([]); };
  chalk((a, b) => { x.moveTo(X(-L) + a, Y(-W) + b); x.lineTo(X(L), Y(-W) - b); x.lineTo(X(L) - a, Y(W)); x.lineTo(X(-L), Y(W) + b); x.closePath(); });
  chalk((a) => { x.moveTo(X(0) + a, Y(-W)); x.lineTo(X(0) - a, Y(W)); }); chalk((a, b) => x.arc(X(0) + a, Y(0) + b, 3.4 * sx, 0, 6.3));
  for (const s of [-1, 1]) { chalk((a, b) => { x.moveTo(X(s * L), Y(-5.6) + a); x.lineTo(X(s * (L - 6)), Y(-5.6) + b); x.lineTo(X(s * (L - 6)) + a, Y(5.6)); x.lineTo(X(s * L), Y(5.6)); }); chalk((a, b) => x.arc(X(s * (L - 6)), Y(0) + b, 2.2 * sx, s > 0 ? Math.PI / 2 : -Math.PI / 2, s > 0 ? Math.PI * 1.5 : Math.PI / 2)); }
  x.fillStyle = 'rgba(255,255,248,.9)'; x.beginPath(); x.arc(X(0), Y(0), 6, 0, 7); x.fill();
  return tex(c);
}

function roofTex() { const [c, x] = canvas(128, 128); seed = 5; x.fillStyle = '#fff'; x.fillRect(0, 0, 128, 128); for (let r = 0; r < 4; r++) for (let i = 0; i < 4; i++) { const v = Math.floor(rr(205, 255)); x.fillStyle = `rgb(${v},${v - 8},${v - 14})`; x.beginPath(); x.roundRect(i * 32 + (r % 2) * 16 - 1, r * 32, 32, 34, [0, 0, 14, 14]); x.fill(); x.fillRect(i * 32 + (r % 2) * 16 - 129, r * 32, 32, 28); x.strokeStyle = 'rgba(110,40,30,.45)'; x.lineWidth = 3; x.stroke(); } return tex(c, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping }); }
function leafTex() { const [c, x] = canvas(256, 256); seed = 31; for (let i = 0; i < 74; i++) { const a = rr(0, 6.28), d = Math.pow(rand(), 0.6) * 92, v = Math.floor(rr(196, 255)); x.fillStyle = `rgb(${v},${v},${v - 12})`; x.save(); x.translate(128 + Math.cos(a) * d, 128 + Math.sin(a) * d); x.rotate(a + rr(-0.8, 0.8)); x.beginPath(); x.ellipse(0, 0, rr(15, 25), rr(7, 11), 0, 0, 7); x.fill(); x.restore(); } return tex(c); }

// the sponsor's own logo, taken from the menu page
const mlogo = document.querySelector('#mlogo'); try { await mlogo?.decode(); } catch { /* the board falls back to words */ }

export const windU = { value: 0 };
const sway = (m, amt, h) => { m.onBeforeCompile = s => { s.uniforms.uT = windU; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', `#include <begin_vertex>\n#ifdef USE_INSTANCING\n vec3 ip = instanceMatrix[3].xyz;\n#else\n vec3 ip = vec3(0.);\n#endif\n float sw = sin(uT*1.7 + ip.x*.5 + ip.z*.7 + position.y*1.3) + .4*sin(uT*4.1 + ip.x*2. + position.x*3.);\n transformed.x += sw*${amt}*max(0., position.y${h});`); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;'); }; return m; };

function canopy(blobs, cards, light, dark) { // leaf cards wrapped round a few balls, lit as if they were the balls
  const pos = [], nor = [], uv = [], col = [], idx = [], a = C(dark), b = C(light), q = C(), v = new THREE.Vector3(), n = new THREE.Vector3(), t = new THREE.Vector3(), u = new THREE.Vector3(); let y0 = 1e9, y1 = -1e9; for (const [, y, , r] of blobs) { y0 = Math.min(y0, y - r); y1 = Math.max(y1, y + r); }
  for (const [bx, by, bz, r] of blobs) { const m = Math.round(cards * r * r);
    for (let i = 0; i < m; i++) {
      const y = 1 - 2 * (i + 0.5) / m, a2 = i * 2.39996, s = Math.sqrt(1 - y * y); n.set(Math.cos(a2) * s, y, Math.sin(a2) * s); v.set(bx, by, bz).addScaledVector(n, r * rr(0.78, 1));
      t.set(rr(-1, 1), rr(-1, 1), rr(-1, 1)).cross(n).normalize(); const face = n.clone().addScaledVector(new THREE.Vector3(rr(-1, 1), rr(-0.6, 1), rr(-1, 1)), 0.55).normalize(); t.cross(face).normalize(); u.crossVectors(face, t); const sz = r * rr(0.42, 0.62), k = pos.length / 3, sh = Math.min(1, Math.max(0, (v.y - y0) / (y1 - y0) * 0.85 + n.y * 0.22 + rr(-0.1, 0.12)));
      q.copy(a).lerp(b, sh); for (const [i2, j2] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(v.x + (t.x * i2 + u.x * j2) * sz, v.y + (t.y * i2 + u.y * j2) * sz, v.z + (t.z * i2 + u.z * j2) * sz); nor.push(n.x, n.y, n.z); uv.push(i2 / 2 + 0.5, j2 / 2 + 0.5); col.push(q.r, q.g, q.b); } idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
    } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); return g;
}

// ---------- town ----------
function house(T, x, z, y, w, h, d, ry, o = {}) {
  const wall = o.wall || pick(['#ffe2b0', '#ffd08a', '#f9b98a', '#fff0d4', '#f7a98f', '#ffe9c2', '#f3c6a5']), roof = o.roof || pick(['#e2683c', '#d95a35', '#ee7d48', '#cf5233']), sh = pick(['#3f8f8a', '#4d7fae', '#5a9a5a', '#a85a48', '#e9f0e4']);
  const m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z), put = (arr, g) => arr.push(g.applyMatrix4(m));
  put(T.wall, tint(at(box(w, h, d), 0, h / 2, 0), C(wall).multiplyScalar(0.86), wall)); put(T.edge, at(box(w, h, d), 0, h / 2, 0));
  put(T.wall, tint(at(box(w + 0.12, 0.45, d + 0.12), 0, 0.22, 0), '#cbb294')); put(T.wall, tint(at(box(w + 0.35, 0.16, d + 0.35), 0, h - 0.02, 0), '#fff3dc'));
  // hipped roof
  const e = 0.6, rh = o.rh || Math.min(w, d) * 0.3, a = w / 2 + e, b = d / 2 + e, rg = Math.max(0, w / 2 - d / 2) , P = [[-a, 0, b], [a, 0, b], [a, 0, -b], [-a, 0, -b], [-rg, rh, 0], [rg, rh, 0]], F = [[0, 1, 5, 4], [2, 3, 4, 5]], F3 = [[1, 2, 5], [3, 0, 4]], pos = [], uv = [], tri = (i, j, k) => { const [A, B2, D] = [P[i], P[j], P[k]]; const along = Math.abs(B2[0] - A[0]) > Math.abs(B2[2] - A[2]) ? 0 : 2; for (const q of [A, B2, D]) { pos.push(q[0], q[1] + h + 0.05, q[2]); uv.push(q[along] * 0.42, q[1] * 0.75); } };
  for (const f of F) { tri(f[0], f[1], f[2]); tri(f[0], f[2], f[3]); } for (const f of F3) tri(...f);
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); g = tint(g, roof); put(T.roof, g); put(T.edge, g.clone().applyMatrix4(m.clone().invert()));
  if (rand() < 0.7) { const cx = rr(-w / 4, w / 4); put(T.wall, tint(at(box(0.6, 1.3, 0.6), cx, h + rh * 0.8, -d * 0.12), '#e8c49a')); put(T.wall, tint(at(box(0.78, 0.16, 0.78), cx, h + rh * 0.8 + 0.68, -d * 0.12), roof)); }
  // windows on the front and both sides
  const side = (len, off, r) => { const n = Math.max(1, Math.round(len / 2.3)), fl = Math.max(1, Math.round(h / 3)); for (let f = 0; f < fl; f++) for (let i = 0; i < n; i++) { if (o.shop && f === 0 && r === 0) continue; if (f === 0 && r === 0 && i === Math.floor(n / 2) && !o.shop) { const dg = at(box(1.05, 2.1, 0.12), (i + 0.5) * len / n - len / 2, 1.05, off); put(T.wall, tint(dg, sh)); put(T.edge, at(box(1.05, 2.1, 0.12), (i + 0.5) * len / n - len / 2, 1.05, off)); continue; }
      const wx = (i + 0.5) * len / n - len / 2, wy = f * (h / fl) + h / fl * 0.55, q = new THREE.Matrix4().makeRotationY(r), P2 = (arr, g2) => put(arr, g2.applyMatrix4(q));
      P2(T.wall, tint(at(box(1.08, 1.5, 0.08), wx, wy, off), '#fff7e6')); P2(rand() < 0.62 ? T.lit : T.pane, at(new THREE.PlaneGeometry(0.84, 1.24), wx, wy, off + 0.05)); P2(T.wall, tint(at(box(0.05, 1.24, 0.03), wx, wy, off + 0.06), '#fff7e6')); P2(T.wall, tint(at(box(0.84, 0.05, 0.03), wx, wy + 0.1, off + 0.06), '#fff7e6'));
      if (!o.far) for (const s of [-1, 1]) P2(T.wall, tint(at(box(0.42, 1.46, 0.07), wx + s * 0.78, wy, off + 0.04), sh)); P2(T.wall, tint(at(box(1.3, 0.1, 0.26), wx, wy - 0.8, off + 0.08), '#f3dcb8'));
      if (!o.far && f > 0 && rand() < 0.4) for (let k = 0; k < 6; k++) P2(T.wall, tint(at(new THREE.IcosahedronGeometry(0.13), wx - 0.5 + k * 0.2, wy - 0.66 + rr(0, 0.08), off + 0.16), pick(['#ff6b7d', '#ffd23f', '#57b34a', '#ff94c2', '#57b34a']))); } };
  side(w, d / 2, 0); if (!o.far) { side(d, w / 2, Math.PI / 2); side(d, w / 2, -Math.PI / 2); }
  if (o.shop) { // striped awning and a wide window
    put(T.wall, tint(at(box(w * 0.9, 2.3, 0.1), 0, 1.35, d / 2 + 0.02), '#6b3f2a')); put(T.lit, at(new THREE.PlaneGeometry(w * 0.84, 1.7), 0, 1.45, d / 2 + 0.09)); const n = 10; for (let i = 0; i < n; i++) { put(T.wall, tint(at(box(w * 0.96 / n, 0.06, 1.7), (i + 0.5 - n / 2) * w * 0.96 / n, 2.75, d / 2 + 0.8, 0, 0.42), i % 2 ? '#fff6e6' : o.shop)); put(T.wall, tint(at(box(w * 0.96 / n, 0.3, 0.05), (i + 0.5 - n / 2) * w * 0.96 / n, 2.3, d / 2 + 1.58), i % 2 ? '#fff6e6' : o.shop)); }
    for (const q of [-1, 0.2, 1.3]) { put(T.wall, tint(at(cyl(0.45, 0.45, 0.06, 12), q * w * 0.3, 0.78, d / 2 + 2.4), '#ffffff')); put(T.wall, tint(at(cyl(0.05, 0.05, 0.78, 6), q * w * 0.3, 0.39, d / 2 + 2.4), '#6b5346')); }
  }
}

export class World {
  constructor(scene, big = true) {
    this.scene = scene; this.big = big; const T = { wall: [], roof: [], edge: [], lit: [], pane: [] };
    // sky dome
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(300, 48, 24, 0, Math.PI * 2, 0, Math.PI * 0.56), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { a: { value: null }, b: { value: null }, k: { value: 0 }, o: { value: 0 } }, vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: `uniform sampler2D a,b; uniform float k,o; varying vec3 d; void main(){ vec3 n=normalize(d); float u=atan(n.x,-n.z)/6.28318+.5+o; float v=clamp(asin(n.y)/.95,0.,1.); vec2 q=vec2(u,v*.985+.012); gl_FragColor=vec4(mix(textureGrad(a,q,vec2(0.),vec2(0.)).rgb,textureGrad(b,q,vec2(0.),vec2(0.)).rgb,k),1.); \n#include <colorspace_fragment>\n }` }));
    this.sky.renderOrder = -10; this.sky.frustumCulled = false; scene.add(this.sky); this.skies = SKIES.map(s => paintSky(s, big));
    scene.fog = new THREE.Fog('#d9f1fb', 60, 210);
    // light
    this.hemi = new THREE.HemisphereLight('#bfe0ff', '#8fc46a', 1.2); this.sun = new THREE.DirectionalLight('#fff2d0', 2.6); scene.add(this.hemi, this.sun, this.sun.target);
    const s = this.sun.shadow; this.sun.castShadow = true; s.mapSize.set(big ? 2048 : 1024, big ? 2048 : 1024); Object.assign(s.camera, { left: -31, right: 31, top: 24, bottom: -20, near: 1, far: 90 }); s.bias = -0.0006; s.normalBias = 0.03; s.radius = 1;
    // ground
    const G = m => { m.receiveShadow = true; scene.add(m); return m; };
    const pg = G(new THREE.Mesh(new THREE.PlaneGeometry(66, 44).rotateX(-Math.PI / 2), toon({ map: paintGround() })));
    const far = []; const flat = (w, d, x, z, c, y = 0) => far.push(tint(at(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), x, y, z), c));
    flat(300, 60, 0, 52, '#6cba3b', -0.02); flat(120, 44, -93, 0, '#6cba3b', -0.02); flat(120, 44, 93, 0, '#6cba3b', -0.02); flat(300, 5, 0, -24.5, '#6cba3b', -0.02);
    flat(300, 2.6, 0, -18.6, '#f0d6a4', 0.012); flat(300, 1.6, 0, -26.2, '#ead9c0', 0.12); flat(300, 7, 0, -30.4, '#8d8a96', 0); flat(300, 2.2, 0, -34.9, '#ead9c0', 0.14); far.push(tint(at(box(300, 0.14, 0.2), 0, 0.07, -26.95), '#fff3dc')); far.push(tint(at(box(300, 0.14, 0.2), 0, 0.07, -33.85), '#fff3dc'));
    for (let i = -20; i < 20; i++) flat(1.6, 0.16, i * 4, -30.4, '#fff6e0', 0.01);
    // the hill the town climbs
    const hill = new THREE.PlaneGeometry(300, 130, 60, 26).rotateX(-Math.PI / 2); hill.translate(0, 0, -100); const hp = hill.attributes.position; const lift = (x, z) => { const q = Math.max(0, -z - 39); return q * 0.125 * (1 + 0.25 * Math.sin(x * 0.045 + 1)) + Math.max(0, Math.abs(x) - 30) * q * 0.0022; }; this.lift = lift; for (let i = 0; i < hp.count; i++) hp.setY(i, lift(hp.getX(i), hp.getZ(i))); hill.computeVertexNormals(); far.push(tint(hill, '#74b84a', '#5fa355'));
    // street running up through the town
    const st = new THREE.PlaneGeometry(6, 90, 1, 30).rotateX(-Math.PI / 2); st.translate(0, 0, -79); const sp = st.attributes.position; for (let i = 0; i < sp.count; i++) { const z = sp.getZ(i); sp.setX(i, sp.getX(i) + Math.sin((z + 34) * 0.05) * 4 - 1); sp.setY(i, lift(sp.getX(i), z) + 0.12); } st.computeVertexNormals(); far.push(tint(st, '#d9c3a0'));
    G(new THREE.Mesh(mergeGeometries(far.map(g => { g.deleteAttribute('uv'); return g; })), toon({ vertexColors: true })));

    // houses
    seed = 2024; const road = z => Math.sin((z + 34) * 0.05) * 4 - 1;
    house(T, -9.4, -39.5, 0, 9, 6.4, 7, 0, { wall: '#ffd79a' }); house(T, 8.2, -39.5, 0, 10.5, 6.2, 7, 0, { shop: '#ff5a4d', wall: '#ffb98c' });
    house(T, -20.4, -39.8, 0, 9.6, 8.6, 7, 0, { wall: '#f9a58b' }); house(T, 19.8, -39.6, 0, 9.4, 8.4, 7, 0, { wall: '#fff0d0' }); house(T, -31.6, -40, 0, 10, 6.2, 7, 0, { shop: '#2f9e8f' }); house(T, 31.2, -40, 0, 10.6, 6.6, 7, 0, { wall: '#ffcf8b' }); house(T, -44, -40, 0, 11, 8.4, 7, 0); house(T, 43.6, -40, 0, 11, 8.6, 7, 0); house(T, 56, -40, 0, 11, 6, 7, 0); house(T, -57, -40, 0, 12, 6.2, 7, 0);
    for (const [z, n, gap] of [[-52, 5, 12.5], [-64, 6, 13], [-77, 7, 13], [-91, 8, 13.5]]) for (let i = -n; i <= n; i++) { const x = i * gap + rr(-2, 2) + road(z), w = rr(7, 10); if (Math.abs(x - road(z)) < w / 2 + 3.4) continue; if (rand() < 0.14) continue; house(T, x, z + rr(-2, 2), lift(x, z) - 0.6, w, rr(5.4, 9), rr(6, 7.4), rr(-0.18, 0.18), { far: z < -58 }); }
    // bell tower
    const tx = 24, tz = -70, ty = lift(tx, tz); T.wall.push(tint(at(box(4.6, 18, 4.6), tx, ty + 8, tz), '#f5cf9d', '#ffe6bd')); T.edge.push(at(box(4.6, 18, 4.6), tx, ty + 8, tz)); T.wall.push(tint(at(box(5.2, 0.5, 5.2), tx, ty + 17, tz), '#fff3dc')); T.wall.push(tint(at(box(4, 4, 4), tx, ty + 19, tz), '#ffdfb0')); T.edge.push(at(box(4, 4, 4), tx, ty + 19, tz)); for (const q of [-0.9, 0.9]) T.pane.push(at(new THREE.PlaneGeometry(0.95, 2.4), tx + q, ty + 19.1, tz + 2.02)); const cone = tint(at(new THREE.ConeGeometry(3.5, 4, 4), tx, ty + 23, tz, Math.PI / 4), '#dd6038'); T.wall.push(cone); T.lit.push(at(new THREE.CircleGeometry(1.15, 20), tx, ty + 13.6, tz + 2.32)); T.wall.push(tint(at(box(0.12, 0.85, 0.06), tx, ty + 13.9, tz + 2.36), '#4a2f2a'), tint(at(box(0.6, 0.12, 0.06), tx + 0.24, ty + 13.6, tz + 2.36), '#4a2f2a'));
    // park wall, benches, cars, bags, lamp posts
    const pr = T.wall; for (let i = -14; i <= 14; i++) if (Math.abs(i) !== 6) { pr.push(tint(at(box(4.1, 0.8, 0.5), i * 4.1, 0.4, -22.6), '#e2c39a', '#f6e0ba')); pr.push(tint(at(box(4.2, 0.14, 0.64), i * 4.1, 0.86, -22.6), '#fff0d2')); }
    const bench = (x, z, r) => { for (const q of [-0.18, 0, 0.18]) pr.push(tint(at(at(box(2.2, 0.06, 0.14), 0, 0.48, q), x, 0, z, r), '#c9763d')); for (const q of [0.66, 0.84]) pr.push(tint(at(at(box(2.2, 0.13, 0.05), 0, q, -0.27), x, 0, z, r), '#d98548')); for (const q of [-0.9, 0.9]) pr.push(tint(at(at(box(0.08, 0.5, 0.5), q, 0.25, 0), x, 0, z, r), '#3c4a52')); };
    bench(-13.4, -16.2, 0); bench(0.2, -16.2, 0); bench(10.4, -16.2, 0); bench(17.6, -16.2, 0);
    const car = (x, z, col, parent) => { const a = parent || pr, B2 = new THREE.CapsuleGeometry(0.62, 2.1, 6, 14).rotateZ(Math.PI / 2); B2.scale(1, 0.62, 1.15); a.push(tint(at(B2, x, 0.66, z), col)); const top = new THREE.SphereGeometry(0.85, 16, 10); top.scale(1.12, 0.78, 0.82); a.push(tint(at(top, x - 0.1, 1.05, z), col)); const gl = new THREE.SphereGeometry(0.85, 16, 10); gl.scale(1.0, 0.6, 0.86); a.push(tint(at(gl, x - 0.1, 1.12, z), '#2e4a66')); for (const [i, j] of [[-0.95, 0.62], [0.95, 0.62], [-0.95, -0.62], [0.95, -0.62]]) { a.push(tint(at(cyl(0.34, 0.34, 0.22, 14), x + i, 0.34, z + j, 0, Math.PI / 2), '#332f3b')); a.push(tint(at(cyl(0.16, 0.16, 0.24, 10), x + i, 0.34, z + j, 0, Math.PI / 2), '#f4efe6')); } a.push(tint(at(new THREE.SphereGeometry(0.13, 8, 6), x + 1.6, 0.72, z + 0.42), '#fff3b8'), tint(at(new THREE.SphereGeometry(0.13, 8, 6), x + 1.6, 0.72, z - 0.42), '#fff3b8')); };
    car(-15.5, -33, '#58b6c9'); car(-24.5, -33, '#ffd34e'); car(15.6, -33, '#f2f0ea'); car(26.8, -33, '#e8604c');
    const bag = (x, z, c, r) => { const q = g => at(g, x, 0, z, r), d = C(c).offsetHSL(0, 0, -0.1); pr.push(tint(q(at(box(0.44, 0.42, 0.26), 0, 0.22, 0)), c), tint(q(at(cyl(0.22, 0.22, 0.26, 14), 0, 0.43, 0, 0, Math.PI / 2)), c), tint(q(at(box(0.32, 0.22, 0.1), 0, 0.17, 0.16)), d), tint(q(at(new THREE.TorusGeometry(0.07, 0.02, 6, 12), 0, 0.67, 0)), d)); }; bag(-3.4, -14.9, '#ff5d6c', 0.2); bag(-2.8, -15.2, '#3fa7d6', -0.3); bag(-2.2, -14.8, '#ffb52e', 0.5); bag(-4, -15.3, '#7bc950', 0); bag(8, -14.7, '#9b6bdf', 0.4); bag(-17.4, -14.4, '#ff8a3d', 0.1);
    this.lamps = [-20.5, -10.6, 0.9, 11.2, 21].map(x => [x, -17]); this.lamps.push([-19, 15.4], [19, 15.4]); const bulbs = []; for (const [x, z] of this.lamps) { pr.push(tint(at(cyl(0.06, 0.1, 4.4, 8), x, 2.2, z), '#2f4a4a'), tint(at(cyl(0.18, 0.22, 0.4, 8), x, 0.2, z), '#2f4a4a'), tint(at(new THREE.ConeGeometry(0.42, 0.3, 8), x, 4.98, z), '#2f4a4a')); bulbs.push(at(new THREE.SphereGeometry(0.27, 12, 10), x, 4.64, z)); }
    const mesh = (arr, mat, sh = true) => { const g = mergeGeometries(arr.map(q => { const r = q.index ? q.toNonIndexed() : q; for (const n in r.attributes) if (!(n === 'position' || n === 'normal' || (n === 'color' && mat.vertexColors) || (n === 'uv' && mat.map))) r.deleteAttribute(n); return r; })), m = new THREE.Mesh(g, mat); m.castShadow = sh; m.receiveShadow = true; scene.add(m); return m; };
    mesh(T.wall, toon({ vertexColors: true })); mesh(T.roof, toon({ vertexColors: true, map: roofTex() })); this.lit = mesh(T.lit, new THREE.MeshBasicMaterial({ color: '#6f9bb5' }), false); mesh(T.pane, new THREE.MeshBasicMaterial({ color: '#5b8199' }), false); this.pane = scene.children.at(-1); this.bulb = mesh(bulbs, new THREE.MeshBasicMaterial({ color: '#fff7dc' }), false);
    const eg = new THREE.EdgesGeometry(mergeGeometries(T.edge.map(q => { const r = q.index ? q.toNonIndexed() : q; for (const n in r.attributes) if (n !== 'position') r.deleteAttribute(n); return r; })), 25); scene.add(new THREE.LineSegments(eg, new THREE.LineBasicMaterial({ color: '#5a2f33', transparent: true, opacity: 0.55 })));
    const cg = []; car(0, 0, '#6fce8d', cg); this.car = new THREE.Mesh(mergeGeometries(cg.map(q => { const r = q.index ? q.toNonIndexed() : q; r.deleteAttribute('uv'); return r; })), toon({ vertexColors: true })); this.car.position.set(-60, 0, -29.2); scene.add(this.car);

    // bunting and bulbs strung between the lamps
    const strung = [], flags = [], fc = ['#ff5a5f', '#ffc91f', '#2b7de9', '#ffffff', '#35b37e']; for (let i = 0; i < 4; i++) { const [a, z] = this.lamps[i], [b] = this.lamps[i + 1]; for (let k = 0; k <= 12; k++) { const u = k / 12, x = mix(a, b, u), y = 4.4 - Math.sin(u * Math.PI) * 1.05; if (k < 12) { const f = new THREE.BufferGeometry(); f.setAttribute('position', new THREE.Float32BufferAttribute([x + 0.1, y, z, x + 0.72, y - 0.03, z, x + 0.4, y - 0.68, z + 0.05], 3)); f.computeVertexNormals(); flags.push(tint(f, fc[(k + i) % 5])); } if (k > 0) strung.push(at(new THREE.SphereGeometry(0.075, 6, 5), x, y - 0.04, z + 0.06)); } }
    const fm = toon({ vertexColors: true, side: THREE.DoubleSide }); const fl = new THREE.Mesh(mergeGeometries(flags), fm); fl.castShadow = true; scene.add(fl); this.string = mesh(strung, new THREE.MeshBasicMaterial({ color: '#fff3c4' }), false);

    // sponsor boards, investor chairs and pitch-deck corner flags
    const board = (txt, bg, fg, w = 1024, h = 224) => { const [c, x] = canvas(w, h); x.fillStyle = bg; x.fillRect(0, 0, w, h); x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle'; let f = 150; do { x.font = `italic 900 ${f}px Grandstander, "Arial Rounded MT Bold", Arial, sans-serif`; f -= 6; } while (x.measureText(txt).width > w * 0.9); x.fillText(txt, w / 2, h / 2 + 10); return tex(c); };
    const sponsor = (w = 1024, h = 280) => { const [c, x] = canvas(w, h), s = 224, y = (h - s) / 2, F = f => `${f}px Grandstander, "Arial Rounded MT Bold", Arial, sans-serif`; x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, h); if (mlogo?.naturalWidth) { x.save(); x.beginPath(); x.roundRect(40, y, s, s, 50); x.clip(); x.drawImage(mlogo, 40, y, s, s); x.restore(); } x.fillStyle = '#1e293b'; x.textBaseline = 'alphabetic'; x.font = '700 ' + F(74); x.fillText('Sponsored by', 306, 104); let f = 176; do { x.font = '900 ' + F(f); f -= 4; } while (x.measureText('MerlinAI').width > w - 340); x.fillText('MerlinAI', 300, 240); return tex(c); };
    for (const [x, t, bg, fg, wd = 3.7] of [[-14.6, 'Dead stock', '#23212c', '#ffffff'], [-3.9, 'Fall / Winter / Forever', '#ffc91f', '#2b1a2e'], [0.1, null, '#ffffff', '', 4], [9.9, 'Brains: $9/mo', '#8547e8', '#ffffff'], [18.2, null, '#ffffff', '', 4]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(wd, t ? 0.8 : 1.09, 0.12), [0, 1, 2, 3, 4, 5].map(i => toon(i === 4 ? { map: t ? board(t, bg, fg) : sponsor() } : { color: bg }))); m.position.set(x, t ? 0.44 : 0.58, -13.75); m.rotation.x = -0.1; m.castShadow = m.receiveShadow = true; scene.add(m); }
    const chairs = []; for (const f of FANS) if (f.sit) { const stripe = f.kit.shirt; for (let i = 0; i < 5; i++) { const c = i % 2 ? '#fffaf0' : stripe; chairs.push(tint(at(box(0.17, 0.06, 0.66), f.x + (i - 2) * 0.17, 0.44, f.z + 0.1), c), tint(at(box(0.17, 0.86, 0.06), f.x + (i - 2) * 0.17, 0.86, f.z - 0.32, 0, -0.2), c)); } for (const q of [-0.46, 0.46]) chairs.push(tint(at(box(0.05, 0.05, 0.8), f.x + q, 0.68, f.z), '#dfe5ec'), tint(at(box(0.05, 0.9, 0.05), f.x + q, 0.4, f.z, 0, 0.62), '#dfe5ec'), tint(at(box(0.05, 0.9, 0.05), f.x + q, 0.4, f.z, 0, -0.62), '#dfe5ec')); } mesh(chairs, toon({ vertexColors: true }));
    const [dc, dx] = canvas(256, 176); dx.fillStyle = '#ffffff'; dx.fillRect(0, 0, 256, 176); dx.fillStyle = '#8547e8'; dx.fillRect(0, 0, 256, 40); dx.fillStyle = '#ffffff'; dx.font = '900 30px Grandstander, Arial'; dx.fillText('Our TAM', 12, 32); dx.lineWidth = 13; dx.lineCap = dx.lineJoin = 'round'; dx.strokeStyle = '#ff4b3e'; dx.beginPath(); dx.moveTo(22, 154); dx.lineTo(120, 146); dx.lineTo(180, 118); dx.lineTo(236, 56); dx.stroke(); const deck = tex(dc);
    for (const x of [-L, L]) for (const z of [-W, W]) { const q = new THREE.Mesh(cyl(0.03, 0.03, 1.5, 6), toon({ color: '#fff3dc' })); q.position.set(x, 0.75, z); q.castShadow = true; const f = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.43), toon({ map: deck, side: THREE.DoubleSide })); f.position.set(x + 0.33, 1.27, z); f.castShadow = true; scene.add(q, f); }

    // trees
    const lt = leafTex(), leaf = (c) => sway(toon({ map: lt, alphaTest: 0.5, vertexColors: true, side: THREE.DoubleSide, color: c }), 0.018, '-1.5');
    const kinds = [canopy([[0, 5.2, 0, 1.9], [1.5, 4.5, 0.4, 1.45], [-1.5, 4.6, -0.2, 1.5], [0.2, 4.4, 1.3, 1.35], [0.4, 6.3, -0.2, 1.3], [-0.6, 4.3, -1.2, 1.3]], 24, '#c6ea52', '#2c8a4a'), canopy([[0, 4.6, 0, 1.6], [0.8, 5.6, 0.2, 1.25], [-0.9, 5.3, 0, 1.2], [0, 6.5, 0, 1]], 25, '#a6de4e', '#1f7d55'), canopy([[0, 1.6, 0, 0.72], [0, 2.7, 0, 0.72], [0, 3.8, 0, 0.6], [0, 4.7, 0, 0.45], [0, 5.4, 0, 0.3]], 46, '#5fae4b', '#1b5f49')], bush = canopy([[0, 0.55, 0, 0.75], [0.8, 0.42, 0.1, 0.6], [-0.75, 0.45, 0, 0.62]], 42, '#b5e24c', '#2f8a45');
    const trunk = (() => { const g = cyl(0.16, 0.32, 4, 8); g.translate(0, 2, 0); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + Math.sin(p.getY(i) * 0.9) * 0.12); g.computeVertexNormals(); const b = cyl(0.07, 0.13, 1.6, 6); at(b, 0.6, 3.5, 0.1, 0, 0, -0.8); const c = cyl(0.07, 0.13, 1.5, 6); at(c, -0.55, 3.6, 0, 0, 0, 0.75); return mergeGeometries([g, b, c].map(q => tint(q, '#7a4a2f', '#a56a3f'))); })();
    seed = 77; const S = [[], [], []]; const add = (k, x, z, s = 1, y = 0) => S[k].push([x, y, z, s * rr(0.92, 1.1), rr(0, 6.28)]);
    add(0, -24, -20.2, 1.35); add(0, -15.4, -20.6, 1.15); add(1, -5.6, -21, 0.95); add(0, 6.6, -20.8, 1.1); add(1, 15.4, -20.4, 1.15); add(0, 24.4, -20, 1.45); add(1, -30, -17, 1.2); add(0, 31, -16, 1.3);
    for (let i = 0; i < 11; i++) { add(i % 2, -28.5 - rr(0, 5), -12 + i * 3.4, rr(0.95, 1.35)); add((i + 1) % 2, 28.5 + rr(0, 5), -12 + i * 3.4, rr(0.95, 1.35)); } for (let i = 0; i < 13; i++) add(i % 2, -33 + i * 5.6, 37 + rr(0, 5), rr(1, 1.4));
    for (let i = 0; i < 34; i++) { const z = -rr(47, 104), x = rr(-75, 75); if (Math.abs(x - road(z)) < 5) continue; add(rand() < 0.55 ? 2 : rand() < 0.5 ? 0 : 1, x, z, rr(0.9, 1.5), lift(x, z) - 0.3); } for (const x of [-14.8, 14, 25.6, -26]) add(2, x, -36.4, 1.05);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), inst = (g, m, list, sh) => { const q = new THREE.InstancedMesh(g, m, list.length); list.forEach(([x, y, z, s, r], i) => q.setMatrixAt(i, M.compose(new THREE.Vector3(x, y, z), Q.setFromAxisAngle(up, r), new THREE.Vector3(s, s, s)))); q.castShadow = sh; q.receiveShadow = false; q.frustumCulled = false; scene.add(q); return q; };
    kinds.forEach((g, i) => inst(g, leaf(['#ffffff', '#fffbe0', '#f0ffe8'][i]), S[i], true)); inst(trunk, toon({ vertexColors: true }), [...S[0], ...S[1]], true);
    const bs = []; for (let i = 0; i < 26; i++) { const x = -34 + i * 2.7; if (rand() < 0.75) bs.push([x + rr(-0.6, 0.6), 0, -21.6 + rr(-0.3, 0.3), rr(0.7, 1.15), rr(0, 6)]); } for (const x of [-25, 25]) for (let i = 0; i < 9; i++) bs.push([x + Math.sign(x) * rr(0, 1.4), 0, -14 + i * 3.6, rr(0.8, 1.2), rr(0, 6)]); for (let i = 0; i < 16; i++) bs.push([-30 + i * 4, 0, 32 + rr(0, 1), rr(0.9, 1.3), rr(0, 6)]); inst(bush, leaf('#ffffff'), bs, true);
    // far hills
    for (const [r, h, c, z] of [[70, 17, '#6aa786', -190], [90, 25, '#86bcb4', -225]]) for (let i = -3; i <= 3; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12, 0, 6.3, 0, 1.6), toon({ color: c })); m.scale.set(r, h * (0.75 + 0.35 * Math.sin(i * 2.1 + r)), 40); m.position.set(i * 62 + r * 0.2, -2, z); scene.add(m); }

    // grass tufts and flowers
    const bl = (() => { const p = [], n = [], c = [], a = C('#63b83a'), b = C('#c9ee6a'); for (let i = 0; i < 5; i++) { const q = i * 1.3, dx = Math.cos(q), dz = Math.sin(q), w = 0.035, l = 0.12; p.push(-dz * w + dx * 0.03, 0, dx * w + dz * 0.03, dz * w + dx * 0.03, 0, -dx * w + dz * 0.03, dx * l, 0.2 + (i % 3) * 0.05, dz * l); for (let k = 0; k < 3; k++) n.push(0, 1, 0); c.push(a.r, a.g, a.b, a.r, a.g, a.b, b.r, b.g, b.b); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return g; })();
    seed = 12; const tu = [], N = big ? 5200 : 2200; for (let i = 0; i < N; i++) { const x = rr(-30, 30), z = rr(-17, 19), inn = Math.abs(x) < L && Math.abs(z) < W; if (inn && (Math.hypot(Math.abs(x) - L, z) < 3 || rand() < 0.35)) continue; tu.push([x, 0, z, inn ? rr(0.45, 0.8) : rr(0.9, 1.9), rr(0, 6)]); }
    const tm = inst(bl, sway(toon({ vertexColors: true, side: THREE.DoubleSide }), 0.25, ''), tu, false); tm.receiveShadow = true;
    const fw = (() => { const g = []; for (let i = 0; i < 5; i++) { const q = i * 1.2566; g.push(tint(at(new THREE.CircleGeometry(0.05, 6), Math.cos(q) * 0.05, 0.27, Math.sin(q) * 0.05, 0, -Math.PI / 2 + 0.3), '#ffffff')); } g.push(tint(at(new THREE.CircleGeometry(0.035, 6), 0, 0.285, 0.005, 0, -Math.PI / 2 + 0.3), '#ffc21f')); return mergeGeometries(g); })(); const fs = []; for (let i = 0; i < 420; i++) { const x = rr(-30, 30), z = rand() < 0.6 ? rr(-17, -13.2) : rr(13.6, 19); fs.push([x, 0, z, rr(0.8, 1.5), rr(0, 6)]); } inst(fw, sway(toon({ vertexColors: true, side: THREE.DoubleSide }), 0.12, ''), fs, false);

    // goals
    this.goals = [-1, 1].map(s => this.goal(s));
    // dusk lights
    this.pts = [[-10.6, -15.5], [11.2, -15.5], [-14, 14], [14, 14]].map(([x, z]) => { const l = new THREE.PointLight('#ffc978', 0, 26, 1.2); l.position.set(x, 5.2, z); scene.add(l); return l; });
    const [gc, gx] = canvas(128, 128), gg = gx.createRadialGradient(64, 64, 2, 64, 64, 64); gg.addColorStop(0, 'rgba(255,225,150,1)'); gg.addColorStop(0.25, 'rgba(255,200,110,.45)'); gg.addColorStop(1, 'rgba(255,180,90,0)'); gx.fillStyle = gg; gx.fillRect(0, 0, 128, 128); this.halo = new THREE.SpriteMaterial({ map: tex(gc), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0, fog: false }); for (const [x, z] of this.lamps) { const q = new THREE.Sprite(this.halo); q.position.set(x, 4.64, z); q.scale.setScalar(4.6); scene.add(q); }
    // moon, bats and ground mist: they arrive with the dark
    const [mc, mx] = canvas(256, 256); mx.fillStyle = '#f4ffd9'; mx.beginPath(); mx.arc(128, 128, 122, 0, 7); mx.fill(); mx.fillStyle = 'rgba(150,190,150,.5)'; for (const [a, b2, c] of [[90, 90, 26], [160, 70, 14], [150, 150, 34], [80, 170, 16], [190, 120, 12], [112, 128, 10]]) { mx.beginPath(); mx.arc(a, b2, c, 0, 7); mx.fill(); }
    this.moon = new THREE.Mesh(new THREE.CircleGeometry(17, 48), new THREE.MeshBasicMaterial({ map: tex(mc), transparent: true, opacity: 0, fog: false, depthWrite: false })); this.moon.position.set(-34, 74, -262); this.moon.renderOrder = -9; scene.add(this.moon); this.moonHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.halo.map, color: '#c9ffd9', blending: THREE.AdditiveBlending, transparent: true, opacity: 0, fog: false, depthWrite: false })); this.moonHalo.scale.setScalar(130); this.moonHalo.position.copy(this.moon.position); this.moonHalo.renderOrder = -8; scene.add(this.moonHalo);
    const wing = new THREE.BufferGeometry(); wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.25, 0, 0, 0.3, 1.1, 0.12, -0.2, 0, 0, 0.3, 0.6, 0, 0.45, 1.1, 0.12, -0.2, 1.1, 0.12, -0.2, 0.6, 0, 0.45, 1.5, 0, 0.35], 3)); const bm = new THREE.MeshBasicMaterial({ color: '#1a1030', side: THREE.DoubleSide, fog: false }); this.bats = Array.from({ length: 9 }, (_, i) => { const g = new THREE.Group(), a = new THREE.Mesh(wing, bm), b2 = new THREE.Mesh(wing, bm); b2.scale.x = -1; g.add(a, b2); g.scale.setScalar(0.75); g.q = [i * 0.7, 9 + (i % 4) * 4, 13 + (i % 3) * 2.2, 0.35 + (i % 5) * 0.05]; scene.add(g); return g; });
    const [fc2, fx2] = canvas(256, 128); for (let i = 0; i < 60; i++) { const X = rr(50, 206), Y = rr(48, 88), R2 = rr(14, 40), q = fx2.createRadialGradient(X, Y, 1, X, Y, R2); q.addColorStop(0, 'rgba(255,255,255,.12)'); q.addColorStop(1, 'rgba(255,255,255,0)'); fx2.fillStyle = q; fx2.fillRect(0, 0, 256, 128); } this.mistM = new THREE.MeshBasicMaterial({ map: tex(fc2), color: '#b7f5dc', transparent: true, opacity: 0, depthWrite: false, fog: false }); this.mist = Array.from({ length: big ? 20 : 9 }, (_, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(15, 2.6), this.mistM); m.position.set(rr(-28, 28), 0.75, -17 + i * (big ? 1.5 : 3.3)); m.v = rr(0.25, 0.8) * (i % 2 ? 1 : -1); m.renderOrder = 3; scene.add(m); return m; });
    this.tod = -1; this.set(0);
  }
  goal(s) {
    const g = new THREE.Group(), m = toon({ color: '#ffffff' }), bar = (h, x, y, z, rz = 0, rx = 0, r = 0.075) => { const q = new THREE.Mesh(cyl(r, r, h, 10), m); q.position.set(x, y, z); q.rotation.set(rx, 0, rz); q.castShadow = true; g.add(q); };
    bar(GH, 0, GH / 2, -GW); bar(GH, 0, GH / 2, GW); bar(GW * 2 + 0.15, 0, GH, 0, 0, Math.PI / 2); for (const z of [-GW, GW]) { const l = Math.hypot(ND, GH); bar(l, s * ND / 2, GH / 2, z, s * Math.atan2(ND, GH), 0, 0.035); bar(ND, s * ND / 2, 0.04, z, Math.PI / 2, 0, 0.035); } bar(GW * 2, s * ND, 0.04, 0, 0, Math.PI / 2, 0.035);
    // net: a grid of lines on the back and two sides
    const nz = 18, ny = 9, V = [], I = []; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nz; i++) V.push(s * ND * (1 - j / ny), GH * j / ny, -GW + 2 * GW * i / nz); const id = (i, j) => j * (nz + 1) + i; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nz; i++) { if (i < nz) I.push(id(i, j), id(i + 1, j)); if (j < ny) I.push(id(i, j), id(i, j + 1)); }
    const back = V.length / 3; for (const z of [-GW, GW]) for (let j = 0; j <= 7; j++) { const y = GH * j / 8, k = V.length / 3; V.push(0, y, z, s * ND * (1 - y / GH), y, z); I.push(k, k + 1); } for (const z of [-GW, GW]) for (let i = 1; i < 6; i++) { const x = ND * i / 6, k = V.length / 3; V.push(s * x, 0, z, s * x, GH * (1 - x / ND), z); I.push(k, k + 1); }
    const n = new THREE.BufferGeometry(); n.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); n.setIndex(I); const ln = new THREE.LineSegments(n, new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.75 })); g.add(ln); ln.frustumCulled = false; g.position.x = s * L; this.scene.add(g);
    return { s, geo: n, base: Float32Array.from(V), back, amp: 0, vel: 0, y: 1, z: 0 };
  }
  hitNet(side, y, z, p) { const g = this.goals[side > 0 ? 1 : 0]; g.vel = p; g.y = y; g.z = z; }
  update(dt) {
    windU.value += dt; this.sky.material.uniforms.o.value += dt * 0.00035;
    for (const m of this.mist) { m.position.x += m.v * dt; if (Math.abs(m.position.x) > 32) m.position.x *= -1; } const T9 = windU.value; for (const b of this.bats) { b.visible = this.tod > 1.05; const [o, h, rd, v] = b.q, a = T9 * v + o; b.position.set(4 + Math.cos(a) * rd * 1.5, h + Math.sin(a * 2.3) * 1.2, -26 + Math.sin(a) * rd); b.rotation.y = -a; const f = Math.sin(T9 * 15 + o * 5) * 0.75; b.children[0].rotation.z = f; b.children[1].rotation.z = -f; }
    this.car.position.x += dt * 7; if (this.car.position.x > 75) this.car.position.x = -110;
    for (const g of this.goals) { if (Math.abs(g.amp) + Math.abs(g.vel) < 0.01) continue; g.vel += (-g.amp * 90 - g.vel * 5) * dt; g.amp += g.vel * dt; const p = g.geo.attributes.position; for (let i = 0; i < g.back; i++) { const y = g.base[i * 3 + 1], z = g.base[i * 3 + 2], d = Math.hypot(y - g.y, z - g.z), e = Math.sin(Math.min(1, y / GH) * Math.PI) * (1 - Math.pow(Math.abs(z) / GW, 4)); p.setX(i, g.base[i * 3] + g.s * g.amp * Math.exp(-d * d * 0.5) * (0.35 + 0.65 * e)); } p.needsUpdate = true; }
  }
  // t: 0 afternoon, 1 sunset, 2 night
  set(t) {
    t = Math.min(2, Math.max(0, t)); if (Math.abs(t - this.tod) < 0.0004) return; this.tod = t; const i = Math.min(1, Math.floor(t)), k = t - i, a = LIGHT[i], b = LIGHT[i + 1], m = (c, d) => C(c).lerp(C(d), k);
    const u = this.sky.material.uniforms; u.a.value = this.skies[i]; u.b.value = this.skies[i + 1]; u.k.value = k;
    this.sun.color.copy(m(a.sun, b.sun)); this.sun.intensity = mix(a.si, b.si, k); this.sun.position.set(mix(a.p[0], b.p[0], k), mix(a.p[1], b.p[1], k), mix(a.p[2], b.p[2], k)); this.hemi.color.copy(m(a.h, b.h)); this.hemi.groundColor.copy(m(a.g, b.g)); this.hemi.intensity = mix(a.hi, b.hi, k); this.scene.fog.color.copy(m(a.f, b.f)); rimU.uRim.value.copy(m(a.rim, b.rim));
    const n = Math.min(1, Math.max(0, (t - 1.25) / 0.35)); this.night = n; const mo = Math.min(1, Math.max(0, (t - 1) / 0.6)); this.moon.material.opacity = mo; this.moonHalo.material.opacity = mo * 0.5; this.mistM.opacity = Math.min(1, Math.max(0, (t - 0.8) / 0.9)) * 0.4; for (const e of eyeGlow) e.opacity = 0.18 + 0.72 * Math.min(1, Math.max(0, (t - 0.7) / 0.9)); this.lit.material.color.copy(C('#7fb0c9').lerp(C('#ffd272'), Math.min(1, Math.max(0, (t - 0.9) / 0.5)))); this.pane.material.color.copy(C('#6a97b0').lerp(C('#2a3566'), Math.min(1, t / 1.8))); this.bulb.material.color.copy(C('#fff7dc').lerp(C('#fff0b8'), n)); this.string.material.color.copy(C('#fff3dc').lerp(C('#ffe08a'), n)); this.lampK = 0; this.lampTarget = n; this.glow(n);
  }
  glow(n) { this.halo.opacity = n * 0.85; for (const l of this.pts) { l.intensity = n * 19; } }
}
const LIGHT = [
  { sun: '#fff1cf', si: 2.9, p: [-17, 27, 15], h: '#cfe6ff', g: '#a9d17a', hi: 1.55, f: '#d3ecf8', rim: '#fff3cf' },
  { sun: '#ffb066', si: 3.0, p: [-30, 12.5, 11], h: '#d9b8e8', g: '#d08f78', hi: 1.35, f: '#f8bd92', rim: '#ffc27a' },
  { sun: '#a9ffe0', si: 1.05, p: [-14, 24, 13], h: '#7f8ff0', g: '#3a5f78', hi: 1.05, f: '#3f7078', rim: '#b9ffe6' },
];
