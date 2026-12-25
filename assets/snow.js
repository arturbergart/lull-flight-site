/* New Year snow in the first screen: until 7 January, then it does nothing (no new upload needed).
   Snow settles on top of the flight search card and stays there while the page is open; a mouse or a finger can brush it off.
   Real six-armed snowflakes, sparse and slow, behind the text; about 15 seconds of snowfall, then they fade away.
   No snow if the phone asks for less motion. */
(() => {
  const END = new Date(2027, 0, 7);                       // local midnight, 7 Jan 2027
  if (new Date() >= END) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const hero = document.querySelector('.hero2'); if (!hero) return;
  const c = document.createElement('canvas');
  c.setAttribute('aria-hidden', 'true');
  // the snow starts at the very top of the page, behind the menu, and falls down to the end of the first screen
  c.style.cssText = 'position:absolute;left:0;top:0;width:100%;pointer-events:none;z-index:0';
  hero.style.position = 'relative';
  const head = document.querySelector('header.top'); if (head) { if (getComputedStyle(head).position === 'static') head.style.position = 'relative'; head.style.zIndex = '1'; }
  [...hero.children].forEach(e => { if (getComputedStyle(e).position === 'static') e.style.position = 'relative'; e.style.zIndex = '1'; });
  document.body.prepend(c);
  const x = c.getContext('2d'), D = Math.min(2, devicePixelRatio || 1);
  let W = 0, H = 0;
  const org = () => c.getBoundingClientRect();              // everything is measured from the canvas' top left corner (the top of the page)
  const size = () => { W = document.documentElement.clientWidth; H = Math.max(1, hero.getBoundingClientRect().bottom - org().top); c.style.height = H + 'px'; c.width = W * D; c.height = H * D; x.setTransform(D, 0, 0, D, 0, 0); };
  // the search card: snow lies on its flat top edge
  const card = document.getElementById('cf'), BIN = 3;
  const START = innerWidth < 600 ? 7 : 9;
  let top = 0, L = 0, R = 0, cap = new Float32Array(0), goal = new Float32Array(0);   // cap: what is drawn; goal: what has fallen (cap grows towards it)
  const geo = () => {
    if (!card) return; const h = org(), b = card.getBoundingClientRect();
    const rad = Math.min(parseFloat(getComputedStyle(card).borderTopLeftRadius) || 0, b.height / 2);
    top = b.top - h.top; L = b.left - h.left + rad * .95; R = b.right - h.left - rad * .95;
    const n = Math.max(2, Math.round((R - L) / BIN)), oc = cap, og = goal; cap = new Float32Array(n); goal = new Float32Array(n);
    const base = i => START * (.85 + .2 * Math.sin(i * .37) * Math.sin(i * .11 + 1) + .08 * Math.sin(i * 1.3));   // the snow already lying when the page opens, a little uneven
    for (let i = 0; i < n; i++) { const j = Math.floor(i * oc.length / n); cap[i] = oc.length ? oc[j] : base(i); goal[i] = og.length ? og[j] : base(i); }   // keep what has fallen
  };
  size(); geo(); addEventListener('resize', () => { size(); geo(); drawCap(); });
  if (document.fonts) document.fonts.ready.then(() => { size(); geo(); });   // the page font can move the card a little
  const MAXC = W < 600 ? 17 : 20;
  const edge = i => { const t = Math.min(i, cap.length - 1 - i) / (cap.length * .12); return t >= 1 ? 1 : t * t * (3 - 2 * t); };   // thinner towards the round ends
  const capAt = px => { const i = Math.round((px - L) / BIN); return i >= 0 && i < cap.length ? cap[i] * edge(i) : -1; };
  function land(px, r) {                                   // a flake adds a little soft heap where it fell
    const c0 = (px - L) / BIN, w = (r * 1.3) / BIN;
    for (let i = Math.max(0, Math.floor(c0 - 3 * w)); i <= Math.min(cap.length - 1, Math.ceil(c0 + 3 * w)); i++)
      goal[i] = Math.min(MAXC, goal[i] + r * .22 * Math.exp(-((i - c0) ** 2) / (2 * w * w)));
  }
  function drawCap() {
    if (!cap.length) return;
    x.save(); x.beginPath(); x.moveTo(L, top + 1);
    const n = cap.length, h = i => { let a = 0, w = 0; for (let j = -3; j <= 3; j++) { const q = Math.min(n - 1, Math.max(0, i + j)), k = 4 - Math.abs(j); a += cap[q] * k; w += k; } return a / w * edge(i); };   // soft, rounded heaps
    let py = top - h(0); x.lineTo(L, py);
    for (let i = 1; i < n; i++) { const nx = L + i * BIN, ny = top - h(i); x.quadraticCurveTo(nx - BIN / 2, (py + ny) / 2 - .3, nx, ny); py = ny; }
    x.lineTo(R, top + 1); x.closePath();
    const g = x.createLinearGradient(0, top - MAXC, 0, top); g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#eef3f9');
    x.shadowColor = 'rgba(110,135,170,.28)'; x.shadowBlur = 4; x.shadowOffsetY = -1;
    x.fillStyle = g; x.fill(); x.shadowColor = 'transparent';
    x.strokeStyle = 'rgba(143,169,196,.3)'; x.lineWidth = .8; x.stroke(); x.restore();
  }

  // three crystal shapes, drawn once: six arms with small side branches, pale blue on the light page
  const S = 64;
  const sprite = kind => {
    const o = document.createElement('canvas'); o.width = o.height = S; const g = o.getContext('2d');
    g.translate(S / 2, S / 2); g.lineCap = 'round'; g.strokeStyle = '#8fa9c4'; g.lineWidth = 2.6;
    for (let i = 0; i < 6; i++) {
      g.save(); g.rotate(i * Math.PI / 3);
      g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -26);
      const br = kind === 0 ? [[-12, 7]] : kind === 1 ? [[-10, 8], [-19, 6]] : [[-16, 9]];
      for (const [y, l] of br) { g.moveTo(0, y); g.lineTo(-l * .75, y - l * .75); g.moveTo(0, y); g.lineTo(l * .75, y - l * .75); }
      g.stroke(); g.restore();
    }
    g.fillStyle = '#8fa9c4'; g.beginPath(); g.arc(0, 0, 3, 0, 6.3); g.fill();
    return o;
  };
  const SP = [sprite(0), sprite(1), sprite(2)];

  const V = Math.min(H, innerHeight), N = W < 600 ? 48 : 88, SNOW_FOR = 15000, FADE = 3000, t0 = performance.now();
  const flake = top => ({ x: Math.random() * W, y: top ? -20 - Math.random() * V * .4 : Math.random() * V,   // most of the snow where the eye is
    r: 6 + Math.random() * 7, v: 24 + Math.random() * 27, s: Math.random() * 6.3, rot: Math.random() * 6.3, vr: (Math.random() - .5) * .6,
    a: .5 + Math.random() * .4, k: Math.floor(Math.random() * 3) });
  const F = Array.from({ length: N }, (_, i) => flake(i % 3 === 0));
  let last = t0, running = true;
  const puffs = [];                                        // bits of brushed-off snow in the air
  const kick = () => { if (!running) { running = true; last = performance.now(); requestAnimationFrame(frame); } };
  // brushing: where the pointer passes over the snow, it is swept off in the direction of the movement
  let px0 = null, py0 = null;
  document.addEventListener('pointermove', e => {
    if (!cap.length) return;
    const h = org(), mx = e.clientX - h.left, my = e.clientY - h.top;
    const vx = px0 === null ? 0 : mx - px0, vy = py0 === null ? 0 : my - py0; px0 = mx; py0 = my;
    if (my < top - MAXC - 16 || my > top + 12 || mx < L - 10 || mx > R + 10) return;
    const sp = Math.min(1, Math.hypot(vx, vy) / 8); if (sp < .05) return;
    const c0 = (mx - L) / BIN, w = 16 / BIN; let took = 0;
    for (let i = Math.max(0, Math.floor(c0 - 2 * w)); i <= Math.min(cap.length - 1, Math.ceil(c0 + 2 * w)); i++) {
      const g = Math.exp(-((i - c0) ** 2) / (2 * w * w)) * sp * .75, d = cap[i] * g;
      cap[i] -= d; goal[i] = Math.min(goal[i], cap[i]); took += d;
      if (d > .15 && puffs.length < 140 && Math.random() < .55) {
        const sx = L + i * BIN, sy = top - cap[i] - Math.random() * d;
        puffs.push({ x: sx, y: sy, vx: vx * (8 + Math.random() * 10) + (Math.random() - .5) * 30, vy: -20 - Math.random() * 50 + vy * 4,
          r: .8 + Math.random() * 1.6, t: 0, life: .7 + Math.random() * .6 });
      }
    }
    if (took > 0) kick();
  }, { passive: true });
  document.addEventListener('pointerleave', () => { px0 = py0 = null; });
  function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    if (document.hidden) { requestAnimationFrame(frame); return; }
    x.clearRect(0, 0, W, H);
    const snowing = now - t0 < SNOW_FOR, k = snowing ? 1 : Math.max(0, 1 - (now - t0 - SNOW_FOR) / FADE);
    const ramp = Math.min(1, (now - t0) / 5000);         // the fine snow starts gently
    for (let i = 0; i < cap.length; i++) {
      if (snowing) goal[i] = Math.min(MAXC, goal[i] + dt * .42 * ramp * (.7 + .6 * Math.sin(i * .9) * Math.sin(i * .23)));   // fine snow, too small to see one by one
      cap[i] += (goal[i] - cap[i]) * Math.min(1, dt * 1.6);   // the layer grows smoothly, never jumps
    }
    const sit = [];
    for (const f of F) {
      if (f.sit > 0) { f.sit -= dt; if (f.sit <= 0) { if (snowing) Object.assign(f, flake(true), { sit: 0 }); else f.y = 1e9; } else sit.push(f); continue; }
      const py = f.y;
      f.y += f.v * dt; f.s += dt * .7; f.rot += f.vr * dt;
      const lx = f.x + Math.sin(f.s) * 12, ch = capAt(lx);
      if (ch >= 0 && py < top - ch && f.y >= top - ch - f.r * .3) { land(lx, f.r); f.sit = f.sit0 = .9; f.lx = lx; f.ly = top - ch - f.r * .3; continue; }   // it lies down and melts into the layer
      if (f.y > Math.min(H, V * 1.6) + 20) { if (snowing) Object.assign(f, flake(true)); else continue; }
      const fx = f.x + Math.sin(f.s) * 12;
      x.save(); x.globalAlpha = f.a * k; x.translate(fx, f.y); x.rotate(f.rot);
      x.drawImage(SP[f.k], -f.r, -f.r, f.r * 2, f.r * 2); x.restore();
    }
    drawCap();
    for (const f of sit) {                                  // flakes that just landed sink and fade into the snow
      const q = f.sit / f.sit0;
      x.save(); x.globalAlpha = f.a * k * q; x.translate(f.lx, f.ly + (1 - q) * f.r * .6); x.rotate(f.rot);
      const rr = f.r * (.6 + .4 * q); x.drawImage(SP[f.k], -rr, -rr, rr * 2, rr * 2); x.restore();
    }
    for (let i = puffs.length - 1; i >= 0; i--) {          // brushed-off snow flies a little and melts
      const q = puffs[i]; q.t += dt; if (q.t >= q.life) { puffs.splice(i, 1); continue; }
      q.vy += 160 * dt; q.vx *= 1 - dt * 2.5; q.x += q.vx * dt; q.y += q.vy * dt;
      x.globalAlpha = .85 * (1 - q.t / q.life); x.fillStyle = '#ffffff'; x.beginPath(); x.arc(q.x, q.y, q.r, 0, 6.3); x.fill();
      x.globalAlpha = .5 * (1 - q.t / q.life); x.strokeStyle = 'rgba(143,169,196,.7)'; x.lineWidth = .6; x.stroke();
    }
    x.globalAlpha = 1;
    let moving = false; for (let i = 0; i < cap.length; i++) if (Math.abs(goal[i] - cap[i]) > .02) { moving = true; break; }
    if (k > 0 || puffs.length || moving) requestAnimationFrame(frame); else running = false;   // the flakes are gone, the snow on the card stays
  }
  requestAnimationFrame(frame);
})();
