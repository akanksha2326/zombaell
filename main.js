// Ties it together: loop, controls, cameras, slow motion, replays, menus.
import * as THREE from 'three';
import { Sim, L, W, GW, emptyInput } from './sim.js';
import { makeKids, makeFans, TEAMS } from './kids.js';
import { World } from './world.js';
import { FX } from './fx.js';
import * as snd from './audio.js';

const $ = s => document.querySelector(s), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, S = snd.S;
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, coarse = matchMedia('(pointer:coarse)').matches;
const set = Object.assign({ players: '1', level: 'medium', sky: 'real', keys: 'arrows', cam: 'side', sound: 'on' }, (() => { try { return JSON.parse(localStorage.getItem('hbd') || '{}'); } catch { return {}; } })());
const save = () => { try { localStorage.setItem('hbd', JSON.stringify(set)); } catch { /* private window: fine */ } };

// ---------- picture ----------
const gl = new THREE.WebGLRenderer({ canvas: $('#view'), antialias: true, powerPreference: 'high-performance' });
gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFShadowMap; let pr = Math.min(devicePixelRatio || 1, coarse ? 1.5 : 1.75); gl.setPixelRatio(pr);
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(40, 1, 0.3, 700);
try { await document.fonts?.load('800 100px Grandstander', '1234567890'); } catch { /* fallback font */ }
const world = new World(scene, !coarse), kids = makeKids(), fans = makeFans(); for (const k of [...kids, ...fans]) scene.add(k.root);
const fx = new FX(scene, $('#lines'));
const size = () => { const w = innerWidth, h = innerHeight; gl.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }; addEventListener('resize', size); size();

// ---------- controls ----------
const MAPS = {
  arrows: { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', pass: 'KeyS', through: 'KeyW', shoot: 'KeyD', lob: 'KeyA', burst: 'Space' },
  wasd: { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', pass: 'KeyJ', through: 'KeyI', shoot: 'KeyK', lob: 'KeyL', burst: 'Space' },
  two: [{ up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', pass: 'KeyF', through: 'KeyR', shoot: 'KeyG', lob: 'KeyT', burst: 'ShiftLeft' }, { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', pass: 'KeyK', through: 'KeyI', shoot: 'KeyL', lob: 'KeyO', burst: 'ShiftRight' }],
};
const cap = c => ({ Space: 'Space', ShiftLeft: 'Left Shift', ShiftRight: 'Right Shift', ArrowUp: '↑' })[c] || c.replace('Key', '');
const held = new Set(), hits = new Set(), ups = new Set(), tch = { x: 0, y: 0, held: new Set(), hit: new Set(), up: new Set() }, padWas = [{}, {}];
let used = 'keys';
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return; const inGame = mode === 'match';
  if (inGame && !paused && /^(Arrow|Space)/.test(e.code)) e.preventDefault(); if (e.repeat) return;
  snd.start(); used = 'keys'; held.add(e.code); hits.add(e.code);
  if (inGame) { if (e.code === 'KeyP' || e.code === 'Escape') pause(!paused); if (e.code === 'Digit1') setCam(); if (e.code === 'KeyN') nextSky(); if (e.code === 'KeyM') sound(); if (e.code === 'KeyC' && set.players === '1') { set.keys = set.keys === 'arrows' ? 'wasd' : 'arrows'; save(); keyBar(); } }
  else if (mode === 'menu' && e.code === 'Enter' && document.activeElement?.tagName !== 'BUTTON') { e.preventDefault(); begin(); }
  else if (mode === 'over' && e.code === 'Enter' && document.activeElement?.tagName !== 'BUTTON') begin();
});
addEventListener('keyup', e => { held.delete(e.code); ups.add(e.code); }); addEventListener('blur', () => { held.clear(); if (mode === 'match' && !window.__TEST) pause(true); }); document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'match') pause(true); });
function pads() { try { return [...(navigator.getGamepads?.() || [])].filter(Boolean); } catch { return []; } }
function read(t) {
  const i = emptyInput(), two = set.players === '2', m = two ? MAPS.two[t] : MAPS[set.keys]; if (!two && t) return i;
  i.mx = (held.has(m.right) ? 1 : 0) - (held.has(m.left) ? 1 : 0); i.mz = (held.has(m.down) ? 1 : 0) - (held.has(m.up) ? 1 : 0); i.burst = held.has(m.burst) || (!two && held.has('ShiftLeft')); for (const k of ['pass', 'through', 'lob']) i[k] = hits.has(m[k]); i.shootDown = hits.has(m.shoot); i.shootUp = ups.has(m.shoot);
  if (t === 0) { if (Math.hypot(tch.x, tch.y) > 0.15) { i.mx = tch.x; i.mz = tch.y; } i.burst ||= tch.held.has('burst'); for (const k of ['pass', 'through', 'lob']) i[k] ||= tch.hit.has(k); i.shootDown ||= tch.hit.has('shoot'); i.shootUp ||= tch.up.has('shoot'); }
  const P = pads(), g = two ? P[P.length > 1 ? t : t === 1 ? 0 : 9] : P[0];
  if (g) { const w = padWas[t], b = n => !!g.buttons[n]?.pressed, d = n => b(n) && !w[n]; const x = g.axes[0] || 0, y = g.axes[1] || 0; if (Math.hypot(x, y) > 0.25) { i.mx = x; i.mz = y; } if (b(12)) i.mz = -1; if (b(13)) i.mz = 1; if (b(14)) i.mx = -1; if (b(15)) i.mx = 1; i.pass ||= d(0); i.shootDown ||= d(1); i.shootUp ||= !b(1) && w[1]; i.lob ||= d(2); i.through ||= d(3); i.burst ||= b(5) || b(7) || b(0) && false; for (let n = 0; n < 16; n++) w[n] = b(n); }
  const l = Math.hypot(i.mx, i.mz); if (l > 1) { i.mx /= l; i.mz /= l; } return i;
}
{ const st = $('#stick'), nub = st.firstElementChild; let id = null; const mv = e => { const r = st.getBoundingClientRect(); let x = (e.clientX - r.left - r.width / 2) / 52, y = (e.clientY - r.top - r.height / 2) / 52; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } tch.x = x; tch.y = y; nub.style.transform = `translate(${x * 40}px,${y * 40}px)`; };
  st.addEventListener('pointerdown', e => { id = e.pointerId; st.setPointerCapture(id); snd.start(); used = 'touch'; mv(e); }); st.addEventListener('pointermove', e => e.pointerId === id && mv(e)); for (const n of ['pointerup', 'pointercancel']) st.addEventListener(n, () => { id = null; tch.x = tch.y = 0; nub.style.transform = ''; });
  for (const b of document.querySelectorAll('#pad button')) { const a = b.dataset.a; b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); used = 'touch'; tch.held.add(a); tch.hit.add(a); snd.start(); }); for (const n of ['pointerup', 'pointercancel']) b.addEventListener(n, () => { tch.held.delete(a); tch.up.add(a); }); } }
