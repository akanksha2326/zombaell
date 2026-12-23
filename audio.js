// Every sound is made here with the Web Audio API: no files to load.
let A = null, master, sfx, mus, noise; const V = { sfx: 1, music: 1 };
const r = (a, b) => a + Math.random() * (b - a);
export function start() {
  if (A) { A.resume?.(); return; } const X = window.AudioContext || window.webkitAudioContext; if (!X) return;
  try { A = new X(); } catch { return; } const comp = A.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; master = A.createGain(); master.gain.value = 0.85; master.connect(comp).connect(A.destination); sfx = A.createGain(); mus = A.createGain(); sfx.gain.value = V.sfx; mus.gain.value = V.music * 0.34; sfx.connect(master); mus.connect(master);
  noise = A.createBuffer(1, A.sampleRate * 2, A.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; ambience(); next = A.currentTime + 0.15; setInterval(tick, 60);
}
export function volume(k, v) { V[k] = v; if (A) (k === 'sfx' ? sfx : mus).gain.setTargetAtTime(k === 'sfx' ? v : v * 0.34, A.currentTime, 0.05); }
export function suspend(on) { if (A) on ? A.suspend() : A.resume(); }
const env = (g, t, a, p, d) => { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(p, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); };
function tone(f, d, v, o = {}) { if (!A) return; const t = A.currentTime + (o.at || 0), q = A.createOscillator(), g = A.createGain(); q.type = o.type || 'sine'; q.frequency.setValueAtTime(f, t); if (o.to) q.frequency.exponentialRampToValueAtTime(o.to, t + (o.glide || d)); env(g, t, o.a || 0.003, v, d); q.connect(g).connect(o.out || sfx); q.start(t); q.stop(t + d + 0.1); return q; }
function hiss(d, v, f, o = {}) { if (!A) return; const t = A.currentTime + (o.at || 0), s = A.createBufferSource(), b = A.createBiquadFilter(), g = A.createGain(); s.buffer = noise; b.type = o.type || 'bandpass'; b.frequency.setValueAtTime(f, t); if (o.to) b.frequency.exponentialRampToValueAtTime(o.to, t + d); b.Q.value = o.q || 0.8; env(g, t, o.a || 0.002, v, d); s.connect(b).connect(g).connect(o.out || sfx); s.start(t, r(0, 1)); s.stop(t + d + 0.1); }
export const S = {
  kick(p = 0.5) { tone(150 + p * 60, 0.16, 0.5 + p * 0.4, { to: 48 }); hiss(0.05, 0.35 + p * 0.3, 1500); hiss(0.025, 0.3, 4200); },
  pass() { tone(190, 0.1, 0.4, { to: 70 }); hiss(0.035, 0.22, 1900); },
  trap() { tone(130, 0.08, 0.22, { to: 70 }); },
  bounce(v) { const k = Math.min(1, v / 9); tone(170, 0.1, 0.32 * k, { to: 75 }); hiss(0.04, 0.12 * k, 800); },
  whoosh(d = 0.3) { hiss(d, 0.4, 500, { to: 2600, q: 1.4, a: d * 0.5 }); },
  boom() { tone(120, 0.7, 1, { to: 28 }); hiss(0.4, 0.7, 900, { to: 160 }); hiss(0.08, 0.6, 3800); tone(880, 0.25, 0.09, { type: 'square', to: 1760 }); },
  slowIn() { tone(420, 0.45, 0.16, { type: 'triangle', to: 90 }); hiss(0.5, 0.2, 3000, { to: 300 }); },
  post() { for (const [f, v] of [[620, 0.4], [1490, 0.25], [2630, 0.16], [3910, 0.09]]) tone(f, 0.9, v); hiss(0.03, 0.5, 2500); },
  net() { hiss(0.42, 0.42, 2600, { to: 900, a: 0.02 }); },
  save() { hiss(0.07, 0.6, 700); tone(210, 0.12, 0.5, { to: 90 }); },
  tackle() { hiss(0.2, 0.45, 900, { to: 300 }); tone(110, 0.12, 0.4, { to: 55 }); },
  slide() { hiss(0.42, 0.35, 1700, { to: 500, a: 0.05 }); },
  whistle(n = 1) { for (let i = 0; i < n; i++) { const d = i === n - 1 && n > 1 ? 0.5 : 0.2; for (const f of [2150, 2230]) tone(f, d, 0.09, { type: 'triangle', at: i * 0.26, a: 0.01 }); hiss(d, 0.05, 2200, { at: i * 0.26, q: 6, a: 0.02 }); } },
  tick(hi) { tone(hi ? 1320 : 880, 0.12, 0.16, { type: 'triangle' }); },
  ui() { tone(520, 0.07, 0.14, { type: 'triangle', to: 780 }); },
  lamp() { for (let i = 0; i < 5; i++) { tone(120 + r(0, 20), 0.05, 0.1, { type: 'square', at: i * 0.09 + r(0, 0.03) }); hiss(0.03, 0.12, 5200, { at: i * 0.09 }); } tone(240, 0.7, 0.04, { type: 'sawtooth', at: 0.5 }); },
  bell() { for (let i = 0; i < 16; i++) for (const [f, v] of [[2093, 0.12], [3310, 0.07], [5230, 0.05]]) tone(f * (i % 2 ? 1.012 : 1), 0.55, v * (1 - i / 26), { at: i * 0.075 }); },
  cheer(big = 1) { if (!A) return; hiss(1.7 * big, 0.13 * big, 1400, { a: 0.2, q: 0.6 }); const n = Math.round(9 * big); for (let i = 0; i < n; i++) { const t = A.currentTime + r(0, 0.3), f = r(330, 620), d = r(0.7, 1.5) * big, o = A.createOscillator(), g = A.createGain(), a = A.createBiquadFilter(), b = A.createBiquadFilter(), v = A.createOscillator(), vg = A.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f * 0.8, t); o.frequency.linearRampToValueAtTime(f * 1.18, t + 0.18); o.frequency.linearRampToValueAtTime(f * 0.92, t + d); v.frequency.value = r(5, 7); vg.gain.value = f * 0.02; v.connect(vg).connect(o.frequency); a.type = 'bandpass'; a.frequency.setValueAtTime(500, t); a.frequency.linearRampToValueAtTime(1050, t + 0.2); a.Q.value = 3; b.type = 'peaking'; b.frequency.value = 2700; b.gain.value = 10; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.1, t + 0.09); g.gain.setValueAtTime(0.1, t + d * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(a).connect(b).connect(g).connect(sfx); o.start(t); v.start(t); o.stop(t + d + 0.1); v.stop(t + d + 0.1); } },
  groan(v = 1, at = 0) { if (!A) return; const t = A.currentTime + at, d = r(0.7, 1.5), f = r(62, 105), o = A.createOscillator(), o2 = A.createOscillator(), g = A.createGain(), a = A.createBiquadFilter(), b = A.createBiquadFilter(), l = A.createOscillator(), lg = A.createGain(), am = A.createGain(); o.type = 'sawtooth'; o2.type = 'square'; for (const [q, m] of [[o, 1], [o2, 0.503]]) { q.frequency.setValueAtTime(f * m * 1.15, t); q.frequency.linearRampToValueAtTime(f * m * 1.35, t + d * 0.3); q.frequency.linearRampToValueAtTime(f * m * 0.8, t + d); } a.type = 'bandpass'; a.Q.value = 5; a.frequency.setValueAtTime(420, t); a.frequency.linearRampToValueAtTime(r(620, 860), t + d * 0.4); a.frequency.linearRampToValueAtTime(330, t + d); b.type = 'lowpass'; b.frequency.value = 1500; l.frequency.value = r(17, 27); lg.gain.value = 0.45; am.gain.value = 0.6; l.connect(lg).connect(am.gain); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.55 * v, t + 0.12); g.gain.setValueAtTime(0.55 * v, t + d * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(a); o2.connect(a); a.connect(b).connect(am).connect(g).connect(sfx); for (const q of [o, o2, l]) { q.start(t); q.stop(t + d + 0.05); } },
  horde(n = 6) { for (let i = 0; i < n; i++) this.groan(0.6, r(0, 0.5)); },
  ooh() { if (!A) return; for (let i = 0; i < 6; i++) { const f = r(260, 420), t = r(0, 0.1); const o = tone(f * 1.1, 0.75, 0.035, { type: 'triangle', to: f * 0.72, at: t, a: 0.08 }); void o; } },
};
// birds by day, crickets by night
let dark = 0; export const setDark = v => { dark = v; };
function ambience() { const go = () => { if (A.state === 'running') { if (Math.random() > dark) { const f = r(2600, 4200), n = 2 + Math.floor(r(0, 4)); for (let i = 0; i < n; i++) tone(f * r(0.9, 1.1), 0.07, 0.018, { to: f * r(1.1, 1.35), at: i * 0.11 }); } if (Math.random() < dark) for (let i = 0; i < 7; i++) tone(4300, 0.028, 0.013, { at: i * 0.045, type: 'triangle' }); } setTimeout(go, dark > 0.5 ? r(300, 800) : r(900, 2600)); }; go(); }

