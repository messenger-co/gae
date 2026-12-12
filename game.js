/* Game rules. Drawing lives in art.js, the camera in tracking.js.
   World units: the stage is always 900 high; W changes with the window shape. */
(() => {
  const H = 900, FLOOR = 800, GRAVITY = 1900;
  const TOUGH = 1.7;       // enemy health multiplier: raise it for longer fights
  const HAND_HEALTH = 120; // your starting health
  const $ = id => document.getElementById(id);
  const stage = $('stage'), topCanvas = $('hands'), c = stage.getContext('2d'), topLayer = topCanvas.getContext('2d');
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = list => list[Math.floor(Math.random() * list.length)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const C = Art.C;
  let W = 1600, K = 1;
  let L = 0, R = 1600, TOP = 0; // left, right and top edge of the play area: what your hands can reach
  const at = f => L + (R - L) * f;

  /* ================= content: levels, prizes, lines ================= */

  // attacks: what Adolf does. troops: soldier types that may arrive. cap: how many at once.
  const LEVELS = [
    { name: 'Art school reject', tip: 'He throws paint tubes. Move your hand away, or slap them back.', hp: 110, set: 'town', attacks: ['paint'], rate: 3.2 },
    { name: 'Beer hall bore', tip: 'His shouting hurts. Slap the words back at him.', hp: 140, set: 'hall', attacks: ['rant', 'mug'], rate: 2.8 },
    { name: 'Guard duty', tip: 'Soldiers shoot your hand. Watch for the red aiming line.', hp: 150, set: 'field', attacks: ['paint', 'whistle'], rate: 3, troops: ['rifle'], cap: 2 },
    { name: 'The first base', tip: 'Smash the base, or pull him out when he looks through the window.', hp: 140, set: 'field', attacks: ['paint', 'rant'], rate: 3, troops: ['rifle'], cap: 2, base: { hp: 150, turrets: 1 } },
    { name: 'Raining soldiers', tip: 'Bombers lob grenades. Slap or flick a grenade to return it.', hp: 180, set: 'night', attacks: ['mug', 'whistle'], rate: 2.8, troops: ['para', 'para', 'bomber'], cap: 4 },
    { name: 'Panzer tantrum', tip: 'Throw soldiers at the tank. It hates that.', hp: 160, set: 'rust', attacks: ['paint', 'rant'], rate: 2.4, troops: ['rifle', 'shield'], cap: 2, ride: { type: 'tank', hp: 180 } },
    { name: 'Air Adolf', tip: 'Stay out from under the plane, then punch it out of the sky.', hp: 170, set: 'snow', attacks: ['mug', 'rant'], rate: 2.4, troops: ['para', 'bomber'], cap: 3, ride: { type: 'plane', hp: 130 } },
    { name: 'The big bunker', tip: 'Medics heal him. Deal with them first. Shields stop corks and flicks.', hp: 190, set: 'night', attacks: ['rant', 'paint', 'whistle'], rate: 2.4, troops: ['rifle', 'shield', 'medic', 'bomber'], cap: 4, base: { hp: 300, turrets: 2 } },
    { name: 'Rocket rage', tip: 'He lines up with your hand, then charges. Dodge up or down, then hit him.', hp: 190, set: 'snow', attacks: ['mug', 'rant', 'paint'], rate: 2, troops: ['rifle', 'para'], cap: 3, ride: { type: 'rocket', hp: 170 } },
    { name: 'Mecha Adolf', tip: 'Leave the red circle before the fist lands. Slap his missiles back.', hp: 240, set: 'rust', attacks: ['rant', 'paint', 'whistle', 'mug'], rate: 1.7, troops: ['shield', 'medic', 'para'], cap: 3, ride: { type: 'mech', hp: 380 } },
  ];
  const TWISTS = [
    { name: 'Low gravity', tip: 'Everything floats.', grav: 0.35 },
    { name: 'Pocket Adolf', tip: 'Small and quick.', size: 0.62, speed: 1.6 },
    { name: 'Giant Adolf', tip: 'A bigger target with more health.', size: 1.4, hp: 1.35 },
    { name: 'Rubber walls', tip: 'One good throw goes a long way.', bounce: 1.02 },
    { name: 'Bomb sale', tip: 'Every soldier brought grenades.', troops: ['bomber', 'bomber', 'para'] },
    { name: 'Anvil weather', tip: 'Grab what falls and throw it at him.', props: 2.6 },
  ];
  const PRIZES = {
    punch: ['Iron knuckles', 'Punches do 35% more damage.'],
    slap: ['Wet fish slap', 'Slaps do 45% more damage.'],
    flick: ['Spring finger', 'Each flick jumps to 1 more enemy and does 25% more damage.'],
    throw: ['Strong arm', 'Throws do 50% more damage.'],
    shoot: ['Extra barrel', 'Shoot 1 more cork each time.'],
    hp: ['Thick gloves', 'Your hands get 25 more health.'],
    snack: ['Lunch break', 'Get 4 health back for each soldier you break.'],
    reflect: ['Return to sender', 'Shots you slap back do 60% more damage.'],
    pinch: ['Crab fingers', 'Pinches do 45% more damage.'],
    show: ['Show-off', 'Mixing your moves raises damage faster.'],
    lucky: ['Lucky stall', 'Balloons and falling props arrive 30% more often.'],
  };
  const MOVES = { flick: 'Flick (búng)', punch: 'Punch', grab: 'Grab and throw', slap: 'Slap', shoot: 'Shoot', pinch: 'Pinch (véo)' };
  const POSE_FOR = { flick: 'pinch', punch: 'fist', grab: 'open', slap: 'open', shoot: 'gun', pinch: 'nip' };
  const LINES = {
    hurt: ['Not the moustache!', 'Ow! My hair!', 'I am telling!', 'Unfair!', 'My good coat!', 'Stop that!', 'Mummy!', 'That was my nose!'],
    grab: ['Put me down!', 'I get airsick!', 'Not the ceiling!', 'Unhand me!', 'Help! A hand!'],
    pinch: ['Not the cheek!', 'Ow ow ow ow!', 'Let go of my face!', 'It does not stretch!', 'I bruise easily!'],
    words: ['NEIN!', 'MIMIMI!', 'WAAAH!', 'MY ART!', 'SULK!', 'GRRR!'],
    peek: ['You can not see me!', 'Nobody home!', 'Go away!'],
    angry: ['Now I am CROSS!', 'I was only pretending!', 'This is my angry face!'],
    ride: ['Look, I can drive!', 'Mine is bigger!'],
    eject: ['I want a refund!', 'It was rented!'],
    last: ['Let us talk about this...', 'I give up art!', 'Oh no.'],
  };

  /* ================= saved progress ================= */

  const store = { open: 1, stars: [], best: 0, wave: 0, up: {}, zoom: 1, rig: true };
  try { Object.assign(store, JSON.parse(localStorage.getItem('wallop') || '{}')); } catch (e) { /* private window */ }
  const save = () => { try { localStorage.setItem('wallop', JSON.stringify(store)); } catch (e) { /* private window */ } };
  const up = k => store.up[k] || 0;

  /* ================= state ================= */

  const G = {
    screen: 'title', cam: false, lock: 'punch', level: 0, endless: 0, score: 0, hp: 100, maxHp: 100,
    combo: 0, comboT: 0, recent: [], used: new Set(), t: 0, slow: 0, giant: 0, bubble: 0, safe: 0,
    shake: 0, hurt: 0, fin: null, noHands: 0, warnedStale: 0, mercy: 0,
  };
  let S = null;           // the current stage: puppet, soldiers, shots and so on
  let handList = [];
  const lastHand = { x: 600, y: 400 };

  function makeStage(def) {
    const tw = def.twist || {};
    const size = tw.size || 1;
    const hp = Math.round(def.hp * TOUGH * (tw.hp || 1));
    const s = {
      def, tw, t: 0, grav: GRAVITY * (tw.grav || 1), bounce: tw.bounce || 0.55, minX: 0,
      a: { kind: 'adolf', x: at(0.68), y: FLOOR - 105 * size, vx: 0, vy: 0, rot: 0, vr: 0, size, hp, max: hp, r: 62 * size, state: 'ground',
           t: 0, squash: 0, flash: 0, stun: 0, mood: 'calm', moodT: 0, goal: at(0.6), hop: 2, atk: 3, wind: 0, next: '', pie: 0, thrown: 0, thud: 0, angry: false, calmDown: 0 },
      soldiers: [], shots: [], corks: [], props: [], balloons: [], fx: [], pops: [], marks: [], say: null, base: null, ride: null,
      troopT: 2.5, giftT: rnd(6, 9), propT: rnd(5, 8),
    };
    if (def.base) {
      const w = Math.min(430, (R - L) * 0.34);
      s.base = { kind: 'base', x: R - w / 2 - 10, y: FLOOR, w, h: 330, hp: def.base.hp * TOUGH, max: def.base.hp * TOUGH, shake: 0, doorX: -w * 0.24, winX: w * 0.13, winY: -235, peek: 0, peekT: 2 };
      s.a.state = 'base';
      for (let i = 0; i < def.base.turrets; i++) s.soldiers.push(makeSoldier('turret', s.base.x + (i ? 100 : -100), FLOOR - 388));
    }
    if (def.ride) s.ride = makeRide(def.ride);
    if (s.ride) s.a.state = 'ride';
    return s;
  }
  const RIDES = { tank: { r: 112, seat: 120 }, plane: { r: 92, seat: 62 }, rocket: { r: 84, seat: 78 }, mech: { r: 158, seat: 158 } };
  function makeRide({ type, hp }) {
    const y = { tank: FLOOR - 74, plane: 270, rocket: 400, mech: FLOOR - 200 }[type];
    return { kind: 'ride', type, hp: hp * TOUGH, max: hp * TOUGH, x: at(0.76), y, r: RIDES[type].r, t: 0, dir: -1, shake: 0, mode: 'aim', mt: 3, slam: 0, atk: 2.5 };
  }
  function makeSoldier(type, x, y) {
    const hp = type === 'turret' ? 45 : type === 'shield' ? 24 : 15;
    return { kind: 'soldier', type, x, y, vx: 0, vy: 0, rot: 0, vr: 0, r: type === 'turret' ? 42 : 40, hp, max: hp, t: rnd(0, 5), aim: Math.PI,
             post: clamp(x - rnd(160, 520), L + 130, R - 150), wait: rnd(1.2, 2.6), warn: 0, chute: type === 'para', guard: type === 'shield' ? 1 : 0, thrown: 0, air: false, flash: 0 };
  }

  /* ================= small effects ================= */

  const pop = (s, x, y, size = 34, fill = '#fff') => { S.pops.push({ s, x: clamp(x, 130, W - 130), y: clamp(y, 150, 780), size, fill, t: 0 }); if (S.pops.length > 14) S.pops.shift(); };
  const say = (kind, force) => { if (force || !S.say || S.say.t > 1.4) S.say = { s: pick(LINES[kind]), t: 0 }; };
  function burst(x, y, n, kind, fill, power = 420) {
    for (let i = 0; i < n && S.fx.length < 160; i++) {
      const a = rnd(0, 6.28), p = rnd(0.3, 1) * power;
      S.fx.push({ x, y, vx: Math.cos(a) * p, vy: Math.sin(a) * p - power * 0.3, kind, fill, t: 0, life: rnd(0.35, 0.8), r: rnd(8, 18), rot: a });
    }
  }
  const mood = (m, t = 0.6) => { S.a.mood = m; S.a.moodT = t; };

  /* ================= who can be hit ================= */

  function nearestHand(x, y) {
    let best = lastHand, d = Infinity;
    for (const h of handList) { const q = Math.hypot(h.x - x, h.y - y); if (q < d) { d = q; best = h; } }
    return best;
  }
  const adolfOpen = () => S.a.state !== 'launched' && S.a.state !== 'ride' && (S.a.state !== 'base' || S.base.peek > 0);
  function targets() {
    const list = [];
    if (adolfOpen()) list.push(S.a);
    list.push(...S.soldiers);
    if (S.ride) list.push(S.ride);
    if (S.base) list.push(S.base);
    list.push(...S.props, ...S.balloons);
    return list;
  }
  const isFoe = e => e.kind !== 'prop' && e.kind !== 'balloon';

  // Distance from a point to the edge of a thing; 0 or less means touching.
  function gap(e, x, y) {
    if (e.kind === 'base') {
      const dx = Math.max(Math.abs(x - e.x) - e.w / 2 + 20, 0), dy = Math.max(Math.abs(y - (e.y - e.h / 2)) - e.h / 2, 0);
      return Math.hypot(dx, dy);
    }
    if (e.kind === 'adolf') {
      const ox = Math.sin(e.rot) * 55 * e.size, oy = Math.cos(e.rot) * 55 * e.size;
      return Math.min(Math.hypot(x - e.x - ox, y - e.y + oy), Math.hypot(x - e.x + ox * 0.5, y - e.y - oy * 0.5)) - e.r;
    }
    return Math.hypot(x - e.x, y - e.y) - e.r;
  }
  // Fast hands skip pixels between frames, so test the whole path.
  function sweepGap(e, h) {
    let m = Infinity;
    for (let i = 0; i <= 5; i++) m = Math.min(m, gap(e, h.px + (h.x - h.px) * i / 5, h.py + (h.y - h.py) * i / 5));
    return m;
  }
  const reach = h => clamp(h.size * 0.62, 46, 100) * (G.giant > 0 ? 1.55 : 1);
  function nearestTarget(x, y, max, test = isFoe) {
    let best = null, d = max;
    for (const e of targets()) { if (!test(e)) continue; const q = gap(e, x, y); if (q < d) { d = q; best = e; } }
    return best;
  }
  const centre = e => e.kind === 'base' ? { x: e.x, y: e.y - e.h * 0.5 } : e.kind === 'adolf' ? { x: e.x, y: e.y - 30 * e.size } : e;

  /* ================= damage ================= */

  // Using different moves raises damage. Repeating one move lowers it.
  function style(move) {
    G.recent.push(move);
    if (G.recent.length > 5) G.recent.shift();
    const kinds = new Set(G.recent).size;
    if (!G.used.has(move)) {
      G.used.add(move);
      paintMoves();
      if (G.used.size === Object.keys(MOVES).length && G.screen === 'play') {
        G.used.clear(); G.giant = 7; G.score += 500;
        pop('Every move used! Giant hands!', W / 2, 330, 46, C.marigold);
        Sound.play('win');
        setTimeout(paintMoves, 900);
      }
    }
    const stale = G.recent.length === 5 && kinds === 1;
    if (stale && G.t - G.warnedStale > 4) { G.warnedStale = G.t; pop('Boring! Mix your moves', W / 2, 300, 34, C.candy); }
    return stale ? 0.55 : 1 + (kinds - 1) * (0.14 + 0.07 * up('show'));
  }

  function strike(move, e, dmg, kx, ky, x, y) {
    if (!isFoe(e)) { damage(e, dmg, kx, ky, move, x, y); return; }
    dmg *= move === 'shoot' && G.recent[G.recent.length - 1] === 'shoot' ? 1 : style(move);
    if (G.giant > 0) dmg *= 1.5;
    G.combo++; G.comboT = 2.4;
    dmg = Math.max(1, dmg * (1 + Math.min(G.combo, 30) * 0.01));
    damage(e, dmg, kx, ky, move, x, y);
  }

  function damage(e, dmg, kx, ky, move, x, y) {
    if (e.dead) return;
    if (e.kind === 'balloon') return popBalloon(e);
    if (e.kind === 'prop') { e.vx = kx; e.vy = ky; e.vr = rnd(-8, 8); e.thrown = 1.2; return; }
    if (e.kind === 'soldier') {
      if (e.guard > 0 && (move === 'shoot' || move === 'flick')) { pop('Clang!', x, y, 28, C.marigold); Sound.play('crack'); return; }
      if (e.guard > 0) { e.guard = 0; pop('Shield broken', e.x, e.y - 70, 28, C.marigold); dmg *= 0.4; }
      e.hp -= dmg; e.flash = 0.12; e.warn = 0; e.wait = Math.max(e.wait, 1);
      if (e.type !== 'turret' && !e.held) { e.vx = kx; e.vy = Math.min(ky, -160); e.vr = kx / 90; e.air = true; e.chute = false; }
      if (e.hp <= 0) breakSoldier(e); else G.score += 10;
      return;
    }
    G.score += Math.round(dmg * 10);
    if (e.kind === 'base' || e.kind === 'ride') {
      e.hp -= dmg; e.shake = 1;
      pop(String(Math.round(dmg)), x, y - 30, 26 + dmg * 0.4, C.marigold);
      burst(x, y, 5, 'chip', '#97a3b3');
      if (e.hp <= 0) e.kind === 'base' ? breakBase() : breakRide();
      return;
    }
    // the puppet himself
    const a = e;
    if (a.calmDown > 0) return; // cannot be hurt during the tantrum
    if (G.fin) { if (a.state !== 'launched' && dmg >= 3) launch(move, dmg); return; }
    if (a.state === 'base' && move !== 'tick') { dmg *= 1.5; S.base.peek = 0; S.base.peekT = 3; } // he ducks, unless you hold him by the cheek
    a.hp = Math.max(0, a.hp - dmg);
    a.flash = 0.1; a.squash = 0.22; a.wind = 0;
    mood('hurt', 0.7);
    pop(String(Math.round(dmg)), x, y - 40, 28 + dmg * 0.8, dmg > 18 ? C.marigold : '#fff');
    if (dmg > 5) { burst(x, y, 6, 'star', C.marigold); Sound.play(dmg > 14 ? 'ouch' : 'yelp'); }
    if (Math.random() < 0.3) say('hurt');
    if (a.state !== 'base' && a.state !== 'held' && dmg > 4 && move !== 'tick') {
      a.vx = kx / a.size; a.vy = ky / a.size; a.vr = kx / 130; a.state = 'air';
    }
    if (a.hp <= 0) startFinish();
    else if (!a.angry && a.hp < a.max / 2 && G.screen === 'play') getAngry();
  }

  // Half health left: he blows your hands back, attacks faster and calls help.
  function getAngry() {
    const a = S.a;
    a.angry = true; a.calmDown = 1.1; a.atk = 1;
    handList.forEach(h => { if (h.held === a) release(h, true); letGo(h); });
    S.fx.push({ kind: 'ring', x: a.x, y: a.y, vx: 0, vy: 0, t: 0, life: 0.5, r: 320, fill: C.red, rot: 0 });
    for (const h of handList) if (Math.hypot(h.x - a.x, h.y - a.y) < 240) hurtHand(h, 5);
    S.troopT = Math.min(S.troopT, 0.6);
    G.shake = 1; mood('rant', 1.2); say('angry', true); Sound.play('boom');
    pop('He is angry!', W / 2, 320, 54, C.red);
  }

  function breakSoldier(s) {
    s.dead = true;
    S.soldiers = S.soldiers.filter(q => q !== s);
    G.score += 100;
    burst(s.x, s.y, 9, 'chip', C.wood); burst(s.x, s.y, 3, 'spring', '#97a3b3');
    Sound.play('crack');
    if (up('snack')) heal(4 * up('snack'));
    handList.forEach(h => { if (h.held === s) h.held = null; });
  }
  function breakBase() {
    const b = S.base;
    S.base = null; b.dead = true;
    for (let i = 0; i < 6; i++) burst(b.x + rnd(-150, 150), b.y - rnd(30, 300), 9, 'chip', '#8b94a2', 700);
    burst(b.x, b.y - 150, 12, 'puff', '#fff', 500);
    S.soldiers.filter(s => s.type === 'turret').forEach(breakSoldier);
    G.shake = 1; G.score += 600; Sound.play('boom');
    pop('Base smashed!', W / 2, 300, 60, C.marigold);
    const a = S.a;
    if (a.state === 'base') { a.state = 'air'; a.x = b.x; a.y = b.y - 200; a.vx = -420; a.vy = -700; a.vr = -7; say('eject', true); }
  }
  function breakRide() {
    const r = S.ride;
    S.ride = null; r.dead = true;
    boomFx(r.x, r.y, 190);
    burst(r.x, r.y, 26, 'chip', '#97a3b3', 800);
    G.score += 600;
    pop({ tank: 'Tank scrapped!', plane: 'Plane down!', rocket: 'Rocket wrecked!', mech: 'Mech smashed!' }[r.type], W / 2, 300, 60, C.marigold);
    Object.assign(S.a, { state: 'air', vx: -300, vy: -900, vr: 9, atk: 3 });
    S.marks = [];
    say('eject', true);
  }
  function heal(n) {
    G.hp = Math.min(G.maxHp, G.hp + n);
    pop('+' + n, lastHand.x, lastHand.y - 90, 32, C.mint);
  }
  function hurtHand(h, dmg) {
    if (G.safe > 0 || G.fin || G.screen !== 'play') return false;
    G.safe = 0.5;
    if (G.bubble > 0) { G.bubble--; Sound.play('pop'); pop('Blocked', h.x, h.y - 80, 30, C.mint); return true; }
    G.hp -= dmg; G.hurt = 0.5; G.shake = Math.max(G.shake, 0.4); G.combo = 0;
    h.hurtT = 0.4;
    pop('-' + dmg, h.x, h.y - 80, 40, C.red);
    burst(h.x, h.y, 5, 'puff', '#fff', 260);
    Sound.play('thud');
    if (dmg >= 12) { if (h.held) release(h, true); letGo(h); }
    if (G.hp <= 0) lose();
    return true;
  }
  function boomFx(x, y, r) {
    S.fx.push({ kind: 'ring', x, y, vx: 0, vy: 0, t: 0, life: 0.35, r, fill: C.marigold, rot: 0 });
    burst(x, y, 12, 'puff', '#fff', r * 3); burst(x, y, 8, 'star', C.marigold, r * 4);
    G.shake = Math.max(G.shake, 0.6); Sound.play('boom');
  }
  function explode(x, y, r, dmg, friendly) {
    boomFx(x, y, r);
    if (!friendly) for (const h of handList) if (Math.hypot(h.x - x, h.y - y) < r + 25) hurtHand(h, dmg);
    for (const e of targets()) {
      if (gap(e, x, y) > r * 0.75 || (!friendly && e.kind !== 'soldier')) continue;
      const p = centre(e), d = Math.hypot(p.x - x, p.y - y) || 1;
      damage(e, friendly ? dmg * 1.5 : dmg, (p.x - x) / d * 700, -480, 'blast', p.x, p.y);
    }
  }
  function popBalloon(b) {
    b.dead = true;
    S.balloons = S.balloons.filter(q => q !== b);
    Sound.play('pop'); burst(b.x, b.y, 10, 'puff', C.candy, 360);
    if (b.gift === 'heart') heal(25);
    if (b.gift === 'giant') { G.giant = 9; pop('Giant hands!', b.x, b.y, 40, C.marigold); }
    if (b.gift === 'slow') { G.slow = 6; pop('Slow motion!', b.x, b.y, 40, '#b5d4ff'); }
    if (b.gift === 'bubble') { G.bubble = 3; pop('Blocks 3 hits', b.x, b.y, 40, C.mint); }
  }

  /* ================= hands: turning poses into moves ================= */

  function release(h, dropped) {
    const e = h.held;
    h.held = null; h.noFist = dropped ? 0.7 : 0.3; h.restT = 0;
    if (!e || e.dead) return;
    e.held = null;
    const v = Math.hypot(h.vx, h.vy), k = dropped ? 0.2 : Math.min(1.35, 2600 / Math.max(v, 1));
    e.vx = h.vx * k; e.vy = h.vy * k - (dropped ? 0 : 120); e.vr = h.vx / 160; e.air = true;
    if (e.kind === 'adolf') {
      if (G.fin && v > 350) { launch('throw', v / 60); return; }
      e.state = 'air';
    }
    if (v > 350 && !dropped) {
      e.thrown = 1.6; e.thud = 0; Sound.play('throw');
      e.throwMult = style('grab') * (G.giant > 0 ? 1.4 : 1) * (1 + 0.5 * up('throw'));
      G.combo++; G.comboT = 2.4;
    }
  }

  /* Pinching: grip his cheek or coat between thumb and finger, stretch it, let it snap. */
  const tipsOf = h => ({ x: (h.lm[4].x + h.lm[8].x) / 2, y: (h.lm[4].y + h.lm[8].y) / 2 });
  function anchorOf(a) {
    const k = a.size, s = Math.sin(a.rot), co = Math.cos(a.rot), p = a.pinch;
    return { x: a.x + (p.lx * co - p.ly * s) * k, y: a.y + (p.lx * s + p.ly * co) * k };
  }
  function tryPinch(h, dt) {
    const a = S.a, tip = tipsOf(h), nip = h.pose === 'pinch' || (G.lock === 'pinch' && h.pose === 'fist');
    const ok = nip && (!G.lock || G.lock === 'pinch') && (h !== mh || mouse.down) && h.noFist <= 0 &&
               adolfOpen() && !a.held && !a.pinch && a.calmDown <= 0 && gap(a, tip.x, tip.y) < 24;
    h.nipT = ok ? h.nipT + dt : 0;
    // Fingers that close on him pinch at once. Fingers already closed may be charging a flick,
    // so those must rest on him for a moment.
    const ready = G.lock || h.charge < 0.12;
    if (!ready && Math.hypot(h.vx, h.vy) > 450) h.nipT = 0;
    if (h.nipT < (ready ? 0.05 : 0.25)) return false;
    const s = Math.sin(-a.rot), co = Math.cos(-a.rot), dx = (tip.x - a.x) / a.size, dy = (tip.y - a.y) / a.size;
    let lx = dx * co - dy * s, ly = dx * s + dy * co;
    const face = ly < -8;
    if (face) { const d = Math.hypot(lx, ly + 52) || 1, k = Math.min(1, 42 / d); lx *= k; ly = -52 + (ly + 52) * k; }
    else { lx = clamp(lx, -32, 32); ly = clamp(ly, 0, 55); }
    h.pinch = { t: 0, tick: 0, off: 0, pull: 0, mult: style('pinch') * (G.giant > 0 ? 1.5 : 1) * (1 + 0.45 * up('pinch')) };
    a.pinch = { lx, ly, face, x: tip.x, y: tip.y, pull: 0 };
    h.charge = 0; h.nipT = 0;
    say('pinch', true); Sound.play('squeak');
    return true;
  }
  function letGo(h) { // ends a pinch quietly
    if (!h.pinch) return;
    h.pinch = null; h.noGun = 0.5; h.noFist = 0.35; S.a.pinch = null;
  }
  function snapBack(h) {
    const a = S.a, p = h.pinch, from = a.pinch && anchorOf(a), pull = p.pull;
    const tip = a.pinch ? { x: a.pinch.x, y: a.pinch.y } : tipsOf(h);
    letGo(h);
    if (!from || pull < 45) return;
    const d = Math.hypot(tip.x - from.x, tip.y - from.y) || 1, v = 260 + pull * 2.4;
    G.combo++; G.comboT = 2.4;
    Sound.play('boing'); impact(from.x, from.y); pop('Boing!', from.x, from.y - 70, 34 + pull * 0.06, C.candy);
    damage(a, (5 + 20 * Math.min(1, pull / 320)) * p.mult, -(tip.x - from.x) / d * v, -(tip.y - from.y) / d * v * 0.5 - 260, 'pinch', from.x, from.y);
  }
  function pinching(h, dt) {
    const a = S.a, p = h.pinch;
    h.label = 'Pinch'; h.charge = 0;
    if (!a.pinch || !adolfOpen() || a.held) return letGo(h);
    // closing the whole hand right away means grab, not pinch
    if (!G.lock && h.pose === 'fist' && p.t < 0.3) { letGo(h); h.noFist = 0; h.closedT = 0; return; }
    const tip = tipsOf(h), from = anchorOf(a);
    const k = Math.min(1, dt * 30);
    a.pinch.x += (tip.x - a.pinch.x) * k; a.pinch.y += (tip.y - a.pinch.y) * k;
    const dx = a.pinch.x - from.x, dy = a.pinch.y - from.y;
    p.pull = a.pinch.pull = Math.hypot(dx, dy);
    p.t += dt; p.tick += dt;
    mood('hurt', 0.2);
    if (a.state === 'base') {
      S.base.peek = Math.max(S.base.peek, 0.4);
      if (p.pull > 210) { // out of the window by the cheek
        S.base.peek = 0; S.base.peekT = 6; a.state = 'air'; a.vx = dx * 3; a.vy = dy * 3 - 200;
        pop('Yanked out by the cheek!', from.x, from.y - 120, 38, C.marigold);
      }
    } else if (a.state === 'ground') {
      a.rot += (clamp(dx / 520, -0.4, 0.4) - a.rot) * Math.min(1, dt * 10);
      if (p.pull > 130) a.x = clamp(a.x + dx * dt * 1.6, Math.max(S.minX, L + 70), R - 70); // dragged along
    }
    if (p.tick > 0.3 && !G.fin) {
      p.tick = 0; Sound.play('squeak');
      damage(a, (1.6 + p.pull / 75) * p.mult, 0, 0, 'tick', a.pinch.x, a.pinch.y);
      if (!h.pinch) return; // that tick ended the pinch
    }
    const open = h.pose !== 'pinch' && !(G.lock === 'pinch' && h.pose === 'fist');
    p.off = open || (h === mh && !mouse.down) ? p.off + dt : 0;
    if (p.off > (h === mh ? 0.02 : 0.11) || p.pull > 360) snapBack(h); // one misread camera frame must not end it
  }

  function handLogic(h, dt) {
    if (!h.hits) Object.assign(h, { hits: new Map(), closedT: 9, openT: 0, charge: 0, gunT: 0, fireT: 0, heat: 0, hot: false, noGun: 0, noFist: 0, hurtT: 0, shakeT: 0, restT: 0, nipT: 0, pinch: null, label: '' });
    const lock = G.lock, can = m => !lock || lock === m;
    const speed = Math.hypot(h.vx, h.vy), R = reach(h);
    const closed = h.pose === 'fist' || h.pose === 'pinch';
    h.closedT = closed ? h.closedT + dt : 0;
    h.openT = closed ? 0 : h.openT + dt;
    h.noGun -= dt; h.noFist -= dt; h.hurtT -= dt; h.fireT -= dt;
    h.heat = Math.max(0, h.heat - dt * 0.42);
    if (h.hot && h.heat < 0.25) h.hot = false;
    for (const [e, t] of h.hits) t <= dt ? h.hits.delete(e) : h.hits.set(e, t - dt);
    h.label = '';

    if (h.pinch) return pinching(h, dt);

    // holding something
    if (h.held) {
      const e = h.held;
      h.label = 'Grab'; h.charge = 0;
      if (e.dead) { h.held = null; return; }
      const k = Math.min(1, dt * 22);
      e.x += (h.x - e.x) * k; e.y += (h.y + (e.kind === 'adolf' ? 40 : 14) - e.y) * k;
      e.rot += (clamp(h.vx / 1500, -1, 1) - e.rot) * Math.min(1, dt * 10);
      h.shakeT += speed > 1100 ? dt : 0;
      if (h.shakeT > 0.35 && e.kind === 'adolf' && !G.fin) { h.shakeT = 0; damage(e, 2.5, 0, 0, 'shake', e.x, e.y - 60); }
      if (h.openT > 0.05 || (h === mh && !mouse.down)) release(h);
      return;
    }

    // grab: close the hand on something, or rest a fist on it. A fast fist is a punch.
    // A pinch on Adolf is its own move; on small things it picks them up.
    if (tryPinch(h, dt)) return;
    const canHold = e => (e.kind === 'prop' || (e.kind === 'adolf' && e.calmDown <= 0 && !e.pinch && (h.pose === 'fist' || lock === 'grab')) || (e.kind === 'soldier' && e.type !== 'turret')) && !e.held;
    const under = nearestTarget(h.x, h.y, R * 0.75, canHold);
    const grips = (can('grab') || lock === 'punch') && h.noFist <= 0 && (h !== mh || mouse.down);
    const resting = closed && under && speed < 420 && Math.abs(h.jab) < 1.4 && !h.hits.has(under) && (h.pose === 'fist' || lock === 'grab');
    h.restT = resting ? h.restT + dt : 0;
    const justClosed = lock !== 'punch' && h.closedT < 0.16 && (lock || speed < 1000);
    if (grips && closed && under && (justClosed || h.restT > 0.14)) {
      h.held = under; under.held = h; under.thrown = 0; under.chute = false; h.charge = 0; h.shakeT = 0;
      if (under.kind === 'adolf') {
        if (under.state === 'base') { S.base.peek = 0; S.base.peekT = 6; pop('Yanked out!', under.x, under.y - 130, 40, C.marigold); }
        under.state = 'held'; under.stun = 0; under.wind = 0; mood('scared', 9); say('grab', true);
      }
      Sound.play('grab');
      return;
    }
    if (can('grab') && closed && h.closedT < 0.05 && S.ride && gap(S.ride, h.x, h.y) < R && speed < 900) pop('Too heavy to grab', h.x, h.y - 90, 28);

    // flick: hold finger against thumb, then snap it open
    const charging = h.pose === 'pinch' || (lock === 'flick' && closed);
    if (can('flick') && charging && (lock === 'flick' || (!under && h.nipT <= 0) || h.charge > 0)) {
      h.charge = Math.min(1, h.charge + dt * 1.25); h.label = 'Flick'; h.noGun = 0.4;
    } else if (h.charge > 0) {
      if (h.charge > 0.1 && !closed) flick(h, h.charge);
      h.charge = 0; h.noGun = 0.45;
    }

    // shoot: finger gun
    const gun = can('shoot') && h.trigger && h.noGun <= 0 && (h.pose === 'gun' || (lock === 'shoot' && h.pose !== 'fist'));
    h.gunT = gun ? h.gunT + dt : 0;
    if (gun && h.gunT > (lock ? 0.03 : 0.16)) {
      h.label = h.hot ? 'Too hot' : 'Shoot';
      if (!h.hot && h.fireT <= 0) shoot(h);
    }

    // punch and slap: moving hits
    if (!h.armed || h.charge > 0) return;
    const fist = lock === 'punch' || (!lock && h.pose === 'fist');
    const palm = lock === 'slap' || (!lock && (h.pose === 'open' || h.pose === 'loose'));
    const jab = h.jab > 2.2;
    if (fist && can('punch') && h.noFist <= 0) {
      h.label = 'Punch';
      batShots(h, R, speed > 400 || jab);
      if (speed > 600 || jab) for (const e of targets()) {
        if (h.hits.has(e) || sweepGap(e, h) > R * (jab ? 0.9 : 0.65)) continue;
        h.hits.set(e, 0.28);
        const p = centre(e), away = Math.sign(p.x - h.x) || 1;
        const dmg = (9 + Math.min(9, speed / 280) + (jab ? 4 : 0)) * (1 + 0.35 * up('punch'));
        strike('punch', e, dmg, clamp(h.vx * 0.55, -1100, 1100) + away * 260, clamp(h.vy * 0.4, -900, 300) - 380, h.x, h.y);
        Sound.play('punch'); G.shake = Math.max(G.shake, 0.25); impact(h.x, h.y);
        break;
      }
    } else if (palm && can('slap')) {
      batShots(h, R, speed > 420);
      if (speed > 750) {
        h.label = 'Slap';
        for (const e of targets()) {
          if (h.hits.has(e) || sweepGap(e, h) > R * 0.8) continue;
          h.hits.set(e, 0.3);
          const dmg = (7 + Math.min(8, speed / 320)) * (1 + 0.45 * up('slap'));
          strike('slap', e, dmg, clamp(h.vx * 0.7, -1300, 1300), clamp(h.vy * 0.4, -700, 200) - 260, h.x, h.y);
          if (e.kind === 'adolf') e.vr = Math.sign(h.vx) * 13;
          Sound.play('slap'); impact(h.x, h.y);
          break;
        }
      }
    }
    if (G.screen === 'play') for (const b of [...S.balloons]) if (gap(b, h.x, h.y) < R * 0.5) popBalloon(b);
  }
  const impact = (x, y) => S.fx.push({ kind: 'pow', x, y, vx: 0, vy: 0, t: 0, life: 0.16, r: 78, rot: rnd(0, 6), fill: '#fff' });

  function turnShot(s, boost = 1) {
    s.friendly = true; s.home = 0; s.g = 0; s.fuse = 0; s.life = 3;
    const t = nearestTarget(s.x, s.y, 3000), p = t ? centre(t) : { x: W, y: 300 };
    const d = Math.hypot(p.x - s.x, p.y - s.y) || 1;
    s.vx = (p.x - s.x) / d * 1150; s.vy = (p.y - s.y) / d * 1150;
    s.dmg = Math.max(12, s.dmg * 1.7) * boost * (1 + 0.6 * up('reflect'));
    G.score += 50;
  }
  function batShots(h, R, fast) {
    if (!fast) return;
    for (const s of S.shots) {
      if (s.friendly || gap({ kind: 'shot', x: s.x, y: s.y, r: s.r + 18 }, h.x, h.y) > R) continue;
      turnShot(s); Sound.play('slap'); pop('Returned!', s.x, s.y - 50, 30, C.mint);
      G.safe = Math.max(G.safe, 0.15);
    }
  }

  function flick(h, charge) {
    const tip = h.lm[8];
    G.giant > 0 && (charge = Math.min(1.3, charge * 1.3));
    for (const s of S.shots) if (!s.friendly && Math.hypot(s.x - tip.x, s.y - tip.y) < 190) turnShot(s, 1.2);
    Sound.play('flick');
    let from = tip, hit = new Set();
    for (let i = 0; i < 1 + up('flick'); i++) {
      const t = nearestTarget(from.x, from.y, i ? 420 : 330, e => !hit.has(e) && e.kind !== 'balloon');
      if (!t) break;
      hit.add(t);
      const p = t.kind === 'base' || t.kind === 'ride' ? { x: clamp(from.x, t.x - (t.r || t.w / 2) * 0.6, t.x + (t.r || t.w / 2) * 0.6), y: centre(t).y } : centre(t);
      const d = Math.hypot(p.x - from.x, p.y - from.y) || 1;
      S.fx.push({ kind: 'line', x: from.x, y: from.y, x2: p.x, y2: p.y, vx: 0, vy: 0, t: 0, life: 0.22, r: 8 + charge * 12, rot: 0, fill: C.mint });
      strike('flick', t, (4 + 17 * charge) * (1 + 0.25 * up('flick')) * (i ? 0.7 : 1), (p.x - from.x) / d * (300 + 900 * charge), -300 - 420 * charge, p.x, p.y);
      impact(p.x, p.y);
      from = { x: p.x, y: p.y };
    }
    if (!hit.size) pop('Missed', tip.x, tip.y - 50, 24);
  }

  function aimOf(h) {
    const a = h.lm[5], b = h.lm[8], len = Math.hypot(b.x - a.x, b.y - a.y);
    let ang = Math.atan2(b.y - a.y, b.x - a.x);
    const flat = len > h.size * 0.5;   // false when the finger points at the camera
    let best = null, score = flat ? 0.42 : 1e9;
    for (const e of targets()) {
      const p = centre(e), q = Math.atan2(p.y - b.y, p.x - b.x);
      const off = Math.abs(Math.atan2(Math.sin(q - ang), Math.cos(q - ang)));
      const v = flat ? off : Math.hypot(p.x - b.x, p.y - b.y);
      if (v < score) { score = v; best = q; }
    }
    return best === null ? ang : best;
  }
  function shoot(h) {
    h.fireT = 0.19; h.heat += 0.14;
    if (h.heat >= 1) { h.hot = true; pop('Finger too hot!', h.x, h.y - 100, 28, C.marigold); }
    const ang = aimOf(h), n = 1 + up('shoot'), tip = h.lm[8];
    for (let i = 0; i < n; i++) {
      const a = ang + (i - (n - 1) / 2) * 0.09;
      S.corks.push({ x: tip.x, y: tip.y, vx: Math.cos(a) * 1700, vy: Math.sin(a) * 1700, t: 0 });
    }
    Sound.play('shoot');
  }

  /* ================= enemies ================= */

  function addShot(kind, x, y, vx, vy, o = {}) {
    S.shots.push(Object.assign({ kind, x, y, vx, vy, g: 0, r: 16, dmg: 8, life: 5, t: 0, rot: Math.atan2(vy, vx), home: 0, fuse: 0, friendly: false }, o));
  }
  function aimed(kind, x, y, h, v, o) {
    const d = Math.hypot(h.x - x, h.y - y) || 1;
    addShot(kind, x, y, (h.x - x) / d * v, (h.y - y) / d * v, o);
  }
  function lob(kind, x, y, h, time, o) {
    const g = S.grav * 0.6;
    addShot(kind, x, y, (h.x - x) / time, (h.y - y - 0.5 * g * time * time) / time, Object.assign({ g }, o));
  }

  function doAttack(name) {
    const a = S.a, h = nearestHand(a.x, a.y), y = a.y - 60 * a.size;
    if (name === 'paint' || name === 'mug') {
      lob(name, a.x, y, h, rnd(0.9, 1.15), { dmg: name === 'mug' ? 10 : 8, r: 22 });
      if (G.level >= 5) setTimeout(() => S && S.a === a && a.state === 'ground' && lob(name, a.x, y, h, 1.2, { dmg: 8, r: 22 }), 250);
      Sound.play('throw');
    } else if (name === 'rant') {
      mood('rant', 1.2); Sound.play('yelp');
      for (let i = 0; i < 3; i++) S.marks.push({ kind: 'word', t: i * 0.28 });
    } else if (name === 'whistle') {
      Sound.play('fly'); pop('Guards!', a.x, a.y - 150, 34); S.troopT = 0.2;
    }
  }

  function step(b, dt, half) { // shared falling and bouncing; returns the hardest bump speed
    b.vy += S.grav * dt;
    b.x += b.vx * dt; b.y += b.vy * dt; b.rot += (b.vr || 0) * dt;
    let bump = 0;
    const ground = FLOOR - half;
    const left = Math.max(L + half * 0.6, b.kind === 'adolf' ? S.minX : 0), right = R - half * 0.6;
    if (b.x < left || b.x > right) { bump = Math.abs(b.vx); b.x = clamp(b.x, left, right); b.vx *= -Math.max(0.6, S.bounce); b.vr *= -1; }
    if (b.y < half + 20 && b.vy < 0) { bump = Math.max(bump, Math.abs(b.vy)); b.y = half + 20; b.vy *= -0.5; }
    if (b.y > ground) {
      if (b.vy > 260) bump = Math.max(bump, b.vy);
      b.y = ground; b.vy = b.vy > 260 ? -b.vy * S.bounce : 0; b.vx *= b.vy ? 0.82 : Math.pow(0.01, dt); b.vr *= 0.6;
      b.grounded = !b.vy;
    } else b.grounded = false;
    return bump;
  }

  function updateAdolf(dt) {
    const a = S.a;
    a.t += dt; a.calmDown -= dt; a.flash -= dt; a.pie -= dt * 0.35; a.squash += (0 - a.squash) * Math.min(1, dt * 12);
    a.moodT -= dt; if (a.moodT <= 0 && a.state !== 'held') a.mood = G.fin ? 'dizzy' : a.hp < a.max * 0.2 ? 'scared' : 'calm';
    a.hideLegs = a.state === 'base' || a.state === 'ride';
    const half = 105 * a.size;
    if (a.state === 'launched') { a.x += a.vx * dt; a.y += a.vy * dt; a.rot += 16 * dt; a.size *= Math.pow(0.28, dt); return; }
    if (a.state === 'held') return;
    if (a.state === 'ride') {
      const r = S.ride; a.x = r.x; a.y = r.y - RIDES[r.type].seat; a.rot = 0;
    } else if (a.state === 'base') {
      const b = S.base; a.x = b.x + b.winX; a.y = b.y + b.winY + 34 + (b.peek > 0 ? 0 : 130); a.rot = 0;
    } else if (a.state === 'air') {
      const bump = step(a, dt, half);
      a.thrown -= dt;
      if (bump > 420) {
        a.squash = 0.2; Sound.play('thud'); G.shake = Math.max(G.shake, Math.min(0.5, bump / 4000));
        if (a.thrown > 0 && !G.fin && a.thud < 3) {
          a.thud++;
          damage(a, clamp(bump / 80, 4, 24) * (a.throwMult || 1) / a.thud, a.vx, a.vy, 'throw', a.x, a.y);
          burst(a.x, a.y + 60, 6, 'puff', '#fff', 300);
        }
      }
      if (a.grounded && Math.abs(a.vx) < 160) { a.state = 'ground'; a.stun = G.fin ? 9 : 0.75; a.rot = 0; a.vr = 0; a.vx = 0; a.thrown = 0; }
    } else { // on the ground
      if (!a.pinch) a.rot *= Math.pow(0.001, dt);
      a.y = FLOOR - half;
      a.stun -= dt;
      if (a.stun > 0 || G.fin || a.pinch) { a.vx = 0; a.wind = 0; return; }
      const speed = (130 + G.level * 12) * (S.tw.speed || 1) * (a.angry ? 1.35 : 1), h = nearestHand(a.x, a.y);
      if (S.base) { // run back inside
        const door = S.base.x + S.base.doorX;
        a.vx = Math.sign(door - a.x) * speed * 1.25;
        if (Math.abs(door - a.x) < 20) { a.state = 'base'; a.vx = 0; S.base.peek = 0; S.base.peekT = 2; return; }
      } else {
        if (Math.abs(a.goal - a.x) < 20) a.goal = rnd(Math.max(S.minX + 20, L + 120), R - 120);
        a.vx = a.wind > 0 ? 0 : Math.sign(a.goal - a.x) * speed;
      }
      a.x += a.vx * dt;
      a.hop -= dt;
      if (a.hop <= 0 && !S.base && Math.hypot(h.x - a.x, h.y - a.y) < 260) { // jump out of the way
        a.hop = rnd(1.8, 4); a.state = 'air'; a.vy = -rnd(700, 1000); a.vx = Math.sign(a.x - h.x || 1) * rnd(260, 480); a.vr = 0; mood('scared', 0.6);
      }
    }
    // attacks: a short wind-up with a warning, then the attack
    if (G.fin || G.screen !== 'play' || a.state === 'air' || a.pinch) return;
    if (a.state === 'base' && S.base.peek <= 0) { a.wind = 0; return; }
    if (a.wind > 0) { a.wind -= dt; if (a.wind <= 0) doAttack(a.next); return; }
    a.atk -= dt * (S.ride ? 0.55 : 1);
    if (a.atk <= 0) {
      a.atk = S.def.rate * rnd(0.75, 1.2) * (a.angry ? 0.65 : 1); a.wind = 0.6; a.next = pick(S.def.attacks);
      if (a.next === 'whistle' && S.soldiers.length >= S.def.cap) a.next = 'paint';
      mood(a.next === 'rant' ? 'rant' : 'wind', 0.7); Sound.play('warn');
    }
  }

  function updateBase(dt) {
    const b = S.base; if (!b) return;
    b.shake = Math.max(0, b.shake - dt * 4);
    if (S.a.state !== 'base') return;
    if (b.peek > 0) b.peek -= dt;
    else if ((b.peekT -= dt) <= 0) { b.peek = 2.4; b.peekT = rnd(1.6, 3); S.a.atk = Math.min(S.a.atk, 0.5); say('peek'); }
  }

  function updateRide(dt) {
    const r = S.ride; if (!r) return;
    r.t += dt; r.shake = Math.max(0, r.shake - dt * 4);
    const h = nearestHand(r.x, r.y);
    if (r.type === 'tank' || r.type === 'mech') {
      r.x += r.dir * (r.type === 'tank' ? 90 : 60) * dt;
      if (r.x < at(0.42)) r.dir = 1; if (r.x > R - 190) r.dir = -1;
      r.x = clamp(r.x, L + 190, R - 180);
    } else if (r.type === 'plane') {
      r.x += r.dir * 270 * dt; r.y = Math.max(270, TOP + 190) + Math.sin(r.t * 1.7) * 60;
      if (r.x < L + 170) r.dir = 1; if (r.x > R - 170) r.dir = -1;
    }
    if (G.screen !== 'play') return;
    if (r.type === 'rocket') {
      r.mt -= dt;
      if (r.mode === 'aim') {
        r.x += ((r.dir < 0 ? R - 190 : L + 190) - r.x) * Math.min(1, dt * 3);
        if (r.mt > 0.45) r.y += (clamp(h.y, 180, FLOOR - 70) - r.y) * Math.min(1, dt * 2.4);
        if (r.mt <= 0) { r.mode = 'dash'; Sound.play('fly'); r.struck = false; }
      } else {
        r.x += r.dir * 1500 * dt;
        if (!r.struck) for (const q of handList) if (Math.hypot(q.x - r.x, q.y - r.y) < 120) { r.struck = true; hurtHand(q, 16); }
        if (r.x < L + 170 || r.x > R - 170) { r.x = clamp(r.x, L + 170, R - 170); r.dir *= -1; r.mode = 'aim'; r.mt = 2.6; G.shake = 0.4; Sound.play('thud'); }
      }
      return;
    }
    r.slam = Math.max(0, r.slam - dt);
    r.atk -= dt;
    if (r.atk > 0) return;
    if (r.type === 'tank') { r.atk = 2.6; S.marks.push({ kind: 'shell', t: 0.8, x: h.x, y: h.y }); Sound.play('warn'); }
    if (r.type === 'plane') { r.atk = 0.95; addShot('bomb', r.x, r.y + 40, r.dir * 90, 60, { g: S.grav * 0.28, r: 22, dmg: 12 }); }
    if (r.type === 'mech') {
      if (Math.random() < 0.5) { r.atk = 2.6; r.slam = 1; S.marks.push({ kind: 'slam', t: 1, x: h.x, y: h.y, r: 150 }); Sound.play('warn'); }
      else { r.atk = 3.4; for (let i = 0; i < 3; i++) addShot('missile', r.x - 60 + i * 60, r.y - 90, rnd(-260, 260), -420, { home: 1, r: 20, dmg: 10, life: 5.5 }); Sound.play('fly'); }
    }
  }

  function updateMarks(dt) { // delayed attacks that were announced on screen
    for (const m of S.marks) {
      m.t -= dt;
      if (m.t > 0 || G.screen !== 'play') continue;
      m.done = true;
      if (m.kind === 'word' && S.a.state !== 'held' && S.a.state !== 'launched' && !G.fin) {
        const y = S.a.y - 60 * S.a.size;
        aimed('word', S.a.x, y, nearestHand(S.a.x, y), 430, { text: pick(LINES.words), r: 34, dmg: 9 });
      }
      if (m.kind === 'shell' && S.ride) { aimed('shell', S.ride.x, S.ride.y - 34, m, 1050, { r: 24, dmg: 15 }); Sound.play('boom'); S.ride.shake = 0.6; }
      if (m.kind === 'slam' && S.ride) explode(m.x, m.y, m.r * 0.8, 18, false);
    }
    S.marks = S.marks.filter(m => !m.done);
  }

  function spawnTroops(dt) {
    const d = S.def;
    if (!d.troops || G.fin) return;
    S.troopT -= dt;
    if (S.troopT > 0) return;
    S.troopT = rnd(2.4, 4.2);
    if (S.soldiers.filter(s => s.type !== 'turret').length >= d.cap + (S.a.angry ? 1 : 0)) return;
    const type = pick(d.troops);
    if (type === 'medic' && S.soldiers.some(s => s.type === 'medic')) return;
    if (type === 'para') S.soldiers.push(makeSoldier('para', rnd(at(0.25), at(0.9)), 60));
    else S.soldiers.push(makeSoldier(type, S.base ? S.base.x + S.base.doorX : W + 40, FLOOR - 55));
  }

  function updateSoldier(s, dt) {
    s.t += dt; s.flash -= dt; s.walking = false;
    if (s.held) return;
    const h = nearestHand(s.x, s.y);
    if (s.type !== 'turret') {
      if (s.chute) {
        s.y += 105 * dt; s.x += Math.sin(s.t * 2) * 30 * dt; s.rot = Math.sin(s.t * 2) * 0.12;
        if (s.y >= FLOOR - 55) { s.chute = false; s.y = FLOOR - 55; s.post = s.x; }
      } else if (s.air) {
        s.thrown -= dt;
        const bump = step(s, dt, 55);
        if (bump > 500) { Sound.play('thud'); if (s.thrown > 0 || bump > 1000) { s.hp -= bump / 70; if (s.hp <= 0) return breakSoldier(s); } }
        if (s.grounded && Math.abs(s.vx) < 120) { s.air = false; s.rot = 0; s.thrown = 0; s.wait = 1.2; s.post = clamp(s.x, L + 120, R - 120); }
        return;
      } else {
        s.rot *= Math.pow(0.001, dt);
        if (s.type === 'medic') s.post = clamp(S.a.x + 90, L + 100, R - 60);
        if (Math.abs(s.post - s.x) > 8) { s.x += Math.sign(s.post - s.x) * 150 * dt; s.walking = true; }
        if (s.type === 'medic') {
          s.aim = S.a.x < s.x ? Math.PI : 0;
          if (Math.abs(S.a.x - s.x) < 190 && S.a.hp > 0 && S.a.state !== 'held' && S.a.hp < S.a.max) {
            S.a.hp = Math.min(S.a.max, S.a.hp + 5 * dt); s.healing = true;
          } else s.healing = false;
          return;
        }
      }
    }
    if (G.screen !== 'play' || G.fin) return;
    const locked = s.warn > 0 && s.warn < 0.28;   // stops tracking just before firing, so you can dodge
    if (!locked) s.aim = Math.atan2(h.y - s.y, h.x - s.x);
    if (s.warn > 0) {
      s.warn -= dt;
      if (s.warn <= 0) {
        if (s.type === 'bomber') lob('grenade', s.x, s.y - 30, h, 1.2, { r: 19, dmg: 13, fuse: 2 });
        else {
          const n = s.type === 'turret' ? 3 : 1;
          for (let i = 0; i < n; i++) addShot('bullet', s.x + Math.cos(s.aim) * 50, s.y - 8 + Math.sin(s.aim) * 50, Math.cos(s.aim + (i - (n - 1) / 2) * 0.12) * 680, Math.sin(s.aim + (i - (n - 1) / 2) * 0.12) * 680, { r: 13, dmg: 7 });
          Sound.play('gun');
        }
        s.wait = rnd(1.5, 2.9) * Math.max(0.65, 1 - G.level * 0.025);
      }
    } else if (!s.walking && (s.wait -= dt) <= 0) s.warn = 0.85;
  }

  function updateShots(dt) {
    for (const s of S.shots) {
      s.t += dt; s.life -= dt; s.vy += s.g * dt;
      if (s.home && s.t > 0.45) {
        const h = nearestHand(s.x, s.y), d = Math.hypot(h.x - s.x, h.y - s.y) || 1, k = Math.min(1, dt * 2.6);
        s.vx += ((h.x - s.x) / d * 430 - s.vx) * k; s.vy += ((h.y - s.y) / d * 430 - s.vy) * k;
      }
      s.x += s.vx * dt; s.y += s.vy * dt;
      s.rot = s.kind === 'paint' || s.kind === 'mug' || s.kind === 'grenade' ? s.rot + 7 * dt : Math.atan2(s.vy, s.vx);
      if (s.kind === 'bomb') s.rot = Math.PI;
      const bang = s.kind === 'bomb' || s.kind === 'grenade' || s.kind === 'shell' || s.kind === 'missile';
      const end = () => { s.dead = true; if (bang) explode(s.x, s.y, 105, s.dmg, s.friendly); else burst(s.x, s.y, 4, 'puff', '#fff', 200); };
      if (s.friendly) {
        const e = targets().find(q => isFoe(q) && gap(q, s.x, s.y) < s.r + 8);
        if (e) {
          if (!bang) { G.combo++; G.comboT = 2.4; damage(e, s.dmg, s.vx * 0.5, -320, 'return', s.x, s.y); }
          end(); continue;
        }
      } else {
        const h = handList.find(q => Math.hypot(q.x - s.x, q.y - s.y) < clamp(q.size * 0.5, 38, 75) + s.r);
        if (h && (G.safe <= 0 || bang)) { if (bang) { end(); } else { hurtHand(h, s.dmg); end(); } continue; }
      }
      if (s.kind === 'grenade' && !s.friendly) {
        if (s.y > FLOOR - s.r && s.vy > 0) { s.y = FLOOR - s.r; s.vy *= -0.45; s.vx *= 0.6; }
        if (s.t > s.fuse) { end(); continue; }
      } else if (s.y > FLOOR) { end(); continue; }
      if (s.life <= 0 || s.x < -90 || s.x > W + 90 || s.y < -400) s.dead = true;
    }
    S.shots = S.shots.filter(s => !s.dead);
    for (const k of S.corks) {
      k.t += dt; k.x += k.vx * dt; k.y += k.vy * dt;
      const e = targets().find(q => gap(q, k.x, k.y) < 26);
      const foe = S.shots.find(q => !q.friendly && q.kind !== 'word' && Math.hypot(q.x - k.x, q.y - k.y) < q.r + 24);
      if (foe) { foe.dead = k.dead = true; burst(foe.x, foe.y, 5, 'puff', '#fff', 240); G.score += 20; Sound.play('pop'); }
      else if (e) {
        k.dead = true;
        strike('shoot', e, 3.6, k.vx * 0.16, -130, k.x, k.y);
        burst(k.x, k.y, 2, 'chip', '#d69a5c', 260);
      } else if (k.t > 1.4 || k.y > FLOOR) k.dead = true;
    }
    S.corks = S.corks.filter(k => !k.dead);
  }

  // Things you threw hit whatever they fly into.
  function thrownHits() {
    const flying = [S.a, ...S.soldiers, ...S.props].filter(b => b.thrown > 0 && !b.held && !b.dead);
    for (const b of flying) {
      const v = Math.hypot(b.vx, b.vy);
      if (v < 260) continue;
      for (const e of targets()) {
        if (e === b || !isFoe(e) || e.held || b.dead) continue;
        const p = centre(b);
        if (gap(e, p.x, p.y) > b.r * 0.8) continue;
        const heavy = b.type === 'anvil' ? 28 : b.type === 'pie' ? 15 : b.type === 'duck' ? 10 : 17;
        const mult = b.throwMult || 1;
        damage(e, heavy * mult, b.vx * 0.6, -340, 'throw', p.x, p.y);
        impact(p.x, p.y); Sound.play(b.type === 'pie' ? 'slap' : 'punch');
        if (b.type === 'pie' && e.kind === 'adolf') { e.pie = 2; pop('Pie!', e.x, e.y - 150, 50, C.marigold); }
        if (b.kind === 'soldier') { b.hp -= 14; if (b.hp <= 0) breakSoldier(b); }
        if (b === S.a) { if (!G.fin) damage(b, 9 * mult, -b.vx * 0.5, -360, 'throw', b.x, b.y); b.thrown = 0; }
        if (b.type === 'pie') { b.dead = true; burst(p.x, p.y, 10, 'puff', '#fff6df', 420); }
        else { b.vx *= b.type === 'duck' ? -1.05 : -0.4; b.vy = -320; if (b.type !== 'duck') b.thrown = 0; }
        break;
      }
    }
    S.props = S.props.filter(p => !p.dead);
  }

  function updateExtras(dt) {
    const luck = 1 + 0.3 * up('lucky');
    if (G.screen === 'play' && !G.fin) {
      if ((S.giftT -= dt * luck) <= 0) {
        S.giftT = rnd(10, 15);
        const low = G.hp < G.maxHp * 0.5;
        S.balloons.push({ kind: 'balloon', gift: low && Math.random() < 0.65 ? 'heart' : pick(['heart', 'giant', 'slow', 'bubble']), x: rnd(at(0.12), at(0.85)), y: FLOOR + 20, r: 46, t: 0 });
      }
      if ((S.propT -= dt * luck) <= 0) {
        S.propT = S.tw.props || rnd(8, 13);
        const type = pick(['pie', 'anvil', 'duck', 'pie']);
        S.props.push({ kind: 'prop', type, x: rnd(at(0.12), at(0.88)), y: 40, vx: 0, vy: 0, rot: 0, vr: rnd(-1, 1), r: 42, t: 0, thrown: 0.01, life: 16 });
      }
    }
    for (const b of S.balloons) { b.t += dt; b.y -= 95 * dt; b.x += Math.sin(b.t * 2) * 34 * dt; }
    S.balloons = S.balloons.filter(b => b.y > -120);
    for (const p of S.props) {
      p.t += dt; p.life -= dt;
      if (p.held) { p.life = Math.max(p.life, 4); continue; }
      p.thrown -= dt;
      const fall = p.vy;
      if (step(p, dt, 28) > 500) { Sound.play('thud'); if (p.type === 'duck') { p.vy = -fall * 0.8; Sound.play('yelp'); } }
      if (p.grounded) p.rot *= Math.pow(0.01, dt);
      // an anvil falling on his head needs no help from you
      if (p.type === 'anvil' && fall > 500 && adolfOpen() && gap(S.a, p.x, p.y) < 30 && p.thrown <= 0 && !p.done) { p.done = true; damage(S.a, 16, 0, -100, 'prop', S.a.x, S.a.y - 90); p.vy = -300; }
    }
    S.props = S.props.filter(p => p.life > 0);
    for (const f of S.fx) { f.t += dt; f.x += f.vx * dt; f.y += f.vy * dt; if (f.kind === 'chip' || f.kind === 'spring' || f.kind === 'star') f.vy += 1400 * dt; f.rot += dt * 6; }
    S.fx = S.fx.filter(f => f.t < f.life);
    for (const p of S.pops) { p.t += dt; p.y -= 55 * dt; }
    S.pops = S.pops.filter(p => p.t < 0.95);
    if (S.say) { S.say.t += dt; if (S.say.t > 2) S.say = null; }
  }

  /* ================= finishing blow, winning, losing ================= */

  function startFinish() {
    if (G.screen !== 'play') { S.a.hp = S.a.max; return; } // the start screen puppet never gives up
    G.fin = { t: 5, launched: 0, dist: 0 };
    S.shots = []; S.marks = []; S.pops = []; S.a.mood = 'dizzy';
    [...S.soldiers].forEach(breakSoldier);
    if (S.base) { const b = S.base; if (S.a.state === 'base') breakBase(); else S.base = null, burst(b.x, b.y - 100, 20, 'puff', '#fff', 600); }
    banner('Finish him!', 'One last hit. Make it a big one.', 2.4);
    say('last', true); Sound.play('win');
  }
  function launch(move, dmg) {
    const a = S.a;
    G.fin.launched = 0.001;
    G.fin.dist = Math.round((dmg * 9 + new Set(G.recent).size * 45 + rnd(0, 60)) * 10);
    handList.forEach(h => { if (h.held === a) h.held = null; letGo(h); });
    a.held = null; a.state = 'launched'; a.mood = 'scared';
    a.vx = (a.x > W / 2 ? -1 : 1) * rnd(120, 320); a.vy = -820;
    G.shake = 1; Sound.play('punch'); Sound.play('fly');
    impact(a.x, a.y); burst(a.x, a.y, 20, 'star', C.marigold, 800);
    G.score += G.fin.dist;
  }
  function updateFinish(dt) {
    const f = G.fin;
    if (f.launched) {
      f.launched += dt;
      if (f.launched > 1.5) win();
    } else if ((f.t -= dt) <= 0) { pop('He fainted', S.a.x, S.a.y - 140, 44); f.launched = 0.6; f.t = 99; }
  }

  function win() {
    const ratio = G.hp / G.maxHp, stars = ratio > 0.7 ? 3 : ratio > 0.35 ? 2 : 1, dist = G.fin.dist;
    G.fin = null;
    store.best = Math.max(store.best, G.score);
    if (G.endless) store.wave = Math.max(store.wave, G.endless);
    else {
      store.stars[G.level] = Math.max(store.stars[G.level] || 0, stars);
      store.open = Math.max(store.open, Math.min(LEVELS.length, G.level + 2));
    }
    save();
    const last = !G.endless && G.level === LEVELS.length - 1;
    $('winTitle').textContent = G.endless ? `Wave ${G.endless} cleared` : last ? 'You beat every level' : `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)} Level cleared`;
    $('winText').textContent = (dist ? `He flew ${dist.toLocaleString()} metres. ` : 'He fainted before the last hit. ') +
      `Score ${G.score.toLocaleString()}.` + (last ? ' The endless show is next.' : '');
    dealCards();
    show('upgrade');
  }
  function dealCards() {
    const pool = Object.keys(PRIZES).filter(k => up(k) < 3).sort(() => Math.random() - 0.5).slice(0, 3);
    const box = $('cards');
    box.replaceChildren();
    const card = (title, body, act) => {
      const b = document.createElement('button');
      b.dataset.dwell = '';
      b.append(Object.assign(document.createElement('b'), { textContent: title }), Object.assign(document.createElement('span'), { textContent: body }));
      b.onclick = act;
      box.append(b);
    };
    for (const k of pool) card(PRIZES[k][0] + (up(k) ? ' ' + (up(k) + 1) : ''), PRIZES[k][1], () => { store.up[k] = up(k) + 1; save(); Sound.play('pop'); next(); });
    if (!pool.length) card('Keep going', 'You own every prize.', next);
  }
  function next() {
    if (G.endless) startEndless(G.endless + 1);
    else if (G.level + 1 < LEVELS.length) startLevel(G.level + 1, true);
    else startEndless(1);
  }
  function lose() {
    G.hp = 0; Sound.play('lose');
    G.mercy = Math.min(4, G.mercy + 1);
    store.best = Math.max(store.best, G.score);
    if (G.endless) store.wave = Math.max(store.wave, G.endless - 1);
    save();
    const left = Math.round(100 * S.a.hp / S.a.max);
    $('loseText').textContent = G.endless
      ? `You reached wave ${G.endless} with ${G.score.toLocaleString()} points. Best: ${store.wave} waves cleared.`
      : `${S.def.name}: he had ${left}% health left. ${S.def.tip} Your hands get ${15 * G.mercy} extra health next try.`;
    show('lose');
  }

  /* ================= starting things ================= */

  function reset(keepScore) {
    handList.forEach(h => { h.held = null; h.pinch = null; });
    G.maxHp = HAND_HEALTH + 25 * up('hp') + 15 * G.mercy;
    G.hp = G.maxHp;
    if (!keepScore) G.score = 0;
    Object.assign(G, { combo: 0, comboT: 0, recent: [], slow: 0, giant: 0, bubble: 0, safe: 1, shake: 0, hurt: 0, fin: null, noHands: 0 });
    G.used.clear();
  }
  function startLevel(i, keepScore) {
    if (i !== G.level || G.endless) G.mercy = 0;
    G.level = i; G.endless = 0;
    reset(keepScore);
    S = makeStage(LEVELS[i]);
    show('play');
    banner(`${i + 1}. ${LEVELS[i].name}`, LEVELS[i].tip, 3.6);
    if (S.ride) say('ride', true);
  }
  function startEndless(wave) {
    G.mercy = 0;
    G.level = Math.min(9, 2 + Math.floor(wave / 2)); G.endless = wave;
    const hp = G.hp;
    reset(wave > 1);
    if (wave > 1) G.hp = Math.min(G.maxHp, hp + 45);
    const twist = pick(TWISTS.filter(t => t.name !== (S && S.tw.name)));
    const def = { name: twist.name, tip: twist.tip, twist, hp: 120 + wave * 22, set: pick(['town', 'hall', 'field', 'night', 'snow', 'rust']),
                  attacks: ['paint', 'rant', 'mug', 'whistle'].sort(() => Math.random() - 0.5).slice(0, 3), rate: Math.max(1.4, 3 - wave * 0.12),
                  troops: twist.troops || ['rifle', 'para', 'bomber', 'shield', 'medic'].sort(() => Math.random() - 0.5).slice(0, 3), cap: Math.min(5, 1 + Math.ceil(wave / 2)) };
    const roll = Math.random();
    if (roll < 0.3) def.base = { hp: 120 + wave * 20, turrets: wave > 3 ? 2 : 1 };
    else if (roll < 0.7) def.ride = { type: pick(['tank', 'plane', 'rocket', 'mech']), hp: 100 + wave * 22 };
    S = makeStage(def);
    show('play');
    banner(`Wave ${wave}: ${twist.name}`, twist.tip, 3.2);
  }
  function attract() {
    G.level = 0; G.endless = 0; reset();
    S = makeStage({ name: '', tip: '', hp: 220, set: 'town', attacks: ['paint'], rate: 9 });
    S.minX = Math.min(W * 0.56, W - 200); S.a.x = W * 0.76; S.a.goal = W * 0.7;
  }

  /* ================= screens and buttons ================= */

  function show(name) {
    G.screen = name; G.shownAt = G.t;
    document.body.dataset.screen = name;
    document.body.classList.toggle('cam', G.cam);
    if (name !== 'play') { G.hurt = 0; $('banner').className = ''; $('nohands').className = ''; }
    Sound.music(name === 'play', G.level);
    if (name === 'levels') listLevels();
    paintMoves();
  }
  let bannerTimer;
  function banner(a, b, secs) {
    const el = $('banner');
    el.children[0].textContent = a; el.children[1].textContent = b; el.className = 'on';
    clearTimeout(bannerTimer); bannerTimer = setTimeout(() => { el.className = ''; }, secs * 1000);
  }
  function listLevels() {
    const ol = $('levelList');
    ol.replaceChildren(...LEVELS.map((l, i) => {
      const li = document.createElement('li'), b = document.createElement('button');
      const head = Object.assign(document.createElement('b'), { textContent: i + 1 });
      if (store.stars[i]) head.append(Object.assign(document.createElement('em'), { textContent: '★'.repeat(store.stars[i]) }));
      b.append(head, Object.assign(document.createElement('small'), { textContent: l.name }));
      b.disabled = i >= store.open;
      b.onclick = () => startLevel(i);
      li.append(b); return li;
    }));
    $('endless').textContent = store.wave ? `Endless show (best: ${store.wave} waves)` : 'Endless show';
  }
  function buildMoves() {
    const nav = $('moves');
    const add = (key, label, pose) => {
      const b = document.createElement('button'), cv = Object.assign(document.createElement('canvas'), { width: 84, height: 84 });
      b.dataset.move = key; b.title = key === 'auto' ? 'Key 0' : 'Key ' + (Object.keys(MOVES).indexOf(key) + 1);
      const x = cv.getContext('2d');
      Art.hand(x, Art.handPoints(pose, 43, 38, pose === 'fist' ? 40 : 30, pose === 'gun' ? 1 : pose === 'nip' ? 0.5 : 0), pose === 'fist' ? 40 : 30);
      b.append(cv, Object.assign(document.createElement('span'), { textContent: label }));
      b.onclick = () => setLock(key === 'auto' ? null : key);
      nav.append(b);
    };
    add('auto', 'Read my hands', 'open');
    for (const k in MOVES) add(k, MOVES[k], POSE_FOR[k]);
  }
  function paintMoves() {
    for (const b of $('moves').children) {
      const k = b.dataset.move;
      b.classList.toggle('on', k === (G.lock || 'auto'));
      b.classList.toggle('used', G.used.has(k) && G.screen === 'play');
      b.style.display = k === 'auto' && !G.cam ? 'none' : '';
    }
  }
  function setLock(m) {
    if (!m && !G.cam) return;
    handList.forEach(h => { if (h.held) release(h, true); letGo(h); });
    G.lock = m; paintMoves();
  }
  const status = (s, bad) => { $('status').textContent = s; $('status').classList.toggle('bad', !!bad); };

  $('playCam').onclick = async () => {
    Sound.wake();
    $('playCam').disabled = true;
    try {
      await Tracker.start(s => status(s));
      G.cam = true; G.lock = null; show('levels');
      status('A black box covers your face before any picture appears. Video stays on this computer.');
    } catch (e) { status(e.message, true); }
    $('playCam').disabled = false;
  };
  $('playMouse').onclick = () => { Sound.wake(); Tracker.stop(); G.cam = false; G.lock = G.lock || 'punch'; show('levels'); };
  $('backTitle').onclick = () => { Tracker.stop(); G.cam = false; G.lock = 'punch'; attract(); show('title'); };
  $('endless').onclick = () => startEndless(1);
  $('retry').onclick = $('restart').onclick = () => G.endless ? startEndless(1) : startLevel(G.level);
  $('toLevels').onclick = $('quit').onclick = () => show('levels');
  $('btnPause').onclick = () => show('pause');
  $('resume').onclick = () => show('play');
  $('zoomOut').onclick = () => setZoom(-0.1);
  $('zoomIn').onclick = () => setZoom(0.1);
  $('btnRig').onclick = () => showRig(!store.rig);
  $('btnSound').onclick = () => { Sound.mute(!Sound.muted); $('btnSound').textContent = Sound.muted ? 'Sound on' : 'Sound off'; };
  $('btnCensor').onclick = () => { Tracker.censorAll = !Tracker.censorAll; $('btnCensor').textContent = Tracker.censorAll ? 'Hide face only' : 'Hide whole picture'; };
  addEventListener('keydown', e => {
    if (e.repeat) return;
    if (e.key === 'Escape' || e.key === 'p') { if (G.screen === 'play') show('pause'); else if (G.screen === 'pause') show('play'); }
    if (e.key === '0') setLock(null);
    const m = Object.keys(MOVES)[+e.key - 1];
    if (m) setLock(m);
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden && G.screen === 'play') show('pause'); });

  /* ================= mouse hand ================= */

  const mouse = { x: 900, y: 450, down: false };
  const mh = { id: 0, x: 900, y: 450, px: 900, py: 450, vx: 0, vy: 0, jab: 0, size: 88, pose: 'fist', lm: Art.handPoints('fist', 900, 450, 88), armed: false, trigger: false, jabT: 0, swipeT: 1, side: 1, rot: 0 };
  addEventListener('pointermove', e => { mouse.x = e.clientX / K; mouse.y = e.clientY / K; });
  stage.addEventListener('pointerdown', e => {
    if (e.button) return;
    Sound.wake(); mouse.x = e.clientX / K; mouse.y = e.clientY / K; mouse.down = true;
    mh.jabT = 0.15; mh.swipeT = 0; mh.side *= -1;
  });
  addEventListener('pointerup', () => { mouse.down = false; });
  function mouseHand(dt) {
    const m = G.lock || 'punch';
    mh.jabT -= dt; mh.swipeT = Math.min(1, mh.swipeT + dt / 0.17);
    const swiping = m === 'slap' && mh.swipeT < 1;
    const ox = swiping ? mh.side * (-150 + 300 * mh.swipeT) : 0;
    mh.px = mh.x; mh.py = mh.y;
    mh.x = mouse.x + ox + (m === 'pinch' ? 42 : 0); mh.y = mouse.y + (m === 'pinch' ? 26 : 0); // pinch with the fingertips at the cursor
    const k = Math.min(1, dt * 30);
    mh.vx += ((mh.x - mh.px) / dt - mh.vx) * k; mh.vy += ((mh.y - mh.py) / dt - mh.vy) * k;
    if (swiping) mh.vx = mh.side * 1750;
    const punching = m === 'punch' && mh.jabT > 0;
    mh.jab = punching ? 6 : 0;
    mh.size = punching ? 118 : 88;
    mh.armed = swiping || punching || (mouse.down && (m === 'punch' || m === 'slap'));
    mh.trigger = mouse.down;
    mh.pose = { punch: 'fist', slap: 'open', flick: mouse.down ? 'pinch' : 'open', grab: mouse.down ? 'fist' : 'open', shoot: 'gun', pinch: mouse.down ? 'pinch' : 'open' }[m];
    let rot = swiping ? mh.side * 0.5 : 0;
    if (m === 'shoot') {
      const t = nearestTarget(mh.x, mh.y, 9999);
      if (t) { const p = centre(t); rot = Math.atan2(p.y - mh.y, p.x - mh.x) + Math.PI / 2; }
    }
    mh.rot += Math.atan2(Math.sin(rot - mh.rot), Math.cos(rot - mh.rot)) * Math.min(1, dt * 18);
    mh.lm = Art.handPoints(m === 'pinch' ? (mouse.down ? 'nip' : 'nipOpen') : mh.pose, mh.x, mh.y, mh.size, mh.rot);
  }

  /* ================= pointing at buttons with your hand ================= */

  let dwellEl = null, dwellT = 0;
  function dwell(dt) {
    let el = null;
    if (G.cam && G.screen !== 'play' && G.t - G.shownAt > 0.8) for (const h of Tracker.hands) {
      const p = h.lm[8], hit = document.elementFromPoint(p.x * K, p.y * K);
      el = el || (hit && hit.closest('[data-dwell]'));
    }
    if (el !== dwellEl) { if (dwellEl) dwellEl.style.removeProperty('--dwell'); dwellEl = el; dwellT = 0; }
    if (!el) return;
    dwellT += dt; el.style.setProperty('--dwell', Math.min(1, dwellT / 1.2));
    if (dwellT > 1.2) { dwellEl = null; dwellT = 0; el.style.removeProperty('--dwell'); el.click(); }
  }

  /* ================= main loop ================= */

  function resize() {
    // The graphics chip is shared with hand tracking, so cap the drawing size.
    const ratio = Math.min(devicePixelRatio || 1, 1.5, 810 / innerHeight);
    for (const cv of [stage, topCanvas]) { cv.width = innerWidth * ratio; cv.height = innerHeight * ratio; }
    K = innerHeight / H; W = innerWidth / K;
    c.setTransform(K * ratio, 0, 0, K * ratio, 0, 0); topLayer.setTransform(K * ratio, 0, 0, K * ratio, 0, 0);
    fitPlay();
  }

  // Where the camera picture sits: the whole picture, never cropped, standing on the floor.
  const picture = { x: 0, y: 0, w: 1600, h: 900 };
  let fitted = '';
  function fitPlay() {
    const v = Tracker.view, shape = v.width / v.height, w = Math.min(W, H * shape) * store.zoom, h = w / shape;
    Object.assign(picture, { w, h, x: (W - w) / 2, y: h < H ? H - h : (H - h) / 2 });
    fitted = [W, shape, store.zoom, G.cam].join();
    L = G.cam ? Math.max(0, picture.x) : 0;
    R = G.cam ? Math.min(W, picture.x + w) : W;
    TOP = G.cam ? Math.max(0, picture.y) : 0;
    if (!S) return;
    S.a.x = clamp(S.a.x, L + 90, R - 90); S.a.goal = clamp(S.a.goal, L + 130, R - 130);
    if (S.base) { const x = R - S.base.w / 2 - 10, d = x - S.base.x; S.base.x = x; S.soldiers.forEach(s => { if (s.type === 'turret') s.x += d; }); }
    if (S.ride) S.ride.x = clamp(S.ride.x, L + 190, R - 190);
    if (G.screen === 'title') S.minX = Math.min(W * 0.56, W - 200);
  }
  function setZoom(step) {
    store.zoom = clamp(Math.round((store.zoom + step) * 10) / 10, 0.6, 1.6);
    save(); fitPlay();
    $('zoomOut').disabled = store.zoom <= 0.6; $('zoomIn').disabled = store.zoom >= 1.6;
  }

  function simulate(real) {
    const dt = real * (G.fin ? 0.65 : 1), foe = dt * (G.slow > 0 ? 0.4 : 1);
    S.t += dt;
    for (const k of ['slow', 'giant', 'safe', 'hurt']) G[k] = Math.max(0, G[k] - dt);
    if (G.comboT > 0 && (G.comboT -= dt) <= 0) G.combo = 0;
    handList.forEach(h => handLogic(h, dt));
    if (G.screen !== 'play' && G.screen !== 'title') return;
    updateAdolf(foe); updateBase(foe); updateRide(foe); updateMarks(foe);
    spawnTroops(foe);
    for (const s of [...S.soldiers]) updateSoldier(s, foe);
    updateShots(foe); thrownHits(); updateExtras(dt);
    if (G.fin) updateFinish(dt);
    if (G.screen === 'title' && S.a.hp < S.a.max) S.a.hp = Math.min(S.a.max, S.a.hp + 14 * dt);
  }

  let last = performance.now(), odd = false;
  function frame(now) {
    const dt = clamp((now - last) / 1000, 0.001, 0.034);
    last = now; G.t += dt;
    tick(dt);
    requestAnimationFrame(frame);
  }
  // Drawing and hand tracking share the graphics chip. With the camera on, draw every
  // second frame (the rules still run at full speed) unless tracking is fast enough.
  const pace = { half: true, tried: false, t: 0, frames: 0, rate: 0 };
  function checkPace(dt) {
    pace.t += dt;
    if (pace.t < 2) return;
    pace.rate = (Tracker.frames - pace.frames) / pace.t;
    pace.t = 0; pace.frames = Tracker.frames;
    if (pace.half && !pace.tried && pace.rate >= 25) pace.half = false;
    else if (!pace.half && pace.rate < 20) { pace.half = true; pace.tried = true; }
  }
  function tick(dt) {
    if (fitted !== [W, Tracker.view.width / Tracker.view.height, store.zoom, G.cam].join()) fitPlay();
    if (G.cam) { Tracker.update(picture); checkPace(dt); }
    const before = handList;
    if (G.cam) handList = Tracker.hands; else { mouseHand(dt); handList = [mh]; }
    for (const h of before) if (!handList.includes(h)) { if (h.held) release(h); if (h.pinch) snapBack(h); } // the camera lost a holding hand
    if (handList.length) { lastHand.x = handList[0].x; lastHand.y = handList[0].y; }
    let live = G.screen === 'play' || G.screen === 'title';
    if (G.screen === 'play' && G.cam && !G.fin) { // the fight waits while no hand is visible
      G.noHands = handList.length ? 0 : G.noHands + dt;
      const waiting = G.noHands > 1.2;
      $('nohands').className = waiting ? 'on' : '';
      if (waiting) live = false;
    }
    if (live) simulate(dt);
    G.shake = Math.max(0, G.shake - dt * 2.6);
    dwell(dt);
    odd = !odd;
    if (G.cam && pace.half && odd) return;
    draw(); drawHands(); hud();
  }

  /* ================= drawing the stage ================= */

  function draw() {
    c.save();
    if (G.cam && Tracker.hasFrame) {
      const p = picture;
      if (p.x > 0 || p.y > 0) { Art.backdrop(c, W); c.lineWidth = 16; c.strokeStyle = C.plum; c.strokeRect(p.x, p.y, p.w, p.h); }
      c.drawImage(Tracker.view, p.x, p.y, p.w, p.h);
      if (Tracker.coveringAll && !Tracker.censorAll) Art.text(c, 'Picture hidden until your face is found', W / 2, Math.max(160, p.y + 60), 22);
    } else Art.backdrop(c, W);
    if (G.shake > 0 && !matchMedia('(prefers-reduced-motion: reduce)').matches) c.translate(rnd(-1, 1) * G.shake * 20, rnd(-1, 1) * G.shake * 14);
    Art.scenery(c, W, FLOOR, S.def.set);

    const a = S.a, look = nearestHand(a.x, a.y);
    // warnings first, under everything
    for (const s of S.soldiers) {
      if (s.warn > 0 && s.type !== 'bomber') {
        c.globalAlpha = s.warn < 0.28 ? 1 : 0.55;
        c.strokeStyle = C.red; c.lineWidth = s.warn < 0.28 ? 8 : 4; c.setLineDash([18, 12]);
        c.beginPath(); c.moveTo(s.x, s.y - 4); c.lineTo(s.x + Math.cos(s.aim) * 1500, s.y - 4 + Math.sin(s.aim) * 1500); c.stroke();
        c.setLineDash([]); c.globalAlpha = 1;
      }
      if (s.healing) { c.strokeStyle = C.mint; c.lineWidth = 7; c.beginPath(); c.moveTo(s.x, s.y); c.lineTo(a.x, a.y); c.stroke(); }
    }
    const r = S.ride;
    for (const m of S.marks) {
      if (m.kind === 'slam') { c.globalAlpha = 0.5; Art.blob(c, m.x, m.y, m.r * (1.5 - 0.5 * (1 - m.t)), m.r * (1.5 - 0.5 * (1 - m.t)), null, 8); Art.blob(c, m.x, m.y, m.r, m.r, C.red, 0); c.globalAlpha = 1; }
      if (m.kind === 'shell' && r) { c.strokeStyle = C.red; c.lineWidth = 8; c.setLineDash([22, 14]); c.beginPath(); c.moveTo(r.x, r.y - 34); c.lineTo(r.x + (m.x - r.x) * 3, r.y - 34 + (m.y - r.y + 34) * 3); c.stroke(); c.setLineDash([]); Art.blob(c, m.x, m.y, 46, 46, null, 8); }
    }
    if (r && r.type === 'rocket' && r.mode === 'aim' && r.mt < 1.4) { c.globalAlpha = r.mt < 0.45 ? 0.5 : 0.25; c.fillStyle = C.red; c.fillRect(0, r.y - 55, W, 110); c.globalAlpha = 1; }

    if (S.base) Art.base(c, S.base);
    if (r) {
      Art.rideBack(c, r);
      Art.adolf(c, a, look);
      Art.rideFront(c, r, Math.atan2(look.y - r.y, look.x - r.x));
    } else if (a.state === 'base') {
      if (S.base.peek > 0) { c.save(); c.beginPath(); c.rect(a.x - 190, 0, 380, S.base.y + S.base.winY + 48); c.clip(); Art.adolf(c, a, look); c.restore(); }
      Art.baseFront(c, S.base);
    } else {
      if (S.base) Art.baseFront(c, S.base);
      Art.adolf(c, a, look);
    }
    if (a.pinch && a.state !== 'launched') Art.stretch(c, anchorOf(a), a.pinch, a.size);
    if (a.wind > 0) Art.text(c, '!', a.x, a.y - 160 * a.size, 70, C.red);
    for (const s of S.soldiers) {
      Art.soldier(c, s);
      if (s.flash > 0) { c.globalAlpha = 0.6; Art.blob(c, s.x, s.y - 10, 38, 48, '#fff', 0); c.globalAlpha = 1; }
      if (s.warn > 0) Art.text(c, '!', s.x, s.y - 88, 40, C.red);
    }
    for (const p of S.props) if (p.life > 2 || Math.sin(p.life * 22) > 0) Art.prop(c, p);
    for (const b of S.balloons) Art.balloon(c, b);
    for (const s of S.shots) Art.shot(c, s);
    for (const k of S.corks) Art.cork(c, k);
    for (const f of S.fx) drawFx(f);
    if (a.state === 'launched' && G.fin && G.fin.launched > 0.9) Art.star(c, clamp(a.x, 60, W - 60), 130, 60 * Math.sin((G.fin.launched - 0.9) / 0.6 * Math.PI), '#fff', G.t * 4);
    if (S.say && a.state !== 'launched' && (a.state !== 'base' || S.base.peek > 0)) drawSay(a);
    for (const p of S.pops) { c.globalAlpha = clamp((0.95 - p.t) * 4, 0, 1); Art.text(c, p.s, p.x, p.y, p.size * (1 + Math.max(0, 0.12 - p.t) * 4), p.fill); }
    c.globalAlpha = 1;
    c.restore();
    if (G.hurt > 0) {
      c.lineWidth = 70; c.strokeStyle = C.red; c.globalAlpha = G.hurt; c.strokeRect(0, 0, W, H); c.globalAlpha = 1;
    }
    Art.awning(c, W);
  }
  function drawFx(f) {
    const k = 1 - f.t / f.life;
    if (f.kind === 'ring') { c.globalAlpha = k; Art.blob(c, f.x, f.y, f.r * (1.15 - k * 0.6), f.r * (1.15 - k * 0.6), f.fill, 8); c.globalAlpha = 1; }
    else if (f.kind === 'pow') { Art.star(c, f.x, f.y, f.r * (1.2 - k * 0.4), C.marigold, f.rot, 6); Art.star(c, f.x, f.y, f.r * 0.55, '#fff', f.rot, 0.01); }
    else if (f.kind === 'line') { c.lineCap = 'round'; c.strokeStyle = C.plum; c.lineWidth = f.r * k + 8; c.beginPath(); c.moveTo(f.x, f.y); c.lineTo(f.x2, f.y2); c.stroke(); c.strokeStyle = f.fill; c.lineWidth = f.r * k; c.stroke(); }
    else if (f.kind === 'star') Art.star(c, f.x, f.y, f.r * k + 3, f.fill, f.rot, 3);
    else if (f.kind === 'puff') { c.globalAlpha = k * 0.85; Art.blob(c, f.x, f.y, f.r * (2 - k), f.r * (2 - k), f.fill, 0); c.globalAlpha = 1; }
    else if (f.kind === 'spring') { c.save(); c.translate(f.x, f.y); c.rotate(f.rot); c.strokeStyle = C.plum; c.lineWidth = 4; c.beginPath(); for (let i = 0; i < 7; i++) c.lineTo(i * 6 - 18, i % 2 ? 9 : -9); c.stroke(); c.restore(); }
    else { c.save(); c.translate(f.x, f.y); c.rotate(f.rot); Art.box(c, -f.r * 0.6, -f.r * 0.4, f.r * 1.2, f.r * 0.8, 2, f.fill, 3); c.restore(); }
  }
  function drawSay(a) {
    c.font = '700 25px "Be Vietnam Pro", sans-serif';
    const w = c.measureText(S.say.s).width + 40, x = clamp(a.x, w / 2 + 14, W - w / 2 - 14), y = clamp(a.y - 190 * a.size, 190, 690);
    Art.poly(c, [[x - 12, y + 20], [x + 14, y + 20], [x + (a.x - x) * 0.5, y + 50]], '#fff', 5);
    Art.box(c, x - w / 2, y - 26, w, 50, 22, '#fff', 5);
    c.fillStyle = '#fff'; c.fillRect(x - 10, y + 14, 21, 9);
    c.fillStyle = C.plum; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(S.say.s, x, y);
  }

  // With the camera on you see your own hands, cut out of the picture and placed in
  // front of the stage. In a fight they share the stage canvas. Only menus need the
  // top layer, where the hands point at buttons.
  // The tracking skeleton: 21 joints, one colour per finger, white for the palm.
  const RIG = [['#ffffff', [0, 5, 9, 13, 17, 0]], ['#ff5a5f', [0, 1, 2, 3, 4]], ['#ffc233', [5, 6, 7, 8]], ['#5fe08a', [9, 10, 11, 12]], ['#4cc9ff', [13, 14, 15, 16]], ['#c88bff', [17, 18, 19, 20]]];
  function drawRig(g, p, size) {
    const w = clamp(size * 0.045, 3, 9);
    g.save();
    g.lineCap = g.lineJoin = 'round';
    for (const [pass, extra] of [['edge', w * 0.9], ['line', 0]]) {
      for (const [colour, path] of RIG) {
        g.strokeStyle = g.fillStyle = pass === 'edge' ? C.plum : colour;
        g.lineWidth = w + extra;
        g.beginPath(); path.forEach((k, i) => i ? g.lineTo(p[k].x, p[k].y) : g.moveTo(p[k].x, p[k].y)); g.stroke();
        for (const k of path) { g.beginPath(); g.arc(p[k].x, p[k].y, w * 1.15 + extra / 2, 0, 7); g.fill(); }
      }
    }
    g.restore();
  }
  const showRig = on => { store.rig = on; save(); $('btnRig').textContent = on ? 'Hide rig' : 'Show rig'; };

  function drawHands() {
    const menu = G.screen !== 'play' && G.screen !== 'title', layer = menu && G.cam;
    put('layer', layer, v => { topCanvas.style.display = v ? 'block' : 'none'; });
    if (menu && !G.cam) return;
    const g = layer ? topLayer : c;
    if (layer) g.clearRect(0, 0, W, H);
    if (G.cam) {
      const v = Tracker.handView, s = picture.w / v.width, ox = picture.x, oy = picture.y;
      if (G.giant > 0 && !menu) {
        for (const h of handList) { // enlarge each hand around its own palm
          const m = h.span * 2.4, big = 1.45, x = h.spot.x * s + ox, y = h.spot.y * s + oy;
          g.drawImage(v, h.spot.x - m, h.spot.y - m, m * 2, m * 2, x - m * s * big, y - m * s * big, m * 2 * s * big, m * 2 * s * big);
        }
      } else g.drawImage(v, ox, oy, v.width * s, v.height * s);
      // Uses the points of the shown camera frame, so the rig sits exactly on the fingers.
      if (store.rig) for (const h of handList) {
        const big = G.giant > 0 && !menu ? 1.45 : 1;
        drawRig(g, h.marks.map(p => ({ x: (h.spot.x + (p.x - h.spot.x) * big) * s + ox, y: (h.spot.y + (p.y - h.spot.y) * big) * s + oy })), h.span * s * big);
      }
    } else if (!(G.screen === 'title' && mouse.x < S.minX - 60 && !mouse.down)) { // over the title buttons the normal cursor is enough
      const k = G.giant > 0 ? 1.45 : 1;
      const points = mh.lm.map(p => ({ x: mh.x + (p.x - mh.x) * k, y: mh.y + (p.y - mh.y) * k }));
      Art.hand(g, points, mh.size * k, mh.hurtT > 0);
      if (store.rig) drawRig(g, points, mh.size * k);
    }
    if (menu) return;
    for (const h of handList) {
      if (G.bubble > 0) { g.globalAlpha = 0.8; g.lineWidth = 6; g.strokeStyle = C.mint; g.beginPath(); g.arc(h.x, h.y, h.size * 1.5, 0, 7); g.stroke(); g.globalAlpha = 1; }
      const ring = h.charge > 0 ? h.charge : h.hot ? h.heat : 0; // flick charge, or a finger too hot to shoot
      if (!ring) continue;
      const p = h.lm[8];
      g.lineCap = 'round'; g.lineWidth = 8; g.strokeStyle = h.hot ? C.red : C.mint;
      g.beginPath(); g.arc(p.x, p.y, 38, -Math.PI / 2, -Math.PI / 2 + ring * 6.28); g.stroke();
    }
  }

  const shown = {};
  const put = (key, v, f) => { if (shown[key] !== v) { shown[key] = v; f(v); } };
  function hud() {
    if (G.screen !== 'play') return;
    const r = S.ride, b = S.base && S.a.state === 'base' ? S.base : null, t = r || b || S.a;
    put('you', Math.round(100 * Math.max(0, G.hp) / G.maxHp), v => { $('youBar').style.width = v + '%'; $('youBar').className = v < 30 ? 'low' : ''; });
    put('him', Math.ceil(100 * t.hp / t.max), v => { $('himBar').style.width = v + '%'; });
    put('name', r ? { tank: 'His tank', plane: 'His plane', rocket: 'His rocket', mech: 'Mecha Adolf' }[r.type] : b ? 'His base' : 'Adolf', v => { $('himName').textContent = v; $('himBar').className = r || b ? 'armour' : ''; });
    const now = (handList.find(h => h.held || h.label) || {}).label || '';
    put('now', now, v => { for (const b of $('moves').children) b.classList.toggle('now', v !== '' && (MOVES[b.dataset.move] || '').startsWith(v)); });
    put('score', G.score, v => { $('score').textContent = v.toLocaleString(); });
    put('combo', G.combo > 1 ? `${G.combo} hits in a row` : '', v => { $('combo').textContent = v; });
  }

  /* ================= go ================= */

  addEventListener('resize', resize);
  resize(); setZoom(0); showRig(store.rig); buildMoves(); attract(); show('title');
  window.Game = { G, pace, LEVELS, store, startLevel, startEndless, tick, mouse, get S() { return S; } }; // handy in the console
  requestAnimationFrame(frame);
})();
