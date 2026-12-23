// The kids: each one is a single rigged mesh built from simple shapes, posed by code.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Everyone here is an invented stereotype, not a real person. Also, dead.
export const TEAMS = [
  { name: 'Move Fast FC', short: 'MOVE', shirt: '#2b2a35', pop: '#ffc91f', trim: '#e9b949', shorts: '#2b2a35', sock: '#2b2a35', ink: '#e9b949', gk: '#ff9d2e', eye: '#e4ff3a' },
  { name: 'Term Sheet United', short: 'TERM', shirt: '#faf7ff', pop: '#c9a2ff', trim: '#8547e8', shorts: '#faf7ff', sock: '#ffffff', ink: '#7336dc', gk: '#1fae7c', eye: '#ff3557' },
];
const LOOKS = [
  [ { fit: 'puffer', skin: '#a9c48c', hair: '#8a5a34', style: 'bucket', hat: '#ff9d2e', beard: true, n: 1, h: 1.05, stitch: 'brow' },
    { fit: 'trench', skin: '#6f9479', hair: '#ff3fa4', style: 'long', phones: '#25d0e6', n: 10, h: 1.0, stitch: 'cheek' },
    { fit: 'fur', skin: '#a6a9c8', hair: '#2f2430', style: 'manbun', n: 0, h: 1.05, stitch: 'eye' },
    { fit: 'tux', skin: '#c3cf98', hair: '#f6cf55', style: 'short', teeth: true, n: 99, h: 1.07, stitch: 'jaw' } ],
  [ { fit: 'leopard', skin: '#8fb594', hair: '#ff3df0', style: 'mohawk', laser: true, n: 1, h: 1.06, stitch: 'cheek' },
    { fit: 'gown', skin: '#d5ddd2', hair: '#2a2338', style: 'long', foil: true, worry: true, n: 13, h: 0.99, stitch: 'jaw' },
    { fit: 'cape', skin: '#a8bcc4', hair: '#c23b2b', style: 'bob', n: 20, h: 1.03, stitch: 'eye' },
    { fit: 'check', skin: '#5f7f70', hair: '#17110e', style: 'flat', specs: '#ffd21f', n: 27, h: 1.05, stitch: 'brow' } ],
];

const grad = (() => { const d = new Uint8Array([0, 0, 0, 0, 120, 235, 255, 255]); const t = new THREE.DataTexture(d, 8, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();
export const toon = (o = {}) => new THREE.MeshToonMaterial({ gradientMap: grad, ...o });

const B = { hips: 0, spine: 1, head: 2, shL: 3, elL: 4, shR: 5, elR: 6, hipL: 7, knL: 8, hipR: 9, knR: 10, eyes: 11, mouth: 12, tail: 13 };
const REST = { // bone: [parent, x, y, z] in world space at rest. Forward is +x, right is +z.
  hips: [null, 0, 0.66, 0], spine: ['hips', 0, 0.74, 0], head: ['spine', 0, 1.06, 0],
  shL: ['spine', 0, 0.985, -0.185], elL: ['shL', 0, 0.785, -0.2], shR: ['spine', 0, 0.985, 0.185], elR: ['shR', 0, 0.785, 0.2],
  hipL: ['hips', 0, 0.64, -0.09], knL: ['hipL', 0, 0.36, -0.09], hipR: ['hips', 0, 0.64, 0.09], knR: ['hipR', 0, 0.36, 0.09],
  eyes: ['head', 0.2, 1.27, 0], mouth: ['head', 0.21, 1.165, 0], tail: ['head', -0.2, 1.36, 0],
};

const c0 = new THREE.Color();
function part(g, color, bone, o = {}) {
  g = g.index ? g.toNonIndexed() : g; // keep simple: everything flat-listed, normals already smooth
  if (o.s) g.scale(...o.s); if (o.r) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...o.r))); if (o.p) g.translate(...o.p);
  if (o.nc) { const P2 = g.attributes.position, N = g.attributes.normal, v = new THREE.Vector3(); for (let i = 0; i < P2.count; i++) { v.fromBufferAttribute(P2, i).sub(o.nc).normalize(); N.setXYZ(i, v.x, v.y, v.z); } } // shade as part of a rounder shape
  const n = g.attributes.position.count, col = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), ol = new Float32Array(n).fill(o.ol ?? 1), gl = new Float32Array(n).fill(o.gl || 0), Pp = g.attributes.position, fn = typeof color === 'function';
  if (!fn) c0.set(color);
  for (let i = 0; i < n; i++) {
    if (fn) c0.set(color(Pp.getX(i), Pp.getY(i), Pp.getZ(i))); col.set([c0.r, c0.g, c0.b], i * 3);
    if (o.coat) { // cloth: chest follows the spine, hem swings with the legs
      const y = Pp.getY(i), z = Pp.getZ(i); let a = Math.min(1, Math.max(0, (y - 0.68) / 0.16)); a = a * a * (3 - 2 * a); const leg = y < 0.64 ? Math.min(1, (0.64 - y) / 0.36) * 0.5 : 0, k = Math.min(1, Math.abs(z) / 0.09), side = z < 0 ? 'hipL' : 'hipR', oth = z < 0 ? 'hipR' : 'hipL';
      si.set([B.hips, B.spine, B[side], B[oth]], i * 4); const l1 = leg * (0.5 + 0.5 * k), l2 = leg - l1; sw.set([(1 - a) * (1 - leg), a, l1, l2], i * 4); continue; }
    if (o.blend) { const [b2, y0, y1] = o.blend, y = g.attributes.position.getY(i); let w = Math.min(1, Math.max(0, (y - y0) / (y1 - y0))); w = w * w * (3 - 2 * w); si.set([B[bone], B[b2], 0, 0], i * 4); sw.set([1 - w, w, 0, 0], i * 4); }
    else { si[i * 4] = B[bone]; sw[i * 4] = 1; }
  }
  g.deleteAttribute('uv');
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); g.setAttribute('ol', new THREE.BufferAttribute(ol, 1)); g.setAttribute('gl', new THREE.BufferAttribute(gl, 1));
  return g;
}
const sph = (r, a = 14, b = 10) => new THREE.SphereGeometry(r, a, b);
const tube = (r1, r2, h, seg = 8) => new THREE.CylinderGeometry(r1, r2, h, 10, seg);

