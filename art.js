/* All drawing and sound. No game rules in here. */
(() => {
  const C = { cobalt: '#2340a8', plum: '#2a1238', candy: '#ff6f9c', marigold: '#ffc02e', red: '#e5322d', mint: '#7ad9b8',
              skin: '#f6c9a4', skinDark: '#dd9f78', coat: '#8a6234', coatDark: '#68471f', wood: '#c98a4b' };
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const Art = window.Art = { C };

  /* ---------- small helpers ---------- */
  function blob(c, x, y, rx, ry, fill, line = 5, rot = 0) {
    c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, TAU);
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (line) { c.lineWidth = line; c.strokeStyle = C.plum; c.stroke(); }
  }
  function box(c, x, y, w, h, r, fill, line = 5) {
    c.beginPath(); c.roundRect(x, y, w, h, r);
    c.fillStyle = fill; c.fill();
    if (line) { c.lineWidth = line; c.strokeStyle = C.plum; c.stroke(); }
  }
  function poly(c, pts, fill, line = 5) {
    c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath();
    c.fillStyle = fill; c.fill();
    if (line) { c.lineWidth = line; c.strokeStyle = C.plum; c.lineJoin = 'round'; c.stroke(); }
  }
  function limb(c, x0, y0, x1, y1, w, fill) {
    c.lineCap = 'round';
    c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1);
    c.lineWidth = w + 9; c.strokeStyle = C.plum; c.stroke();
    c.lineWidth = w; c.strokeStyle = fill; c.stroke();
  }
  function star(c, x, y, r, fill, rot = 0, line = 4) {
    const pts = [];
    for (let i = 0; i < 10; i++) {
      const a = rot + i * TAU / 10 - TAU / 4, q = i % 2 ? r * 0.45 : r;
      pts.push([x + Math.cos(a) * q, y + Math.sin(a) * q]);
    }
    poly(c, pts, fill, line);
  }
  function text(c, s, x, y, size, fill = '#fff', align = 'center') {
    c.font = `${size}px Bungee, Impact, sans-serif`;
    c.textAlign = align; c.textBaseline = 'middle'; c.lineJoin = 'round';
    c.lineWidth = Math.max(5, size * 0.24); c.strokeStyle = C.plum; c.strokeText(s, x, y);
    c.fillStyle = fill; c.fillText(s, x, y);
  }
  Object.assign(Art, { blob, box, poly, star, text });

  /* ---------- the puppet ---------- */
  Art.adolf = (c, a, look) => {
    const hurt = 1 - clamp(a.hp / a.max, 0, 1), t = a.t, mood = a.mood;
    c.save();
    c.translate(a.x, a.y);
    c.rotate(a.rot);
    c.scale(a.size * (1 + a.squash), a.size * (1 - a.squash));
    const walk = a.state === 'ground' && Math.abs(a.vx) > 20 ? Math.sin(t * 13) : 0;
    const flail = a.state === 'air' || a.state === 'held' ? Math.sin(t * 26) : 0;

    if (!a.hideLegs) {
      for (const s of [-1, 1]) {
        const kx = s * 18 + (walk * s + flail * 0.8) * 20;
        limb(c, s * 15, 52, kx, 94, 19, C.coatDark);
        box(c, kx - 15 + s * 5, 84, 34, 22, 9, '#33222e');
      }
    }
    // arms
    const up = mood === 'rant' ? 1 : 0;
    for (const s of [-1, 1]) {
      let hx = s * (58 + walk * 5), hy = 34 + walk * s * 14;
      if (flail) { hx = s * 76; hy = -14 + flail * s * 32; }
      if (up) { hx = s * 66; hy = -10 + Math.sin(t * 30 + s) * 12; }
      if (mood === 'wind') { hx = s * 62; hy = s > 0 ? -44 : 26; }
      limb(c, s * 34, 4, hx, hy, 19, C.coat);
      if (s < 0) { // armband with a sulky face on it, nothing else
        const mx = (s * 34 + hx) / 2, my = (4 + hy) / 2;
        blob(c, mx, my, 13, 13, '#fff', 4);
        c.fillStyle = C.plum; c.fillRect(mx - 6, my - 5, 4, 4); c.fillRect(mx + 2, my - 5, 4, 4);
        c.beginPath(); c.arc(mx, my + 8, 5, Math.PI * 1.15, Math.PI * 1.85); c.lineWidth = 3; c.stroke();
      }
      blob(c, hx, hy, 14, 14, C.skin);
    }
    // coat
    poly(c, [[-38, -14], [38, -14], [46, 62], [-46, 62]], C.coat);
    poly(c, [[-13, -14], [13, -14], [0, 22]], '#f3ead6', 4);
    poly(c, [[-5, -12], [5, -12], [7, 18], [0, 26], [-7, 18]], C.plum, 0);
    c.fillStyle = C.plum; c.fillRect(-44, 36, 88, 13);
    box(c, -10, 34, 20, 17, 3, C.marigold, 3);

    // head
    c.save();
    c.translate(0, -58);
    c.rotate(Math.sin(t * 3) * 0.04 + flail * 0.07);
    blob(c, -55, 4, 12, 16, C.skin); blob(c, 55, 4, 12, 16, C.skin);
    blob(c, 0, 0, 55, 57, C.skin);
    if (a.angry) { blob(c, 0, 4, 52, 52, 'rgba(229,50,45,.34)', 0); for (const s of [-1, 1]) blob(c, s * (66 + (t * 60) % 26), -6 - (t * 40) % 20, 9, 7, 'rgba(255,255,255,.8)', 0); }
    if (hurt > 0.2) { blob(c, 34, 18, 13, 9, 'rgba(226,86,110,.55)', 0); }
    if (hurt > 0.5) { blob(c, -36, 22, 14, 10, 'rgba(150,80,170,.5)', 0); }

    const ex = clamp((look.x - a.x) / 60, -6, 6) * Math.cos(a.rot), ey = clamp((look.y - a.y + 58) / 60, -5, 5);
    const dizzy = a.stun > 0 || mood === 'dizzy';
    for (const s of [-1, 1]) {
      if (s < 0 && hurt > 0.4) blob(c, s * 21, -6, 21, 19, '#8e5aa5', 0);
      const squint = s < 0 && hurt > 0.4 ? 0.5 : 1;
      blob(c, s * 21, -6, 15, (mood === 'scared' ? 18 : 14) * squint, '#fff', 4);
      c.lineWidth = 4; c.strokeStyle = C.plum; c.fillStyle = C.plum;
      if (dizzy) {
        c.beginPath();
        c.moveTo(s * 21 - 6, -12); c.lineTo(s * 21 + 6, 0); c.moveTo(s * 21 + 6, -12); c.lineTo(s * 21 - 6, 0);
        c.stroke();
      } else blob(c, s * 21 + ex, -6 + ey * squint, 5.5, 5.5, C.plum, 0);
      c.lineWidth = 8; c.lineCap = 'round';
      c.beginPath();
      const tilt = mood === 'scared' || dizzy ? -8 : 8;
      c.moveTo(s * 10, -24 + tilt * 0.6); c.lineTo(s * 34, -28 - tilt * 0.5); c.stroke();
    }
    blob(c, 0, 8, 9, 11, C.skinDark, 4);
    c.fillStyle = '#20141f'; c.beginPath(); c.roundRect(-12, 17, 24, 14, 3); c.fill();
    // mouth
    const open = mood === 'rant' ? 13 + Math.sin(t * 34) * 5 : mood === 'scared' || flail ? 12 : mood === 'hurt' ? 9 : 0;
    if (open) {
      blob(c, 0, 40, 15, open, '#7c1f33', 4);
      c.fillStyle = '#fff'; c.fillRect(-9, 41 - open, hurt > 0.6 ? 7 : 18, 5);
    } else {
      c.beginPath(); c.arc(0, 48, 12, Math.PI * 1.15, Math.PI * 1.85); c.lineWidth = 5; c.strokeStyle = C.plum; c.stroke();
    }
    // hair: flat side sweep
    c.beginPath();
    c.moveTo(-56, -4); c.quadraticCurveTo(-64, -62, -6, -66); c.quadraticCurveTo(58, -66, 56, -8);
    c.quadraticCurveTo(48, -30, 30, -38); c.quadraticCurveTo(-8, -38, -40, -10 + (hurt > 0.5 ? -10 : 0));
    c.quadraticCurveTo(-34, -30, -24, -38); c.quadraticCurveTo(-48, -32, -56, -4);
    c.fillStyle = '#2b1c22'; c.fill(); c.lineWidth = 4; c.strokeStyle = C.plum; c.stroke();
    if (hurt > 0.5) { // hair sticking up
      c.lineWidth = 6; c.strokeStyle = '#2b1c22';
      for (const i of [-1, 0, 1]) { c.beginPath(); c.moveTo(i * 12, -62); c.lineTo(i * 20 + 5, -84); c.stroke(); }
    }
    if (hurt > 0.3) { // sticking plaster
      c.save(); c.translate(27, -42); c.rotate(0.5); box(c, -18, -7, 36, 14, 6, '#ffd9b0', 3); c.restore();
    }
    if (hurt > 0.72) { // a fine big bump
      blob(c, -20, -66, 15, 17, '#f0808f', 4); blob(c, -24, -72, 4, 4, '#fff', 0);
    }
    if (a.pinch) for (const s of [-1, 1]) { // tears
      const f = (t * 2.4 + (s > 0 ? 0.5 : 0)) % 1;
      blob(c, s * (34 + f * 34), 4 + f * f * 46, 6, 8, '#8fd0ff', 3);
    }
    if (a.pie > 0) {
      c.globalAlpha = Math.min(1, a.pie);
      for (const [x, y, r] of [[-20, -10, 26], [16, -14, 28], [0, 14, 30], [26, 18, 18], [-28, 22, 18]]) blob(c, x, y, r, r * 0.9, '#fff6df', 0);
      c.globalAlpha = 1;
    }
    if (dizzy) for (let i = 0; i < 3; i++) {
      const q = t * 5 + i * TAU / 3;
      star(c, Math.cos(q) * 62, -70 + Math.sin(q) * 15, 12, C.marigold, q, 3);
    }
    c.restore();
    c.restore();
    if (a.flash > 0) {
      c.globalAlpha = a.flash * 3; blob(c, a.x, a.y - 30 * a.size, 80 * a.size, 100 * a.size, '#fff', 0); c.globalAlpha = 1;
    }
  };

  // Skin or coat pulled out between his body and your fingertips.
  Art.stretch = (c, from, p, size) => {
    const d = Math.hypot(p.x - from.x, p.y - from.y) || 1, nx = -(p.y - from.y) / d, ny = (p.x - from.x) / d;
    const wide = 25 * size, tip = Math.max(8, 17 - d * 0.025), waist = Math.max(5, tip * 0.75), mx = (from.x + p.x) / 2, my = (from.y + p.y) / 2 + Math.min(18, d * 0.05);
    c.beginPath();
    c.moveTo(from.x + nx * wide, from.y + ny * wide);
    c.quadraticCurveTo(mx + nx * waist, my + ny * waist, p.x + nx * tip, p.y + ny * tip);
    c.arc(p.x, p.y, tip, Math.atan2(ny, nx), Math.atan2(-ny, -nx), true);
    c.quadraticCurveTo(mx - nx * waist, my - ny * waist, from.x - nx * wide, from.y - ny * wide);
    c.lineJoin = 'round'; c.fillStyle = p.face ? C.skin : C.coat; c.fill();
    c.lineWidth = 5; c.strokeStyle = C.plum; c.stroke();
    if (p.face) blob(c, p.x, p.y, tip * 0.8, tip * 0.8, 'rgba(226,86,110,.6)', 0); // sore red tip
    if (d > 90) { // speed lines for tension
      c.lineWidth = 3; c.globalAlpha = 0.6;
      for (const t of [0.35, 0.5, 0.65]) { const x = from.x + (p.x - from.x) * t, y = from.y + (p.y - from.y) * t + 8; c.beginPath(); c.moveTo(x + nx * waist * 0.6, y + ny * waist * 0.6); c.lineTo(x - nx * waist * 0.6, y - ny * waist * 0.6); c.stroke(); }
      c.globalAlpha = 1;
    }
  };

  /* ---------- wooden toy soldiers ---------- */
  Art.soldier = (c, s) => {
    c.save();
    c.translate(s.x, s.y);
    if (s.chute) {
      c.lineWidth = 3; c.strokeStyle = C.plum;
      c.beginPath(); c.moveTo(-58, -110); c.lineTo(0, -20); c.lineTo(58, -110); c.stroke();
      c.beginPath(); c.arc(0, -108, 64, Math.PI, 0);
      for (let i = 2; i >= -2; i--) c.quadraticCurveTo(i * 25.6 , -124, i * 25.6 - 12.8, -108);
      c.closePath(); c.fillStyle = C.candy; c.fill(); c.lineWidth = 5; c.stroke();
    }
    c.rotate(s.rot);
    if (s.type === 'turret') {
      poly(c, [[-38, 34], [-28, -8], [28, -8], [38, 34]], '#75808f');
      c.save(); c.translate(0, -10); c.rotate(s.aim);
      box(c, 0, -9, 62, 18, 5, '#3d4655'); c.restore();
      blob(c, 0, -10, 25, 23, '#97a3b3');
      if (s.warn > 0) blob(c, 0, -10, 9, 9, C.red, 3);
      c.restore(); return;
    }
    const step = s.walking ? Math.sin(s.t * 14) * 10 : 0;
    limb(c, -10, 26, -11 + step, 48, 13, '#4d5947'); limb(c, 10, 26, 11 - step, 48, 13, '#4d5947');
    const coat = s.type === 'medic' ? '#f4f1ea' : s.type === 'bomber' ? '#a0703c' : '#6f8064';
    box(c, -23, -14, 46, 46, 10, coat);
    c.fillStyle = C.plum; c.fillRect(-21, 14, 42, 7);
    if (s.type === 'medic') { c.fillStyle = C.red; c.fillRect(-4, -9, 8, 22); c.fillRect(-11, -2, 22, 8); }
    blob(c, 0, -32, 23, 22, C.wood);
    c.beginPath(); c.arc(0, -35, 26, Math.PI, 0); c.closePath(); c.fillStyle = s.type === 'medic' ? '#fff' : '#4d5947'; c.fill(); c.lineWidth = 5; c.stroke();
    const f = Math.cos(s.aim) < 0 ? -1 : 1;
    c.fillStyle = C.plum; c.fillRect(f * 5 - 8, -31, 5, 7); c.fillRect(f * 5 + 4, -31, 5, 7);
    blob(c, f * 5, -16, 6, s.held ? 6 : 2.5, '#5e2b1c', 2);
    if (s.type === 'rifle' || s.type === 'para' || s.type === 'shield') {
      c.save(); c.translate(0, 4); c.rotate(s.aim); box(c, 4, -5, 48, 10, 4, '#6b3d20', 4); c.restore();
    } else if (s.type === 'bomber') blob(c, f * 28, -8, 11, 13, '#3f5a3a', 4);
    if (s.type === 'shield' && s.guard > 0) box(c, f * 34 - 10, -44, 20, 92, 7, C.marigold);
    c.restore();
  };

  /* ---------- base, vehicles ---------- */
  Art.base = (c, b) => {
    const { x, y, w, h } = b, hurt = 1 - b.hp / b.max, sh = b.shake * 10;
    c.save();
    c.translate(x + (Math.random() - 0.5) * sh, y);
    poly(c, [[-w / 2, 0], [-w / 2 + 34, -h], [w / 2 - 34, -h], [w / 2, 0]], '#8b94a2');
    c.lineWidth = 3; c.strokeStyle = '#6d7684';
    for (let i = 1; i < 5; i++) { c.beginPath(); c.moveTo(-w / 2 + i * 8, -h * i / 5); c.lineTo(w / 2 - i * 8, -h * i / 5); c.stroke(); }
    box(c, -w / 2 + 16, -h - 26, w - 32, 36, 6, '#6d7684');
    box(c, b.doorX - 38, -104, 76, 104, 8, '#3b2b3f');
    box(c, b.winX - 66, b.winY - 54, 132, 100, 8, '#1e1027');
    text(c, 'ADOLF ONLY', 0, -h - 8, 22, C.marigold);
    c.strokeStyle = C.plum; c.lineWidth = 6;
    const cracks = [[-120, -180, 40], [90, -60, -34], [-60, -70, 30], [130, -190, -30], [10, -120, 36]];
    cracks.slice(0, Math.ceil(hurt * 5)).forEach(([cx, cy, d]) => {
      c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + d, cy + 24); c.lineTo(cx + d * 0.3, cy + 46); c.lineTo(cx + d * 1.3, cy + 78); c.stroke();
    });
    c.restore();
  };
  Art.baseFront = (c, b) => { // sandbags hide the puppet's lower half
    c.save(); c.translate(b.x, b.y);
    for (let i = 0; i < 4; i++) blob(c, b.winX - 54 + i * 36, b.winY + 52, 25, 15, '#d8b274');
    c.restore();
  };
  Art.rideBack = (c, r) => {
    c.save(); c.translate(r.x + (Math.random() - 0.5) * r.shake * 16, r.y);
    if (r.type === 'plane' || r.type === 'rocket') c.scale(r.dir, 1);
    if (r.type === 'mech') {
      const st = Math.sin(r.t * 4) * 12;
      limb(c, -60, 90, -74 + st, 178, 44, '#5c6879'); limb(c, 60, 90, 74 - st, 178, 44, '#5c6879');
      box(c, -122 + st, 162, 92, 36, 10, '#3d4655'); box(c, 30 - st, 162, 92, 36, 10, '#3d4655');
    }
    c.restore();
  };
  Art.rideFront = (c, r, aim) => {
    c.save(); c.translate(r.x + (Math.random() - 0.5) * r.shake * 16, r.y);
    const hurt = 1 - r.hp / r.max;
    if (r.type === 'tank') {
      c.save(); c.translate(0, -34); c.rotate(aim); box(c, 30, -13, 128, 26, 8, '#4c5a45'); c.restore();
      box(c, -70, -64, 140, 64, 20, '#6f8064'); box(c, -128, -12, 256, 56, 16, '#5c6c52');
      box(c, -138, 28, 276, 44, 22, '#3b3340');
      for (let i = 0; i < 6; i++) blob(c, -108 + i * 43, 50, 15, 15, '#97a3b3', 4);
    } else if (r.type === 'plane') {
      c.scale(r.dir, 1);
      poly(c, [[-150, -46], [-104, -8], [-150, 6]], C.red);
      c.beginPath(); c.moveTo(-150, 0); c.quadraticCurveTo(-30, -38, 100, -28); c.quadraticCurveTo(148, -6, 100, 32); c.quadraticCurveTo(-30, 46, -150, 0);
      c.fillStyle = '#d9574b'; c.fill(); c.lineWidth = 6; c.strokeStyle = C.plum; c.stroke();
      box(c, -54, 6, 120, 22, 10, C.marigold);
      const q = Math.abs(Math.sin(r.t * 40)) * 62 + 8; blob(c, 138, 2, 7, q, 'rgba(255,255,255,.75)', 3); blob(c, 134, 2, 13, 13, C.plum, 0);
    } else if (r.type === 'rocket') {
      c.scale(r.dir, 1);
      if (r.mode === 'dash' || Math.random() < 0.6) poly(c, [[-128, -22], [-190 - Math.random() * 60, 0], [-128, 22]], C.marigold, 0);
      poly(c, [[-90, -20], [-146, -66], [-132, 0], [-146, 66], [-90, 20]], C.red);
      c.beginPath(); c.moveTo(-128, -34); c.lineTo(60, -38); c.quadraticCurveTo(138, -24, 164, 0); c.quadraticCurveTo(138, 24, 60, 38); c.lineTo(-128, 34); c.closePath();
      c.fillStyle = '#f2efe6'; c.fill(); c.lineWidth = 6; c.strokeStyle = C.plum; c.stroke();
      c.fillStyle = C.red; c.beginPath(); c.moveTo(94, -33); c.quadraticCurveTo(140, -20, 162, 0); c.quadraticCurveTo(140, 20, 94, 33); c.fill();
      text(c, 'OOPS', -24, 2, 32, C.marigold);
    } else {
      for (const s of [-1, 1]) {
        const hy = 40 + Math.sin(r.t * 3 + s) * 20 - (r.slam > 0 ? 130 : 0);
        limb(c, s * 116, -40, s * 168, hy, 38, '#5c6879'); blob(c, s * 170, hy + 12, 40, 38, '#97a3b3');
      }
      box(c, -122, -86, 244, 188, 26, '#7c899b');
      box(c, -96, 2, 192, 74, 12, '#3d4655');
      for (let i = 0; i < 5; i++) box(c, -82 + i * 34, 14, 26, 48, 5, Math.sin(r.t * 6 + i) > 0 ? C.red : C.marigold, 3);
      c.fillStyle = '#20141f'; c.beginPath(); c.roundRect(-42, -30, 84, 24, 6); c.fill();
    }
    if (hurt > 0.45) { c.lineWidth = 6; c.strokeStyle = C.plum; c.beginPath(); c.moveTo(-40, -24); c.lineTo(-12, 0); c.lineTo(-28, 16); c.lineTo(6, 36); c.stroke(); }
    c.restore();
  };

  /* ---------- flying things ---------- */
  Art.shot = (c, s) => {
    c.save(); c.translate(s.x, s.y);
    if (s.friendly) blob(c, 0, 0, s.r + 13, s.r + 13, 'rgba(122,217,184,.45)', 0);
    if (s.kind === 'word') { c.rotate(Math.sin(s.t * 9) * 0.12); text(c, s.text, 0, 0, 34, s.friendly ? C.mint : C.candy); c.restore(); return; }
    c.rotate(s.rot);
    if (s.kind === 'bullet') { blob(c, 0, 0, 16, 10, s.friendly ? C.mint : C.red, 4); blob(c, -4, -3, 5, 3, '#fff', 0); }
    else if (s.kind === 'paint') { box(c, -24, -12, 38, 24, 5, '#f2efe6', 4); box(c, 14, -7, 11, 14, 3, C.plum, 0); c.fillStyle = C.candy; c.fillRect(-14, -10, 16, 20); }
    else if (s.kind === 'mug') { box(c, -15, -19, 30, 38, 5, C.marigold, 4); box(c, -17, -25, 34, 13, 6, '#fff', 4); c.beginPath(); c.arc(20, 2, 9, -1.5, 1.5); c.lineWidth = 5; c.stroke(); }
    else if (s.kind === 'shell') { box(c, -24, -15, 34, 30, 5, C.marigold, 4); poly(c, [[10, -15], [34, 0], [10, 15]], C.red, 4); }
    else if (s.kind === 'missile') {
      poly(c, [[-24, -8], [-50 - Math.random() * 14, 0], [-24, 8]], C.marigold, 0);
      box(c, -26, -11, 40, 22, 5, '#f2efe6', 4); poly(c, [[14, -11], [34, 0], [14, 11]], C.red, 4);
    } else { // bomb, grenade
      blob(c, 0, 0, s.r, s.r, s.kind === 'bomb' ? '#3b3340' : '#4f6d48', 4); box(c, -6, -s.r - 10, 12, 13, 3, '#97a3b3', 3);
      if (Math.sin(s.t * 22) > 0) blob(c, 0, -s.r - 14, 6, 6, C.red, 0);
    }
    c.restore();
  };
  Art.cork = (c, k) => { c.save(); c.translate(k.x, k.y); c.rotate(Math.atan2(k.vy, k.vx)); box(c, -14, -8, 28, 16, 5, '#d69a5c', 4); c.restore(); };
  Art.balloon = (c, b) => {
    c.save(); c.translate(b.x, b.y);
    c.beginPath(); c.moveTo(0, 46); c.quadraticCurveTo(12 * Math.sin(b.t * 3), 74, 0, 100); c.lineWidth = 3; c.strokeStyle = C.plum; c.stroke();
    blob(c, 0, 0, 42, 48, { heart: C.red, giant: C.marigold, slow: '#69a7f0', bubble: C.mint }[b.gift]);
    blob(c, -14, -18, 7, 11, 'rgba(255,255,255,.7)', 0, 0.5);
    if (b.gift === 'heart') { c.fillStyle = '#fff'; c.beginPath(); c.moveTo(0, 20); c.bezierCurveTo(-34, -4, -16, -24, 0, -8); c.bezierCurveTo(16, -24, 34, -4, 0, 20); c.fill(); }
    else text(c, { giant: 'BIG', slow: 'SLOW', bubble: 'SAFE' }[b.gift], 0, 3, 19);
    c.restore();
  };
  Art.prop = (c, p) => {
    c.save(); c.translate(p.x, p.y); c.rotate(p.rot);
    if (p.type === 'pie') { poly(c, [[-40, 0], [40, 0], [28, 20], [-28, 20]], '#b9c2cf'); blob(c, 0, -4, 42, 17, '#fff6df'); blob(c, 0, -20, 9, 9, C.red, 4); }
    else if (p.type === 'anvil') { poly(c, [[-52, -26], [40, -26], [40, -6], [14, 2], [14, 16], [32, 28], [-32, 28], [-14, 16], [-14, 2], [-52, -12]], '#5c6879'); }
    else { // rubber duck
      blob(c, 2, 8, 36, 25, C.marigold); blob(c, 20, -20, 21, 20, C.marigold); poly(c, [[38, -22], [58, -16], [38, -10]], '#f07a2a', 4); blob(c, 24, -25, 4, 4, C.plum, 0);
    }
    c.restore();
  };

  /* ---------- hand shapes ---------- */
  const P = { // thumb to the left, fingers up, wrist at 0,0
    open: [[0, 0], [-.25, -.2], [-.5, -.45], [-.68, -.7], [-.82, -.9], [-.3, -.95], [-.36, -1.35], [-.39, -1.6], [-.41, -1.85], [-.05, -1], [-.05, -1.45], [-.05, -1.75], [-.05, -2], [.2, -.93], [.25, -1.35], [.28, -1.6], [.3, -1.85], [.42, -.8], [.52, -1.1], [.58, -1.3], [.63, -1.5]],
    fist: [[0, 0], [-.25, -.2], [-.45, -.45], [-.36, -.68], [-.1, -.7], [-.3, -.95], [-.33, -1.22], [-.28, -.98], [-.25, -.8], [-.05, -1], [-.05, -1.3], [-.03, -1.02], [-.02, -.82], [.2, -.93], [.23, -1.2], [.21, -.96], [.19, -.78], [.42, -.8], [.46, -1.04], [.42, -.84], [.38, -.7]],
  };
  P.gun = P.fist.map((p, i) => (i >= 5 && i <= 8) || (i >= 1 && i <= 4) ? P.open[i] : p);
  P.pinch = P.open.map((p, i) => ({ 3: [-.62, -.72], 4: [-.6, -.98], 6: [-.46, -1.28], 7: [-.6, -1.2], 8: [-.64, -1.02] }[i] || p));
  // thumb and index pressed together, the other fingers folded
  P.nip = P.fist.map((p, i) => ({ 1: [-.28, -.22], 2: [-.52, -.48], 3: [-.64, -.76], 4: [-.66, -1.0], 6: [-.48, -1.28], 7: [-.62, -1.22], 8: [-.7, -1.04] }[i] || p));
  P.nipOpen = P.nip.map((p, i) => ({ 3: [-.76, -.66], 4: [-.9, -.84], 6: [-.46, -1.36], 7: [-.64, -1.46], 8: [-.82, -1.44] }[i] || p));
  Art.handPoints = (pose, x, y, size, rot = 0) => {
    const ca = Math.cos(rot), sa = Math.sin(rot);
    return (P[pose] || P.open).map(([px, py]) => {
      const u = px * size, v = (py + 0.72) * size;
      return { x: x + u * ca - v * sa, y: y + u * sa + v * ca };
    });
  };
  const FINGERS = [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]];
  // A plain skin-tone hand, used only when there is no camera picture of a real one.
  Art.hand = (c, lm, size, hurt = false) => {
    const tone = hurt ? ['#8d2f2a', '#d4574c', '#e88378'] : ['#a86c4c', '#d9a27e', '#ebc1a2'];
    const off = size * 0.022;
    c.save();
    c.lineJoin = 'round'; c.lineCap = 'round';
    const palm = (w, fill, d) => {
      c.beginPath(); [0, 1, 5, 9, 13, 17].forEach((k, i) => i ? c.lineTo(lm[k].x - d, lm[k].y - d) : c.moveTo(lm[k].x - d, lm[k].y - d)); c.closePath();
      c.lineWidth = w; c.strokeStyle = c.fillStyle = fill; c.fill(); c.stroke();
    };
    const finger = (f, k, fill, d) => {
      c.strokeStyle = fill;
      for (let i = 0; i < 3; i++) {
        c.lineWidth = size * (f[0] === 1 ? 0.27 : f[0] === 17 ? 0.2 : 0.235) * (1 - i * 0.1) * k;
        c.beginPath(); c.moveTo(lm[f[i]].x - d, lm[f[i]].y - d); c.lineTo(lm[f[i + 1]].x - d, lm[f[i + 1]].y - d); c.stroke();
      }
    };
    const wrist = (w, fill, d) => {
      const dx = lm[0].x - lm[9].x, dy = lm[0].y - lm[9].y;
      c.strokeStyle = fill; c.lineWidth = w; c.beginPath(); c.moveTo(lm[0].x - d, lm[0].y - d); c.lineTo(lm[0].x + dx * 0.3 - d, lm[0].y + dy * 0.3 - d); c.stroke();
    };
    const far = k => Math.hypot(lm[k].x - lm[0].x, lm[k].y - lm[0].y);
    const folded = [5, 9, 13, 17].filter(k => far(k + 3) < far(k + 1)).length >= 3;
    const drawPalm = () => { palm(size * 0.27, tone[0], 0); palm(size * 0.2, tone[1], off); };
    wrist(size * 0.5, tone[0], 0); wrist(size * 0.42, tone[1], off);
    if (folded) drawPalm();
    for (const f of [FINGERS[4], FINGERS[3], FINGERS[2], FINGERS[1]]) { finger(f, 1, tone[0], 0); finger(f, 0.82, tone[1], off); finger(f, 0.3, tone[2], off * 2.4); }
    if (!folded) drawPalm();
    finger(FINGERS[0], 1, tone[0], 0); finger(FINGERS[0], 0.84, tone[1], off); finger(FINGERS[0], 0.3, tone[2], off * 2.4);
    if (!folded) { // soft palm creases
      c.globalAlpha = 0.45; c.strokeStyle = tone[0]; c.lineWidth = size * 0.022;
      const at = (p, q, t) => [lm[p].x + (lm[q].x - lm[p].x) * t, lm[p].y + (lm[q].y - lm[p].y) * t];
      c.beginPath(); c.moveTo(...at(5, 0, 0.22)); c.quadraticCurveTo(...at(9, 0, 0.5), ...at(0, 9, 0.12)); c.stroke();
      c.beginPath(); c.moveTo(...at(17, 0, 0.18)); c.quadraticCurveTo(...at(13, 0, 0.26), ...at(9, 0, 0.12)); c.stroke();
    }
    c.restore();
  };

  /* ---------- scenery, like a paper toy theatre ---------- */
  const SETS = {
    town: ['#3c8f7c', '#2d6b68', 'houses'], hall: ['#b45f3c', '#7d3c36', 'houses'], field: ['#5aa05a', '#39754f', 'trees'],
    night: ['#4a4b93', '#302f6b', 'trees'], snow: ['#cfe1ee', '#92b3cf', 'trees'], rust: ['#c07b44', '#84472f', 'posts'],
  };
  Art.scenery = (c, W, floor, set) => {
    const [front, back, kind] = SETS[set] || SETS.town;
    const hill = (base, amp, len, off, fill) => {
      c.beginPath(); c.moveTo(0, 900);
      for (let x = 0; x <= W + 20; x += 20) c.lineTo(x, base - Math.sin(x / len + off) * amp - Math.sin(x / len * 2.3 + off) * amp * 0.4);
      c.lineTo(W, 900); c.fillStyle = fill; c.fill();
    };
    hill(floor - 70, 26, 190, 1.2, back);
    for (let i = 0; i * 190 < W; i++) {
      const x = 70 + i * 190 + (i * 53 % 60), y = floor - 60 - (i * 37 % 24);
      if (kind === 'trees') { poly(c, [[x - 30, y + 30], [x, y - 62], [x + 30, y + 30]], back, 0); poly(c, [[x - 23, y - 4], [x, y - 86], [x + 23, y - 4]], back, 0); }
      else if (kind === 'houses') { c.fillStyle = back; c.fillRect(x - 32, y - 46, 64, 90); poly(c, [[x - 42, y - 44], [x, y - 88], [x + 42, y - 44]], back, 0); c.fillStyle = C.marigold; c.fillRect(x - 13, y - 28, 11, 14); c.fillRect(x + 5, y - 28, 11, 14); }
      else { c.lineWidth = 11; c.strokeStyle = back; c.beginPath(); c.moveTo(x - 30, y + 30); c.lineTo(x + 30, y - 44); c.moveTo(x + 30, y + 30); c.lineTo(x - 30, y - 44); c.stroke(); }
    }
    hill(floor - 18, 14, 130, 4, front);
    c.fillStyle = C.wood; c.fillRect(0, floor, W, 900 - floor);
    c.fillStyle = C.plum; c.fillRect(0, floor, W, 6);
    c.strokeStyle = '#a56a33'; c.lineWidth = 4;
    for (let x = -60; x < W + 60; x += 120) { c.beginPath(); c.moveTo(W / 2 + (x - W / 2) * 0.96, floor + 8); c.lineTo(W / 2 + (x - W / 2) * 1.1, 900); c.stroke(); }
  };
  Art.backdrop = (c, W) => { // used when there is no camera picture
    c.fillStyle = '#3a5bd0'; c.fillRect(0, 0, W, 900);
    c.fillStyle = '#4769de';
    for (let i = 0; i < 12; i++) { c.beginPath(); c.moveTo(W * 0.64, 820); c.arc(W * 0.64, 820, 1700, i * TAU / 24 + Math.PI, i * TAU / 24 + Math.PI + TAU / 48); c.fill(); }
  };
  Art.awning = (c, W) => {
    const n = Math.round(W / 84), w = W / n;
    for (let i = 0; i < n; i++) {
      c.beginPath(); c.moveTo(i * w, 0); c.lineTo(i * w, 30); c.arc((i + 0.5) * w, 30, w / 2, Math.PI, 0, true); c.lineTo((i + 1) * w, 0); c.closePath();
      c.fillStyle = i % 2 ? '#fff' : C.red; c.fill();
    }
    c.fillStyle = 'rgba(42,18,56,.22)'; c.fillRect(0, 0, W, 9);
  };

  /* ---------- sound ---------- */
  let ac, out, noise, musicTimer, beat = 0, musicOn = false, tempo = 0.21;
  const S = window.Sound = { muted: false };
  S.wake = () => {
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ac = new AC(); out = ac.createGain(); out.gain.value = S.muted ? 0 : 0.5; out.connect(ac.destination);
      noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ac.state === 'suspended') ac.resume();
  };
  S.mute = m => { S.muted = m; if (out) out.gain.value = m ? 0 : 0.5; };
  function tone(type, f0, f1, dur, vol, at = 0) {
    const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(out); o.start(t); o.stop(t + dur);
  }
  function hiss(freq, q, dur, vol, at = 0) {
    const t = ac.currentTime + at, n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    n.buffer = noise; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    n.connect(f).connect(g).connect(out); n.start(t, Math.random() * 0.5); n.stop(t + dur);
  }
  const SFX = {
    punch: () => { tone('sine', 190, 45, 0.2, 0.9); hiss(400, 0.8, 0.09, 0.8); },
    slap: () => { hiss(2300, 0.7, 0.08, 1.3); hiss(900, 1, 0.12, 0.7, 0.01); },
    flick: () => { tone('square', 900, 260, 0.07, 0.3); tone('sine', 300, 900, 0.12, 0.4, 0.04); },
    grab: () => tone('triangle', 260, 420, 0.1, 0.4),
    throw: () => { hiss(1100, 1.5, 0.25, 0.5); tone('sine', 700, 240, 0.3, 0.25); },
    shoot: () => { tone('square', 520, 120, 0.08, 0.22); hiss(1600, 1, 0.05, 0.4); },
    thud: () => tone('sine', 120, 40, 0.18, 0.8),
    boom: () => { hiss(180, 0.5, 0.6, 1.6); tone('sine', 110, 28, 0.55, 1); },
    gun: () => { hiss(1300, 0.7, 0.09, 0.5); tone('square', 240, 90, 0.07, 0.15); },
    ouch: () => { tone('sawtooth', 380, 130, 0.22, 0.3); },
    yelp: () => tone('sawtooth', 500 + Math.random() * 250, 260, 0.16, 0.12),
    pop: () => { hiss(1800, 1, 0.05, 0.8); tone('sine', 500, 1100, 0.12, 0.35); },
    crack: () => { hiss(700, 1.5, 0.12, 0.8); tone('square', 320, 150, 0.06, 0.2); },
    squeak: () => tone('sine', 700, 1250, 0.09, 0.22),
    boing: () => { tone('triangle', 150, 620, 0.12, 0.6); tone('triangle', 620, 210, 0.3, 0.45, 0.11); hiss(2300, 0.7, 0.06, 0.8, 0.02); },
    warn: () => tone('square', 660, 660, 0.06, 0.12),
    win: () => [523, 659, 784, 1047].forEach((f, i) => tone('square', f, f, 0.2, 0.2, i * 0.12)),
    lose: () => [392, 370, 349, 262].forEach((f, i) => tone('sawtooth', f, f * 0.97, 0.32, 0.18, i * 0.26)),
    fly: () => tone('sine', 300, 2200, 1.1, 0.35),
  };
  S.play = name => { if (ac && !S.muted) SFX[name](); };
  // A silly tuba oom-pah.
  const BASS = [98, 73.4, 98, 73.4, 130.8, 98, 73.4, 98], TUNE = [392, 0, 440, 494, 0, 392, 330, 0, 349, 0, 392, 440, 392, 0, 294, 0];
  S.music = (on, level = 0) => {
    tempo = 0.23 - Math.min(level, 10) * 0.006;
    if (on === musicOn) return;
    musicOn = on; clearTimeout(musicTimer);
    const tick = () => {
      if (!musicOn) return;
      if (ac && !S.muted && ac.state === 'running') {
        const b = BASS[(beat >> 2) % 8];
        if (beat % 4 === 0) tone('triangle', b, b * 0.97, 0.2, 0.34);
        if (beat % 4 === 2) { tone('square', b * 3, b * 3, 0.07, 0.035); tone('square', b * 3.75, b * 3.75, 0.07, 0.03); }
        const n = TUNE[(beat >> 1) % 16];
        if (beat % 2 === 0 && n && (beat >> 5) % 3) tone('square', n, n, 0.12, 0.04);
        beat++;
      }
      musicTimer = setTimeout(tick, tempo * 500);
    };
    tick();
  };
})();