const anyHit = () => hits.size > 0 || tch.hit.size > 0;
const flush = () => { hits.clear(); ups.clear(); tch.hit.clear(); tch.up.clear(); };

// ---------- state ----------
let mode = 'menu', paused = false, sim, time = 0, slow = { k: 1, t: 0 }, stop = 0, tape = [], seq = null, tod = 1.8, camHold = null, lampsOn = false, firstKick = true, shake = 0, tipT = 0, bubT = 2, flash = 0, lastSec = 99;
const look = new THREE.Vector3(0, 1.4, 0), cpos = new THREE.Vector3(0, 7, 20), tpos = new THREE.Vector3(), tlook = new THREE.Vector3(), v3 = new THREE.Vector3(); let fov = 40;
const slowmo = (k, t) => { slow = { k, t }; };

function newSim(human) { sim = new Sim({ human, level: set.level, length: 90 }); tape = []; seq = null; slow = { k: 1, t: 0 }; camHold = null; lampsOn = false; }
function menu() { mode = 'menu'; paused = false; newSim([false, false]); sim.level = 'medium'; $('#menu').hidden = false; $('#hud').hidden = $('#touch').hidden = $('#over').hidden = $('#rep').hidden = true; shout(); clearFloat(); drawMenu(); snd.music(true); sim.play(); }
function begin() { snd.start(); S.ui(); mode = 'match'; paused = false; newSim([true, set.players === '2']); firstKick = true; $('#menu').hidden = $('#over').hidden = true; $('#hud').hidden = false; $('#touch').hidden = !coarse; $('#keys').hidden = coarse; keyBar(); score(); snd.music(true); lastSec = 99; cpos.set(-9, 13, 4); look.set(4, 7, -30); tip(set.players === '2' ? '' : 'intro'); flush(); document.activeElement?.blur?.(); if (coarse) document.documentElement.requestFullscreen?.().catch(() => {}); }
function pause(on) { if (mode !== 'match' || on === paused) return; paused = on; snd.suspend(on); held.clear(); $('#bpause').textContent = on ? 'Resume' : 'Pause'; if (on) card(`<h2>Paused</h2><div id="how2"></div><button class="big" id="res">Keep playing</button><button class="big" id="quit" style="background:#fff;font-size:20px">Back to menu</button>`); else $('#over').hidden = true; if (on) { $('#how2').innerHTML = howTo(); $('#how2').id = 'how'; $('#res').onclick = () => pause(false); $('#quit').onclick = () => { snd.suspend(false); menu(); }; } }
function card(h) { $('#over .card').innerHTML = h; $('#over').hidden = false; }