function hair(style, col, out, k = {}) {
  const H = [-0.02, 1.29, 0], r = 0.25, P = (g, o) => out.push(part(g, o.c || col, o.b || 'head', o));
  const cap = (t, tilt, k = 1.06) => P(new THREE.SphereGeometry(r * k, 20, 12, 0, Math.PI * 2, 0, t), { r: [0, 0, tilt], s: [0.98, 1.04, 1.02], p: H });
  if (style === 'curly') { cap(1.5, 0.42, 1.03); for (let i = 0; i < 26; i++) { const a = i * 2.4, u = i / 26, t = u * 1.55; const x = Math.sin(t) * Math.cos(a), z = Math.sin(t) * Math.sin(a), y = Math.cos(t); if (x > 0.62 && y < 0.6) continue; P(sph(0.085, 8, 6), { p: [H[0] + x * 0.235 - 0.02, H[1] + y * 0.25 + 0.01, z * 0.24] }); } }
  if (style === 'puffs') { cap(1.55, 0.45, 1.03); for (const s of [-1, 1]) { P(sph(0.12, 12, 9), { p: [-0.04, 1.5, s * 0.17] }); P(new THREE.TorusGeometry(0.05, 0.02, 6, 10), { c: '#ff5d8f', r: [Math.PI / 2 - s * 0.7, 0, 0], p: [-0.03, 1.44, s * 0.13] }); } }
  if (style === 'spiky') { cap(1.5, 0.42, 1.04); for (let i = 0; i < 20; i++) { const a = i * 2.4, t = 0.12 + (i / 20) * 1.25, x = Math.sin(t) * Math.cos(a), z = Math.sin(t) * Math.sin(a), y = Math.cos(t); if (x > 0.75) continue; const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(x + 0.35, y + 0.25, z).normalize()), g = new THREE.ConeGeometry(0.075, 0.2, 6); g.applyQuaternion(q); P(g, { p: [H[0] + x * 0.26, H[1] + y * 0.27 + 0.02, z * 0.26] }); } }
  if (style === 'pony') { cap(1.62, 0.5, 1.05); P(sph(0.13, 12, 9), { s: [0.7, 0.7, 1.35], p: [0.13, 1.46, 0.05], r: [0, 0, 0] }); P(sph(0.045, 8, 6), { c: '#19b8a6', p: [-0.24, 1.38, 0] }); P(sph(0.1, 10, 8), { b: 'tail', s: [0.85, 1, 0.85], p: [-0.31, 1.33, 0] }); P(sph(0.085, 10, 8), { b: 'tail', s: [0.8, 1.35, 0.8], p: [-0.35, 1.2, 0] }); P(new THREE.ConeGeometry(0.06, 0.16, 8), { b: 'tail', r: [Math.PI, 0, 0], p: [-0.35, 1.06, 0] }); }
  if (style === 'bowl') { cap(1.72, 0.3, 1.09); P(new THREE.CylinderGeometry(0.265, 0.268, 0.1, 20, 1, true, Math.PI * 0.62, Math.PI * 1.76), { p: [-0.02, 1.25, 0] }); P(sph(0.1, 10, 8), { s: [0.5, 0.5, 1.9], p: [0.19, 1.4, 0] }); }
  if (style === 'cap') { cap(1.9, 0.62, 1.02); P(new THREE.SphereGeometry(r * 1.1, 20, 10, 0, Math.PI * 2, 0, 1.35), { c: '#ff4f4f', r: [0, 0, 0.12], p: [-0.02, 1.31, 0] }); P(new THREE.CylinderGeometry(0.17, 0.17, 0.022, 16), { c: '#ff4f4f', s: [1.15, 1, 1], r: [0, 0, 0.1], p: [-0.24, 1.36, 0] }); P(sph(0.025, 6, 5), { c: '#ffffff', p: [-0.05, 1.59, 0] }); }
  if (style === 'flat') { cap(1.5, 0.46, 1.03); P(new THREE.CylinderGeometry(0.215, 0.225, 0.17, 18), { p: [-0.03, 1.5, 0] }); }
  if (style === 'bob') { cap(1.6, 0.42, 1.08); P(new THREE.CylinderGeometry(0.268, 0.275, 0.24, 20, 1, true, Math.PI * 0.68, Math.PI * 1.64), { p: [-0.02, 1.21, 0] }); P(sph(0.1, 12, 8), { s: [0.5, 0.5, 1.85], p: [0.18, 1.435, 0] }); }
  if (style === 'long') { cap(1.6, 0.42, 1.08); P(sph(0.24, 14, 10), { s: [0.55, 1.35, 1], p: [-0.16, 1.12, 0] }); P(sph(0.09, 10, 8), { s: [0.6, 0.6, 1.6], p: [0.18, 1.42, 0.06] }); }
  if (style === 'manbun') { cap(1.5, 0.42, 1.05); P(sph(0.105, 12, 9), { p: [-0.13, 1.585, 0] }); P(sph(0.05, 8, 6), { p: [-0.2, 1.65, 0.04] }); for (const z of [-0.1, 0.02, 0.12]) P(new THREE.ConeGeometry(0.03, 0.13, 6), { r: [z * 3, 0, -2.5], p: [0.17, 1.455, z] }); }
  if (style === 'pomp') { cap(1.5, 0.44, 1.05); P(sph(0.15, 14, 10), { s: [1.05, 0.72, 1.35], r: [0, 0, 0.35], p: [0.1, 1.53, 0] }); P(sph(0.11, 12, 9), { s: [1.3, 0.7, 1.4], p: [-0.06, 1.55, 0] }); }
  if (style === 'bucket') { cap(1.75, 0.5, 1.03); const c = k.hat || '#5a8f4e'; P(new THREE.CylinderGeometry(0.2, 0.258, 0.19, 18), { c, p: [-0.015, 1.5, 0] }); P(new THREE.CylinderGeometry(0.255, 0.36, 0.1, 20), { c, p: [-0.01, 1.4, 0] }); P(new THREE.CylinderGeometry(0.262, 0.264, 0.035, 18), { c: '#f4e6b8', p: [-0.015, 1.45, 0], ol: 0.3 }); }
  if (style === 'mohawk') { for (let i = 0; i < 9; i++) { const t = -0.75 + i * 0.27, g = new THREE.ConeGeometry(0.062, 0.3 - Math.abs(i - 3.5) * 0.018, 6); P(g, { r: [0, 0, t], p: [H[0] - Math.sin(t) * 0.35, H[1] + Math.cos(t) * 0.35, 0] }); } }
  if (style === 'short') { cap(1.55, 0.5, 1.06); }
}

