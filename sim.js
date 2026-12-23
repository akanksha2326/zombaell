// The match itself: ball, players, keepers, AI. No graphics in here, so it can run headless.
// Pitch: x is goal to goal, z is touchline to touchline (camera sits at +z), y is up.
// Team 0 attacks +x, team 1 attacks -x.

export const L = 21, W = 12.5, GW = 2.7, GH = 2.25, ND = 1.5, R = 0.19, G = 14;

export const KIDS = [ // quirks: slider, early (celebrates before it's in), hog (won't pass), worry, wrong (dives the wrong way)
  [ { name: 'Indie Hacker', role: 'gk' }, { name: '10x Engineer', role: 'def', quirk: 'slider' }, { name: 'The Founder', role: 'up' }, { name: 'Growth Guy', role: 'dn', quirk: 'early' } ],
  [ { name: 'Crypto Bro', role: 'gk', quirk: 'wrong' }, { name: 'AI Doomer', role: 'def', quirk: 'worry' }, { name: 'The VC', role: 'up', quirk: 'hog' }, { name: 'Thread Guy', role: 'dn' } ],
];

export const LEVELS = {
  easy:   { speed: 0.86, think: 0.5,  err: 1.6, tackle: 0.8, gkReact: 0.30, gkSpeed: 4.8, bike: 0.4, shootR: 10 },
  medium: { speed: 0.96, think: 0.32, err: 1.1, tackle: 1.5, gkReact: 0.21, gkSpeed: 5.8, bike: 0.7, shootR: 12 },
  hard:   { speed: 1.04, think: 0.2,  err: 0.7, tackle: 2.4, gkReact: 0.14, gkSpeed: 6.8, bike: 0.9,  shootR: 13.5 },
};
// How the human's own team-mates and keeper behave, whatever the opponent's level.
const MATES = { speed: 1, think: 0.3, err: 1, tackle: 1.4, gkReact: 0.19, gkSpeed: 6, bike: 0.5, shootR: 12 };

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const hyp = Math.hypot;
const rnd = (a, b) => a + Math.random() * (b - a);
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 0.75;
const angDiff = (a, b) => { let d = (a - b) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return d; };

export const emptyInput = () => ({ mx: 0, mz: 0, burst: false, pass: false, through: false, lob: false, shootDown: false, shootUp: false });

export class Sim {
  constructor(opts = {}) {
    this.human = opts.human || [true, false];
    this.level = opts.level || 'medium';
    this.length = opts.length || 90;
    this.players = [];
    for (let t = 0; t < 2; t++) KIDS[t].forEach((k, i) => this.players.push({
      id: t * 4 + i, team: t, i, name: k.name, role: k.role, quirk: k.quirk || '', worry: k.quirk === 'worry', flair: 0, gk: k.role === 'gk',
      x: 0, y: 0, z: 0, vx: 0, vz: 0, face: t ? Math.PI : 0, state: 'move', st: 0, dur: 0,
      stam: 1, cd: 0, immune: 0, phase: Math.random() * 6, tx: 0, tz: 0, think: Math.random() * 0.3,
      want: null, side: 1, burst: false, wx: 0, wz: 0, dance: 0, pace: 1 + (i % 3 - 1) * 0.02,
    }));
    this.ball = { x: 0, y: R, z: 0, vx: 0, vy: 0, vz: 0, owner: null, last: null, lastTeam: 0, to: null, fire: 0, shot: null, spin: 0, held: false };
    this.score = [0, 0];
    this.stats = [0, 1].map(() => ({ shots: 0, saves: 0, passes: 0, bikes: 0, tackles: 0, poss: 0 }));
    this.goals = [];
    this.active = [2, 2];
    this.charge = [0, 0]; this.charging = [false, false];
    this.events = [];
    this.clock = this.length; this.golden = false;
    this.phase = 'kickoff'; this.pt = 0; this.restart = null; this.t = 0;
    this.kickoff(0);
  }
  cfg(t) { return this.human[t] ? MATES : LEVELS[this.level]; }
  dir(t) { return t ? -1 : 1; }
  emit(type, d = {}) { this.events.push({ type, ...d }); }
  team(t) { return this.players.slice(t * 4, t * 4 + 4); }
  activeP(t) { return this.players[t * 4 + this.active[t]]; }
  set(p, s, dur = 0) { if (s === 'down') p.fall = p.state; p.state = s; p.st = 0; p.dur = dur; }

  kickoff(t) {
    const home = { gk: [-L + 1.2, 0], def: [-8, 0], up: [-4.5, -5], dn: [-4.5, 5] };
    for (const p of this.players) {
      const d = this.dir(p.team), h = home[p.role];
      p.x = h[0] * d; p.z = h[1]; p.y = 0; p.vx = p.vz = 0; p.face = d > 0 ? 0 : Math.PI;
      p.want = null; p.cd = 0; p.stam = 1; this.set(p, 'move');
    }
    const taker = this.players[t * 4 + 2];
    taker.x = -0.75 * this.dir(t); taker.z = 0;
    const b = this.ball;
    Object.assign(b, { x: 0, y: R, z: 0, vx: 0, vy: 0, vz: 0, owner: taker, last: taker, lastTeam: t, to: null, fire: 0, shot: null, held: false });
    this.active[t] = 2; this.active[1 - t] = 1;
    this.charge = [0, 0]; this.charging = [false, false];
    this.phase = 'kickoff'; this.pt = 0; this.koTeam = t;
  }

  // ---------- helpers ----------
  nearest(x, z, list) { let b = null, bd = 1e9; for (const p of list) { const d = hyp(p.x - x, p.z - z); if (d < bd) { bd = d; b = p; } } return [b, bd]; }
  laneGap(ax, az, bx, bz, team) { // how close the nearest opponent is to the line a-b
    let m = 9; const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
    for (const p of this.players) if (p.team !== team) {
      const u = clamp(((p.x - ax) * dx + (p.z - az) * dz) / l2, 0.08, 1);
      m = Math.min(m, hyp(p.x - ax - dx * u, p.z - az - dz * u));
    }
    return m;
  }
  predict(t) { // where the ball will be in t seconds
    const b = this.ball; let y = b.y + b.vy * t - G * t * t / 2, x = b.x + b.vx * t, z = b.z + b.vz * t;
    if (b.y <= R + 0.05 && Math.abs(b.vy) < 1) { const s = hyp(b.vx, b.vz) || 1e-6, k = Math.max(0, 1 - 3.4 * t / (2 * s)); const tt = Math.min(t, s / 3.4); x = b.x + b.vx * tt * k; z = b.z + b.vz * tt * k; y = R; }
    return { x, y: Math.max(R, y), z };
  }
  intercept(p, sp) { // earliest point on the ball's path this player can reach
    for (let t = 0; t < 2.4; t += 0.08) {
      const q = this.predict(t);
      if (q.y < 1.7 && hyp(q.x - p.x, q.z - p.z) < sp * t + 0.55) return { ...q, t };
    }
    const q = this.predict(2.4); return { ...q, t: 2.4 + hyp(q.x - p.x, q.z - p.z) / sp };
  }