// ---- a little ukulele tune ----
const N = n => 440 * Math.pow(2, (n - 69) / 12), plucks = {};
function pluck(n, v, at, bright = 0.5) { // Karplus-Strong string
  let b = plucks[n]; if (!b) { const sr = A.sampleRate, P = Math.round(sr / N(n)), len = Math.floor(sr * 0.9); b = A.createBuffer(1, len, sr); const d = b.getChannelData(0); let p = 0; for (let i = 0; i < P; i++) { p += (Math.random() * 2 - 1 - p) * bright; d[i] = p; } for (let i = P; i < len; i++) d[i] = (d[i - P] * 0.5 + d[Math.max(0, i - P - 1)] * 0.5) * 0.994; for (let i = 0; i < len; i++) d[i] *= 1 - i / len; plucks[n] = b; }
  const s = A.createBufferSource(), g = A.createGain(); s.buffer = b; g.gain.value = v; s.connect(g).connect(mus); s.start(Math.max(at, A.currentTime));
}
const CH = [[57, 60, 64, 69], [57, 62, 65, 69], [56, 59, 64, 68], [57, 60, 64, 69]], BA = [33, 38, 40, 33], CH2 = [[57, 62, 65, 69], [57, 60, 64, 69], [53, 57, 60, 65], [56, 59, 64, 68]], BA2 = [38, 33, 41, 40]; // A minor: it's that kind of park now
const MEL = ['7.5.4.5.7...9.7.', '5.4.2.4.5.......', '4.5.7.9.7.5.4.2.', '4.....2.........', '7.5.4.5.7.9.b.9.', '7...5...4.......', '2.4.5.4.2.0.2.4.', '0...............'], DEG = { 0: 69, 2: 71, 4: 72, 5: 74, 7: 76, 9: 77, b: 80 };
let next = 0, step = 0, playing = false, hurry = 0; export const music = (on, h = 0) => { playing = on; hurry = h; };
function tick() { if (!A || A.state !== 'running') return; if (next < A.currentTime - 0.3) next = A.currentTime + 0.05; const len = 60 / (hurry ? 138 : 112) / 4; while (next < A.currentTime + 0.18) { if (playing && V.music > 0) note(step, next, len); step = (step + 1) % 512; next += len * (step % 2 ? 1.16 : 0.84); } }
function note(s, t, len) { const bar = Math.floor(s / 16), b = s % 16, B = Math.floor(bar / 8) % 4 === 2, c = (B ? CH2 : CH)[bar % 4], ba = (B ? BA2 : BA)[bar % 4], at = t - A.currentTime;
  if ([0, 3, 6, 8, 11, 14].includes(b)) c.forEach((n, i) => pluck(n, 0.3 * (b % 8 ? 0.7 : 1), t + (b % 8 ? (3 - i) : i) * 0.012)); if (b === 0 || b === 8 || b === 11) tone(N(ba + (b === 11 ? 7 : 0)), 0.32, 0.55, { type: 'triangle', at, out: mus }); if (b % 8 === 0) tone(110, 0.12, 0.6, { to: 45, at, out: mus }); if (b % 8 === 4) hiss(0.09, 0.4, 1800, { at, out: mus }); hiss(0.03, b % 4 === 2 ? 0.2 : 0.09, 7000, { at, type: 'highpass', out: mus });
  if (bar % 16 >= 4 || B) { const m = MEL[bar % 8][b]; if (m && m !== '.') { const f = N(DEG[m] + (B ? -2 + 2 : 0)); const o = tone(f * 0.94, len * 3.2, 0.2, { a: 0.05, to: f, glide: 0.07, at, out: mus }); if (o) { const v = A.createOscillator(), vg = A.createGain(); v.frequency.value = 6.5; vg.gain.value = f * 0.014; v.connect(vg).connect(o.frequency); v.start(t); v.stop(t + len * 4); } tone(f * 2, len * 1.4, 0.03, { a: 0.02, at, out: mus }); } } }