function buildGeo(k, kit, gk) {
  if (k.fit) return buildUndead(k, kit, gk);
  const g = [], P = (...a) => g.push(part(...a)), shirt = gk ? kit.gk : kit.shirt;
  // torso
  const pts = [[0, 0.6], [0.13, 0.605], [0.158, 0.66], [0.152, 0.76], [0.165, 0.88], [0.168, 0.96], [0.13, 1.02], [0.07, 1.055], [0, 1.06]].map(a => new THREE.Vector2(...a));
  P(new THREE.LatheGeometry(pts, 18), shirt, 'hips', { s: [0.95, 1, 1.2], blend: ['spine', 0.68, 0.84] });
  P(new THREE.TorusGeometry(0.068, 0.018, 6, 14), kit.trim, 'spine', { r: [Math.PI / 2, 0, 0], p: [0.005, 1.045, 0] });
  P(tube(0.058, 0.062, 0.1, 1), k.skin, 'spine', { p: [0, 1.07, 0], ol: 0 });
  // shorts and legs
  P(sph(0.155), kit.shorts, 'hips', { s: [0.9, 0.62, 1.12], p: [0, 0.625, 0] });
  for (const [s, h, kn] of [[-1, 'hipL', 'knL'], [1, 'hipR', 'knR']]) {
    const z = s * 0.09;
    P(new THREE.CylinderGeometry(0.11, 0.134, 0.24, 12, 3), kit.shorts, h, { p: [0, 0.53, z * 1.06] });
    P(new THREE.CylinderGeometry(0.137, 0.137, 0.025, 12), kit.trim, h, { p: [0, 0.42, z * 1.06], ol: 0.3 });
    P(tube(0.084, 0.068, 0.44, 8), k.skin, kn, { p: [0, 0.34, z], blend: [h, 0.29, 0.43] });
    P(tube(0.08, 0.072, 0.2, 2), k.flops ? k.skin : kit.sock, kn, { p: [0, 0.175, z] });
    if (!k.flops) P(new THREE.CylinderGeometry(0.084, 0.084, 0.035, 10), kit.trim, kn, { p: [0, 0.255, z], ol: 0.5 });
    P(sph(0.092), k.flops ? k.skin : k.shoe, kn, { s: [1.55, k.flops ? 0.5 : 0.74, 0.92], p: [0.05, 0.062, z] });
    if (k.flops) P(new THREE.TorusGeometry(0.075, 0.014, 6, 12, Math.PI), k.flops, kn, { r: [0, Math.PI / 2, 0], p: [0.1, 0.035, z], ol: 0.4 });
    P(sph(0.092, 10, 6), k.flops || '#3b3540', kn, { s: [1.62, 0.22, 0.98], p: [0.05, 0.018, z], ol: 0.5 });
  }
  // arms
  for (const [s, sh, el] of [[-1, 'shL', 'elL'], [1, 'shR', 'elR']]) {
    P(sph(0.092, 12, 9), shirt, sh, { p: [0, 0.975, s * 0.18] });
    P(new THREE.CylinderGeometry(0.087, 0.1, 0.15, 10, 2), shirt, sh, { r: [-s * 0.08, 0, 0], p: [0, 0.905, s * 0.192] });
    P(new THREE.CylinderGeometry(0.102, 0.102, 0.02, 10), kit.trim, sh, { p: [0, 0.832, s * 0.198], ol: 0.3 });
    P(tube(0.064, 0.056, 0.36, 8), gk ? kit.gk : k.skin, el, { p: [0, 0.755, s * 0.2], blend: [sh, 0.73, 0.84] });
    P(sph(k.gloves ? 0.095 : 0.075, 10, 8), k.gloves ? '#ffffff' : k.skin, el, { s: [1, 1.1, 0.8], p: [0, 0.56, s * 0.2] });
    if (k.gloves) P(new THREE.CylinderGeometry(0.068, 0.068, 0.05, 10), '#2b2b3a', el, { p: [0, 0.63, s * 0.2] });
  }
  // head
  P(sph(0.25, 22, 16), k.skin, 'head', { s: [0.94, 0.98, 0.98], p: [0, 1.26, 0] });
  P(sph(0.16, 14, 10), k.skin, 'head', { s: [1, 0.75, 1.05], p: [0.045, 1.13, 0], ol: 0.6, nc: new THREE.Vector3(0, 1.24, 0) });
  for (const s of [-1, 1]) {
    P(sph(0.05, 8, 6), k.skin, 'head', { s: [0.6, 1, 0.5], p: [-0.01, 1.235, s * 0.245] });
    P(sph(0.06, 14, 10), '#ffffff', 'eyes', { s: [0.4, 1.25, 1], p: [0.212, 1.265, s * 0.092], ol: 0 });
    P(sph(0.047, 14, 10), '#2a1a18', 'eyes', { s: [0.42, 1.28, 0.95], p: [0.219, 1.26, s * 0.089], ol: 0 });
    P(sph(0.0145, 6, 5), '#ffffff', 'eyes', { p: [0.237, 1.285, s * 0.08 + 0.006], ol: 0 });
    P(new THREE.CapsuleGeometry(0.0135, 0.062, 3, 6), new THREE.Color(k.hair).multiplyScalar(0.6), 'head', { r: [Math.PI / 2 - s * (k.brow ?? 0), 0, 0], p: [0.222, 1.366, s * 0.1], ol: 0 });
    P(sph(0.034, 8, 6), new THREE.Color(k.skin).lerp(new THREE.Color('#ff5a4a'), 0.35), 'head', { s: [0.3, 0.7, 1], p: [0.2, 1.185, s * 0.135], ol: 0 });
  }
  P(sph(0.022, 8, 6), new THREE.Color(k.skin).lerp(new THREE.Color('#e0603a'), 0.18), 'head', { p: [0.243, 1.215, 0], ol: 0 });
  const mx = k.beard ? 0.024 : 0, grin = (r, a = 14) => new THREE.SphereGeometry(r, a, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).toNonIndexed();
  if (k.teeth) { P(grin(0.075), '#5a1420', 'mouth', { s: [0.34, 0.95, 1.3], p: [0.2, 1.184, 0], ol: 0 }); P(grin(0.066), '#ffffff', 'mouth', { s: [0.44, 0.86, 1.3], p: [0.2, 1.178, 0], ol: 0 }); }
  else { if (k.worry) P(sph(0.032, 10, 8), '#7c1f2b', 'mouth', { s: [0.3, 1, 0.9], p: [0.213, 1.15, 0], ol: 0 }); else { P(grin(0.06), '#7c1f2b', 'mouth', { s: [0.34, 0.85, 1.15], p: [0.205 + mx, 1.178, 0.008], ol: 0 }); P(grin(0.05), '#ffffff', 'mouth', { s: [0.46, 0.42, 1.12], p: [0.206 + mx, 1.177, 0.008], ol: 0 }); } }
  // props
  const eye = Math.PI / 2;
  if (k.beard) { P(sph(0.178, 16, 12), k.hair, 'head', { s: [1, 0.92, 1.2], p: [0.045, 1.085, 0], ol: 0.7 }); for (const q of [-1, 1]) P(new THREE.CapsuleGeometry(0.019, 0.05, 3, 6), k.hair, 'head', { r: [Math.PI / 2 - q * 0.35, 0, 0], p: [0.232, 1.188, q * 0.036], ol: 0 }); }
  if (k.tired) for (const q of [-1, 1]) { P(sph(0.056, 12, 10), new THREE.Color(k.skin).multiplyScalar(0.86), 'head', { s: [0.46, 0.62, 1.05], p: [0.217, 1.305, q * 0.092], ol: 0 }); P(sph(0.04, 10, 8), new THREE.Color(k.skin).lerp(new THREE.Color('#5a3a78'), 0.5), 'head', { s: [0.3, 0.36, 1.1], p: [0.213, 1.206, q * 0.093], ol: 0 }); }
  if (k.band) P(new THREE.CylinderGeometry(0.252, 0.257, 0.05, 22, 1), k.band, 'head', { p: [-0.012, 1.405, 0], ol: 0.4 });
  if (k.hood) { P(new THREE.TorusGeometry(0.125, 0.052, 8, 18), k.hood, 'spine', { s: [1.05, 1, 0.8], r: [Math.PI / 2, 0, -0.16], p: [-0.035, 1.045, 0] }); P(sph(0.12, 12, 9), k.hood, 'spine', { s: [0.62, 1, 1.15], p: [-0.165, 0.99, 0] }); for (const q of [-1, 1]) P(new THREE.CapsuleGeometry(0.008, 0.11, 3, 5), '#ffffff', 'spine', { p: [0.155, 0.965, q * 0.045], ol: 0 }); }
  if (k.phones) { P(new THREE.TorusGeometry(0.285, 0.024, 8, 22, Math.PI), k.phones, 'head', { r: [0, eye, 0], p: [-0.015, 1.29, 0] }); for (const q of [-1, 1]) { P(new THREE.CylinderGeometry(0.095, 0.095, 0.075, 16), k.phones, 'head', { r: [eye, 0, 0], p: [-0.01, 1.255, q * 0.275] }); P(new THREE.CylinderGeometry(0.055, 0.055, 0.082, 14), '#ffffff', 'head', { r: [eye, 0, 0], p: [-0.01, 1.255, q * 0.278], ol: 0 }); } }
  if (k.laser) { P(new THREE.CylinderGeometry(0.262, 0.262, 0.085, 20, 1, false, eye - 1.15, 2.3), '#ff1f3d', 'head', { p: [0.004, 1.268, 0] }); P(new THREE.CylinderGeometry(0.267, 0.267, 0.016, 20, 1, true, eye - 1.05, 2.1), '#ffd0d6', 'head', { p: [0.004, 1.285, 0], ol: 0 }); }
  if (k.topShades) { P(new THREE.CylinderGeometry(0.262, 0.262, 0.06, 18, 1, false, eye - 0.95, 1.9), '#ffffff', 'head', { r: [0, 0, 0.5], p: [0.015, 1.425, 0] }); }
  if (k.specs) { for (const q of [-1, 1]) { P(new THREE.TorusGeometry(0.073, 0.0135, 8, 20), k.specs, 'head', { r: [0, eye, 0], p: [0.245, 1.263, q * 0.093], ol: 0.4 }); P(new THREE.CapsuleGeometry(0.009, 0.2, 3, 5), k.specs, 'head', { r: [0, 0, eye], p: [0.13, 1.28, q * 0.212], ol: 0.2 }); } P(new THREE.CapsuleGeometry(0.011, 0.02, 3, 5), k.specs, 'head', { r: [eye, 0, 0], p: [0.25, 1.275, 0], ol: 0 }); }
  if (k.foil) { P(new THREE.ConeGeometry(0.235, 0.34, 7), '#cfd8e4', 'head', { r: [0, 0.3, 0.1], p: [-0.03, 1.62, 0] }); P(new THREE.CylinderGeometry(0.235, 0.275, 0.06, 7), '#eef3f8', 'head', { r: [0, 0.3, 0.08], p: [-0.02, 1.45, 0] }); P(sph(0.032, 6, 5), '#eef3f8', 'head', { p: [-0.045, 1.8, 0] }); }
  if (k.chain) P(new THREE.TorusGeometry(0.098, 0.016, 7, 18), '#ffc629', 'spine', { r: [eye, 0, 0.42], p: [0.045, 0.985, 0], ol: 0.6 });
  if (k.vest) { const v = [[0.168, 0.63], [0.166, 0.74], [0.18, 0.87], [0.182, 0.95], [0.15, 1.012]].map(q => new THREE.Vector2(...q)); P(new THREE.LatheGeometry(v, 20), k.vest, 'hips', { s: [0.97, 1, 1.2], blend: ['spine', 0.68, 0.84] }); P(new THREE.TorusGeometry(0.098, 0.034, 8, 18), k.vest, 'spine', { r: [eye, 0, 0], p: [0, 1.035, 0] }); P(new THREE.CapsuleGeometry(0.009, 0.3, 3, 5), '#e8edf5', 'spine', { p: [0.176, 0.83, 0], ol: 0 }); }
  if (k.pearls) for (const q of [-1, 1]) P(sph(0.022, 8, 6), '#ffffff', 'head', { p: [0.03, 1.165, q * 0.25], ol: 0.4 });
  hair(k.style, k.hair, g, k);
  const m = mergeGeometries(g); m.computeBoundingSphere(); return m;
}