  // ---------- kicks ----------
  release(p, vx, vy, vz, y = null) {
    const b = this.ball; b.owner = null; b.held = false; b.last = p; b.lastTeam = p.team; b.shot = null; b.fire = 0; b.to = null;
    b.vx = vx; b.vy = vy; b.vz = vz; if (y != null) b.y = y; b.spin = 0; p.cd = 0.32;
  }
  pickMate(p, ax, az, kind) {
    let best = null, bs = -1e9; const d = this.dir(p.team), aim = hyp(ax, az) > 0.3;
    for (const m of this.team(p.team)) {
      if (m === p || (m.gk && !(aim && ax * d < -0.6))) continue;
      const dx = m.x - p.x, dz = m.z - p.z, ds = hyp(dx, dz) || 1;
      if (ds < 1.6) continue;
      let s = aim ? ((dx * ax + dz * az) / ds) * 7 : dx * d * 0.12;
      s -= Math.abs(ds - 9) * 0.12; s += Math.min(this.laneGap(p.x, p.z, m.x, m.z, p.team), 2.5) * (kind === 'lob' ? 0.2 : 0.9);
      if (kind === 'lob') s -= hyp(L * d - m.x, m.z) * 0.1;
      if (s > bs) { bs = s; best = m; }
    }
    return best;
  }
  doPass(p, ax, az, kind) {
    const m = this.pickMate(p, ax, az, kind), d = this.dir(p.team), b = this.ball;
    let tx, tz;
    if (m) {
      const ds = hyp(m.x - p.x, m.z - p.z), tt = kind === 'lob' ? 0.8 : ds / 13;
      const lead = kind === 'through' ? 4.5 : 0;
      tx = m.x + m.vx * tt * 0.8 + d * lead; tz = m.z + m.vz * tt * 0.8;
    } else { const l = hyp(ax, az) || 1; tx = p.x + (hyp(ax, az) > 0.3 ? ax / l : d) * 9; tz = p.z + az / l * 9; }
    if (kind === 'lob' && m) { // lobs near goal hang in front of it, set up for an overhead kick
      const gx = L * d; if (Math.abs(gx - tx) < 11) { tx = clamp(tx, -L + 5, L - 5); tz = clamp(tz, -5.5, 5.5); }
    }
    tx = clamp(tx, -L + 1, L - 1); tz = clamp(tz, -W + 0.8, W - 0.8);
    const dx = tx - b.x, dz = tz - b.z, ds = hyp(dx, dz) || 1, er = this.human[p.team] ? 0.012 : 0.02 * this.cfg(p.team).err;
    const an = Math.atan2(dz, dx) + gauss() * er;
    if (kind === 'lob') {
      const T = 0.82 + ds * 0.03, h = 1.75, v = ds / T;
      this.release(p, Math.cos(an) * v, (h - b.y + G * T * T / 2) / T, Math.sin(an) * v);
    } else {
      const v = clamp(Math.sqrt(2 * 3.4 * ds + 49), 9, 18.5);
      this.release(p, Math.cos(an) * v, 0.6, Math.sin(an) * v);
    }
    b.to = m; this.lobTo = kind === 'lob' ? { x: tx, z: tz } : null;
    if (p.state !== 'hold') this.set(p, 'kick', 0.3); else this.set(p, 'throw', 0.4);
    p.face = an;
    if (m) { this.active[p.team] = m.i; m.want = null; }
    this.stats[p.team].passes++;
    this.emit('pass', { p, m, kind, x: b.x, z: b.z });
  }
  doShot(p, power, az, style = 'shot') {
    const d = this.dir(p.team), b = this.ball, gx = L * d, hum = this.human[p.team] && this.activeP(p.team) === p;
    const dist = Math.max(1, hyp(gx - b.x, b.z)), gk = this.players[(1 - p.team) * 4];
    const perfect = hum && style === 'shot' && power > 0.7 && power < 0.9;
    const fire = style === 'bike' || perfect || (!hum && Math.random() < 0.12);
    let tz = Math.abs(az) > 0.3 ? Math.sign(az) * (GW - 0.55) : (gk.z > 0 ? -1 : 1) * (GW - rnd(0.5, 1.2));
    let h = style === 'bike' ? rnd(0.4, 1.5) : 0.3 + power * 1.35, v = 15.5 + power * 9 + (fire ? 3.5 : 0) + (style === 'bike' ? 2 : 0);
    const er = (perfect ? 0.15 : style === 'bike' ? 0.85 : 0.5) * (hum ? 0.85 : this.cfg(p.team).err) * (0.4 + dist / 14);
    tz += gauss() * er; h += gauss() * er * 0.5;
    if (power > 0.95 && style === 'shot') h += rnd(0.6, 2.2);
    h = Math.max(0.2, h);
    const dx = gx - b.x, dz = tz - b.z, ds = hyp(dx, dz), T = ds / v;
    this.release(p, dx / T, (h - b.y + G * T * T / 2) / T, dz / T);
    b.shot = { by: p, t: 0, fire, style, dist, react: false }; b.fire = fire ? 1 : 0;
    p.face = Math.atan2(dz, dx);
    if (style === 'shot') this.set(p, 'kick', 0.42);
    this.stats[p.team].shots++; if (p.quirk === 'early') p.flair = 1.1;
    this.emit('shot', { p, power, fire, style, dist, perfect });
  }