// ---------- words ----------
let shoutT = 0; function shout(a, b, o = {}) { const e = $('#shout'); e.className = o.small ? 'small' : o.mid ? 'mid' : ''; e.style.setProperty('--c', o.c || '#fff'); e.innerHTML = a ? `<b>${a}</b>${b ? `<span>${b}</span>` : ''}` : ''; shoutT = a ? o.t || 1.4 : 0; if (a && tipT > 0 && o.c) { tipT = 0; $('#tip').className = ''; } }
const floats = []; function clearFloat() { for (const f of floats) f.el.remove(); floats.length = 0; }
function bubble(p, txt, t = 0.9) { if (floats.some(f => f.p === p && f.kind === 'say')) return; if (floats.filter(f => f.kind === 'say').length > 1) return; const el = document.createElement('div'); el.className = 'say'; el.textContent = txt; $('#float').append(el); floats.push({ el, p, t, kind: 'say', dy: 2.7, ox: 8 }); }
const powerEl = [0, 1].map(() => { const e = document.createElement('div'); e.className = 'power'; e.innerHTML = '<i></i>'; e.hidden = true; $('#float').append(e); return e; }), cueEl = [0, 1].map(() => { const e = document.createElement('div'); e.className = 'cue'; e.hidden = true; $('#float').append(e); return e; });
function place(el, x, y, z, ax, ay) { v3.set(x, y, z).project(cam); const w = innerWidth, h = innerHeight; if (v3.z > 1) { el.style.transform = 'translate(-999px,0)'; return; } el.style.transform = `translate(${clamp((v3.x + 1) / 2 * w + ax, 8, w - (el.className === 'say' ? el.offsetWidth + 10 : 90)).toFixed(1)}px,${clamp((1 - v3.y) / 2 * h + ay, 70, h - 60).toFixed(1)}px)`; }
const keysFor = t => set.players === '2' ? MAPS.two[t] : MAPS[set.keys];
const shootName = t => coarse && used === 'touch' ? '!' : cap(keysFor(t).shoot);
function keyBar() { const row = m => [[m.up === 'ArrowUp' ? '<kbd>Arrows</kbd>' : '<kbd>WASD</kbd>', 'Move'], [m.pass, 'Pass'], [m.through, 'Through'], [m.shoot, 'Shoot'], [m.lob, 'Lob'], [m.burst, 'Sprint']].map(([k, n]) => `<span>${k[0] === '<' ? k : `<kbd>${cap(k)}</kbd>`}${n}</span>`).join(''); $('#keys').innerHTML = set.players === '2' ? '' : row(MAPS[set.keys]) + '<span><kbd>C</kbd>Swap keys</span>'; $('#keys').hidden = set.players === '2' || coarse; }
function howTo() {
  if (coarse) return '<p>Stick to move. Hold Shoot for power and let go in the green.</p><p>Lob it to a mate, then hit Shoot while it’s in the air for an overhead kick.</p><p>Without the ball: Pass switches player, Shoot slides in.</p>';
  const k = (a, b) => `<span><kbd>${cap(a)}</kbd>${b}</span>`, row = m => `<span><kbd>${m.up === 'ArrowUp' ? 'Arrows' : 'WASD'}</kbd>Move</span>` + k(m.pass, 'Pass') + k(m.through, 'Through') + k(m.shoot, 'Shoot') + k(m.lob, 'Lob') + k(m.burst, 'Sprint');
  const m = keysFor(0); return set.players === '2' ? `<p><b>${TEAMS[0].name}</b>${row(MAPS.two[0])}</p><p><b>${TEAMS[1].name}</b>${row(MAPS.two[1])}</p><p>Lob, then Shoot while it’s in the air: overhead kick. Gamepads work too.</p>` : `<p>${row(m)}</p><p>Hold Shoot for power, let go in the green. No ball? <kbd>${cap(m.pass)}</kbd> switches player, <kbd>${cap(m.shoot)}</kbd> slides in.</p><p>Overhead kick: <kbd>${cap(m.lob)}</kbd> to lob, then <kbd>${cap(m.shoot)}</kbd> while it’s in the air.</p>`; }
function tip(k) { const e = $('#tip'), m = keysFor(0), K = c => coarse ? '' : `<kbd>${cap(c)}</kbd> `; const T = { intro: `Near their goal, ${K(m.lob)}lob it, then ${K(m.shoot)}shoot while it’s in the air` }; e.innerHTML = T[k] || ''; e.className = T[k] ? 'on' : ''; tipT = 7; }
function mood() { const d = sim.score[0] - sim.score[1], e = $('#mood'); e.textContent = !solo() ? '' : d > 0 ? 'Back from the dead' : d < 0 ? 'Dead inside' : 'Barely alive'; e.hidden = !solo(); }
function score() { mood(); $('#s0').textContent = sim.score[0]; $('#s1').textContent = sim.score[1]; }
const OPT = { players: [['1', 'One'], ['2', 'Two, one keyboard']], level: [['easy', 'Shamblers'], ['medium', 'Walkers'], ['hard', 'Sprinters']], sky: [['real', 'Gets dark'], ['day', 'Day'], ['dusk', 'Sunset'], ['night', 'Night']], keys: [['arrows', 'Arrows + ASDW'], ['wasd', 'WASD + JKLI']] };
function drawMenu() { for (const r of document.querySelectorAll('#menu .row')) { const k = r.dataset.k; r.hidden = (k === 'keys' && (set.players === '2' || coarse)) || (k === 'level' && set.players === '2') || (k === 'players' && coarse); const g = r.querySelector('.seg'); g.innerHTML = OPT[k].map(([v, n]) => `<button data-v="${v}" aria-pressed="${set[k] === v}">${n}</button>`).join(''); g.onclick = e => { const b = e.target.closest('button'); if (!b) return; snd.start(); S.ui(); set[k] = b.dataset.v; save(); drawMenu(); document.querySelector(`#menu [data-k=${k}] [data-v="${set[k]}"]`)?.focus(); }; } $('#how').innerHTML = howTo(); }
if (coarse) set.players = '1';
$('#go').onclick = begin; $('#bpause').onclick = () => pause(!paused); $('#bcam').onclick = () => setCam(); $('#bsky').onclick = () => nextSky(); $('#bsnd').onclick = () => sound();
function setCam() { set.cam = set.cam === 'side' ? 'high' : 'side'; save(); label(); } function nextSky() { const a = ['real', 'day', 'dusk', 'night']; set.sky = a[(a.indexOf(set.sky) + 1) % 4]; save(); label(); }
function sound() { set.sound = { on: 'nomusic', nomusic: 'off', off: 'on' }[set.sound]; save(); label(); } function label() { $('#bcam').textContent = set.cam === 'side' ? 'Camera: close' : 'Camera: high'; $('#bsky').textContent = 'Sky: ' + OPT.sky.find(o => o[0] === set.sky)[1].toLowerCase(); $('#bsnd').textContent = { on: 'Sound on', nomusic: 'Music off', off: 'Sound off' }[set.sound]; snd.volume('sfx', set.sound === 'off' ? 0 : 1); snd.volume('music', set.sound === 'on' ? 1 : 0); } label();
for (const b of document.querySelectorAll('.tools button')) b.addEventListener('click', () => b.blur());