// ---------- the undead ----------
function buildUndead(k, kit, gk) {
  const g = [], P = (...a) => g.push(part(...a)), eye = Math.PI / 2, dark = c => '#' + new THREE.Color(c).multiplyScalar(0.55).getHexString(), V2 = a => a.map(q => new THREE.Vector2(...q)), GOLD = '#f0bd3e', BONE = '#efe6c8', rot = dark(k.skin);
  const torso = (col, f = 1, o = {}) => P(new THREE.LatheGeometry(V2([[0, 0.6], [0.105, 0.605], [0.13, 0.66], [0.118, 0.75], [0.14, 0.88], [0.142, 0.96], [0.11, 1.015], [0.05, 1.05], [0, 1.055]].map(([a, y]) => [a * f, y])), 18), col, 'hips', { s: [0.88, 1, 1.2], blend: ['spine', 0.68, 0.84], ...o });
  // cloth wrapped round the body; gap is how far it opens at the front
  const cloth = (col, pts, gap = 0, o = {}) => P(new THREE.LatheGeometry(V2(pts), 26, eye + gap / 2, Math.PI * 2 - gap), col, 'hips', { s: [0.95, 1, 1.18], coat: true, ...o });
  const coat = (col, hem, flare, gap) => cloth(col, [[0.165 + flare, hem], [0.16 + flare * 0.62, (hem + 0.64) / 2], [0.152, 0.65], [0.142, 0.75], [0.165, 0.88], [0.166, 0.96], [0.13, 1.02]], gap);
  const sleeve = (col, w = 1, low = 0.6) => { for (const [q, sh, el] of [[-1, 'shL', 'elL'], [1, 'shR', 'elR']]) { P(sph(0.082 * w, 12, 9), col, sh, { p: [0, 0.975, q * 0.178] }); P(tube(0.07 * w, 0.066 * w, 0.95 - low, 8), col, el, { p: [0, (0.95 + low) / 2, q * 0.196], blend: [sh, 0.73, 0.84] }); } };
  const trousers = (col, w = 1, low = 0.1) => { P(sph(0.135), col, 'hips', { s: [0.9, 0.6, 1.15], p: [0, 0.625, 0] }); for (const [q, h, kn] of [[-1, 'hipL', 'knL'], [1, 'hipR', 'knR']]) P(tube(0.082 * w, 0.07 * w * w, 0.62 - low, 10), col, kn, { p: [0, (0.62 + low) / 2, q * 0.082], blend: [h, 0.29, 0.43] }); };
  const boots = (col, top, sole = '#17151c') => { for (const [q, kn] of [[-1, 'knL'], [1, 'knR']]) { const z = q * 0.085; P(tube(0.066, 0.062, top - 0.08, 2), col, kn, { p: [0, (top + 0.08) / 2, z] }); P(sph(0.078), col, kn, { s: [1.6, 0.7, 0.85], p: [0.05, 0.085, z] }); P(box3(0.22, 0.05, 0.12), sole, kn, { p: [0.045, 0.028, z] }); P(box3(0.06, 0.05, 0.1), sole, kn, { p: [-0.05, 0.05, z], ol: 0.3 }); } };
  const fur = (y, rad, n, size, col, bone, o = {}) => { for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + (o.a || 0), up2 = o.up ?? 0.15, d = new THREE.Vector3(Math.cos(a), up2 + (i % 3 - 1) * 0.35, Math.sin(a)).normalize(), c = new THREE.ConeGeometry(size * 0.52, size * 1.7, 5); c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d)); P(c, i % 2 ? col : dark(col), bone, { p: [(o.x || 0) + Math.cos(a) * rad * (o.sx || 1), y + (i % 2) * size * 0.25, (o.z || 0) + Math.sin(a) * rad * 1.15], ol: 0.75, coat: o.coat }); } };
  const ribs = () => { for (let i = 0; i < 4; i++) P(new THREE.TorusGeometry(0.128 - i * 0.007, 0.0105, 6, 16, 2.1), BONE, 'spine', { s: [1.2, 1, 0.92], r: [eye, 0, -1.05], p: [-0.006, 0.955 - i * 0.05, 0], ol: 0.5 }); P(new THREE.CapsuleGeometry(0.013, 0.16, 3, 6), BONE, 'spine', { p: [0.13, 0.885, 0], ol: 0.5 }); };
  const chain = (y, rad, tilt, col = GOLD, th = 0.013) => P(new THREE.TorusGeometry(rad, th, 6, 22), col, 'spine', { r: [eye, 0, tilt], p: [rad * 0.38, y, 0], ol: 0.5 });
  const collar = (col, hi, gap = 1.7) => P(new THREE.LatheGeometry(V2([[0.12, 0.99], [0.16, 1.08], [0.225, hi]]), 20, eye + gap / 2, Math.PI * 2 - gap), col, 'spine', { s: [0.95, 1, 1.12] });
  // bare arms, claws, legs first; clothes go over them
  for (const [q, sh, el] of [[-1, 'shL', 'elL'], [1, 'shR', 'elR']]) {
    P(sph(0.062, 10, 8), k.skin, sh, { p: [0, 0.975, q * 0.172] }); P(tube(0.047, 0.034, 0.4, 8), k.skin, el, { p: [0, 0.775, q * 0.193], blend: [sh, 0.73, 0.84] });
    P(sph(0.05, 10, 8), gk ? '#ffffff' : k.skin, el, { s: [0.8, 1.1, 1], p: [0, 0.565, q * 0.2] }); for (let i = 0; i < 4; i++) P(new THREE.ConeGeometry(0.018, gk ? 0.12 : 0.15, 5), gk ? '#ffffff' : i % 2 ? rot : k.skin, el, { r: [(i - 1.5) * -0.22, 0, Math.PI - 0.3], p: [0.022, 0.49, q * 0.2 + (i - 1.5) * 0.026], ol: 0.6 });
  }
  for (const [q, h, kn] of [[-1, 'hipL', 'knL'], [1, 'hipR', 'knR']]) { P(tube(0.066, 0.045, 0.5, 8), k.skin, kn, { p: [0, 0.33, q * 0.085], blend: [h, 0.29, 0.43] }); }
  P(tube(0.045, 0.05, 0.12, 1), k.skin, 'spine', { p: [0, 1.06, 0], ol: 0.3 });
  const F = k.fit;
  if (F === 'puffer') { // gold quilted puffer, shorts, socks with slides
    torso(kit.gk); for (let i = 0; i < 5; i++) P(new THREE.TorusGeometry(0.128 + (i % 2) * 0.004, 0.052, 8, 20), i % 2 ? '#ffb347' : '#ff962a', i < 2 ? 'hips' : 'spine', { s: [0.98, 1.2, 1], r: [eye, 0, 0], p: [0, 0.655 + i * 0.082, 0] }); P(new THREE.TorusGeometry(0.09, 0.05, 8, 18), '#ffb347', 'spine', { r: [eye, 0, 0], p: [0, 1.055, 0] });
    for (const [q, sh, el] of [[-1, 'shL', 'elL'], [1, 'shR', 'elR']]) [[0.97, sh], [0.88, sh], [0.77, el], [0.68, el]].forEach(([y, b], i) => P(sph(0.092 - i * 0.004, 12, 9), i % 2 ? '#ffb347' : '#ff962a', b, { s: [1.05, 0.72, 1.05], p: [0, y, q * 0.193] }));
    trousers('#2b2a35', 1.35, 0.34); for (const [q, kn] of [[-1, 'knL'], [1, 'knR']]) { P(tube(0.06, 0.056, 0.2, 2), '#ffffff', kn, { p: [0, 0.17, q * 0.085] }); P(sph(0.075), '#ffffff', kn, { s: [1.55, 0.55, 0.85], p: [0.045, 0.065, q * 0.085] }); P(box3(0.25, 0.05, 0.13), '#31b7c9', kn, { p: [0.05, 0.025, q * 0.085] }); P(new THREE.TorusGeometry(0.066, 0.022, 6, 12, Math.PI), '#31b7c9', kn, { r: [0, eye, 0], p: [0.08, 0.045, q * 0.085] }); }
  }
  if (F === 'trench') { // floor-sweeping leather
    torso('#1c1b24'); trousers('#1c1b24'); boots('#34323f', 0.36); const L1 = '#38364a'; coat(L1, 0.17, 0.15, 0.55); sleeve(L1, 1.05); collar('#4b4960', 1.2);
    P(new THREE.TorusGeometry(0.15, 0.022, 6, 22), '#17151c', 'hips', { s: [0.97, 1.2, 1.5], r: [eye, 0, 0], p: [0, 0.7, 0] }); P(box3(0.03, 0.075, 0.085), GOLD, 'hips', { p: [0.155, 0.7, 0] }); for (const q of [-1, 1]) { for (let i = 0; i < 3; i++) P(sph(0.013, 6, 5), GOLD, 'spine', { p: [0.153, 0.94 - i * 0.065, q * 0.068], ol: 0.3 }); P(new THREE.TorusGeometry(0.055, 0.009, 6, 16), GOLD, 'head', { p: [0.0, 1.13, q * 0.235], ol: 0.4 }); }
  }
  if (F === 'fur') { // enormous fur, nothing under it but ribs
    torso(k.skin); ribs(); trousers('#24222d', 0.95); boots('#c9cfdb', 0.3, '#ffffff'); const c = '#4a4558'; coat(c, 0.36, 0.085, 1.15); sleeve(c, 1.25, 0.66); fur(1.0, 0.165, 22, 0.085, '#6a6480', 'spine', { up: 0.5 }); fur(0.93, 0.185, 18, 0.075, '#575169', 'spine', { a: 0.2, x: -0.03 }); fur(0.37, 0.235, 24, 0.07, '#6a6480', 'hips', { up: -0.5, coat: true }); for (const [q, el] of [[-1, 'elL'], [1, 'elR']]) fur(0.665, 0.06, 9, 0.055, '#6a6480', el, { z: q * 0.196, up: -0.2 }); chain(0.965, 0.105, 0.5); chain(0.94, 0.13, 0.62, '#ffd977', 0.01);
  }
  if (F === 'tux') { // tails, gold lapels, no shirt
    torso(k.skin); ribs(); trousers('#1f1e28'); boots('#0f0e14', 0.12, GOLD); const c = '#2b2a38'; cloth(c, [[0.2, 0.18], [0.185, 0.42], [0.15, 0.66], [0.142, 0.75], [0.165, 0.88], [0.166, 0.96], [0.13, 1.02]], 1.5); sleeve(c, 1, 0.64); for (const q of [-1, 1]) { P(box3(0.022, 0.3, 0.05), GOLD, 'spine', { r: [q * 0.32, -q * 0.5, 0], p: [0.128, 0.885, q * 0.088] }); P(new THREE.ConeGeometry(0.042, 0.085, 6), GOLD, 'spine', { r: [q * eye * -1, 0, 0], p: [0.09, 1.045, q * 0.045] }); P(tube(0.074, 0.074, 0.04, 1), '#ffffff', q < 0 ? 'elL' : 'elR', { p: [0, 0.63, q * 0.197] }); } P(sph(0.022, 8, 6), '#ffe08a', 'spine', { p: [0.1, 1.045, 0] });
    P(new THREE.CylinderGeometry(0.255, 0.255, 0.022, 22), '#1f1e28', 'head', { r: [0.12, 0, 0.1], p: [-0.02, 1.475, 0.03] }); P(new THREE.CylinderGeometry(0.165, 0.15, 0.3, 20), '#2b2a38', 'head', { r: [0.12, 0, 0.1], p: [-0.035, 1.63, 0.048] }); P(new THREE.CylinderGeometry(0.157, 0.154, 0.06, 20), GOLD, 'head', { r: [0.12, 0, 0.1], p: [-0.023, 1.515, 0.034], ol: 0.4 });
  }
  if (F === 'leopard') { // green leopard two-piece
    const spot = (x, y, z) => { const n = Math.sin(x * 61 + y * 23) * Math.sin(y * 57 + z * 19) * Math.sin(z * 53 + x * 31), m = Math.sin(x * 40 + z * 71) * Math.sin(y * 73); return n > 0.3 || m > 0.72 ? '#0c3b2c' : n > 0.16 ? '#e0c04a' : '#25c48c'; };
    const fine = (a, b, c) => new THREE.CylinderGeometry(a, b, c, 22, 14); torso('#101c18'); P(sph(0.135), '#25c48c', 'hips', { s: [0.9, 0.6, 1.15], p: [0, 0.625, 0] }); for (const [q, h, kn] of [[-1, 'hipL', 'knL'], [1, 'hipR', 'knR']]) P(fine(0.086, 0.105, 0.5), spot, kn, { p: [0, 0.37, q * 0.088], blend: [h, 0.29, 0.43] });
    P(new THREE.LatheGeometry(V2(Array.from({ length: 15 }, (_, i) => { const y = 0.5 + i * 0.037; return [y < 0.7 ? 0.155 + (0.7 - y) * 0.12 : y < 0.96 ? 0.15 + (y - 0.7) * 0.07 : 0.168 - (y - 0.96) * 0.62, y]; })), 44, eye + 0.3, Math.PI * 2 - 0.6), spot, 'hips', { s: [0.95, 1, 1.18], coat: true }); for (const [q, sh, el] of [[-1, 'shL', 'elL'], [1, 'shR', 'elR']]) { P(sph(0.1, 22, 16), spot, sh, { p: [0, 0.975, q * 0.18] }); P(fine(0.08, 0.076, 0.34), spot, el, { p: [0, 0.79, q * 0.196], blend: [sh, 0.73, 0.84] }); } boots('#ffffff', 0.13, GOLD); for (let i = 0; i < 3; i++) chain(0.985 - i * 0.03, 0.09 + i * 0.022, 0.45 + i * 0.1);
  }
  if (F === 'gown') { // tiered tulle, opera gloves
    torso('#ffffff', 1.03); const tier = (y0, y1, r0, r1, c, n) => { const L3 = new THREE.LatheGeometry(V2([[r1, y1], [r1 * 0.93, y1 + (y0 - y1) * 0.35], [r0, y0]]), 36), q = L3.attributes.position; for (let i = 0; i < q.count; i++) { const x = q.getX(i), z = q.getZ(i), y = q.getY(i), a = Math.atan2(z, x), f = 1 + Math.sin(a * n) * 0.075 * (y0 - y) / (y0 - y1); q.setX(i, x * f); q.setZ(i, z * f); } L3.computeVertexNormals(); P(L3, c, 'hips', { s: [1, 1, 1.12], coat: true }); };
    tier(0.5, 0.17, 0.17, 0.35, '#8547e8', 11); tier(0.6, 0.31, 0.14, 0.31, '#c4a3f5', 12); tier(0.72, 0.46, 0.115, 0.26, '#ffffff', 10); P(new THREE.TorusGeometry(0.115, 0.017, 6, 20), '#8547e8', 'hips', { s: [0.95, 1.25, 1.6], r: [eye, 0, 0], p: [0, 0.735, 0] }); boots('#8547e8', 0.2); for (const [q, sh, el] of [[-1, 'shL', 'elL'], [1, 'shR', 'elR']]) { P(sph(0.105, 14, 10), '#ffffff', sh, { s: [1, 0.85, 1], p: [0, 0.985, q * 0.185] }); P(tube(0.052, 0.04, 0.23, 4), '#8547e8', el, { p: [0, 0.69, q * 0.195], ol: 0.8 }); }
  }
  if (F === 'cape') { // white suit, purple cape, power shoulders
    torso('#ffffff', 1.05); trousers('#ffffff', 1.05); boots('#8547e8', 0.34); sleeve('#ffffff', 1.02); for (const [q, sh] of [[-1, 'shL'], [1, 'shR']]) P(box3(0.17, 0.09, 0.17), '#ffffff', 'spine', { r: [q * -0.2, 0, 0], p: [0, 1.0, q * 0.205] }); cloth('#7336dc', [[0.33, 0.14], [0.27, 0.45], [0.215, 0.7], [0.2, 0.9], [0.15, 1.03]], 2.7); collar('#8f55f0', 1.26, 2.0); for (let k2 = 0; k2 < 3; k2++) for (let i = 0; i < 15; i++) { const a = -1.15 + i * 2.3 / 14; P(sph(0.0155, 6, 5), '#fff9ee', 'spine', { p: [Math.cos(a) * (0.098 + k2 * 0.016) + 0.02, 1.0 - k2 * 0.034 - Math.cos(a) * 0.03, Math.sin(a) * (0.11 + k2 * 0.012)], ol: 0.35 }); } P(sph(0.026, 8, 6), GOLD, 'spine', { p: [0.13, 1.02, 0.09] });
  }
  if (F === 'check') { // oversized check coat and a very long scarf
    const chk = (x, y, z) => ((Math.floor(y * 17) + Math.floor((Math.atan2(z, x) + 9) * 3.2)) & 1) ? '#ffffff' : '#8547e8'; torso('#2a2338'); trousers('#f4efff', 1.3, 0.08); boots('#ff7a2f', 0.1, '#ffffff');
    P(new THREE.LatheGeometry(V2(Array.from({ length: 22 }, (_, i) => { const y = 0.26 + i * 0.0355; return [y < 0.7 ? 0.158 + (0.7 - y) * 0.15 : y < 0.96 ? 0.155 + (y - 0.7) * 0.07 : 0.173 - (y - 0.96) * 0.62, y]; })), 48, eye + 0.24, Math.PI * 2 - 0.48), chk, 'hips', { s: [0.95, 1, 1.18], coat: true }); for (const [q, sh, el] of [[-1, 'shL', 'elL'], [1, 'shR', 'elR']]) { P(sph(0.095, 14, 10), '#ffffff', sh, { p: [0, 0.975, q * 0.18] }); P(new THREE.CylinderGeometry(0.08, 0.08, 0.36, 12, 12), (x, y) => Math.floor(y * 17) & 1 ? '#ffffff' : '#8547e8', el, { p: [0, 0.79, q * 0.196], blend: [sh, 0.73, 0.84] }); }
    for (let i = 0; i < 2; i++) P(new THREE.TorusGeometry(0.105, 0.045, 8, 18), i ? '#ffd21f' : '#f2b90f', 'spine', { r: [eye, 0, i * 0.15], p: [0, 1.03 + i * 0.05, 0] }); for (let i = 0; i < 6; i++) P(box3(0.05, 0.125, 0.11), i % 2 ? '#f2b90f' : '#ffd21f', 'tail', { p: [-0.15 - i * 0.012, 1.0 - i * 0.12, 0.07] }); P(box3(0.045, 0.3, 0.1), '#ffd21f', 'spine', { p: [0.17, 0.88, -0.07] });
  }
  // ---------- the face ----------
  const sk = (c, t) => new THREE.Color(k.skin).lerp(new THREE.Color(c), t), hc = new THREE.Vector3(0, 1.24, 0);
  P(sph(0.236, 24, 18), k.skin, 'head', { s: [0.95, 1.06, 0.95], p: [0, 1.275, 0] }); P(sph(0.155, 16, 12), k.skin, 'head', { s: [1, 0.86, 0.94], p: [0.045, 1.105, 0], ol: 0.7, nc: hc });
  P(sph(0.05, 8, 6), k.skin, 'head', { s: [0.5, 1.15, 0.5], p: [-0.01, 1.25, -0.235] }); P(new THREE.ConeGeometry(0.03, 0.06, 5), rot, 'head', { r: [eye, 0, 0], p: [-0.01, 1.26, 0.235] }); // one ear left
  for (const q of [-1, 1]) {
    const big = (k.stitch === 'eye') === (q > 0) ? 1.18 : 0.86, z = q * 0.094;
    P(sph(0.084, 16, 12), sk('#2d1238', 0.72), 'head', { s: [0.32, 1.06, 0.98], p: [0.193, 1.272, z], ol: 0 }); P(sph(0.052 * big, 14, 12), kit.eye, 'eyes', { s: [0.5, 1.08, 1], p: [0.207, 1.27, z], ol: 0, gl: 1 }); P(sph(0.016 * big, 8, 6), '#14060f', 'eyes', { s: [0.6, 1.5, 0.8], p: [0.232, 1.265, z * 0.96], ol: 0 });
    P(new THREE.CapsuleGeometry(0.014, 0.075, 3, 6), rot, 'head', { r: [eye - q * (k.worry ? -0.45 : 0.42), 0, 0], p: [0.214, 1.366, q * 0.092], ol: 0 }); P(sph(0.052, 10, 8), sk('#2d1238', 0.32), 'head', { s: [0.36, 1.1, 0.72], p: [0.163, 1.14, q * 0.138], ol: 0 }); P(sph(0.014, 6, 5), '#2d1238', 'head', { s: [0.5, 1.5, 0.7], p: [0.227, 1.198, q * 0.016], ol: 0 });
  }
  const mw = k.teeth ? 1.55 : 1.25, my = k.beard ? 0.02 : 0; P(sph(0.07, 16, 12), '#2a0713', 'mouth', { s: [0.34, k.teeth ? 0.72 : 0.62, mw], p: [0.194 + my, 1.115, 0], ol: 0 });
  for (let i = 0; i < 7; i++) for (const d of [-1, 1]) { if ((i * 3 + d + k.n) % 5 === 0) continue; const z = (i - 3) * 0.0235 * mw / 1.25, u = Math.abs(i - 3) / 3.6, ln = 0.03 + ((i * 7 + k.n + d) % 3) * 0.008; P(new THREE.ConeGeometry(0.0125, ln, 4), k.teeth && i % 3 === 1 ? GOLD : BONE, 'mouth', { r: [d > 0 ? Math.PI : 0, 0.4, 0], p: [0.213 + my - u * u * 0.016, 1.115 + d * (0.037 - u * u * 0.017), z], ol: 0 }); }
  // stitches: a dark line with cross-ties
  const seam = (a, b, n) => { const A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A), O2 = new THREE.Vector3(0, 1.26, 0), dir = D.clone().normalize(); for (let i = 0; i <= n; i++) { const v = A.clone().addScaledVector(D, i / n), o2 = v.clone().sub(O2); o2.set(o2.x / 0.95, o2.y / 1.06, o2.z / 0.95).normalize(); const w = O2.clone().add(new THREE.Vector3(o2.x * 0.226, 0.015 + o2.y * 0.252, o2.z * 0.226)), c1 = new THREE.CapsuleGeometry(0.0075, i % 2 ? 0.05 : D.length() / n * 1.1, 2, 5); const t = i % 2 ? new THREE.Vector3().crossVectors(o2, dir).normalize() : dir; c1.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), t)); P(c1, '#1c0d1e', 'head', { p: [w.x, w.y, w.z], ol: 0 }); } };
  if (k.stitch === 'brow') seam([0.17, 1.43, -0.13], [0.2, 1.38, 0.13], 8); if (k.stitch === 'cheek') seam([0.2, 1.2, 0.05], [0.09, 1.19, 0.22], 8); if (k.stitch === 'eye') seam([0.16, 1.45, 0.07], [0.17, 1.14, 0.15], 10); if (k.stitch === 'jaw') seam([0.19, 1.2, -0.06], [0.06, 1.13, -0.21], 8);
  // ---------- accessories ----------
  if (k.beard) { for (let i = 0; i < 17; i++) { const a = -1.35 + i * 2.7 / 16; P(new THREE.ConeGeometry(0.04, 0.17 + (i % 3) * 0.035, 5), i % 2 ? k.hair : dark(k.hair), 'head', { r: [0, 0, Math.PI], p: [0.05 + Math.cos(a) * 0.125, 1.01, Math.sin(a) * 0.15], ol: 0.7 }); } fur(1.415, 0.3, 24, 0.075, '#ffb347', 'head', { up: -0.3 }); }
  if (k.phones) { P(new THREE.TorusGeometry(0.272, 0.022, 8, 22, Math.PI), k.phones, 'head', { r: [0, eye, 0], p: [-0.015, 1.29, 0] }); for (const q of [-1, 1]) { P(new THREE.CylinderGeometry(0.088, 0.088, 0.075, 16), k.phones, 'head', { r: [eye, 0, 0], p: [-0.01, 1.255, q * 0.262] }); P(new THREE.ConeGeometry(0.04, 0.1, 6), GOLD, 'head', { r: [q * eye, 0, 0], p: [-0.01, 1.255, q * 0.34] }); } for (let i = -2; i < 3; i++) P(new THREE.ConeGeometry(0.026, 0.09, 6), GOLD, 'head', { r: [i * 0.42, 0, 0], p: [-0.015, 1.29 + Math.cos(i * 0.42) * 0.33, Math.sin(i * 0.42) * 0.33] }); }
  if (k.laser) { P(new THREE.CylinderGeometry(0.252, 0.252, 0.085, 22, 1, false, eye - 1.15, 2.3), '#ff1f3d', 'head', { p: [0.006, 1.272, 0], gl: 0.9 }); P(new THREE.CylinderGeometry(0.257, 0.257, 0.018, 22, 1, true, eye - 1.05, 2.1), '#ffd0d6', 'head', { p: [0.006, 1.288, 0], ol: 0, gl: 1 }); }
  if (k.specs) { for (const q of [-1, 1]) { P(new THREE.TorusGeometry(0.076, 0.0135, 8, 20), k.specs, 'head', { r: [0, eye, 0], p: [0.24, 1.268, q * 0.094], ol: 0.4 }); P(new THREE.CapsuleGeometry(0.009, 0.2, 3, 5), k.specs, 'head', { r: [0, 0, eye], p: [0.13, 1.285, q * 0.208], ol: 0.2 }); } P(new THREE.CapsuleGeometry(0.011, 0.02, 3, 5), k.specs, 'head', { r: [eye, 0, 0], p: [0.245, 1.28, 0], ol: 0 }); }
  if (k.foil) { P(new THREE.ConeGeometry(0.22, 0.46, 7), '#cfd8e4', 'head', { r: [0, 0.3, 0.12], p: [-0.04, 1.68, 0] }); P(new THREE.CylinderGeometry(0.225, 0.262, 0.06, 7), '#eef3f8', 'head', { r: [0, 0.3, 0.08], p: [-0.02, 1.45, 0] }); for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283; P(new THREE.ConeGeometry(0.026, 0.12, 4), '#eef3f8', 'head', { p: [-0.02 + Math.cos(a) * 0.25, 1.52, Math.sin(a) * 0.25] }); } }
  hair(k.style, k.hair, g, k);
  const m = mergeGeometries(g); m.computeBoundingSphere(); return m;
}
const box3 = (a, b, c) => new THREE.BoxGeometry(a, b, c);
const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), q = x.createRadialGradient(32, 32, 1, 32, 32, 32); q.addColorStop(0, 'rgba(255,255,255,.9)'); q.addColorStop(0.3, 'rgba(255,255,255,.3)'); q.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = q; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
export const eyeGlow = TEAMS.map(t => new THREE.SpriteMaterial({ map: glowTex, color: t.eye, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.4, fog: false }));