  // ---------- main step ----------
  step(dt, inputs) {
    this.t += dt; this.pt += dt;
    const b = this.ball;
    if (this.phase === 'kickoff') { this.common(dt); this.attach(dt); return; }
    if (this.phase === 'play') {
      this.clock -= dt;
      if (b.owner || b.lastTeam != null) this.stats[b.owner ? b.owner.team : b.lastTeam].poss += dt;
      if (this.clock <= 0) {
        this.clock = 0;
        const live = b.shot && !b.owner && b.shot.t < 1.2; // never blow up while a shot is in the air
        if (!live) {
          if (this.score[0] === this.score[1] && !this.golden) { this.golden = true; this.clock = 60; this.emit('golden'); }
          else { this.end(); return; }
        }
      }
      if (this.golden && this.score[0] !== this.score[1]) { this.end(); return; }
    }
    if (this.phase === 'play' || this.phase === 'restart') {
      for (let t = 0; t < 2; t++) if (this.human[t]) this.humanTeam(t, dt, inputs[t] || emptyInput());
      for (const p of this.players) this.brain(p, dt);
      if (this.phase === 'restart') this.stepRestart(dt);
    } else if (this.phase === 'goal' || this.phase === 'end') this.party(dt);
    this.common(dt);
    if (this.phase === 'play') { this.contacts(dt); }
    const sub = Math.max(1, Math.ceil(hyp(b.vx, b.vy, b.vz) * dt / 0.12));
    for (let i = 0; i < sub; i++) this.stepBall(dt / sub);
  }
  end() {
    this.phase = 'end'; this.pt = 0; this.ball.owner = null; this.ball.held = false;
    const s = this.score, win = s[0] > s[1] ? 0 : s[1] > s[0] ? 1 : -1; this.winner = win;
    for (const p of this.players) { p.want = null; p.y = 0; this.set(p, win < 0 ? 'move' : p.team === win ? 'cheer' : 'sad'); p.dance = p.id % 4; }
    this.emit('end', { win });
  }

  humanTeam(t, dt, inp) {
    const b = this.ball, me0 = this.activeP(t), ours = b.owner && b.owner.team === t;
    if (ours) this.active[t] = b.owner.i;
    else if (inp.pass && this.phase === 'play' && !(b.to && b.to.team === t)) { // switch player
      const list = this.team(t).filter(p => !p.gk && p !== me0).sort((a, c) => hyp(a.x - b.x, a.z - b.z) - hyp(c.x - b.x, c.z - b.z));
      if (list[0]) { this.active[t] = list[0].i; this.emit('switch', { t }); }
    } else if (!(b.to && b.to.team === t)) { // slide control to whoever is clearly closer
      this.swT = (this.swT || 0) - dt;
      const q = this.predict(0.35), [n, nd] = this.nearest(q.x, q.z, this.team(t).filter(p => !p.gk));
      if (n && n !== me0 && this.swT <= 0 && me0.state !== 'slide' && (me0.gk || nd + 2.6 < hyp(me0.x - q.x, me0.z - q.z))) { this.active[t] = n.i; this.swT = 0.6; }
    }
    const p = this.activeP(t), ml = hyp(inp.mx, inp.mz);
    p.burst = inp.burst && ml > 0.2;
    p.wx = inp.mx; p.wz = inp.mz;
    const sh = this.phase === 'restart' ? null : inp;
    // charge
    if (sh && inp.shootDown && !this.charging[t]) {
      if (b.owner === p) { this.charging[t] = true; this.charge[t] = 0; }
      else if (!b.owner && (b.y > 0.7 || b.vy > 2 || (b.to === p))) { p.want = { t: 1.1, az: inp.mz }; }
      else if (b.owner && b.owner.team !== t && p.state === 'move' && p.cd <= 0) this.slide(p, inp);
    }
    if (p.want && ml > 0.3) p.want.az = inp.mz;
    if (this.charging[t]) {
      if (b.owner !== p) { this.charging[t] = false; this.charge[t] = 0; }
      else {
        this.charge[t] = Math.min(1, this.charge[t] + dt / 0.85);
        if (inp.shootUp) { const pw = Math.max(0.12, this.charge[t]); this.charging[t] = false; this.charge[t] = 0; if (p.state === 'hold') this.doPass(p, inp.mx, inp.mz, 'lob'); else this.doShot(p, pw, inp.mz); }
      }
    }
    if (b.owner === p && p.state !== 'kick') {
      const k = inp.pass ? 'pass' : inp.through ? 'through' : inp.lob ? 'lob' : null;
      if (k && this.phase === 'play') this.doPass(p, inp.mx, inp.mz, k);
    }
    // a pass in the air towards us: help the runner meet it
    if (b.to === p && !b.owner) {
      const c = this.lobTo && b.y > 0.5 ? { ...this.lobTo } : this.intercept(p, 6.5);
      const dx = c.x - p.x, dz = c.z - p.z, d = hyp(dx, dz) || 1, k = Math.min(1, d / 0.7);
      const f = p.want ? 0.1 : 0.35;
      p.wx = dx / d * k * (1 - f) + inp.mx * f; p.wz = dz / d * k * (1 - f) + inp.mz * f;
      if (p.want) { p.wx = dx / d * k; p.wz = dz / d * k; }
      if (ml < 0.2) { p.wx = dx / d * k; p.wz = dz / d * k; }
    }
  }
  slide(p, inp) {
    const b = this.ball, dx = b.x + b.vx * 0.2 - p.x, dz = b.z + b.vz * 0.2 - p.z;
    const near = hyp(dx, dz) < 4;
    p.face = near ? Math.atan2(dz, dx) : hyp(inp.mx, inp.mz) > 0.3 ? Math.atan2(inp.mz, inp.mx) : p.face;
    this.set(p, 'slide', 0.62); p.vx = Math.cos(p.face) * 9.2; p.vz = Math.sin(p.face) * 9.2; p.hit = false;
    this.emit('slide', { p });
  }