// ---------- what happens when things happen ----------
const sh = t => TEAMS[t].pop, solo = () => !sim.human[1], say = a => a[Math.floor(Math.random() * a.length)];
function react(e) {
  const m = mode === 'match', b = sim.ball, human = t => sim.human[t];
  switch (e.type) {
    case 'pass': m && (e.kind === 'lob' ? S.kick(0.3) : S.pass()); fx.puff(e.x, 0, e.z, 3, 0.12, 1); break;
    case 'shot': m && S.kick(e.power); if (e.style !== 'bike') { fx.puff(e.p.x, 0, e.p.z, 7, 0.2, 2); fx.turf(b.x, b.z, 8); fx.star(b.x, b.y + 0.05, b.z, e.fire ? 1.1 : 0.55); if (e.fire && m) { fx.ring(b.x, b.y, b.z, 1.8, '#ffd23f'); fx.focus(0.7); S.whoosh(0.4); stop = 0.05; if (e.perfect) bubble(e.p, say(['Killer fit!', 'Drop dead gorgeous!', 'Shipped!'])); } } break;
    case 'bikeStart': if (m) { slowmo(0.2, 1.6); camHold = { kind: 'bike', p: e.p, t: 2.2 }; S.slowIn(); fx.focus(1.1); } fx.puff(e.p.x, 0, e.p.z, 10, 0.24, 2.4); break;
    case 'bike': fx.star(e.x, e.y, e.z, 0.78, '#ff5a1f'); fx.ring(e.x, e.y, e.z, 1.9, '#fff'); fx.ring(e.x, 0.05, e.z, 4.5, '#ffe9a8', true, 0.6); fx.spark(e.x, e.y, e.z, 26, 10); if (m) { S.boom(); flash = calm ? 0 : 0.055; stop = 0.09; shake = 0.35; fx.focus(1.5); slow.t = Math.min(slow.t, 0.34); if (camHold) camHold.t = Math.min(camHold.t, 0.6); shout('Overhead!', '', { small: true, c: sh(e.p.team), t: 0.9 }); } break;
    case 'volley': fx.star(b.x, b.y, b.z, 1, '#38c6ff'); m && S.kick(0.9); break;
    case 'whiff': m && S.whoosh(0.3); m && bubble(e.p, 'My hip’s gone again', 1.4); break;
    case 'trap': m && S.trap(); fx.puff(b.x, 0, b.z, 2, 0.1, 0.8); if (m && e.steal && Math.random() < 0.3) bubble(e.p, say(['Grrr!', 'Circling back!', 'Mine now!'])); break;
    case 'tackle': if (m) { S.tackle(); stop = 0.045; } fx.puff(e.x, 0, e.z, 9, 0.22, 2.4); fx.turf(e.x, e.z, 12); fx.star(e.x, 0.4, e.z, 0.7, '#ffffff', '#ffe14a'); if (e.hard) { const k = kids[e.o.id]; k.lost = 1.8; fx.arm(e.o.x, 1.1, e.o.z, Math.cos(e.p.face) * 3.5, Math.sin(e.p.face) * 3.5, k.look.skin); if (m) S.groan(0.9); } if (m && Math.random() < 0.6) bubble(e.hard ? e.o : e.p, e.hard ? say(['My arm!', 'That’s vintage!', 'Not the coat!']) : say(['Fresh meat!', 'Disrupted!', 'Nice arm. Mine now.'])); break;
    case 'slide': m && S.slide(); fx.puff(e.p.x, 0, e.p.z, 6, 0.2, 2); fx.turf(e.p.x, e.p.z, 8); break;
    case 'bounce': m && S.bounce(e.v); if (e.v > 4) fx.puff(e.x, 0, e.z, 3, 0.12, 1.2); break;
    case 'post': m && S.post(); m && S.ooh(); fx.star(e.x, e.y, e.z, 1.1, '#ffffff', '#ffe14a'); fx.spark(e.x, e.y, e.z, 10, 6); shake = Math.max(shake, 0.15); if (m) shout(Math.abs(e.y) > 2 ? 'Crossbar!' : 'Post!', '', { small: true, t: 0.8 }); break;
    case 'block': m && S.save(); fx.star(e.x, e.y, e.z, 0.7, '#ffffff', '#cfeaff'); break;
    case 'save': if (m) { S.save(); S.ooh(); bubble(e.p, say(['Over my dead body', 'Dead on arrival', 'Passing on this round']), 1.5); fx.focus(0.5); } fx.star(e.x, e.y, e.z, 1.1, TEAMS[e.p.team].gk); fx.puff(e.x, e.y, e.z, 5, 0.16, 2); break;
    case 'burst': m && S.boom(); fx.star(e.x, e.y, e.z, 1.7, '#ff5a1f'); fx.spark(e.x, e.y, e.z, 16, 9); break;
    case 'dive': if (m && e.wrong) bubble(e.p, 'Buying the dip!', 1.4); fx.puff(e.p.x, 0, e.p.z, 6, 0.18, 1.6); break;
    case 'out': m && S.whistle(1); if (m && e.kind === 'corner') shout('Corner', TEAMS[e.t].name, { small: true, t: 0.9 }); break;
    case 'goal': goal(e); break;
    case 'golden': S.whistle(2); shout('Sudden death!', 'One more minute. Next goal wins.', { small: true, c: '#ffc91f', t: 2.2 }); snd.music(true, 1); break;
    case 'end': if (m) { S.bell(); S.cheer(1.3); shout('Runway’s gone!', '', { c: '#ffc91f', t: 2.6, mid: true }); seq = { kind: 'end', t: 0 }; snd.music(true); } else menuLoop(); break;
    case 'switch': m && S.tick(); break;
  }
}
const HOW = { bike: 'overhead kick', volley: 'volley', shot: 'shot', tap: 'tap-in' };
function goal(e) {
  world.hitNet(Math.sign(e.x), e.y, e.z, 7); const s = sim.scorer, c = [sh(e.t), '#ffffff', e.t ? '#8547e8' : '#2b2a35']; fx.confetti(L * Math.sign(e.x) * 0.94, -GW, c, 70); fx.confetti(L * Math.sign(e.x) * 0.94, GW, c, 70); fx.star(e.x, e.y, e.z, 0.85, sh(e.t)); for (const f of fans) f.rec.state = 'cheer'; fanT = 4.5;
  if (mode !== 'match') { seq = { kind: 'menugoal', t: 0 }; return; }
  score(); S.net(); S.horde(7); S.cheer(e.style === 'bike' ? 1.5 : 1.1); slowmo(0.35, 0.9); fx.focus(0.9);
  mood(); shout(solo() ? (e.t ? 'Dead again' : 'It’s alive!') : 'Goal!', e.own ? `Own goal, thanks ${e.by.name}` : `${s.name}, ${e.style === 'tap' ? 'tap-in' : HOW[e.style] + (e.dist > 7 ? ` from ${Math.round(e.dist)} metres` : '')}`, { c: sh(e.t), t: 2.3, mid: solo() }); seq = { kind: 'goal', t: 0, e, cut: tape.length, tape: null };
}
let moanT = 2; let fanT = 0; function menuLoop() { seq = { kind: 'menuend', t: 0 }; }
function thread(w, one) { // the obligatory launch thread
  const s = sim.score, best = {}; for (const g of sim.goals) if (!g.own) best[g.by.name] = (best[g.by.name] || 0) + 1; const top = Object.entries(best).sort((a, b) => b[1] - a[1])[0], n = s[0] + s[1], L2 = ['You can’t be out of runway if you ARE the runway.', 'Nobody remembers the lob. They remember the coat.', 'Your keeper is your moat. Dress him well.', 'Hire slow. Rot fast.'];
  const a = w < 0 ? `We just drew ${s[0]}:${s[1]}. Dead even. Still slayed.` : one && w === 1 ? `We lost ${s[0]}:${s[1]}. I died, but in couture.` : `${TEAMS[w].name} just won ${Math.max(...s)}:${Math.min(...s)} in 90 seconds. No funding. No pulse.`;
  return `<ol class="thread"><li>1/ ${a}</li><li>2/ ${top ? `${top[0]} scored ${top[1] > 1 ? top[1] + ' times' : 'once'} and has already updated their bio.` : n ? 'The only goals were own goals. We call that dogfooding.' : 'Zero goals. We’re calling it pre-revenue.'}</li><li>3/ ${say(L2)} Follow for more.</li></ol>`; }