export const rimU = { uRim: { value: new THREE.Color('#ffe9b0') } };
const bodyMat = toon({ vertexColors: true });
bodyMat.onBeforeCompile = s => {
  s.uniforms.uRim = rimU.uRim;
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float gl; varying float vGl;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vGl = gl;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uRim; varying float vGl;')
    .replace('#include <opaque_fragment>', 'float rimv = 1.0 - max(0.0, dot(normalize(vViewPosition), normal)); outgoingLight += diffuseColor.rgb * uRim * smoothstep(0.6, 0.72, rimv) * max(0.0, normal.y * 0.6 + 0.4) * 0.55; outgoingLight = mix(outgoingLight, diffuseColor.rgb * 1.15, vGl);\n#include <opaque_fragment>');
};
export const inkMat = new THREE.MeshBasicMaterial({ color: '#2b1a2e', side: THREE.BackSide });
inkMat.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float ol;').replace('#include <begin_vertex>', 'vec3 transformed = position + normal * 0.0185 * ol;'); };

function shirtPatch(k, kit, gk) { // joke on the front, number on the back
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d'), put = (t, cx, max) => { let f = 190; const F = () => { x.font = `900 ${f}px Grandstander, "Arial Rounded MT Bold", Arial, sans-serif`; }; F(); while (x.measureText(t).width > max && f > 40) { f -= 6; F(); } x.fillText(t, cx, 136); };
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = k.fit === 'check' ? '#2b1a2e' : k.vest ? '#ffffff' : gk ? '#fff4d6' : kit.ink;
  if (k.txt === '\u2588\u2588\u2588') { x.fillRect(28, 96, 200, 62); } // stealth mode: redacted
  else if (k.txt === '\u2197') { x.lineWidth = 34; x.lineJoin = x.lineCap = 'round'; x.strokeStyle = '#4be07b'; x.beginPath(); x.moveTo(34, 196); x.lineTo(96, 134); x.lineTo(130, 164); x.lineTo(210, 70); x.moveTo(146, 62); x.lineTo(214, 62); x.lineTo(214, 128); x.stroke(); }
  else put(k.txt || '', 128, 226);
  put(k.fit === 'fur' || k.fit === 'cape' ? '' : String(k.n), 384, 210);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const a = new THREE.CylinderGeometry(0.182, 0.176, 0.21, 8, 1, true, Math.PI / 2 - 0.66, 1.32), b = a.clone().rotateY(Math.PI), half = (g, o) => { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setX(i, u.getX(i) * 0.5 + o); }; half(a, 0); half(b, 0.5);
  const g = mergeGeometries([a, b]), f = { puffer: 1.06, leopard: 0.99, check: 1.03, trench: 0.96, tux: 0.96, gown: 0.86 }[k.fit] || (k.vest ? 1.06 : 1); g.scale(0.98 * f, 1, 1.12 * f);
  const m = new THREE.Mesh(g, toon({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); m.position.set(0, 0.865 - 0.74, 0); return m;
}

export class Kid {
  constructor(look, kit, gk = false, o = {}) {
    const geo = buildGeo(look, kit, gk), bones = [], by = {};
    for (const k in REST) { const b = new THREE.Bone(), [pa, x, y, z] = REST[k]; b.name = k; bones[B[k]] = b; by[k] = b; if (pa) { const q = REST[pa]; b.position.set(x - q[1], y - q[2], z - q[3]); by[pa].add(b); } else b.position.set(x, y, z); }
    this.b = by; this.root = new THREE.Group(); this.root.add(by.hips); this.root.updateMatrixWorld(true);
    const sk = new THREE.Skeleton(bones); this.mesh = new THREE.SkinnedMesh(geo, bodyMat); this.ink = new THREE.SkinnedMesh(geo, inkMat);
    for (const m of [this.mesh, this.ink]) { m.bind(sk, new THREE.Matrix4()); m.frustumCulled = false; this.root.add(m); }
    this.mesh.castShadow = true; this.mesh.receiveShadow = true;
    if (o.number !== false) by.spine.add(shirtPatch(look, kit, gk)); by.head.scale.setScalar(o.head || 1.12); this.undead = !!look.fit; if (look.fit) for (const q of [-1, 1]) { const e = new THREE.Sprite(eyeGlow[kit === TEAMS[1] ? 1 : 0]); e.scale.setScalar(0.34); e.position.set(0.245, 1.27 - 1.06, q * 0.094); by.head.add(e); }
    this.scale = look.h * (o.scale || 1.12); this.root.scale.setScalar(this.scale);
    this.j = null; this.blink = Math.random() * 3; this.look = look;
  }
  // Pose from a plain state record, so replays can feed old records back in.
  update(p, dt, time, ball, rise = 1) {
    const t = target(p, time, ball, this.undead); if (this.undead && rise < 1) { t.aL = t.aR = 2.85; t.aLx = t.aRx = 0.18 + 0.12 * Math.sin(time * 11); t.eL = t.eR = 0.15; t.mo = 1.6; t.hd = 0.35; }
    const k = 1 - Math.exp(-dt * (t.rate || 20));
    if (!this.j || dt <= 0 && !this.j) this.j = { ...t }; else for (const n in t) this.j[n] += (t[n] - this.j[n]) * k;
    const j = this.j, b = this.b;
    this.root.position.set(p.x, (p.y || 0) - (1 - rise) * 2.7, p.z); if (this.lost > 0) { this.lost -= dt; } b.shR.scale.setScalar(this.lost > 0 ? 0.001 : 1); this.root.rotation.y = -p.face;
    b.hips.position.y = 0.66 + j.hy; b.hips.position.x = j.hx; b.hips.rotation.set(j.roll, j.yaw, j.pitch, 'YXZ');
    b.spine.rotation.set(j.sr, j.st, j.sp); b.head.rotation.set(j.hr, j.ht, j.hd, 'YXZ');
    const out = a => Math.max(-1, Math.min(1, Math.cos(a) * 3)); // once an arm is overhead, 'outwards' is the other way round
    b.shL.rotation.set(j.aLx * out(j.aL), 0, j.aL, 'XYZ'); b.shR.rotation.set(-j.aRx * out(j.aR), 0, j.aR, 'XYZ'); b.elL.rotation.z = j.eL; b.elR.rotation.z = j.eR;
    b.hipL.rotation.set(j.lLx, 0, j.lL); b.hipR.rotation.set(-j.lRx, 0, j.lR); b.knL.rotation.z = -j.kL; b.knR.rotation.z = -j.kR;
    this.blink -= dt; if (this.blink < -0.12) this.blink = 1.5 + Math.random() * 3; b.eyes.scale.y = this.blink < 0 ? 0.12 : j.eye; b.mouth.scale.set(1, j.mo, 0.8 + j.mo * 0.12);
    b.tail.rotation.z = Math.sin(time * 9 + p.phase) * 0.12 + Math.min(1, Math.hypot(p.vx || 0, p.vz || 0) / 7) * -0.7;
  }
}

const Z = () => ({ hx: 0, hy: 0, roll: 0, yaw: 0, pitch: 0, sr: 0, st: 0, sp: 0, hr: 0, ht: 0, hd: 0, aLx: 0.12, aRx: 0.12, aL: 0, aR: 0, eL: 0.25, eR: 0.25, lLx: 0, lRx: 0, lL: 0, lR: 0, kL: 0, kR: 0, eye: 1, mo: 0.7, rate: 20 });
const cl = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
function target(p, time, ball, dead) {
  const o = Z(), v = Math.hypot(p.vx || 0, p.vz || 0), a = cl(v / 5.2), f = p.phase, s = Math.sin(f), c = Math.cos(f), u = p.dur ? cl(p.st / p.dur) : 0, st = p.st;
  // look at the ball
  if (ball && p.state !== 'sad') { let d = Math.atan2(ball.z - p.z, ball.x - p.x) - p.face; d = Math.atan2(Math.sin(d), Math.cos(d)); o.ht = -cl(d, -0.9, 0.9) * 0.7; const ds = Math.hypot(ball.z - p.z, ball.x - p.x); o.hd = cl(Math.atan2(ball.y - 1.1, ds), -0.5, 0.7) * 0.6; }
  const run = (k = 1) => {
    o.lL = s * 1.0 * a * k; o.lR = -s * 1.0 * a * k; o.kL = a * (0.2 + 1.5 * Math.max(0, c)); o.kR = a * (0.2 + 1.5 * Math.max(0, -c));
    o.aL = -s * 1.05 * a; o.aR = s * 1.05 * a; o.eL = 0.25 + 1.25 * a; o.eR = 0.25 + 1.25 * a; o.aLx = o.aRx = 0.12 + 0.14 * a;
    o.hy = a * (0.055 * Math.abs(c) - 0.03); o.sp = -(0.1 + (p.bursting ? 0.26 : 0.08)) * a; o.st = s * 0.22 * a; o.pitch = -(p.bursting ? 0.16 : 0.05) * a;
  };
  if (a < 0.15) { const w = Math.sin(time * 2.6 + p.phase * 3); o.hy = -0.025 + w * 0.012; o.kL = o.kR = 0.18; o.lL = o.lR = 0.1; o.sp = -0.07; o.aL = o.aR = 0.05 + w * 0.03; o.eL = o.eR = 0.4; }
  switch (p.state) {
    case 'move':
      if (a >= 0.15) run();
      if (p.gk && a < 0.7) { o.hy -= 0.09; o.kL = o.kR = Math.max(o.kL, 0.55); o.lL += 0.32; o.lR += 0.32; o.lLx = o.lRx = 0.2; o.aL = o.aR = 0.55; o.aLx = o.aRx = 0.65; o.eL = o.eR = 0.75; o.sp = -0.22; }
      if (p.worry && !p.charge) { o.aL = o.aR = 2.35; o.aLx = o.aRx = 0.62; o.eL = o.eR = 1.5; o.mo = 1.1; } // hands on head, all match
      if (p.flair > 0) { o.aL = o.aR = 2.75; o.aLx = 0.95 + 0.2 * Math.sin(time * 14); o.aRx = 0.95 - 0.2 * Math.sin(time * 14); o.eL = o.eR = 0.2; o.mo = 1.6; } // celebrating early
      if (p.charge > 0) { const q = 0.4 + p.charge * 0.6; o.lR = -1.0 * q; o.kR = 1.7 * q; o.lL = 0.25; o.kL = 0.35; o.sp = -0.22 * q; o.st = -0.4 * q; o.aL = 1.1 * q; o.aLx = 0.9 * q; o.aR = -0.8 * q; o.aRx = 0.7; o.hy = -0.06; o.mo = 0.9; o.rate = 16; }
      break;
    case 'kick': { const q = cl(st / 0.12), r = cl((st - 0.18) / 0.22); run(0.2); o.lR = 1.55 * q * (1 - r); o.kR = 0.1 + 0.4 * r; o.lL = -0.2; o.kL = 0.25; o.pitch = 0.12 * (1 - r); o.st = 0.5 * (1 - r); o.aL = -0.9; o.aLx = 0.8; o.aR = 0.9; o.aRx = 0.8; o.mo = 1; o.rate = 34; break; }
    case 'throw': o.aR = 2.6 - 3.4 * cl(st / 0.16); o.eR = 0.3; o.aL = 0.9; o.sp = -0.4 * cl(st / 0.16); o.lL = 0.5; o.lR = -0.4; o.rate = 30; break;
    case 'bike': { // the whole point of the game
      const h = 0.24, q = cl(st / h), r = cl((st - h) / 0.4);
      o.pitch = 1.95 * Math.pow(q, 1.2) - 0.45 * r; o.hy = 0.42 * Math.sin(cl(st / 0.6) * Math.PI) + 0.1 * q - 0.5 * r;
      o.lL = q < 0.55 ? 1.5 * q / 0.55 : 1.5 - 1.6 * (q - 0.55) / 0.45; o.kL = q < 0.55 ? 0.4 : 1.1; o.lR = q < 0.4 ? -0.5 : -0.5 + 2.6 * (q - 0.4) / 0.6; o.kR = q < 0.6 ? 1.2 : 0.02; if (r > 0) { o.lR = 2.1 - 1.3 * r; o.lL = -0.1 + 0.9 * r; o.kR = 0.3 * r; }
      o.sp = -0.35; o.aLx = o.aRx = 1.25; o.aL = -0.5; o.aR = -0.5; o.eL = o.eR = 0.3; o.hd = -0.5; o.ht = 0; o.mo = 1.8; o.eye = 1.15; o.rate = 46; break; }
    case 'slide': o.pitch = 0.95; o.hy = -0.47; o.lR = 0.62; o.kR = 0.02; o.lL = 0.7; o.kL = 1.5; o.sp = -0.45; o.aR = -1.1; o.aRx = 0.6; o.aL = 0.5; o.aLx = 1; o.hd = -0.1; o.mo = 1.4; o.rate = 30; break;
    case 'down': {
      const up = p.dur ? cl((st - p.dur + 0.3) / 0.3) : 0, q = 1 - up; o.rate = 18; o.mo = 1;
      if (p.fall === 'bike') { o.pitch = 1.5 * q; o.hy = -0.56 * q; o.lL = 0.7 * q; o.kL = 0.9; o.lR = 0.35 * q; o.kR = 0.5; o.aLx = o.aRx = 1.2 * q; o.hd = -0.35; }
      else if (p.fall === 'slide') { o.pitch = 0.8 * q; o.hy = -0.45 * q; o.lR = 0.8 * q; o.lL = 0.9 * q; o.kL = 1.4 * q + 0.2; o.aR = -0.9 * q; o.aL = -0.7 * q; }
      else if (p.fall === 'dive') { const sd = sideOf(p); o.roll = 1.45 * sd * q; o.hy = -0.52 * q; o.aL = o.aR = 2.4 * q; o.lL = 0.4; o.kL = 0.6; o.kR = 0.3; }
      else { o.pitch = -1.42 * q; o.hy = -0.54 * q; o.aL = o.aR = 2.3 * q; o.aLx = o.aRx = 0.6; o.kL = 0.7 * q; o.kR = 0.25; o.hd = 0.5 * q; }
      break; }
    case 'dive': { const sd = sideOf(p), q = cl(st / 0.2); o.roll = 1.38 * sd * q; o.hy = Math.sin(cl(st / 0.62) * Math.PI) * (0.25 + (p.dh || 0) * 0.5) - 0.52 * cl((st - 0.3) / 0.3); o.aL = o.aR = 2.95; o.aLx = o.aRx = -0.05; o.eL = o.eR = 0.05; o.lL = 0.35; o.kL = 0.8; o.lR = -0.15; o.kR = 0.35; o.hd = 0.1; o.mo = 1.4; o.rate = 28; break; }
    case 'hold': o.aL = o.aR = 0.75; o.aLx = o.aRx = -0.12; o.eL = o.eR = 1.05; o.sp = -0.08; o.kL = o.kR = 0.15; break;
    case 'stumble': run(0.8); o.sp = -0.55; o.pitch = -0.25; o.aL = 1.2 + Math.sin(time * 30) * 0.5; o.aR = 1.2 - Math.sin(time * 30) * 0.5; o.aLx = o.aRx = 0.9; o.mo = 1.5; o.eye = 1.2; break;
    case 'plane': run(1); o.aL = o.aR = 0; o.aLx = o.aRx = 1.5; o.eL = o.eR = 0.05; o.sr = Math.sin(time * 5) * 0.28; o.roll = Math.sin(time * 5) * 0.12; o.hr = -o.sr * 0.6; o.mo = 2; o.eye = 0.75; break;
    case 'cheer': {
      const w = time * 9 + p.dance * 1.7, h = Math.abs(Math.sin(w * 0.62)); o.mo = 2; o.eye = 0.72; o.ht = 0; o.hd = 0.12;
      if (p.dance === 0) { o.hy = h * 0.32 - 0.06; o.aL = o.aR = 2.75; o.aLx = 0.95 + 0.2 * Math.sin(w); o.aRx = 0.95 - 0.2 * Math.sin(w); o.kL = o.kR = 0.5 * (1 - h) + h * 0.9; o.lL = o.lR = 0.3; }
      else if (p.dance === 1) { o.aR = 2.6 + Math.sin(w) * 0.45; o.eR = 0.35; o.aRx = 0.95; o.aL = 0.4; o.eL = 1.4; o.aLx = 0.4; o.hy = h * 0.1 - 0.06; o.kL = o.kR = 0.4; o.st = Math.sin(w * 0.5) * 0.35; o.lL = o.lR = 0.2; }
      else if (p.dance === 2) { const q = Math.sin(w * 0.8); o.roll = q * 0.16; o.sr = -q * 0.28; o.aLx = 0.5 + q * 0.7; o.aRx = 0.5 - q * 0.7; o.aL = o.aR = 0.35; o.eL = o.eR = 0.2; o.hx = 0; o.kL = 0.3 + q * 0.3; o.kR = 0.3 - q * 0.3; o.lL = o.lR = 0.2; o.hy = -0.06; }
      else { o.yaw = (time * 7) % 6.283 > 3.14 ? 0.5 : -0.5; o.aL = 2.3 + Math.sin(w) * 0.5; o.aR = 2.3 - Math.sin(w) * 0.5; o.aLx = o.aRx = 0.98; o.hy = h * 0.16 - 0.05; o.kL = 0.4; o.kR = 0.7; o.lR = 0.45; }
      break; }
    case 'sad': o.hd = -0.5; o.sp = -0.2; o.hy = -0.04; if (p.dance % 2) { o.aL = o.aR = 2.5; o.eL = o.eR = 2.1; o.aLx = o.aRx = 0.25; } else { o.aL = o.aR = 0.12; o.eL = o.eR = 0.1; } o.mo = 0.45; o.eye = 0.7; o.rate = 7; break;
    case 'sit': { const w = Math.sin(time * 1.3 + p.dance * 2); o.hy = -0.27; o.pitch = 0.16; o.lL = o.lR = 1.32; o.kL = 1.35; o.kR = 1.1; o.aL = 0.55; o.aR = p.dance % 2 ? 1.0 + w * 0.05 : 0.55; o.eL = 0.9; o.eR = p.dance % 2 ? 1.5 : 0.9; o.sp = -0.08; break; }
    case 'watch': { const w = Math.sin(time * 1.7 + p.dance); o.aL = o.aR = 0.15 + w * 0.05; o.st = w * 0.06; break; }
  }
  if (dead) { // shuffle: arms out in front, head lolling, one leg dragging, the odd twitch
    const n = p.phase0 ?? (p.id || 0) * 2.1, tw = Math.sin(time * 0.83 + n) > 0.975 ? 1 : 0; o.mo = Math.max(o.mo, 1) + 0.25 * Math.sin(time * 3 + n);
    if (p.state === 'move' && !(p.charge > 0) && !(p.flair > 0) && !p.worry && !(p.gk && a < 0.7)) { const k = a < 0.15 ? 0.55 : 1; o.aL = 1.42 * k + s * 0.16 * a; o.aR = 1.2 * k - s * 0.2 * a; o.eL = 0.12; o.eR = 0.3; o.aLx = o.aRx = 0.03; o.sp *= 0.5; }
    if (p.state === 'move') { o.roll += (a < 0.15 ? Math.sin(time * 1.2 + n) * 0.06 : s * 0.1); o.hr += 0.2 * Math.sin(n * 3 + time * 0.7) + tw * 0.45; o.ht += tw * 0.5; o.hy -= Math.max(0, -s) * 0.05 * a; o.kR *= 0.6; if (tw) o.rate = 42; }
    if (p.state === 'cheer' || p.state === 'watch') o.hr += 0.25 * Math.sin(time * 6 + n);
  }
  return o;
}
const sideOf = p => Math.sign(p.side * Math.cos(p.face)) || 1;

export function makeKids() { return [0, 1].flatMap(t => LOOKS[t].map((l, i) => new Kid(l, TEAMS[t], i === 0))); }

const FAN = (shirt, shorts, o) => ({ kit: { shirt, trim: shirt, shorts, sock: shorts, ink: '#fff' }, look: { skin: '#f0bd94', hair: '#4a2a18', style: 'short', h: 1.3, shoe: '#6b4a3a', ...o } });
export const FANS = [ // investors, mostly sitting down
  { ...FAN('#cfe0ff', '#c9b48a', { style: 'long', hair: '#e0b04e', vest: '#3d4c66' }), x: -10.4, z: -15.2, sit: 1 }, { ...FAN('#ffffff', '#46506b', { skin: '#8a5433', hair: '#1c1410', style: 'flat', vest: '#7a3f4a' }), x: -8.7, z: -15.2, sit: 1 },
  { ...FAN('#ffd5e4', '#5a5f73', { style: 'manbun', hair: '#8c4a22', specs: '#ff5a5f' }), x: -7, z: -15.2, sit: 1 }, { ...FAN('#eef1f6', '#3b4358', { style: 'short', hair: '#6a4a34', beard: true, vest: '#4d6b57' }), x: 3.3, z: -15.2, sit: 1 },
  { ...FAN('#ff9d5c', '#4a3b63', { skin: '#5d3825', hair: '#17110e', style: 'puffs' }), x: 5, z: -15.2, sit: 1 }, { ...FAN('#8fd8c8', '#b9a27c', { style: 'bucket', hair: '#c9c2b8' }), x: 6.6, z: -15.2, sit: 1 },
  { ...FAN('#dfe6f5', '#39435c', { skin: '#c98a5a', hair: '#1d1512', style: 'pomp', vest: '#2f6f8f' }), x: 13.1, z: -15.3 }, { ...FAN('#d9c7ff', '#5b4a7a', { style: 'pony', hair: '#2b1a12', skin: '#c98a5a' }), x: 14.6, z: -15.2 },
];
export function makeFans() {
  return FANS.map((f, i) => { const k = new Kid(f.look, f.kit, false, { number: false, scale: 1.04 }), rest = f.sit ? 'sit' : 'watch'; k.rec = { x: f.x, y: 0, z: f.z, face: Math.PI / 2, state: rest, rest, st: 0, phase: i * 2, dance: i % 4, vx: 0, vz: 0 }; k.b.head.scale.setScalar(0.98); return k; });
}