  // ---------- AI ----------
  brain(p, dt) {
    const t = p.team, b = this.ball, c = this.cfg(t), d = this.dir(t);
    const mine = this.human[t] && this.activeP(t) === p;
    if (p.gk) { if (!(mine && b.owner === p)) this.keeper(p, dt, c); else if (p.state === 'hold' && p.st > 5) this.doPass(p, 0, 0, 'pass'); return; }
    if (mine) return;
    p.burst = false;
    p.think -= dt;
    if (b.owner === p) { this.carrier(p, dt, c); return; }
    if (this.phase === 'restart' && this.restart && this.restart.p === p) return;
    const go = (x, z, slack = 0.4) => { const dx = x - p.x, dz = z - p.z, l = hyp(dx, dz); const k = l < slack ? 0 : Math.min(1, l / 1.6); p.wx = dx / (l || 1) * k; p.wz = dz / (l || 1) * k; return l; };
    // someone has asked me to meet this ball
    if (b.to === p && !b.owner) {
      const q = this.lobTo && b.y > 0.5 ? this.lobTo : this.intercept(p, 6.2 * c.speed); go(q.x, q.z, 0.15);
      if (this.lobTo && !p.want && b.vy < 3 && Math.abs(L * d - p.x) < 11.5) { p.want = Math.random() < c.bike ? { t: 1, az: 0 } : { t: 0, az: 0, no: 1 }; }
      return;
    }
    const outs = this.team(t).filter(q => !q.gk);
    if (!b.owner) {
      const helper = b.to && b.to.team === t;
      let best = null, bt = 1e9;
      for (const q of outs) { const i = this.intercept(q, 6 * c.speed); if (i.t < bt) { bt = i.t; best = q; } }
      const lead = this.human[t] ? (this.activeP(t).gk ? null : this.activeP(t)) : null;
      if (best === p && !helper && !(lead && hyp(lead.x - b.x, lead.z - b.z) < 3)) { const i = this.intercept(p, 6 * c.speed); go(i.x, i.z, 0); p.burst = i.t > 0.5 && p.stam > 0.4; return; }
    }
    const attack = b.owner ? b.owner.team === t : b.to ? b.to.team === t : b.lastTeam === t;
    if (attack) {
      if (p.think <= 0) { p.think = rnd(0.35, 0.6); this.findSpace(p, d); }
      go(p.tx, p.tz, 0.5); p.burst = p.stam > 0.55 && (p.tx - p.x) * d > 3;
    } else {
      const foe = b.owner, own = -L * d;
      if (foe && foe.gk) { go(clamp(foe.x + d * -9, -14, 14), p.role === 'def' ? 0 : p.role === 'up' ? -5 : 5); return; }
      const rank = outs.slice().sort((a, q) => (hyp(a.x - b.x, a.z - b.z) + ((a.x - b.x) * d > 0 ? 1.8 : 0)) - (hyp(q.x - b.x, q.z - b.z) + ((q.x - b.x) * d > 0 ? 1.8 : 0)));
      let r = rank.indexOf(p); const hp = this.human[t] ? rank.indexOf(this.activeP(t)) : -1;
      if (hp === 0 && r > 0) r = Math.max(1, r); else if (hp > 0 && r === 0) r = hyp(this.activeP(t).x - b.x, this.activeP(t).z - b.z) < 6 ? 1 : 0;
      if (r === 0) { // press
        const gx = own - b.x, gz = -b.z, gl = hyp(gx, gz) || 1, off = hyp(p.x - b.x, p.z - b.z) > 2.2 ? 0.9 : 0;
        go(b.x + b.vx * 0.15 + gx / gl * off, b.z + b.vz * 0.15 + gz / gl * off, 0); p.burst = p.stam > 0.35 && hyp(p.x - b.x, p.z - b.z) > 2.5;
        if (foe && (!this.human[t] || p.quirk === 'slider') && p.state === 'move' && p.cd <= 0 && hyp(p.x - b.x, p.z - b.z) < 2.1 && Math.random() < dt * 0.35 * c.tackle * (p.quirk === 'slider' ? 2.5 : 1)) this.slide(p, emptyInput());
      } else if (r === 1) { // cover the middle
        go(b.x + (own - b.x) * 0.42, b.z * 0.5, 0.4); p.burst = p.stam > 0.5 && (b.x - p.x) * d < -1;
      } else { // mark the most dangerous free attacker
        let m = null, ms = -1e9;
        for (const q of this.team(1 - t)) if (!q.gk && q !== foe) { const s = -hyp(own - q.x, q.z) - (this.nearest(q.x, q.z, outs.filter(o => o !== p))[1] < 2 ? 6 : 0); if (s > ms) { ms = s; m = q; } }
        if (m) { const gx = own - m.x, gz = -m.z, gl = hyp(gx, gz) || 1; go(m.x + gx / gl * 1.5, m.z + gz / gl * 1.5, 0.3); }
      }
    }
  }
  findSpace(p, d) {
    const b = this.ball, lane = p.role === 'up' ? -1 : p.role === 'dn' ? 1 : 0; let bs = -1e9;
    for (let i = 0; i < 12; i++) {
      const back = p.role === 'def';
      const x = clamp(b.x + d * (back ? rnd(-8, 2) : rnd(0, 11)), -L + 3, L - 3), z = clamp(lane * rnd(2, 9) + (lane ? 0 : rnd(-5, 5)), -W + 1.5, W - 1.5);
      const free = Math.min(5, this.nearest(x, z, this.team(1 - p.team))[1]), mate = Math.min(5, this.nearest(x, z, this.team(p.team).filter(q => q !== p))[1]);
      const s = free * 1.1 + mate * 0.7 + Math.min(2.5, this.laneGap(b.x, b.z, x, z, p.team)) * 1.6 + x * d * (back ? 0.05 : 0.22) - Math.abs(z) * 0.08 - hyp(x - p.x, z - p.z) * 0.22 - Math.max(0, hyp(x - b.x, z - b.z) - 11) * 0.5;
      if (s > bs) { bs = s; p.tx = x; p.tz = z; }
    }
  }
  carrier(p, dt, c) {
    const d = this.dir(p.team), b = this.ball, gx = L * d, dist = hyp(gx - p.x, p.z);
    if (this.phase === 'restart') { p.wx = p.wz = 0; return; }
    if (p.state !== 'move') return;
    const foes = this.team(1 - p.team), [nf, nd] = this.nearest(p.x + d * 0.8, p.z, foes.filter(f => !f.gk));
    if (p.think <= 0) {
      p.think = c.think * rnd(0.7, 1.4);
      const ang = Math.abs(Math.atan2(GW - p.z, Math.abs(gx - p.x)) - Math.atan2(-GW - p.z, Math.abs(gx - p.x)));
      const clear = this.laneGap(b.x, b.z, gx - d * 2.5, p.z * 0.3, p.team);
      let shoot = dist < c.shootR && ang > 0.24 ? (c.shootR - dist) * 0.12 + ang * 1.3 + Math.min(clear, 1.5) * 0.5 - 0.35 : 0;
      if (dist < 6.5) shoot += 0.8;
      if (Math.random() < shoot * 0.7) { this.doShot(p, clamp(0.35 + dist * 0.03 + gauss() * 0.15, 0.2, 0.92), 0); return; }
      // look for a pass
      let bp = null, bs = 0.2;
      for (const m of this.team(p.team)) if (m !== p && !m.gk) {
        const ds = hyp(m.x - p.x, m.z - p.z); if (ds < 3 || ds > 17) continue;
        const gap = this.laneGap(b.x, b.z, m.x, m.z, p.team), fr = Math.min(4, this.nearest(m.x, m.z, foes)[1]);
        const adv = (m.x - p.x) * d, mg = hyp(gx - m.x, m.z);
        let s = adv * 0.09 + fr * 0.22 + (gap - 1.2) * 0.4 + (nd < 1.8 ? 0.6 : -0.95), k = adv > 3 && gap > 1.6 && Math.random() < 0.35 ? 'through' : 'pass';
        if (gap < 1.1) { s = adv * 0.07 + fr * 0.25 - 0.5 + (nd < 1.8 ? 0.4 : 0); k = 'lob'; }
        if (mg < 9.5 && Math.abs(p.z) > 4 && adv > -2) { s += 0.6; k = Math.random() < 0.65 ? 'lob' : k; }
        s += gauss() * 0.3 - (p.quirk === 'hog' ? 0.75 : 0); if (s > bs) { bs = s; bp = [m, k]; }
      }
      if (bp) { const m = bp[0], l = hyp(m.x - p.x, m.z - p.z); this.doPass(p, (m.x - p.x) / l, (m.z - p.z) / l, bp[1]); return; }
      // else dribble: head for goal but bend round the nearest kid
      let best = -1e9; const base = Math.atan2(p.z * -0.6, (gx - p.x));
      for (let i = -4; i <= 4; i++) {
        const a = base + i * 0.36, x = p.x + Math.cos(a) * 2.6, z = p.z + Math.sin(a) * 2.6;
        let s = Math.cos(i * 0.36) * 1.6 + Math.min(3, this.nearest(x, z, foes)[1]) * 0.9 + rnd(0, 0.25);
        if (Math.abs(z) > W - 1 || Math.abs(x) > L - 0.6) s -= 4;
        if (s > best) { best = s; p.da = a; }
      }
    }
    const a = p.da ?? (d > 0 ? 0 : Math.PI);
    p.wx = Math.cos(a); p.wz = Math.sin(a); p.burst = p.stam > 0.3 && (nd < 3 || nd > 5);
  }
  keeper(p, dt, c) {
    const b = this.ball, d = this.dir(p.team), gx = -L * d;
    if (p.state === 'dive' || p.state === 'down') { p.wx = p.wz = 0; return; }
    if (b.owner === p) {
      p.wx = p.wz = 0;
      if (this.phase === 'play' && p.st > (this.human[p.team] ? 99 : rnd(0.9, 1.6))) {
        const outs = this.team(p.team).filter(m => !m.gk).sort((a, q) => this.nearest(q.x, q.z, this.team(1 - p.team))[1] - this.nearest(a.x, a.z, this.team(1 - p.team))[1]);
        const m = outs[0], l = hyp(m.x - p.x, m.z - p.z) || 1; this.doPass(p, (m.x - p.x) / l, (m.z - p.z) / l, this.laneGap(p.x, p.z, m.x, m.z, p.team) > 1.8 ? 'pass' : 'lob');
      }
      return;
    }
    const s = b.shot;
    if (s && !b.owner && s.by.team !== p.team && b.vx * -d > 3) {
      s.react = s.react || c.gkReact * (s.style === 'bike' ? 1.5 : 1) * (s.fire ? 1.15 : 1) * rnd(0.8, 1.25);
      const T = Math.max(0, (p.x - b.x) / b.vx);
      if (s.t > s.react && T < 0.75) {
        const zz = b.z + b.vz * T, yy = Math.max(0.2, b.y + b.vy * T - G * T * T / 2), nz = zz - p.z;
        if (Math.abs(zz) < GW + 0.9 && yy < GH + 0.7) {
          if (Math.abs(nz) > 0.62 && p.state === 'move') {
            const wrong = p.quirk === 'wrong' && Math.random() < 0.14 ? -1 : 1; p.side = Math.sign(nz) * wrong; p.dh = clamp(yy, 0.2, 1.9); this.set(p, 'dive', 0.95);
            p.vz = clamp(nz / Math.max(0.12, T), -c.gkSpeed, c.gkSpeed) * wrong; p.vx = 0; this.emit('dive', { p, wrong: wrong < 0 });
          } else if (p.state === 'move') { p.wz = clamp(nz * 6, -1, 1); p.wx = 0; p.reach = yy; }
        }
        return;
      }
    }
    // stand on the line between ball and goal, come out for loose balls nearby
    const db = hyp(b.x - gx, b.z);
    let tx, tz;
    if (!b.owner && !b.shot && db < 6.5 && b.y < 1.6 && Math.abs(b.x - gx) < 6 && this.nearest(b.x, b.z, this.players.filter(q => !q.gk))[1] > hyp(p.x - b.x, p.z - b.z) - 0.6) { const i = this.intercept(p, 5.5); tx = i.x; tz = i.z; }
    else if (b.owner && b.owner.team !== p.team && db < 4.5) { tx = b.x; tz = b.z; } // smother
    else { const o = clamp(db * 0.13, 0.7, 2.6), l = db || 1; tx = gx + (b.x - gx) / l * o; tz = clamp(b.z / l * o * 1.5, -GW + 0.5, GW - 0.5); }
    const dx = tx - p.x, dz = tz - p.z, l = hyp(dx, dz), k = Math.min(1, l / 0.7) * 0.85;
    p.wx = dx / (l || 1) * k; p.wz = dz / (l || 1) * k; p.watch = true;
  }