function over() { mode = 'over'; const s = sim.score, w = sim.winner, st = sim.stats, one = set.players === '1'; const T = w < 0 ? 'Dead even' : one ? (w === 0 ? 'You ate!' : 'You got eaten') : `${TEAMS[w].name} win!`, sub = w < 0 ? 'Nobody lost. Nobody lived, either.' : one && w ? 'At least the outfits were alive.' : 'And left no crumbs.';
  const pos = st[0].poss + st[1].poss || 1, bar = (n, a, b) => { const q = a + b ? a / (a + b) : 0.5; return `<span>${a}</span><div><u style="width:${q * 100}%"></u><em>${n}</em></div><span>${b}</span>`; }, P = Math.round(st[0].poss / pos * 100), clock = g => { if (g.golden) return 'extra'; const q = Math.min(90, Math.max(1, Math.round(90 - g.clock))); return `${Math.floor(q / 60)}:${String(q % 60).padStart(2, '0')}`; };
  card(`<h2>${T}</h2><p style="margin:6px 0 0;font-weight:700">${sub}</p><div class="fin"><i style="background:var(--t0);color:#fff">${TEAMS[0].name}</i>${s[0]} : ${s[1]}<i style="background:var(--t1);color:#fff">${TEAMS[1].name}</i></div><ul>${sim.goals.slice(-4).map(g => `<li><i style="background:var(--t${g.t})"></i>${clock(g)} ${g.by.name}${g.own ? ', own goal' : ', ' + HOW[g.style]}</li>`).join('')}</ul>${thread(w, one)}<div class="st">${bar('Shots', st[0].shots, st[1].shots)}${bar('Overheads', st[0].bikes, st[1].bikes)}${bar('Saves', st[0].saves, st[1].saves)}${bar('Ball %', P, 100 - P)}</div><div class="two"><button class="big" id="again">Rematch</button><button class="big" id="home">Menu</button></div>`); $('#again').onclick = begin; $('#home').onclick = () => { S.ui(); menu(); }; $('#hud').hidden = $('#touch').hidden = true; }

