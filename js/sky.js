/* ═══════════════════════════════════════════════════════════════
   sky.js — ambient drifting light + the finale's night sky.
   Canvas-only, dependency-free, gentle on the CPU.
   ═══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  const NY = (window.NYMonali = window.NYMonali || {});
  const reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const reduceMotion = () => reduceQuery.matches;
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = list => list[Math.floor(Math.random() * list.length)];

  function onMotionChange(handler) {
    if (typeof reduceQuery.addEventListener === 'function') {
      reduceQuery.addEventListener('change', handler);
    } else if (typeof reduceQuery.addListener === 'function') {
      reduceQuery.addListener(handler);
    }
  }

  /* ═══════════════════════════════════════════════════════════════
     AMBIENT — barely-there bokeh, dust and tiny hearts behind the page
     ═══════════════════════════════════════════════════════════════ */
  NY.initAmbient = function initAmbient() {
    const canvas = document.getElementById('ambient');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let W = 0, H = 0;
    let running = true, rafId = 0, last = 0, elapsed = 0;
    let bokeh = [];
    let petals = [];

    const glowSprites = {};
    const makeGlow = rgb => {
      const c = document.createElement('canvas');
      c.width = c.height = 96;
      const g = c.getContext('2d');
      const grad = g.createRadialGradient(48, 48, 0, 48, 48, 48);
      grad.addColorStop(0, `rgba(${rgb}, 0.9)`);
      grad.addColorStop(0.25, `rgba(${rgb}, 0.38)`);
      grad.addColorStop(0.6, `rgba(${rgb}, 0.10)`);
      grad.addColorStop(1, `rgba(${rgb}, 0)`);
      g.fillStyle = grad;
      g.fillRect(0, 0, 96, 96);
      return c;
    };
    glowSprites.rose = makeGlow('242, 145, 168');
    glowSprites.gold = makeGlow('247, 216, 172');
    glowSprites.wine = makeGlow('175, 72, 110');
    const glowKeys = ['rose', 'gold', 'wine', 'rose'];

    function makeParticles() {
      const count = Math.round(Math.min(15, Math.max(7, W / 130)));
      bokeh = [];
      for (let i = 0; i < count; i++) {
        bokeh.push({
          x: Math.random() * W,
          y: Math.random() * H,
          r: rand(46, Math.min(190, Math.max(90, W * 0.11))),
          alpha: rand(0.035, 0.10),
          key: pick(glowKeys),
          vx: rand(-4, 4),
          vy: rand(-6, 3),
          phase: rand(0, Math.PI * 2),
          sw: rand(0.15, 0.4)
        });
      }
      const pCount = Math.round(Math.min(26, Math.max(11, W / 70)));
      petals = [];
      const colors = ['255, 190, 201', '247, 216, 172', '255, 225, 225', '236, 150, 170'];
      for (let i = 0; i < pCount; i++) {
        petals.push({
          x: Math.random() * W,
          y: Math.random() * H,
          size: rand(2.2, 6.4),
          vy: rand(-15, -5),
          drift: rand(4, 16),
          phase: rand(0, Math.PI * 2),
          sw: rand(0.3, 0.9),
          rot: rand(0, Math.PI * 2),
          vr: rand(-0.7, 0.7),
          alpha: rand(0.18, 0.5),
          color: pick(colors),
          kind: Math.random() < 0.36 ? 'heart' : Math.random() < 0.6 ? 'spark' : 'dot'
        });
      }
    }

    function resize() {
      W = window.innerWidth;
      H = window.innerHeight;
      // ambient is soft-focus, so 1x resolution is plenty and stays cheap
      canvas.width = W;
      canvas.height = H;
      makeParticles();
      if (reduceMotion()) drawFrame(0, true);
    }

    function wrap(p) {
      const pad = 30;
      if (p.y < -pad) { p.y = H + pad; p.x = Math.random() * W; }
      if (p.y > H + pad) { p.y = -pad; }
      if (p.x < -pad) p.x = W + pad;
      if (p.x > W + pad) p.x = -pad;
    }

    function drawHeart(size) {
      const s = size;
      ctx.beginPath();
      ctx.moveTo(0, s * 0.82);
      ctx.bezierCurveTo(-s * 0.15, s * 0.68, -s, s * 0.28, -s, -s * 0.22);
      ctx.bezierCurveTo(-s, -s * 0.7, -s * 0.42, -s * 0.88, 0, -s * 0.42);
      ctx.bezierCurveTo(s * 0.42, -s * 0.88, s, -s * 0.7, s, -s * 0.22);
      ctx.bezierCurveTo(s, s * 0.28, s * 0.15, s * 0.68, 0, s * 0.82);
      ctx.closePath();
      ctx.fill();
    }

    function drawSpark(size) {
      const s = size;
      ctx.beginPath();
      ctx.moveTo(0, -s * 1.7);
      ctx.quadraticCurveTo(s * 0.24, -s * 0.24, s * 1.5, 0);
      ctx.quadraticCurveTo(s * 0.24, s * 0.24, 0, s * 1.7);
      ctx.quadraticCurveTo(-s * 0.24, s * 0.24, -s * 1.5, 0);
      ctx.quadraticCurveTo(-s * 0.24, -s * 0.24, 0, -s * 1.7);
      ctx.closePath();
      ctx.fill();
    }

    function drawFrame(t, still) {
      if (!W || !H) return;
      ctx.clearRect(0, 0, W, H);

      // Soft bokeh orbs.
      ctx.globalCompositeOperation = 'lighter';
      for (const b of bokeh) {
        const pulse = 0.82 + 0.18 * Math.sin(t * b.sw + b.phase);
        ctx.globalAlpha = b.alpha * pulse;
        const size = b.r * 2 * (0.94 + 0.06 * Math.sin(t * 0.5 + b.phase));
        ctx.drawImage(glowSprites[b.key], b.x - size / 2, b.y - size / 2, size, size);
      }

      // Dust, sparkles and tiny floating hearts.
      for (const p of petals) {
        const x = p.x + Math.sin(t * p.sw + p.phase) * p.drift;
        const tw = 0.72 + 0.28 * Math.sin(t * p.sw * 2.3 + p.phase);
        ctx.save();
        ctx.translate(x, p.y);
        ctx.rotate(p.rot + Math.sin(t * p.sw + p.phase) * 0.5);
        ctx.fillStyle = `rgba(${p.color}, ${(p.alpha * tw).toFixed(3)})`;
        if (p.kind === 'heart') drawHeart(p.size * 0.9);
        else if (p.kind === 'spark') drawSpark(p.size * 0.75);
        else {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.62, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }

    function frame(now) {
      if (!running) return;
      rafId = requestAnimationFrame(frame);
      if (document.hidden) { last = now; return; }
      if (reduceMotion()) {
        last = now;
        return;
      }
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000 || 0));
      last = now;
      elapsed += dt;

      for (const b of bokeh) {
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        if (b.x < -b.r) b.x = W + b.r;
        if (b.x > W + b.r) b.x = -b.r;
        if (b.y < -b.r) b.y = H + b.r;
        if (b.y > H + b.r) b.y = -b.r;
      }
      for (const p of petals) {
        p.y += p.vy * dt;
        p.x += Math.sin(elapsed * p.sw + p.phase) * 7 * dt;
        p.rot += p.vr * dt;
        wrap(p);
      }
      drawFrame(elapsed, false);
    }

    resize();
    drawFrame(0, true);
    last = performance.now();
    rafId = requestAnimationFrame(frame);

    let rt = 0;
    window.addEventListener('resize', () => {
      clearTimeout(rt);
      rt = setTimeout(resize, 140);
    }, { passive: true });

    onMotionChange(() => {
      drawFrame(elapsed, true);
    });
  };

  /* ═══════════════════════════════════════════════════════════════
     FINALE — stars, fireworks, heart bursts and wish messages
     ═══════════════════════════════════════════════════════════════ */
  const WISHES = [
    'I wish for a year where every dream of yours finds its way to you.',
    'I wish for your laughter to be the loudest, brightest sound in 2027.',
    'I wish for more slow evenings, silly dances and late-night talks that stretch till morning.',
    'I wish for us to keep choosing each other — especially on the ordinary days.',
    'I wish for every milestone to find me cheering the loudest in your corner.',
    'I wish for a hundred more sunsets, and every single one of them with you.',
    'I wish for us — in this year, and in every year after.'
  ];

  NY.initFinale = function initFinale() {
    const section = document.getElementById('wish');
    const canvas = document.getElementById('sky');
    const button = document.getElementById('wishBtn');
    const note = document.getElementById('wishNote');
    const text = document.getElementById('wishText');
    if (!section || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const PALETTES = [
      ['#ffe8cf', '#ffc2a8', '#ff97b0', '#f7d98c', '#fff4ec'],
      ['#ffd6e0', '#f58ba8', '#f9c784', '#ffe9d2', '#e46d92'],
      ['#fff1d6', '#f3c77b', '#ffb3bd', '#f7e3ff', '#ffe9d2'],
      ['#ffcfd8', '#f7a2b8', '#ffddb5', '#fff6ea', '#d86a8d']
    ];
    const HEART_PALETTE = ['#ffb0c2', '#ffd9c8', '#fff0e0', '#f38fa9', '#ffc9d1'];

    let W = 0, H = 0, DPR = 1;
    let stars = [];
    let rockets = [];
    let particles = [];
    let rings = [];
    let hearts = [];
    let staticBurst = null;
    let shootingStar = null;
    let nextMeteorIn = rand(5, 9);

    let visible = false;
    let started = false;
    let autoClock = 0;
    let nextAutoIn = 0.9;
    let burstCounter = 0;
    let wishIndex = 0;
    let wishTimer = 0;
    let rafId = 0;
    let last = 0;

    const rnd = (a, b) => a + Math.random() * (b - a);

    function makeStars() {
      const target = Math.max(58, Math.min(230, Math.round((W * H) / 7600)));
      stars = [];
      const tints = ['255, 240, 224', '255, 214, 220', '246, 219, 173', '255, 250, 244'];
      for (let i = 0; i < target; i++) {
        stars.push({
          x: Math.random() * W,
          y: Math.random() * H,
          r: rand(0.35, 1.5),
          base: rand(0.25, 0.8),
          amp: rand(0.12, 0.45),
          phase: rand(0, Math.PI * 2),
          speed: rand(0.4, 1.6),
          tint: pick(tints),
          big: Math.random() < 0.06
        });
      }
    }

    function resize() {
      const rect = canvas.getBoundingClientRect();
      W = Math.max(1, rect.width);
      H = Math.max(1, rect.height);
      DPR = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(W * DPR);
      canvas.height = Math.round(H * DPR);
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      makeStars();
      if (reduceMotion()) drawStatic();
    }

    function drawStars(t) {
      for (const s of stars) {
        const a = Math.max(0.05, s.base + Math.sin(t * s.speed + s.phase) * s.amp);
        ctx.fillStyle = `rgba(${s.tint}, ${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
        if (s.big) {
          ctx.strokeStyle = `rgba(${s.tint}, ${(a * 0.42).toFixed(3)})`;
          ctx.lineWidth = 0.7;
          const l = 4.5 + s.r * 2;
          ctx.beginPath();
          ctx.moveTo(s.x - l, s.y);
          ctx.lineTo(s.x + l, s.y);
          ctx.moveTo(s.x, s.y - l);
          ctx.lineTo(s.x, s.y + l);
          ctx.stroke();
        }
      }
    }

    function heartPoint(theta) {
      const x = 16 * Math.pow(Math.sin(theta), 3);
      const y = 13 * Math.cos(theta) - 5 * Math.cos(2 * theta) - 2 * Math.cos(3 * theta) - Math.cos(4 * theta);
      return [x, y];
    }

    function addParticles(list) {
      const room = 850 - particles.length;
      if (room <= 0) return;
      if (list.length > room) list.length = room;
      for (const p of list) particles.push(p);
    }

    function createBurst(x, y, palette, opts) {
      opts = opts || {};
      const isHeart = !!opts.heart;
      const scale = opts.scale || 1;
      const p = pick(palette);
      const out = [];

      if (isHeart) {
        const size = Math.min(W, H) * 0.105 * scale * rnd(0.9, 1.14);
        const SEG = 86;
        for (let i = 0; i < SEG; i++) {
          const theta = (i / SEG) * Math.PI * 2;
          const [hx, hy] = heartPoint(theta);
          // Raw heart spans roughly x ±16, y −17…12; centre it and flip Y for canvas.
          const tx = (hx / 16) * size;
          const ty = -((hy + 2.5) / 15) * size;
          const c = pick(palette);
          out.push({
            kind: 'heart',
            cx: x, cy: y, tx, ty,
            age: 0,
            life: rnd(1.35, 1.95),
            delay: rnd(0, 0.05),
            size: rnd(1.3, 2.4),
            rgb: c,
            drift: rnd(-6, 6),
            rise: rnd(12, 26),
            seed: rand(0, 6.28)
          });
        }
        // A soft centre sparkle cluster.
        for (let i = 0; i < 18; i++) {
          const a = rnd(0, Math.PI * 2);
          const sp = rnd(14, Math.max(22, size * 0.55));
          out.push({
            kind: 'spark',
            x, y, px: x, py: y,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp,
            age: 0,
            life: rnd(0.55, 1.0),
            size: rnd(1.0, 1.8),
            rgb: c,
            seed: rand(0, 6.28)
          });
        }
        hearts.push({
          x, y, size, age: 0, life: 2.0, seed: rand(0, 6.28),
          color: pick(['255, 190, 205', '255, 224, 205', '243, 155, 177'])
        });
        return out;
      }

      const count = Math.round((opts.count || 84) * scale);
      const ring = Math.random() < 0.36;
      const maxSpeed = Math.min(320, Math.max(140, Math.min(W, H) * 0.20)) * scale;
      for (let i = 0; i < count; i++) {
        const a = ring
          ? (i / count) * Math.PI * 2 + rnd(-0.035, 0.035)
          : rnd(0, Math.PI * 2);
        const speed = ring
          ? maxSpeed * rnd(0.88, 1.04)
          : maxSpeed * Math.pow(Math.random(), 0.55);
        const c = p;
        out.push({
          kind: 'spark',
          x, y, px: x, py: y,
          vx: Math.cos(a) * speed,
          vy: Math.sin(a) * speed,
          age: 0,
          life: rnd(0.95, 1.85),
          size: rnd(1.05, 2.15),
          rgb: Math.random() < 0.78 ? c : pick(palette),
          seed: rand(0, 6.28)
        });
      }
      rings.push({ x, y, age: 0, life: 0.62, maxR: maxSpeed * 0.55, rgb: '255, 214, 196' });
      return out;
    }

    function launchRocket(x, y, heart) {
      if (W < 20 || H < 20) return;
      if (reduceMotion()) {
        // With reduced motion, a single still constellation blooms instantly.
        if (heart) fireHeart(x, y);
        else firePeony(x, y);
        drawStatic();
        return;
      }
      const startX = Math.max(W * 0.08, Math.min(W * 0.92, x + rnd(-W * 0.08, W * 0.08)));
      rockets.push({
        sx: startX, sy: H + 8,
        ex: x, ey: y,
        age: 0,
        dur: rnd(0.62, 0.95),
        heart,
        palette: heart ? HEART_PALETTE : pick(PALETTES),
        trail: [],
        seed: rand(0, 6.28)
      });
    }

    function fireHeart(x, y) {
      const rush = [];
      const size = Math.min(W, H) * 0.085;
      const SEG = 78;
      for (let i = 0; i < SEG; i++) {
        const theta = (i / SEG) * Math.PI * 2;
        const [hx, hy] = heartPoint(theta);
        rush.push({
          x: x + (hx / 16) * size,
          y: y - ((hy + 2.5) / 15) * size,
          r: rnd(1.1, 2.3),
          rgb: pick(HEART_PALETTE),
          phase: rand(0, 6.28)
        });
      }
      staticBurst = { x, y, mode: 'heart', list: rush };
    }

    function firePeony(x, y) {
      const palette = pick(PALETTES);
      const primary = pick(palette);
      const maxR = Math.max(48, Math.min(W, H) * 0.105);
      const list = [];
      const count = 66;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + rnd(-0.05, 0.05);
        const inner = i % 3 === 0;
        const radius = maxR * (inner ? rnd(0.26, 0.58) : rnd(0.86, 1.05));
        list.push({
          x: x + Math.cos(a) * radius,
          y: y + Math.sin(a) * radius,
          r: rnd(1.0, 2.15),
          rgb: Math.random() < 0.72 ? primary : pick(palette),
          phase: rand(0, 6.28)
        });
      }
      staticBurst = { x, y, mode: 'peony', list };
    }

    function drawStatic() {
      if (!W || !H) return;
      ctx.clearRect(0, 0, W, H);
      // Static stars, no twinkle.
      for (const s of stars) {
        ctx.fillStyle = `rgba(${s.tint}, ${(s.base * 0.9).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
        if (s.big) {
          ctx.strokeStyle = `rgba(${s.tint}, ${(s.base * 0.35).toFixed(3)})`;
          ctx.lineWidth = 0.7;
          const l = 4.5 + s.r * 2;
          ctx.beginPath();
          ctx.moveTo(s.x - l, s.y);
          ctx.lineTo(s.x + l, s.y);
          ctx.moveTo(s.x, s.y - l);
          ctx.lineTo(s.x, s.y + l);
          ctx.stroke();
        }
      }
      if (staticBurst && staticBurst.list && staticBurst.list.length) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const { list } = staticBurst;
        if (staticBurst.mode === 'heart') {
          // A faint stitched outline joins the constellation.
          ctx.strokeStyle = 'rgba(255, 170, 195, 0.26)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          list.forEach((q, i) => {
            if (i === 0) ctx.moveTo(q.x, q.y);
            else ctx.lineTo(q.x, q.y);
          });
          ctx.closePath();
          ctx.stroke();
        }
        for (const q of list) {
          ctx.fillStyle = q.rgb;
          ctx.globalAlpha = 0.16;
          ctx.beginPath();
          ctx.arc(q.x, q.y, q.r * 3.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 0.92;
          ctx.beginPath();
          ctx.arc(q.x, q.y, q.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    function draw(t) {
      ctx.clearRect(0, 0, W, H);
      drawStars(t);

      if (shootingStar) {
        const s = shootingStar;
        const p = s.age / s.life;
        const x = s.x + s.vx * s.age;
        const y = s.y + s.vy * s.age;
        const tailX = x - s.vx * 0.16;
        const tailY = y - s.vy * 0.16;
        const grad = ctx.createLinearGradient(tailX, tailY, x, y);
        grad.addColorStop(0, 'rgba(255, 236, 214, 0)');
        grad.addColorStop(1, `rgba(255, 242, 226, ${Math.sin(p * Math.PI) * 0.9})`);
        ctx.strokeStyle = grad;
        ctx.lineWidth = 1.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(tailX, tailY);
        ctx.lineTo(x, y);
        ctx.stroke();
      }

      // Rockets climbing through the dark.
      for (const r of rockets) {
        const k = Math.min(1, r.age / r.dur);
        const ease = 1 - Math.pow(1 - k, 1.8);
        const x = r.sx + (r.ex - r.sx) * ease + Math.sin(r.age * 24 + r.seed) * (1 - k) * 5;
        const y = r.sy + (r.ey - r.sy) * ease;
        r.trail.push({ x, y });
        if (r.trail.length > 8) r.trail.shift();
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineCap = 'round';
        for (let i = 1; i < r.trail.length; i++) {
          const a = i / r.trail.length;
          ctx.strokeStyle = `rgba(255, 220, 190, ${(a * 0.55).toFixed(3)})`;
          ctx.lineWidth = 0.7 + a * 1.3;
          ctx.beginPath();
          ctx.moveTo(r.trail[i - 1].x, r.trail[i - 1].y);
          ctx.lineTo(r.trail[i].x, r.trail[i].y);
          ctx.stroke();
        }
        ctx.fillStyle = 'rgba(255, 245, 226, 0.95)';
        ctx.beginPath();
        ctx.arc(x, y, 2.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      // Expanding shells / rings.
      for (const ring of rings) {
        const k = ring.age / ring.life;
        const rad = 6 + ring.maxR * (1 - Math.pow(1 - k, 2.2));
        ctx.strokeStyle = `rgba(${ring.rgb}, ${((1 - k) * 0.34).toFixed(3)})`;
        ctx.lineWidth = 1.4 * (1 - k) + 0.4;
        ctx.beginPath();
        ctx.arc(ring.x, ring.y, rad, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Heart-shaped clouds.
      for (const h of hearts) {
        const k = Math.min(1, h.age / 0.42);
        const ease = 1 - Math.pow(1 - k, 3);
        const alpha = Math.min(1, (h.life - h.age) / 0.85) * 0.85;
        if (alpha <= 0) continue;
        const grad = ctx.createRadialGradient(h.x, h.y, 0, h.x, h.y, h.size * 1.2);
        grad.addColorStop(0, `rgba(${h.color}, ${(0.16 * alpha * ease).toFixed(3)})`);
        grad.addColorStop(1, `rgba(${h.color}, 0)`);
        ctx.save();
        ctx.globalAlpha = 1;
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.size * 1.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Firework sparks.
      for (const p of particles) {
        const lifeK = Math.max(0, 1 - p.age / p.life);
        let alpha = Math.min(1, lifeK * 1.6);
        let flicker = 0.78 + 0.22 * Math.sin(p.age * 34 + p.seed);
        if (p.age > p.life * 0.74) flicker *= 0.55 + 0.45 * Math.abs(Math.sin(p.age * 48 + p.seed));
        alpha *= flicker;

        if (p.kind === 'heart') {
          if (p.age <= p.delay) continue;
          const k = Math.min(1, (p.age - p.delay) / 0.5);
          const ease = 1 - Math.pow(1 - k, 3);
          const x = p.cx + p.tx * ease + Math.sin(p.age * 1.6 + p.seed) * 2;
          const y = p.cy + p.ty * ease + p.rise * p.age * p.age * 0.25;
          ctx.fillStyle = p.rgb;
          ctx.globalAlpha = Math.max(0, alpha);
          ctx.beginPath();
          ctx.arc(x, y, p.size * (0.7 + 0.3 * ease), 0, Math.PI * 2);
          ctx.fill();
          // soft halo around every few sparks
          if (Math.floor(p.seed * 10) % 4 === 0) {
            ctx.globalAlpha = Math.max(0, alpha * 0.16);
            ctx.beginPath();
            ctx.arc(x, y, p.size * 4.2, 0, Math.PI * 2);
            ctx.fill();
          }
        } else {
          const fade = Math.max(0, alpha);
          if (fade <= 0.01) continue;
          ctx.globalAlpha = fade;
          ctx.strokeStyle = p.rgb;
          ctx.fillStyle = p.rgb;
          ctx.lineCap = 'round';
          ctx.lineWidth = p.size * (0.55 + 0.45 * lifeK);
          ctx.beginPath();
          ctx.moveTo(p.px, p.py);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
          ctx.globalAlpha = Math.min(1, fade * 1.15);
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 0.72, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
      ctx.globalAlpha = 1;
    }

    function update(dt) {
      // Rockets
      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i];
        r.age += dt;
        if (r.age >= r.dur) {
          const palette = r.palette;
          const burst = createBurst(r.ex, r.ey, palette, { heart: r.heart });
          addParticles(burst);
          rockets.splice(i, 1);
        }
      }
      // Rings
      for (let i = rings.length - 1; i >= 0; i--) {
        rings[i].age += dt;
        if (rings[i].age >= rings[i].life) rings.splice(i, 1);
      }
      // Heart clouds
      for (let i = hearts.length - 1; i >= 0; i--) {
        hearts[i].age += dt;
        if (hearts[i].age >= hearts[i].life) hearts.splice(i, 1);
      }
      // Particles
      const drag = Math.pow(0.62, dt);
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.age += dt;
        if (p.age >= p.life) { particles.splice(i, 1); continue; }
        if (p.kind === 'spark') {
          p.px = p.x;
          p.py = p.y;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vy += 34 * dt;
          p.vx *= drag;
          p.vy *= drag;
        }
      }
      // Shooting star
      nextMeteorIn -= dt;
      if (!shootingStar && nextMeteorIn <= 0) {
        const startX = rnd(W * 0.12, W * 0.82);
        const startY = rnd(H * 0.04, H * 0.35);
        const dir = Math.random() < 0.5 ? -1 : 1;
        shootingStar = {
          x: startX, y: startY,
          vx: dir * rnd(230, 330),
          vy: rnd(110, 170),
          age: 0, life: rnd(0.75, 1.1)
        };
        nextMeteorIn = rand(6, 12);
      }
      if (shootingStar) {
        shootingStar.age += dt;
        if (shootingStar.age >= shootingStar.life) shootingStar = null;
      }
      // Automatic fireworks while the section is on screen.
      nextAutoIn -= dt;
      if (nextAutoIn <= 0 && rockets.length < 2) {
        const x = rnd(W * 0.16, W * 0.84);
        const y = rnd(H * 0.14, H * 0.44);
        burstCounter += 1;
        launchRocket(x, y, burstCounter % 3 === 0);
        nextAutoIn = rand(2.5, 4.0);
      }
    }

    function frame(now) {
      rafId = requestAnimationFrame(frame);
      if (!visible || document.hidden) { last = now; return; }
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000 || 0));
      last = now;
      if (reduceMotion()) return;
      update(dt);
      draw(now / 1000);
    }

    function announceWish() {
      if (!text) return;
      const line = WISHES[wishIndex % WISHES.length];
      wishIndex += 1;
      window.clearTimeout(wishTimer);
      if (reduceMotion()) {
        text.textContent = line;
        return;
      }
      if (note) note.classList.add('is-changing');
      wishTimer = window.setTimeout(() => {
        text.textContent = line;
        if (note) note.classList.remove('is-changing');
      }, 230);
    }

    function triggerWish(x, y, opts) {
      opts = opts || {};
      if (x == null || y == null) {
        x = rand(W * 0.2, W * 0.8);
        y = rand(H * 0.14, H * 0.4);
      }
      x = Math.max(36, Math.min(W - 36, x));
      y = Math.max(60, Math.min(H - 60, y));
      burstCounter += 1;
      const heart = opts.heart != null ? opts.heart : burstCounter % 2 === 1;
      launchRocket(x, y, heart);
      announceWish();
    }

    function updateStaticAfterResize() {
      drawStatic();
    }

    // Clicking the sky makes a wish there.
    canvas.addEventListener('click', e => {
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      // Keep bursts away from the very top and from the CTA line.
      triggerWish(x, Math.min(y, H * 0.68));
    });

    if (button) {
      button.addEventListener('click', () => {
        triggerWish();
      });
    }

    // Resize
    let rt = 0;
    const doResize = () => {
      resize();
    };
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => {
        window.clearTimeout(rt);
        rt = window.setTimeout(doResize, 100);
      });
      ro.observe(canvas);
    }
    window.addEventListener('resize', () => {
      window.clearTimeout(rt);
      rt = window.setTimeout(doResize, 140);
    }, { passive: true });

    // Only animate while the finale is on screen.
    if (typeof IntersectionObserver !== 'undefined') {
      const io = new IntersectionObserver(entries => {
        const entry = entries[0];
        visible = entry.isIntersecting;
        if (visible && !started) {
          started = true;
          nextAutoIn = 1.0;
        }
        if (visible) {
          last = performance.now();
          if (reduceMotion()) drawStatic();
        }
      }, { threshold: 0.08 });
      io.observe(section);
    } else {
      visible = true;
      started = true;
    }

    onMotionChange(() => {
      rockets = [];
      particles = [];
      rings = [];
      hearts = [];
      shootingStar = null;
      staticBurst = null;
      if (reduceMotion()) {
        drawStatic();
      } else {
        last = performance.now();
        nextAutoIn = 0.8;
      }
    });

    resize();
    rafId = requestAnimationFrame(frame);

    NY.finale = {
      triggerWish,
      next: () => triggerWish(),
      get state() {
        return { visible, wishIndex, particles: particles.length };
      }
    };
  };
})();