  // ---------- restarts ----------
  out(kind, t, x, z) {
    const b = this.ball;
    Object.assign(b, { x, z, y: R, vx: 0, vy: 0, vz: 0, owner: null, to: null, shot: null, fire: 0, held: false });
    let p;
    if (kind === 'keeper') { p = this.players[t * 4]; b.x = (-L + 2.2) * this.dir(t); b.z = 0; }
    else p = this.nearest(x, z, this.team(t).filter(q => !q.gk))[0];
    this.restart = { kind, t, p, x: b.x, z: b.z }; this.phase = 'restart'; this.pt = 0;
    for (const q of this.players) { q.want = null; if (q.state !== 'move') { q.y = 0; this.set(q, 'move'); } }
    this.charging = [false, false]; this.charge = [0, 0];
    this.emit('out', { kind, t });
  }
  stepRestart(dt) {
    const r = this.restart, p = r.p, d = this.dir(r.t), b = this.ball;
    const inx = r.kind === 'keeper' ? r.x - d * 0.5 : r.x + Math.sign(r.x) * (r.kind === 'corner' ? 0.5 : 0), inz = r.kind === 'keeper' ? 0 : r.z + Math.sign(r.z) * 0.5;
    const dx = inx - p.x, dz = inz - p.z, l = hyp(dx, dz);
    if (this.human[r.t]) this.active[r.t] = p.i;
    p.wx = p.wz = 0; p.burst = false;
    p.vx = dx / (l || 1) * Math.min(9, l * 7); p.vz = dz / (l || 1) * Math.min(9, l * 7); p.auto = true;
    for (const q of this.players) if (q.team !== r.t && !q.gk) { const ex = q.x - b.x, ez = q.z - b.z, e = hyp(ex, ez) || 1; if (e < 4) { q.x += ex / e * dt * 5; q.z += ez / e * dt * 5; } }
    if ((l < 0.25 && this.pt > 0.7) || this.pt > 2.2) {
      p.x = inx; p.z = inz; p.vx = p.vz = 0; p.auto = false;
      p.face = r.kind === 'keeper' ? (d > 0 ? 0 : Math.PI) : Math.atan2(-Math.sign(r.z), r.kind === 'corner' ? -Math.sign(r.x) * 0.5 : d * 0.4);
      b.owner = p; b.last = p; b.lastTeam = p.team; p.immune = 1.2; p.think = 0.35;
      if (r.kind === 'keeper') { this.set(p, 'hold'); b.held = true; }
      this.phase = 'play'; this.restart = null; this.emit('restart', { t: r.t });
      if (!this.human[r.t] && r.kind === 'corner') this.cornerLob = p;
    }
  }