// ---------- tape ----------
const KEYS = ['x', 'y', 'z', 'face', 'state', 'st', 'dur', 'vx', 'vz', 'phase', 'side', 'dh', 'dance', 'fall', 'gk', 'bursting', 'charge', 'worry', 'flair'], snap = () => { const b = sim.ball; return { b: { x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz, fire: b.fire, held: b.held }, p: sim.players.map(p => { const o = {}; for (const k of KEYS) o[k] = p[k]; return o; }) }; };

// ---------- step ----------
function advance(real) { // real seconds in, game moves on
  time += real; let dt = real; if (stop > 0) { stop -= real; dt = real * 0.02; } else if (slow.t > 0) { slow.t -= real; dt = real * slow.k; }
  const m = mode === 'match'; let view = null, vdt = dt;
  if (seq?.kind === 'replay') view = replay(real); else {
    if (sim.phase === 'kickoff') { const wait = m ? (firstKick ? 3.3 : 1.15) : 0.4; const s = Math.ceil(wait - 0.5 - sim.pt); if (m && firstKick && sim.pt > 0.35 && sim.pt < 0.6 && !shoutT) { S.horde(5); shout('Rise!', 'It’s fashion week', { small: true, c: '#e4ff3a', t: 2 }); } void s; if (sim.pt > wait) { sim.play(); if (m) { S.whistle(1); shout('Go!', '', { t: 0.6, c: '#ffc91f' }); } firstKick = false; } }
    const inp = m ? [read(0), read(1)] : [null, null]; if (m && sim.phase !== 'play' && sim.phase !== 'restart') inp.fill(emptyInput());
    const n = Math.max(1, Math.ceil(dt / 0.018)); for (let i = 0; i < n; i++) { sim.step(dt / n, inp); for (const q of inp) if (q) { q.pass = q.through = q.lob = q.shootDown = q.shootUp = false; } } if (m) { const d = [sim.charging[0] ? sim.charge[0] : 0, sim.charging[1] ? sim.charge[1] : 0]; for (const p of sim.players) p.charge = sim.activeP(p.team) === p ? d[p.team] : 0; }
    const ev = sim.events.splice(0); for (const e of ev) react(e); if (mode !== 'menu') { tape.push(snap()); tape.at(-1).dt = dt; if (tape.length > 700) tape.splice(0, 200); }
    sequence(real); view = null;
  }
  if (m) flush();
  // clock furniture
  if (m) { const c = Math.ceil(sim.clock); $('#time').textContent = `${Math.floor(c / 60)}:${String(c % 60).padStart(2, '0')}`; const u = sim.golden ? 1 : 1 - sim.clock / sim.length, a = Math.PI * (1 - u); $('#arc').setAttribute('stroke-dasharray', `${u} 1`); $('#sun').setAttribute('cx', 42 + 34 * Math.cos(a)); $('#sun').setAttribute('cy', 30 - 26 * Math.sin(a)); $('#sun').setAttribute('fill', u > 0.83 ? '#cfd8ff' : u > 0.5 ? '#ff9d1f' : '#ffc91f'); $('.clock').classList.toggle('low', c <= 10); if (sim.phase === 'play' && c !== lastSec) { lastSec = c; if (c <= 5 && c > 0) S.tick(true); if (c === 15 && !sim.golden && !lampsOn) { lampsOn = true; S.lamp(); shout('Full moon!', '15 seconds left', { small: true, c: '#ffe08a', t: 1.5 }); snd.music(true, 1); } } }
  if (shoutT > 0 && (shoutT -= real) <= 0) shout(); if (tipT > 0 && (tipT -= real) <= 0) $('#tip').className = ''; if (fanT > 0 && (fanT -= real) <= 0) for (const f of fans) f.rec.state = f.rec.rest;
  if (m && !paused && sim.phase === 'play' && (moanT -= real) < 0) { moanT = 2.5 + Math.random() * 4; S.groan(0.32); }
  // mates calling for it
  if (m && sim.phase === 'play' && !seq && (bubT -= real) < 0) { const o = sim.ball.owner; bubT = 1.6; if (o && sim.human[o.team] && !o.gk) for (const q of sim.team(o.team)) if (q !== o && !q.gk && sim.nearest(q.x, q.z, sim.team(1 - o.team))[1] > 2.6 && sim.laneGap(o.x, o.z, q.x, q.z, o.team) > 1.3) { bubble(q, say(['Shiiip iiit!', 'Braaains!', 'Looop me iiin!', 'Over heeere!']), 1); bubT = 3.2; break; } }
  // sky
  let T = { day: 0, dusk: 1, night: 2 }[set.sky]; if (T == null) { if (mode === 'menu') T = 1.8; else { const u = sim.golden ? 1 : 1 - sim.clock / sim.length; T = u < 0.833 ? 0.85 + u / 0.833 * 0.45 : mix(1.5, 1.95, (u - 0.833) / 0.167); if (mode === 'over') T = 1.95; } } tod += clamp(T - tod, -real * 0.55, real * 0.55); world.set(tod); snd.setDark(world.night); world.update(dt);
  if (world.night > 0 && world.night < 1) world.glow(world.night * (Math.random() < 0.25 ? 0.3 : 1)); 
  draw(view, vdt, real);
}
function sequence(real) {
  if (!seq) return; seq.t += real; const t = seq.t;
  if (seq.kind === 'goal') { if (t > 1.2) camHold = { kind: 'party', p: sim.scorer, t: 9 }; const skip = t > 1.3 && anyHit(); if (t > 4.1 || skip) { const g = seq.e; if (g.style !== 'tap' && !g.own && !skip) { let i = seq.cut, back = 0; while (i > 0 && back < 1.7) back += tape[--i].dt; seq = { kind: 'replay', t: 0, i, end: Math.min(tape.length - 1, seq.cut + 45), e: g, side: Math.sign(g.x), acc: 0 }; $('#rep').hidden = false; shout(); clearFloatSay(); S.whoosh(0.3); } else resume(g.t); } }
  else if (seq.kind === 'end') { camHold = { kind: 'end', t: 9 }; if (t > 3.6) { seq = null; over(); } }
  else if (seq.kind === 'menugoal' && t > 3.4) { const g = sim.goals.at(-1).t; seq = null; if (sim.golden) sim.end(); else { sim.kickoff(1 - g); } }
  else if (seq.kind === 'menuend' && t > 3) { newSim([false, false]); sim.play(); }
}
function clearFloatSay() { for (let i = floats.length - 1; i >= 0; i--) { floats[i].el.remove(); floats.splice(i, 1); } }
function resume(t) { seq = null; $('#rep').hidden = true; camHold = null; shout(); tape = []; flush(); if (sim.golden) sim.end(); else sim.kickoff(1 - t); for (const k of kids) k.j = null; }
function replay(real) { // play the tape back slowly from behind the goal
  const s = seq; s.t += real; s.acc += real * 0.5; while (s.i < s.end && s.acc > tape[s.i].dt) { s.acc -= tape[s.i].dt; s.i++; } if ((s.t > 0.3 && anyHit()) || s.i >= s.end) { resume(s.e.t); return null; } return tape[s.i]; }

// ---------- cameras ----------
const f2 = { x: 0, z: 0 };
function shoot(view, real) {
  const b = view ? view.b : sim.ball, asp = cam.aspect, far = asp < 1.5 ? Math.pow(1.5 / asp, 0.55) : 1; let kP = 4.5, kL = 6, tf = 40, roll = 0;
  if (camHold && (camHold.t -= real) <= 0) camHold = null; const h = camHold;
  if (view) { const s = seq?.side || 1; const lo = seq?.e.style === 'bike'; if (lo) { const q = view.p[seq.e.by.id], mx = (b.x + q.x) / 2, sp = Math.abs(b.x - q.x); tpos.set(mx + 0.8 * s, 1.15, q.z + 5.6 + sp * 0.75); tlook.set(mx + 0.3 * s, 1.35 + Math.max(0, b.y - 2) * 0.25, q.z); tf = 44; } else { tpos.set(s * (L + 6.4), 3.1, 3.6); tlook.set(b.x * 0.75 + s * L * 0.25, 0.9, b.z * 0.8); tf = 44; } if (seq?.t < 0.05) { cpos.copy(tpos); look.copy(tlook); } kP = 3; kL = 9; }
  else if (h?.kind === 'bike') { const p = h.p, d = sim.dir(p.team); tpos.set(p.x - d * 1.7, 0.95, p.z + 5.1); tlook.set(p.x + d * 0.55, 1.45, p.z); tf = 45; kP = 13; kL = 14; roll = -0.06 * d; }
  else if (h?.kind === 'party') { const p = h.p; tpos.set(p.x + 0.9, 1.35, p.z + 5.6); tlook.set(p.x, 1.2, p.z); tf = 42; kP = 3.2; kL = 5; }
  else if (h?.kind === 'end') { const a = time * 0.12; tpos.set(Math.sin(a) * 9, 4.4, 15); tlook.set(0, 3.2, -8); kP = 1.4; kL = 1.6; tf = 46; }
  else if (mode === 'menu') { f2.x += (b.x * 0.35 - f2.x) * real * 0.7; const wide = asp > 1.25; tpos.set(f2.x - (wide ? 4.6 : 0), 3, Math.min(20, 15.6 * far)); tlook.set(f2.x - (wide ? 4.2 : 0) * 1.05, 3.5, -4); tf = 42; kP = 2; kL = 2; }
  else { const hu = sim.human[1] ? null : sim.activeP(0), w = hu ? 0.28 : 0, fx2 = mix(b.x, hu ? hu.x : 0, w) + clamp(b.vx, -9, 9) * 0.16, fz = mix(b.z, hu ? hu.z : 0, w); const lt = sim.lobTo && !b.owner && b.to; const fx3 = lt ? mix(fx2, sim.lobTo.x, 0.6) : fx2; const q = Math.min(1, real * 5); f2.x += (clamp(fx3, -L + 5.5, L - 5.5) - f2.x) * q; f2.z += (fz - f2.z) * q; const sp = hu ? Math.min(1, Math.max(0, Math.abs(hu.x - b.x) - 5) / 12) : 0.2;
    if (set.cam === 'side') { tpos.set(f2.x, 4.3 + sp * 1.6, f2.z * 0.72 + (13.4 + sp * 4) * far); tlook.set(f2.x, 2.3, f2.z * 0.8 - 2.6); } else { tpos.set(f2.x * 0.85, 13.5, f2.z * 0.45 + 19.5 * far); tlook.set(f2.x * 0.92, 0, f2.z * 0.6 - 1.4); tf = 38; } if (sim.phase === 'kickoff' && firstKick) { kP = 1.7; kL = 1.9; } }
  if (tpos.z > 28) { tf *= Math.min(1.35, Math.pow(tpos.z / 28, 0.8)); tpos.z = 28; }
  cpos.lerp(tpos, 1 - Math.exp(-real * kP)); look.lerp(tlook, 1 - Math.exp(-real * kL)); fov += (tf - fov) * (1 - Math.exp(-real * 6)); camRoll += (roll - camRoll) * (1 - Math.exp(-real * 8)); cam.position.copy(cpos); if (shake > 0) { shake = Math.max(0, shake - real * 1.6); if (!calm) { cam.position.x += Math.sin(time * 71) * shake * 0.12; cam.position.y += Math.sin(time * 93) * shake * 0.1; } } cam.lookAt(look); cam.rotateZ(camRoll);
  // nobody gets to stand in front of the money shot
  const star = view ? view.p[seq.e.by.id] : h && h.p ? h.p : null, P = view ? view.p : sim.players; kids.forEach((k, i) => { let hide = false; if (star && P[i] !== star) { const ax = star.x - cam.position.x, az = star.z - cam.position.z, l2 = ax * ax + az * az, u = ((P[i].x - cam.position.x) * ax + (P[i].z - cam.position.z) * az) / l2; hide = u > -0.2 && u < 0.86 && Math.hypot(P[i].x - cam.position.x - ax * u, P[i].z - cam.position.z - az * u) < 0.5 + u * 0.75; } k.root.visible = !hide; }); if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
}
let camRoll = 0;
function draw(view, dt, real) {
  const b = view ? view.b : sim.ball, P = view ? view.p : sim.players, d2 = view ? real * 0.5 : dt; const up = mode === 'match' && firstKick && sim.phase === 'kickoff'; P.forEach((p, i) => { const q = up ? clamp((sim.pt - 0.35 - i * 0.11) / 1.5, 0, 1) : 1, e = 1 - Math.pow(1 - q, 2.2); if (up && q > 0 && q < 0.85 && Math.random() < real * 26) { fx.puff(p.x, 0, p.z, 2, 0.2, 1.7, '#8a7350'); fx.turf(p.x, p.z, 3); } kids[i].update(p, d2, time * (view ? 0.5 : 1), b, e); }); for (const f of fans) f.update(f.rec, real, time, b);
  shoot(view, real); const m = mode === 'match' && !view, live = m && (sim.phase === 'play' || sim.phase === 'restart' || sim.phase === 'kickoff'); const inAir = live && sim.lobTo && !sim.ball.owner && sim.ball.to;
  fx.update(d2, b, cam, { time, land: inAir && sim.phase === 'play' ? sim.lobTo : null, marks: [live && !(firstKick && sim.phase === 'kickoff') && sim.activeP(0).state !== 'bike' ? sim.activeP(0) : null, live && sim.human[1] ? sim.activeP(1) : null] });
  if (live) for (const p of sim.players) if (p.bursting && Math.random() < real * 9) fx.puff(p.x, 0, p.z, 1, 0.16, 0.6);
  cam.updateMatrixWorld(); v3.set(b.x, b.y, b.z).project(cam); fx.overlay(real, (v3.x + 1) / 2 * innerWidth, (1 - v3.y) / 2 * innerHeight);
  for (let i = floats.length - 1; i >= 0; i--) { const f = floats[i]; f.t -= real; if (f.t <= 0 || view) { f.el.remove(); floats.splice(i, 1); } else place(f.el, f.p.x, (f.p.y || 0) + f.dy, f.p.z, f.ox, -34); }
  for (const t of [0, 1]) { const on = live && sim.human[t], p = on && sim.activeP(t), c = on && sim.charging[t]; powerEl[t].hidden = !c; if (c) { powerEl[t].firstChild.style.width = sim.charge[t] * 100 + '%'; place(powerEl[t], p.x, 0, p.z, -48, 22); } const q = on && inAir && sim.ball.to === p && p.state === 'move' && !p.want && Math.abs(L * sim.dir(t) - sim.lobTo.x) < 15; cueEl[t].hidden = !q; if (q) { cueEl[t].textContent = shootName(t); place(cueEl[t], p.x, 2.2, p.z, 26, -40); } }
  if (flash > 0) { flash -= real; $('#view').className = 'impact'; } else if ($('#view').className) $('#view').className = '';
}