  // ---------- movement & contact ----------
  common(dt) {
    const b = this.ball;
    for (const p of this.players) {
      p.st += dt; p.cd = Math.max(0, p.cd - dt); p.immune = Math.max(0, p.immune - dt); p.flair = this.ball.owner && this.ball.owner !== p ? 0 : Math.max(0, p.flair - dt);
      if (p.want) { p.want.t -= dt; if (p.want.t < -0.4) p.want = null; }
      if (p.dur && p.st >= p.dur) this.finish(p);
      const c = this.cfg(p.team), have = b.owner === p;
      let sp = 5.7 * p.pace * c.speed;
      if (p.gk) sp = 5.2;
      if (p.burst && p.stam > 0.02 && p.state === 'move') { sp *= 1.36; p.stam = Math.max(0, p.stam - dt * 0.42); p.bursting = true; } else { p.bursting = false; p.stam = Math.min(1, p.stam + dt * 0.24); }
      if (have) sp *= 0.93;
      if (this.charging[p.team] && this.activeP(p.team) === p) sp *= 0.72;
      let wx = p.wx, wz = p.wz, wl = hyp(wx, wz); if (wl > 1) { wx /= wl; wz /= wl; wl = 1; }
      let acc = 11;
      if (this.phase === 'kickoff') { wx = wz = wl = 0; }
      if (p.state === 'slide') { wx = wz = wl = 0; acc = p.st < 0.3 ? 0.6 : 5; }
      else if (p.state === 'dive') { wx = wz = wl = 0; acc = p.st < 0.42 ? 0 : 7; }
      else if (p.state === 'down' || p.state === 'sad' || p.state === 'hold' || p.state === 'throw' || p.state === 'bike') { wx = wz = wl = 0; acc = 7; }
      else if (p.state === 'kick' || p.state === 'volley') { acc = 5; sp *= 0.5; }
      if (!p.auto) { p.vx += (wx * sp - p.vx) * Math.min(1, acc * dt); p.vz += (wz * sp - p.vz) * Math.min(1, acc * dt); }
      if (p.state !== 'bike') { p.x += p.vx * dt; p.z += p.vz * dt; }
      const v = hyp(p.vx, p.vz); p.phase += v * dt * 2.35;
      if (p.state === 'move' && this.phase !== 'kickoff') {
        let f = null;
        if (p.gk || (v < 0.6 && !have)) f = Math.atan2(b.z - p.z, b.x - p.x);
        else if (v > 0.5) f = Math.atan2(p.vz, p.vx);
        if (f != null) p.face += angDiff(f, p.face) * Math.min(1, (have ? 11 : 13) * dt);
      }
      p.x = clamp(p.x, -L - 1.2, L + 1.2); p.z = clamp(p.z, -W - 1, W + 1);
    }
    // keep kids from standing inside each other
    for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) {
      const a = this.players[i], q = this.players[j]; if (a.state === 'slide' || q.state === 'slide' || a.y > 0.4 || q.y > 0.4) continue;
      const dx = q.x - a.x, dz = q.z - a.z, d = hyp(dx, dz) || 0.01, o = 0.72 - d;
      if (o > 0) { const k = o * 0.5 * Math.min(1, dt * 14); a.x -= dx / d * k; a.z -= dz / d * k; q.x += dx / d * k; q.z += dz / d * k; }
    }
  }
  finish(p) {
    const s = p.state; p.dur = 0;
    if (s === 'slide') this.set(p, 'down', 0.32);
    else if (s === 'dive') this.set(p, 'down', 0.4);
    else if (s === 'bike') { p.y = 0; this.set(p, 'down', 0.55); }
    else { p.y = 0; this.set(p, 'move'); }
  }
  attach() {
    const b = this.ball, p = b.owner; if (!p) return;
    if (b.held) { b.x = p.x + Math.cos(p.face) * 0.36; b.z = p.z + Math.sin(p.face) * 0.36; b.y = 0.86; b.vx = p.vx; b.vz = p.vz; b.vy = 0; return; }
  }
  contacts(dt) {
    const b = this.ball;
    // overhead kicks and volleys
    for (const p of this.players) {
      if (p.state === 'bike') {
        const c = p.bk, u = clamp(p.st / c.hit, 0, 1);
        p.x = c.x0 + (c.x1 - c.x0) * u; p.z = c.z0 + (c.z1 - c.z0) * u; p.y = Math.max(0, Math.sin(clamp(p.st / p.dur, 0, 1) * Math.PI) * 0.75);
        if (!c.done && p.st >= c.hit) {
          c.done = true;
          if (!b.owner && hyp(b.x - c.bx, b.z - c.bz) < 1.3) { const f = p.face; this.doShot(p, 0.8, c.az, 'bike'); p.face = f; this.stats[p.team].bikes++; this.emit('bike', { p, x: b.x, y: b.y, z: b.z }); }
          else this.emit('whiff', { p });
        }
        continue;
      }
      if (!p.want || p.want.no || b.owner || p.state !== 'move' || p.gk || p.cd > 0) continue;
      const d = this.dir(p.team), T = 0.24, q = { x: b.x + b.vx * T, y: b.y + b.vy * T - G * T * T / 2, z: b.z + b.vz * T };
      if (q.y > 1.05 && q.y < 2.5 && hyp(q.x - p.x, q.z - p.z) < 1.5 && b.vy < 2.5 && hyp(b.vx, b.vz) < 16 && Math.abs(L * d - q.x) < 15) {
        p.face = d > 0 ? Math.PI : 0; // back to goal
        this.set(p, 'bike', 0.72);
        p.bk = { hit: T, x0: p.x, z0: p.z, x1: q.x - d * 0.1, z1: q.z, bx: q.x, bz: q.z, az: p.want.az, done: false }; p.want = null; p.vx = p.vz = 0; b.to = p;
        this.emit('bikeStart', { p });
      } else if (b.y < 1.05 && hyp(b.x - p.x, b.z - p.z) < 1.05 && p.want.t > 0) {
        const az = p.want.az; p.want = null; this.doShot(p, 0.55, az, 'volley'); this.set(p, 'kick', 0.4); this.emit('volley', { p });
      }
    }
    const o = b.owner;
    if (o) {
      if (b.held) { this.attach(); return; }
      if (o.state === 'down' || o.state === 'slide') { b.owner = null; return; }
      // tackles
      for (const p of this.players) if (p.team !== o.team && (p.state === 'move' || p.state === 'slide') && p.cd <= 0) {
        const dz = hyp(p.x - b.x, p.z - b.z), c = this.cfg(p.team), hum = this.human[p.team] && this.activeP(p.team) === p;
        if (p.state === 'slide') { if (dz < 1.05 && !p.hit) { p.hit = true; if (o.immune > 0.5) continue; this.win(p, o, true); return; } continue; }
        if (p.gk && dz < 1.0 && o.immune <= 0) { this.grab(p); this.set(o, 'stumble', 0.4); return; }
        if (dz < 0.85 && o.immune <= 0) {
          const behind = Math.cos(angDiff(Math.atan2(p.z - o.z, p.x - o.x), o.face)) < -0.2;
          let rate = (hum ? 2.6 : c.tackle) * (behind ? 0.4 : 1) * (o.bursting ? 0.6 : 1);
          if (Math.random() < rate * dt) { this.win(p, o, false); return; }
        }
      }
      return;
    }
    // loose ball
    const v = hyp(b.vx, b.vz), v3 = hyp(v, b.vy); let best = null, bd = 9;
    for (const p of this.players) {
      if (p.cd > 0) continue;
      const dx = b.x - p.x, dz = b.z - p.z;
      if (p.gk) {
        const shot = b.shot && b.shot.by.team !== p.team, box = Math.abs(p.x + L * this.dir(p.team)) < 6;
        let rz = 0.55, ry = 1.75, cy = 0;
        if (p.state === 'dive') { const u = Math.min(1, p.st / 0.22); rz = 0.55 + 0.75 * u; ry = p.dh + 0.55; cy = p.dh - 0.65; }
        const sidez = p.state === 'dive' ? dz * p.side : Math.abs(dz);
        if (Math.abs(dx) < 0.5 + v * dt && sidez < rz && sidez > -0.5 && b.y < ry && b.y > cy && (box || !shot) && p.state !== 'down') {
          if (shot) {
            const s = b.shot; let hold = v3 < 15 + (p.state === 'move' ? 6 : 0) && !s.fire;
            if (s.fire && Math.random() < 0.45) { p.cd = 0.6; b.vx *= 0.75; b.vz *= 0.8; this.set(p, 'down', 0.9); p.vx = b.vx * 0.25; this.emit('burst', { p, x: b.x, y: b.y, z: b.z }); continue; }
            this.stats[p.team].saves++;
            if (hold) this.grab(p); else {
              b.vx = -b.vx * rnd(0.12, 0.3); b.vz = (p.side * (p.state === 'dive' ? 1 : (Math.random() - 0.5) * 2)) * rnd(4, 8); b.vy = rnd(2, 5); b.shot = null; b.fire = 0; b.last = p; b.lastTeam = p.team; b.to = null; p.cd = 0.5;
            }
            this.emit('save', { p, hold, x: b.x, y: b.y, z: b.z, by: s.by });
            return;
          } else if (box && b.to !== null && b.to.team === p.team || box) { if (v3 < 20) { this.grab(p); return; } }
        }
        if (p.state !== 'move' || box) continue;
      }
      if (p.state !== 'move' && !(p.state === 'slide' && b.y < 0.6)) continue;
      const d = hyp(dx, dz), hi = b.to === p ? 1.5 : 1.25;
      if (b.y < hi && d < (b.to === p ? 0.95 : 0.72) && d < bd) { if (p.want && !p.want.no && b.y > 0.7) continue; bd = d; best = p; }
    }
    if (best) {
      const p = best;
      const rel = hyp(b.vx - p.vx, b.vz - p.vz);
      if (b.to !== p && (b.shot || rel > 15)) { // it hits them
        b.vx *= -0.25; b.vz = b.vz * 0.3 + rnd(-3, 3); b.vy = rnd(1.5, 4); p.cd = 0.3; b.shot = null; b.fire = 0; b.last = p; b.lastTeam = p.team; b.to = null; this.emit('block', { p, x: b.x, y: b.y, z: b.z }); return;
      }
      const steal = b.lastTeam !== p.team;
      b.owner = p; b.last = p; b.lastTeam = p.team; b.to = null; b.shot = null; b.fire = 0; p.immune = 0.35; p.want = null; p.think = this.cfg(p.team).think * rnd(0.9, 1.9); this.lobTo = null;
      if (p.state === 'slide') this.set(p, 'move');
      this.emit('trap', { p, steal, high: b.y > 0.7 });
    }
  }
  grab(p) { const b = this.ball; b.owner = p; b.held = true; b.last = p; b.lastTeam = p.team; b.shot = null; b.fire = 0; b.to = null; b.vx = b.vy = b.vz = 0; p.y = 0; p.vx = p.vz = 0; this.set(p, 'hold'); p.immune = 9; this.emit('grab', { p }); }
  win(p, o, hard) {
    const b = this.ball; this.stats[p.team].tackles++;
    this.charging[o.team] = false; this.charge[o.team] = 0;
    b.last = p; b.lastTeam = p.team; b.to = null; b.shot = null;
    if (hard) { b.owner = null; const a = p.face + rnd(-0.4, 0.4); b.vx = Math.cos(a) * 6; b.vz = Math.sin(a) * 6; b.vy = 1.5; o.cd = 0.6; this.set(o, 'down', 0.75); p.cd = 0.1; }
    else { b.owner = p; p.immune = 0.6; o.cd = 0.45; this.set(o, 'stumble', 0.45); }
    this.emit('tackle', { p, o, hard, x: b.x, z: b.z });
  }

  // ---------- ball ----------
  stepBall(dt) {
    const b = this.ball, o = b.owner;
    if (o && b.held) { this.attach(); return; }
    if (o) {
      const reach = 0.52 + Math.min(0.3, hyp(o.vx, o.vz) * 0.035), tx = o.x + Math.cos(o.face) * reach, tz = o.z + Math.sin(o.face) * reach, k = Math.min(1, dt * 16), px = b.x, pz = b.z;
      b.x += (tx - b.x) * k; b.z += (tz - b.z) * k; b.y += (R - b.y) * Math.min(1, dt * 14); b.vy = 0; b.vx = (b.x - px) / dt; b.vz = (b.z - pz) / dt;
      if (this.phase === 'play' && o.immune < 0.8) this.bounds();
      return;
    }
    if (b.shot) b.shot.t += dt;
    b.vy -= G * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    if (b.y < R) { b.y = R; if (b.vy < -1.4) { this.emit('bounce', { v: -b.vy, x: b.x, z: b.z }); b.vy *= -0.52; b.vx *= 0.86; b.vz *= 0.86; } else b.vy = 0; }
    if (b.y <= R + 0.01 && b.vy === 0) { const v = hyp(b.vx, b.vz), n = Math.max(0, v - 3.4 * dt); if (v > 0) { b.vx *= n / v; b.vz *= n / v; } }
    // posts and bar
    for (const s of [-1, 1]) {
      const gx = L * s;
      if (Math.abs(b.x - gx) > 0.6) continue;
      for (const zz of [-GW, GW]) if (b.y < GH) this.post(b.x - gx, b.z - zz, 'xz');
      if (Math.abs(b.z) < GW) this.post(b.x - gx, b.y - GH, 'xy');
    }
    if (this.phase === 'play' || this.phase === 'restart') this.bounds(); else this.net();
  }
  post(a, c, ax) {
    const b = this.ball, d = hyp(a, c), r = R + 0.07; if (d > r || d === 0) return;
    const nx = a / d, nc = c / d, vc = ax === 'xz' ? b.vz : b.vy, vn = b.vx * nx + vc * nc; if (vn >= 0) return;
    b.x += nx * (r - d); if (ax === 'xz') b.z += nc * (r - d); else b.y += nc * (r - d);
    b.vx -= 1.6 * vn * nx; if (ax === 'xz') b.vz -= 1.6 * vn * nc; else b.vy -= 1.6 * vn * nc;
    if (-vn > 3) this.emit('post', { x: b.x, y: b.y, z: b.z, v: -vn });
    if (b.shot) b.shot.t += 0.4;
  }
  net() { // ball rattling inside the goal
    const b = this.ball, s = Math.sign(b.x), ax = Math.abs(b.x);
    if (ax > L && ax < L + ND + 1 && Math.abs(b.z) < GW + 0.5) {
      const back = L + ND - R - b.y / GH * 0.5;
      if (ax > back) { b.x = back * s; b.vx *= -0.12; b.vz *= 0.5; }
      if (Math.abs(b.z) > GW - R) { b.z = Math.sign(b.z) * (GW - R); b.vz *= -0.15; }
      if (b.y > GH - R) { b.y = GH - R; b.vy = Math.min(0, b.vy); }
    }
    if (Math.abs(b.z) > W + 4) b.vz *= -0.4;
  }
  bounds() {
    const b = this.ball; if (this.phase !== 'play') return;
    if (Math.abs(b.x) > L + R * 0.5) {
      const s = Math.sign(b.x), t = s > 0 ? 0 : 1; // t scores at this end
      if (Math.abs(b.z) < GW && b.y < GH && !(b.owner && b.owner.gk)) { this.goal(t); return; }
      if (b.lastTeam === t || Math.abs(b.z) < 0) this.out('keeper', 1 - t, L * s, 0);
      else this.out('corner', t, s * (L - 0.4), Math.sign(b.z || 1) * (W - 0.4));
    } else if (Math.abs(b.z) > W + R * 0.5) this.out('kickin', 1 - b.lastTeam, clamp(b.x, -L + 1, L - 1), Math.sign(b.z) * (W - 0.1));
  }
  goal(t) {
    const b = this.ball; let by = b.shot ? b.shot.by : b.owner || b.last; const own = by.team !== t;
    const style = b.shot ? b.shot.style : 'tap', dist = b.shot ? b.shot.dist : 0, fire = b.shot && b.shot.fire;
    this.score[t]++; b.owner = null; b.to = null; b.held = false; b.shot = null;
    const g = { t, by, own, style, dist, fire, clock: this.clock, golden: this.golden }; this.goals.push(g);
    this.phase = 'goal'; this.pt = 0; this.scorer = own ? this.activeP(t) : by;
    this.charging = [false, false]; this.charge = [0, 0];
    this.styleCel = Math.floor(rnd(0, 3));
    for (const p of this.players) { p.want = null; if (p.state !== 'bike' && p.state !== 'dive') this.set(p, 'move'); p.dance = p.id % 4; }
    this.emit('goal', { ...g, x: b.x, y: b.y, z: b.z });
  }
  party(dt) { // celebrations
    const w = this.phase === 'end' ? this.winner : this.goals.at(-1).t, s = this.phase === 'end' ? null : this.scorer;
    for (const p of this.players) {
      p.burst = false; p.wx = p.wz = 0;
      if (p.state === 'bike') { p.y = Math.max(0, Math.sin(clamp(p.st / p.dur, 0, 1) * Math.PI) * 0.75); continue; }
      if (p.state === 'dive' || p.state === 'down') continue;
      if (p.team !== w) { if (w >= 0 && this.pt > 0.4 && p.state !== 'sad') this.set(p, 'sad'); continue; }
      if (this.phase === 'end') continue;
      if (p.gk) { if (p.state !== 'cheer') this.set(p, 'cheer'); continue; }
      const cx = clamp(s.x0 ?? (s.x0 = s.x), -L + 4, L - 5), tx = p === s ? cx - this.dir(w) * 1.5 : s.x + (p.i - 2) * 1.5 + 0.7, tz = p === s ? W - 3.2 : s.z - 1.1;
      const dx = tx - p.x, dz = tz - p.z, l = hyp(dx, dz);
      if (l > 0.7 && p.state !== 'cheer' && p.state !== 'plane' || (p === s && l > 0.7 && p.state === 'plane')) { p.wx = dx / l; p.wz = dz / l; if (p === s && p.state === 'move') this.set(p, 'plane'); }
      else if (p.state !== 'cheer') { this.set(p, 'cheer'); p.dance = p === s ? this.styleCel : p.id % 4; p.face = Math.PI / 2; }
      if (p.state === 'plane') p.face += angDiff(Math.atan2(p.vz, p.vx), p.face) * Math.min(1, dt * 12);
    }
  }
  play() { this.phase = 'play'; this.pt = 0; if (this.ball.owner) this.ball.owner.immune = 1.4; for (const p of this.players) { delete p.x0; p.auto = false; } this.emit('go'); }
}