// ---------- go ----------
let last = 0, slowF = 0, okF = 0; function frame(t) { requestAnimationFrame(frame); const real = Math.min(0.05, (t - last) / 1000 || 0.016); const raw = t - last; last = t; if (paused) { hits.clear(); ups.clear(); gl.render(scene, cam); return; } advance(real); gl.render(scene, cam);
  if (raw > 23 && raw < 200) { slowF++; okF = 0; } else if (++okF > 90) slowF = 0; if (slowF > 45 && pr > 0.7) { slowF = 0; pr = Math.max(0.7, pr * 0.8); gl.setPixelRatio(pr); size(); if (pr < 1 && world.sun.shadow.mapSize.x > 1024) { world.sun.shadow.mapSize.set(1024, 1024); world.sun.shadow.map?.dispose(); world.sun.shadow.map = null; } } }
menu(); $('#load').classList.add('off'); setTimeout(() => $('#load').remove(), 700);
window.__game = { get sim() { return sim; }, get mode() { return mode; }, get seq() { return seq; }, advance, render: () => gl.render(scene, cam), begin, menu, set, world, cam, held, hits, ups, info: gl.info, react, scene, kids, get look() { return look; }, cpos, setHold: h => { camHold = h; }, pause };
if (!window.__TEST) requestAnimationFrame(frame);
