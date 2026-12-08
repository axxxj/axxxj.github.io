/**
 * Tactile Geometric Playground — Hero Header
 * Evolved from ajames.co.uk's colourful floating geometric shapes.
 * Supports: gentle float, pointer repulsion, click-to-morph + sparks,
 * drag-and-flick with soft elastic collisions, collapsible rotary dials
 * (Amount, Size, Excitement), and prefers-reduced-motion.
 */

(function initPlayground() {
  const canvas = document.getElementById('hero-canvas');
  const hero = document.getElementById('top');
  const stage = document.getElementById('hero-stage') || hero;
  const card = document.querySelector('.hero__card');
  const shuffleBtn = document.getElementById('playground-shuffle');
  const playfulTrigger = document.getElementById('playful-trigger');
  const tuneBtn = document.getElementById('playground-tune');
  const dialPopover = document.getElementById('playground-dials');
  const resetBtn = document.getElementById('playground-reset');

  if (!canvas || !stage) return;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const PALETTE = [
    '#E84C4C', // Coral red
    '#F4B41A', // Sunshine yellow
    '#10B981', // Emerald mint
    '#3B82F6', // Cobalt blue
    '#D946EF', // Berry magenta
    '#F97316', // Tangerine
    '#8B5CF6', // Violet
  ];

  const SHAPE_TYPES = [
    'circle',
    'star',
    'hexagon',
    'roundRect',
    'triangle',
    'burst',
    'pentagon',
  ];

  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let isReducedMotion = reducedMotionQuery.matches;

  let width = 0;
  let height = 0;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  let shapes = [];
  let sparks = [];
  let rafId = null;

  // Live playground settings controlled by the rotary dials
  const settings = {
    amount: 22,
    size: 1.0,
    excitement: 1.0,
  };

  let userTunedAmount = false;
  let userTunedSize = false;

  // Mobile device tilt state (gentle gravity/drift from DeviceOrientationEvent)
  const tilt = {
    x: 0,
    y: 0,
    baseBeta: null,
    active: false,
  };

  const pointer = {
    x: -9999,
    y: -9999,
    vx: 0,
    vy: 0,
    active: false,
    down: false,
    draggedShape: null,
    dragOffsetX: 0,
    dragOffsetY: 0,
    downX: 0,
    downY: 0,
    moved: false,
  };

  function rand(min, max) {
    return min + Math.random() * (max - min);
  }

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function clamp(val, min, max) {
    return Math.min(max, Math.max(min, val));
  }

  function getCardRect() {
    if (!card) return null;
    const stageRect = stage.getBoundingClientRect();
    const r = card.getBoundingClientRect();
    return {
      left: r.left - stageRect.left,
      right: r.right - stageRect.left,
      top: r.top - stageRect.top,
      bottom: r.bottom - stageRect.top,
      cx: r.left - stageRect.left + r.width / 2,
      cy: r.top - stageRect.top + r.height / 2,
    };
  }

  function createShape(index, popIn = false) {
    const type = SHAPE_TYPES[index % SHAPE_TYPES.length];
    const color = PALETTE[index % PALETTE.length];
    const baseRadius = rand(18, 33);
    const radius = baseRadius * settings.size;
    const cardRect = getCardRect();

    let x = rand(radius + 20, Math.max(radius + 40, width - radius - 20));
    let y = rand(radius + 20, Math.max(radius + 40, height - radius - 20));

    return {
      x,
      y,
      vx: rand(-0.45, 0.45) * settings.excitement,
      vy: rand(-0.45, 0.45) * settings.excitement,
      baseRadius,
      radius,
      scale: popIn ? 0.25 : 1,
      scaleVel: popIn ? 0.14 : 0,
      angle: rand(0, Math.PI * 2),
      vAngle: rand(-0.008, 0.008),
      type,
      color,
      strokeWidth: rand(4.5, 6.15),
      filled: Math.random() < 0.18,
      driftPhase: rand(0, Math.PI * 2),
      driftSpeed: rand(0.006, 0.014),
    };
  }

  function syncShapeCount(targetCount, animateNew = true) {
    const clamped = Math.round(clamp(targetCount, 6, 56));
    settings.amount = clamped;

    while (shapes.length < clamped) {
      const s = createShape(shapes.length, animateNew);
      shapes.push(s);
      if (animateNew && !isReducedMotion) {
        spawnSparks(s.x, s.y, s.color, 4);
      }
    }

    while (shapes.length > clamped) {
      const removed = shapes.pop();
      if (removed && pointer.draggedShape === removed) {
        pointer.draggedShape = null;
      }
    }

    if (isReducedMotion) drawFrame();
  }

  function applyShapeSize(scaleMultiplier) {
    settings.size = clamp(scaleMultiplier, 0.6, 2.0);
    for (const s of shapes) {
      s.radius = s.baseRadius * settings.size;
    }
    if (isReducedMotion) drawFrame();
  }

  function applyExcitement(level) {
    const prev = settings.excitement;
    settings.excitement = clamp(level, 0.2, 2.2);
    // Give shapes a playful little jolt when turning excitement up
    if (settings.excitement > prev && !isReducedMotion) {
      const kick = (settings.excitement - prev) * 2.2;
      for (const s of shapes) {
        s.vx += rand(-kick, kick);
        s.vy += rand(-kick, kick);
        s.vAngle += rand(-0.025, 0.025) * kick;
      }
    }
  }

  function viewportScaleFactor() {
    // Smooth 0..1 curve from mobile (375px) up to 4K desktop (2560px+)
    return clamp((width - 375) / (2560 - 375), 0, 1);
  }

  function defaultAmountForViewport() {
    const t = viewportScaleFactor();
    return Math.round(16 + t * 28); // 16 on mobile -> ~28 laptop -> 44 on 4K
  }

  function defaultSizeForViewport() {
    const t = viewportScaleFactor();
    const raw = 1.0 + t * 0.5; // 1.0x on mobile -> ~1.2x laptop -> 1.5x on 4K
    return Number((Math.round(raw / 0.05) * 0.05).toFixed(2));
  }

  function resize() {
    canvas.style.width = '';
    canvas.style.height = '';
    const rect = canvas.getBoundingClientRect();
    width = rect.width;
    height = rect.height;
    dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (shapes.length === 0) {
      settings.size = defaultSizeForViewport();
      settings.amount = defaultAmountForViewport();
      syncShapeCount(settings.amount, false);
      applyShapeSize(settings.size);
      syncAllDialUIs();
    } else {
      if (!userTunedSize) {
        applyShapeSize(defaultSizeForViewport());
      }
      if (!userTunedAmount) {
        syncShapeCount(defaultAmountForViewport(), false);
      }
      for (const s of shapes) {
        s.x = clamp(s.x, s.radius + 10, Math.max(s.radius + 10, width - s.radius - 10));
        s.y = clamp(s.y, s.radius + 10, Math.max(s.radius + 10, height - s.radius - 10));
      }
      syncAllDialUIs();
    }

    if (isReducedMotion) {
      drawFrame();
    }
  }

  function spawnSparks(x, y, color, count = 8) {
    const boosted = Math.max(3, Math.round(count * (0.65 + settings.excitement * 0.45)));
    for (let i = 0; i < boosted; i++) {
      const a = (Math.PI * 2 * i) / boosted + rand(-0.25, 0.25);
      const speed = rand(2.0, 4.8) * (0.6 + settings.excitement * 0.5);
      sparks.push({
        x,
        y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        size: rand(3.2, 6.2),
        color: Math.random() < 0.65 ? color : pick(PALETTE),
        life: 1,
        decay: rand(0.024, 0.042),
        angle: rand(0, Math.PI * 2),
        vAngle: rand(-0.15, 0.15),
        kind: Math.random() < 0.5 ? 'circle' : 'square',
      });
    }
  }

  function drawShapePath(s) {
    const r = s.radius * s.scale;
    ctx.beginPath();

    switch (s.type) {
      case 'circle':
        ctx.arc(0, 0, r * 0.85, 0, Math.PI * 2);
        break;

      case 'roundRect': {
        const w = r * 1.5;
        const h = r * 1.12;
        const cr = r * 0.34;
        ctx.moveTo(-w / 2 + cr, -h / 2);
        ctx.arcTo(w / 2, -h / 2, w / 2, h / 2, cr);
        ctx.arcTo(w / 2, h / 2, -w / 2, h / 2, cr);
        ctx.arcTo(-w / 2, h / 2, -w / 2, -h / 2, cr);
        ctx.arcTo(-w / 2, -h / 2, w / 2, -h / 2, cr);
        ctx.closePath();
        break;
      }

      case 'triangle': {
        for (let i = 0; i < 3; i++) {
          const a = (i * Math.PI * 2) / 3 - Math.PI / 2;
          const px = Math.cos(a) * r;
          const py = Math.sin(a) * r;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        break;
      }

      case 'pentagon': {
        for (let i = 0; i < 5; i++) {
          const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
          const px = Math.cos(a) * r * 0.92;
          const py = Math.sin(a) * r * 0.92;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        break;
      }

      case 'hexagon': {
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI * 2) / 6;
          const px = Math.cos(a) * r * 0.92;
          const py = Math.sin(a) * r * 0.92;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        break;
      }

      case 'star': {
        const points = 5;
        const outer = r;
        const inner = r * 0.48;
        for (let i = 0; i < points * 2; i++) {
          const rad = i % 2 === 0 ? outer : inner;
          const a = (i * Math.PI) / points - Math.PI / 2;
          const px = Math.cos(a) * rad;
          const py = Math.sin(a) * rad;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        break;
      }

      case 'burst': {
        const rays = 8;
        for (let i = 0; i < rays; i++) {
          const a = (i * Math.PI * 2) / rays;
          ctx.moveTo(Math.cos(a) * r * 0.34, Math.sin(a) * r * 0.34);
          ctx.lineTo(Math.cos(a) * r * 0.92, Math.sin(a) * r * 0.92);
        }
        break;
      }
    }
  }

  function updatePhysics() {
    const cardRect = getCardRect();
    const exc = settings.excitement;
    const maxSpeed = 6 + exc * 5.5;
    const damping = clamp(0.962 + exc * 0.011, 0.96, 0.988);
    const bounce = clamp(0.65 + exc * 0.16, 0.65, 0.98);

    for (let i = 0; i < shapes.length; i++) {
      const s = shapes[i];

      // Spring scale back to 1
      const scaleForce = (1 - s.scale) * 0.18;
      s.scaleVel = (s.scaleVel + scaleForce) * 0.76;
      s.scale += s.scaleVel;

      if (pointer.draggedShape === s) {
        const targetX = pointer.x + pointer.dragOffsetX;
        const targetY = pointer.y + pointer.dragOffsetY;
        s.vx = (targetX - s.x) * 0.35;
        s.vy = (targetY - s.y) * 0.35;
        s.x += s.vx;
        s.y += s.vy;
        s.angle += s.vx * 0.015;
        continue;
      }

      // Ambient float scaled by excitement
      s.driftPhase += s.driftSpeed * (0.55 + exc * 0.65);
      s.vx += Math.cos(s.driftPhase) * 0.013 * exc;
      s.vy += Math.sin(s.driftPhase * 0.9) * 0.013 * exc;

      // Mobile tilt reaction (gentle directional drift scaled by excitement)
      if (tilt.active) {
        const tiltForce = 0.22 * (0.5 + exc * 0.55);
        s.vx += tilt.x * tiltForce;
        s.vy += tilt.y * tiltForce;
        s.vAngle += tilt.x * 0.0025;
      }

      // Pointer magnetic repulsion scaled by excitement
      if (pointer.active) {
        const dx = s.x - pointer.x;
        const dy = s.y - pointer.y;
        const dist = Math.hypot(dx, dy);
        const influenceRadius = 110 + exc * 45;
        if (dist > 0.1 && dist < influenceRadius) {
          const strength = (1 - dist / influenceRadius) * 0.65 * exc;
          s.vx += (dx / dist) * strength + pointer.vx * 0.018 * exc;
          s.vy += (dy / dist) * strength + pointer.vy * 0.018 * exc;
          s.vAngle += (dx > 0 ? 1 : -1) * strength * 0.0045;
        }
      }

      s.vx *= damping;
      s.vy *= damping;
      s.vAngle *= 0.985;

      const speed = Math.hypot(s.vx, s.vy);
      if (speed > maxSpeed) {
        s.vx = (s.vx / speed) * maxSpeed;
        s.vy = (s.vy / speed) * maxSpeed;
      }

      s.x += s.vx;
      s.y += s.vy;
      s.angle += s.vAngle * (0.6 + exc * 0.5);

      // Soft wall bounce
      const margin = s.radius + 10;
      if (s.x < margin) {
        s.x = margin;
        s.vx = Math.abs(s.vx) * bounce;
      } else if (s.x > width - margin) {
        s.x = width - margin;
        s.vx = -Math.abs(s.vx) * bounce;
      }

      if (s.y < margin) {
        s.y = margin;
        s.vy = Math.abs(s.vy) * bounce;
      } else if (s.y > height - margin) {
        s.y = height - margin;
        s.vy = -Math.abs(s.vy) * bounce;
      }
    }

    // Soft elastic shape-to-shape collisions
    for (let i = 0; i < shapes.length; i++) {
      for (let j = i + 1; j < shapes.length; j++) {
        const a = shapes[i];
        const b = shapes[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const minDist = a.radius + b.radius + 8;

        if (dist > 0.1 && dist < minDist) {
          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = (minDist - dist) * 0.5;

          if (pointer.draggedShape !== a) {
            a.x -= nx * overlap;
            a.y -= ny * overlap;
          }
          if (pointer.draggedShape !== b) {
            b.x += nx * overlap;
            b.y += ny * overlap;
          }

          const dvx = b.vx - a.vx;
          const dvy = b.vy - a.vy;
          const relVel = dvx * nx + dvy * ny;
          if (relVel < 0) {
            const impulse = -bounce * relVel;
            if (pointer.draggedShape !== a) {
              a.vx -= impulse * nx * 0.5;
              a.vy -= impulse * ny * 0.5;
            }
            if (pointer.draggedShape !== b) {
              b.vx += impulse * nx * 0.5;
              b.vy += impulse * ny * 0.5;
            }
          }
        }
      }
    }

    // Update sparks
    for (let i = sparks.length - 1; i >= 0; i--) {
      const p = sparks[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vx *= 0.93;
      p.vy *= 0.93;
      p.angle += p.vAngle;
      p.life -= p.decay;
      if (p.life <= 0) {
        sparks.splice(i, 1);
      }
    }

    pointer.vx *= 0.8;
    pointer.vy *= 0.8;
  }

  function drawFrame() {
    ctx.clearRect(0, 0, width, height);

    for (const s of shapes) {
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);
      ctx.lineWidth = s.strokeWidth * (0.85 + settings.size * 0.15);
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.strokeStyle = s.color;

      drawShapePath(s);

      if (s.type !== 'burst') {
        ctx.fillStyle = s.filled ? `${s.color}22` : `${s.color}0D`;
        ctx.fill();
      }
      ctx.stroke();
      ctx.restore();
    }

    for (const p of sparks) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.fillStyle = p.color;
      if (p.kind === 'circle') {
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(-p.size * 0.5, -p.size * 0.5, p.size, p.size);
      }
      ctx.restore();
    }
  }

  function tick() {
    updatePhysics();
    drawFrame();
    rafId = requestAnimationFrame(tick);
  }

  function getPointerPos(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  }

  function hitTest(x, y) {
    for (let i = shapes.length - 1; i >= 0; i--) {
      const s = shapes[i];
      if (Math.hypot(x - s.x, y - s.y) <= s.radius * 1.15) {
        return s;
      }
    }
    return null;
  }

  function morphShape(s) {
    const nextTypeIdx = (SHAPE_TYPES.indexOf(s.type) + 1 + Math.floor(Math.random() * 2)) % SHAPE_TYPES.length;
    const nextColorIdx = (PALETTE.indexOf(s.color) + 1 + Math.floor(Math.random() * 2)) % PALETTE.length;
    s.type = SHAPE_TYPES[nextTypeIdx];
    s.color = PALETTE[nextColorIdx];
    s.filled = !s.filled;
    s.scale = 1.38;
    s.scaleVel = 0.08;
    s.vAngle = rand(-0.08, 0.08) * settings.excitement;
    spawnSparks(s.x, s.y, s.color, 9);
  }

  // Pointer Events on Hero (tracks mouse even while moving over the frosted card)
  const pointerHost = hero || stage;
  pointerHost.addEventListener('pointermove', (e) => {
    const pos = getPointerPos(e);
    pointer.vx = pos.x - pointer.x;
    pointer.vy = pos.y - pointer.y;
    pointer.x = pos.x;
    pointer.y = pos.y;
    pointer.active = true;

    if (pointer.down && Math.hypot(pos.x - pointer.downX, pos.y - pointer.downY) > 6) {
      pointer.moved = true;
    }

    if (!pointer.down) {
      const hit = hitTest(pos.x, pos.y);
      canvas.style.cursor = hit ? 'grab' : 'default';
    }
  });

  pointerHost.addEventListener('pointerleave', () => {
    pointer.active = false;
    pointer.down = false;
    pointer.draggedShape = null;
    canvas.style.cursor = 'default';
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (isReducedMotion) return;
    const pos = getPointerPos(e);
    pointer.x = pos.x;
    pointer.y = pos.y;
    pointer.downX = pos.x;
    pointer.downY = pos.y;
    pointer.down = true;
    pointer.moved = false;

    const hit = hitTest(pos.x, pos.y);
    if (hit) {
      pointer.draggedShape = hit;
      pointer.dragOffsetX = hit.x - pos.x;
      pointer.dragOffsetY = hit.y - pos.y;
      hit.scale = 1.15;
      canvas.style.cursor = 'grabbing';
    }
  });

  window.addEventListener('pointerup', (e) => {
    if (!pointer.down) return;
    const pos = getPointerPos(e);

    if (pointer.draggedShape) {
      if (!pointer.moved) {
        morphShape(pointer.draggedShape);
      }
      pointer.draggedShape = null;
      canvas.style.cursor = 'default';
    } else if (!pointer.moved && e.target === canvas) {
      const burstColor = pick(PALETTE);
      spawnSparks(pos.x, pos.y, burstColor, 7);
      for (const s of shapes) {
        const dx = s.x - pos.x;
        const dy = s.y - pos.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 0.1 && dist < 240) {
          const force = (1 - dist / 240) * 6 * settings.excitement;
          s.vx += (dx / dist) * force;
          s.vy += (dy / dist) * force;
          s.scale = 1.16;
        }
      }
    }

    pointer.down = false;
  });

  // Shuffle action (shared by Shuffle button and "playful" Easter egg)
  function shuffleShapes() {
    // Randomize dial settings around the current viewport's natural scale
    const baseAmt = defaultAmountForViewport();
    const baseSize = defaultSizeForViewport();
    const newAmount = Math.round(clamp(rand(baseAmt * 0.65, baseAmt * 1.35), 8, 52));
    const newSize = Math.round(clamp(rand(baseSize * 0.78, baseSize * 1.28), 0.65, 1.9) / 0.05) * 0.05;
    const newExcitement = Math.round(rand(0.4, 2.0) / 0.1) * 0.1;

    userTunedAmount = true;
    userTunedSize = true;
    syncShapeCount(newAmount, false);
    applyShapeSize(Number(newSize.toFixed(2)));
    applyExcitement(Number(newExcitement.toFixed(2)));
    syncAllDialUIs();

    const impulse = 4.5 + settings.excitement * 2.5;
    for (const s of shapes) {
      s.type = pick(SHAPE_TYPES);
      s.color = pick(PALETTE);
      s.vx = rand(-impulse, impulse);
      s.vy = rand(-impulse, impulse);
      s.vAngle = rand(-0.09, 0.09) * settings.excitement;
      s.scale = 1.28;
      if (!isReducedMotion) {
        spawnSparks(s.x, s.y, s.color, 4);
      }
    }
    if (isReducedMotion) drawFrame();
  }

  if (shuffleBtn) {
    shuffleBtn.addEventListener('click', shuffleShapes);
  }

  if (playfulTrigger) {
    let lastTriggeredAt = 0;

    const triggerPlayful = () => {
      const now = Date.now();
      if (now - lastTriggeredAt < 300) return;
      lastTriggeredAt = now;

      shuffleShapes();
      playfulTrigger.classList.add('is-popped');
      window.setTimeout(() => playfulTrigger.classList.remove('is-popped'), 220);
    };

    playfulTrigger.addEventListener('pointerup', (e) => {
      if (e.pointerType === 'touch' || e.pointerType === 'pen') {
        e.preventDefault();
        e.stopPropagation();
        triggerPlayful();
      }
    });

    playfulTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      triggerPlayful();
    });

    playfulTrigger.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        triggerPlayful();
      }
    });
  }

  // =========================================================================
  // Collapsible Rotary Dials (Amount, Size, Excitement)
  // =========================================================================

  const ARC_LENGTH = 122.52; // 270 degrees of r=26 circle (circumference 163.36)
  const CIRCUMFERENCE = 163.36;
  const dialControls = Array.from(document.querySelectorAll('.dial-control'));

  function formatDialValue(key, value) {
    if (key === 'amount') return String(Math.round(value));
    if (key === 'size') return `${value.toFixed(1)}×`;
    if (key === 'excitement') {
      const pct = Math.round(((value - 0.2) / 2.0) * 100);
      return `${pct}%`;
    }
    return String(value);
  }

  function updateDialVisual(controlEl, value) {
    const key = controlEl.dataset.dial;
    const min = parseFloat(controlEl.dataset.min);
    const max = parseFloat(controlEl.dataset.max);
    const norm = clamp((value - min) / (max - min), 0, 1);

    const knob = controlEl.querySelector('.dial-knob');
    const cap = controlEl.querySelector('.dial-cap');
    const fill = controlEl.querySelector('.dial-fill');
    const valueEl = controlEl.querySelector('[data-value]');

    // Angle runs from -135deg to +135deg
    const deg = -135 + norm * 270;
    if (cap) cap.style.transform = `rotate(${deg}deg)`;
    if (fill) fill.style.strokeDasharray = `${(norm * ARC_LENGTH).toFixed(2)} ${CIRCUMFERENCE}`;
    if (valueEl) valueEl.textContent = formatDialValue(key, value);
    if (knob) {
      knob.setAttribute('aria-valuenow', String(Number(value.toFixed(2))));
      knob.setAttribute('aria-valuetext', formatDialValue(key, value));
    }
  }

  function setDialValue(controlEl, rawVal) {
    const key = controlEl.dataset.dial;
    const min = parseFloat(controlEl.dataset.min);
    const max = parseFloat(controlEl.dataset.max);
    const step = parseFloat(controlEl.dataset.step) || 1;
    const stepped = Math.round(clamp(rawVal, min, max) / step) * step;
    const val = Number(stepped.toFixed(2));

    if (key === 'amount') {
      userTunedAmount = true;
      syncShapeCount(val, true);
    }
    if (key === 'size') {
      userTunedSize = true;
      applyShapeSize(val);
    }
    if (key === 'excitement') applyExcitement(val);

    updateDialVisual(controlEl, settings[key]);
  }

  function syncAllDialUIs() {
    dialControls.forEach((ctrl) => {
      const key = ctrl.dataset.dial;
      if (key in settings) {
        updateDialVisual(ctrl, settings[key]);
      }
    });
  }

  // Wire up pointer drag, scroll wheel, double-click, and keyboard on each dial
  dialControls.forEach((ctrl) => {
    const knob = ctrl.querySelector('.dial-knob');
    if (!knob) return;

    const key = ctrl.dataset.dial;
    const min = parseFloat(ctrl.dataset.min);
    const max = parseFloat(ctrl.dataset.max);
    const step = parseFloat(ctrl.dataset.step) || 1;

    let dragging = false;
    let startY = 0;
    let startVal = settings[key];

    knob.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      dragging = true;
      startY = e.clientY;
      startVal = settings[key];
      knob.classList.add('is-dragging');
      knob.setPointerCapture(e.pointerId);
    });

    knob.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      e.stopPropagation();
      const dy = startY - e.clientY; // drag up increases value
      const sensitivity = (max - min) / 110;
      setDialValue(ctrl, startVal + dy * sensitivity);
    });

    const endDrag = (e) => {
      if (!dragging) return;
      dragging = false;
      knob.classList.remove('is-dragging');
      if (e && knob.hasPointerCapture(e.pointerId)) {
        knob.releasePointerCapture(e.pointerId);
      }
    };

    knob.addEventListener('pointerup', endDrag);
    knob.addEventListener('pointercancel', endDrag);

    knob.addEventListener('wheel', (e) => {
      e.preventDefault();
      const dir = e.deltaY < 0 ? 1 : -1;
      setDialValue(ctrl, settings[key] + dir * step);
    }, { passive: false });

    knob.addEventListener('dblclick', () => {
      let def = parseFloat(ctrl.dataset.default);
      if (key === 'amount') {
        userTunedAmount = false;
        def = defaultAmountForViewport();
      } else if (key === 'size') {
        userTunedSize = false;
        def = defaultSizeForViewport();
      }
      setDialValue(ctrl, def);
    });

    knob.addEventListener('keydown', (e) => {
      let next = null;
      if (e.key === 'ArrowUp' || e.key === 'ArrowRight') next = settings[key] + step;
      else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') next = settings[key] - step;
      else if (e.key === 'PageUp') next = settings[key] + step * 3;
      else if (e.key === 'PageDown') next = settings[key] - step * 3;
      else if (e.key === 'Home') next = min;
      else if (e.key === 'End') next = max;

      if (next !== null) {
        e.preventDefault();
        setDialValue(ctrl, next);
      }
    });
  });

  // Popover toggle & Reset
  function setPopoverOpen(open) {
    if (!dialPopover || !tuneBtn) return;
    dialPopover.classList.toggle('is-open', open);
    dialPopover.setAttribute('aria-hidden', String(!open));
    tuneBtn.setAttribute('aria-expanded', String(open));
  }

  if (tuneBtn && dialPopover) {
    tuneBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const isOpen = dialPopover.classList.contains('is-open');
      setPopoverOpen(!isOpen);
    });

    document.addEventListener('click', (e) => {
      if (
        dialPopover.classList.contains('is-open') &&
        !dialPopover.contains(e.target) &&
        !tuneBtn.contains(e.target)
      ) {
        setPopoverOpen(false);
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && dialPopover.classList.contains('is-open')) {
        setPopoverOpen(false);
        tuneBtn.focus();
      }
    });
  }

  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      userTunedAmount = false;
      userTunedSize = false;
      syncShapeCount(defaultAmountForViewport(), true);
      applyShapeSize(defaultSizeForViewport());
      applyExcitement(1.0);
      syncAllDialUIs();
    });
  }

  // =========================================================================
  // Mobile Device Orientation (tilt to drift shapes)
  // Note: Requires HTTPS (e.g. GitHub Pages) on modern mobile browsers.
  // =========================================================================

  let orientationBound = false;

  function handleDeviceOrientation(e) {
    if (isReducedMotion || e.gamma === null || e.beta === null) return;

    // Calibrate resting forward/back tilt on first reading so holding the phone normally feels neutral
    if (tilt.baseBeta === null) {
      tilt.baseBeta = clamp(e.beta, 10, 70);
    }

    const screenAngle = (window.screen && window.screen.orientation && window.screen.orientation.angle)
      || window.orientation
      || 0;

    let rawX = clamp(e.gamma, -45, 45) / 45;
    let rawY = clamp(e.beta - tilt.baseBeta, -45, 45) / 45;

    if (screenAngle === 90) {
      const tmp = rawX;
      rawX = rawY;
      rawY = -tmp;
    } else if (screenAngle === -90 || screenAngle === 270) {
      const tmp = rawX;
      rawX = -rawY;
      rawY = tmp;
    }

    // Smooth with a gentle low-pass filter
    tilt.x += (rawX - tilt.x) * 0.14;
    tilt.y += (rawY - tilt.y) * 0.14;
    tilt.active = true;
  }

  function enableDeviceOrientation() {
    if (orientationBound || typeof window.DeviceOrientationEvent === 'undefined') return;

    if (typeof window.DeviceOrientationEvent.requestPermission === 'function') {
      // iOS 13+ requires permission from a user gesture
      const requestOnGesture = () => {
        if (orientationBound) return;
        window.DeviceOrientationEvent.requestPermission()
          .then((state) => {
            if (state === 'granted' && !orientationBound) {
              orientationBound = true;
              window.addEventListener('deviceorientation', handleDeviceOrientation, { passive: true });
            }
          })
          .catch(() => {});
      };
      window.addEventListener('pointerdown', requestOnGesture, { once: true, passive: true });
    } else {
      orientationBound = true;
      window.addEventListener('deviceorientation', handleDeviceOrientation, { passive: true });
    }
  }

  enableDeviceOrientation();

  reducedMotionQuery.addEventListener('change', (e) => {
    isReducedMotion = e.matches;
    if (isReducedMotion && rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
      drawFrame();
    } else if (!isReducedMotion && !rafId) {
      tick();
    }
  });

  window.addEventListener('resize', resize);
  if ('ResizeObserver' in window) {
    const stageResizeObserver = new ResizeObserver(() => resize());
    stageResizeObserver.observe(stage);
  }
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(resize);
  }
  resize();
  syncAllDialUIs();

  if (isReducedMotion) {
    drawFrame();
  } else {
    tick();
  }

  // =========================================================================
  // Escaped Shapes — subtle stray shapes peeking from the margins on scroll
  // =========================================================================
  const escapedCanvas = document.getElementById('escaped-shapes');
  if (escapedCanvas) {
    const ectx = escapedCanvas.getContext('2d');
    if (ectx) {
      let ew = 0;
      let eh = 0;
      let edpr = Math.min(window.devicePixelRatio || 1, 2);
      let guest = null;
      let guestRaf = null;
      let nextSpawnAt = 0;
      let guestPointer = { x: -9999, y: -9999 };

      function resizeEscaped() {
        ew = window.innerWidth;
        eh = window.innerHeight;
        edpr = Math.min(window.devicePixelRatio || 1, 2);
        escapedCanvas.width = Math.round(ew * edpr);
        escapedCanvas.height = Math.round(eh * edpr);
        ectx.setTransform(edpr, 0, 0, edpr, 0, 0);
      }

      function drawEscapedPath(g) {
        const r = g.radius;
        ectx.beginPath();
        switch (g.type) {
          case 'circle':
            ectx.arc(0, 0, r * 0.85, 0, Math.PI * 2);
            break;
          case 'roundRect': {
            const w = r * 1.5;
            const h = r * 1.12;
            const cr = r * 0.34;
            ectx.moveTo(-w / 2 + cr, -h / 2);
            ectx.arcTo(w / 2, -h / 2, w / 2, h / 2, cr);
            ectx.arcTo(w / 2, h / 2, -w / 2, h / 2, cr);
            ectx.arcTo(-w / 2, h / 2, -w / 2, -h / 2, cr);
            ectx.arcTo(-w / 2, -h / 2, w / 2, -h / 2, cr);
            ectx.closePath();
            break;
          }
          case 'triangle':
          case 'pentagon':
          case 'hexagon': {
            const sides = g.type === 'triangle' ? 3 : g.type === 'pentagon' ? 5 : 6;
            const rot = g.type === 'hexagon' ? 0 : -Math.PI / 2;
            const rad = g.type === 'triangle' ? r : r * 0.92;
            for (let i = 0; i < sides; i++) {
              const a = (i * Math.PI * 2) / sides + rot;
              const px = Math.cos(a) * rad;
              const py = Math.sin(a) * rad;
              if (i === 0) ectx.moveTo(px, py);
              else ectx.lineTo(px, py);
            }
            ectx.closePath();
            break;
          }
          case 'star': {
            for (let i = 0; i < 10; i++) {
              const rad = i % 2 === 0 ? r : r * 0.48;
              const a = (i * Math.PI) / 5 - Math.PI / 2;
              const px = Math.cos(a) * rad;
              const py = Math.sin(a) * rad;
              if (i === 0) ectx.moveTo(px, py);
              else ectx.lineTo(px, py);
            }
            ectx.closePath();
            break;
          }
          case 'burst': {
            for (let i = 0; i < 8; i++) {
              const a = (i * Math.PI * 2) / 8;
              ectx.moveTo(Math.cos(a) * r * 0.34, Math.sin(a) * r * 0.34);
              ectx.lineTo(Math.cos(a) * r * 0.92, Math.sin(a) * r * 0.92);
            }
            break;
          }
        }
      }

      function spawnEscapedShape() {
        const radius = ew < 720 ? rand(16, 23) : rand(22, 32);
        const onLeft = Math.random() < 0.5;
        // Hug the left or right edge of the 1320px content container (never lost at 4K corners, never over center prose)
        const containerW = Math.min(ew - 40, 1320);
        const leftEdge = (ew - containerW) / 2;
        const rightEdge = leftEdge + containerW;

        let x;
        if (ew > 1100) {
          x = onLeft
            ? rand(Math.max(radius + 12, leftEdge - 72), leftEdge + 24)
            : rand(rightEdge - 24, Math.min(ew - radius - 12, rightEdge + 72));
        } else {
          x = onLeft ? rand(radius + 10, radius + 36) : rand(ew - radius - 36, ew - radius - 10);
        }
        const y = rand(eh * 0.2, eh * 0.8);

        guest = {
          x,
          y,
          vx: rand(-0.22, 0.22),
          vy: rand(-0.24, 0.24),
          radius,
          scale: 0.86,
          angle: rand(0, Math.PI * 2),
          vAngle: rand(-0.012, 0.012),
          type: pick(SHAPE_TYPES),
          color: pick(PALETTE),
          strokeWidth: rand(4.2, 5.4),
          bornAt: performance.now(),
          duration: rand(6500, 9500),
          vanishAlpha: 1,
          skittish: false,
        };
      }

      function tickEscaped(now) {
        if (isReducedMotion) {
          ectx.clearRect(0, 0, ew, eh);
          guest = null;
          guestRaf = null;
          return;
        }

        const pastHero = window.scrollY > 360;

        if (!guest) {
          if (pastHero) {
            if (!nextSpawnAt) {
              nextSpawnAt = now + rand(1000, 2200);
            } else if (now >= nextSpawnAt) {
              spawnEscapedShape();
              nextSpawnAt = 0;
            }
          } else {
            nextSpawnAt = 0;
          }
          guestRaf = requestAnimationFrame(tickEscaped);
          return;
        }

        const elapsed = now - guest.bornAt;
        const progress = clamp(elapsed / guest.duration, 0, 1);

        // Skittish reaction: dart away from the cursor and fade out
        const dx = guest.x - guestPointer.x;
        const dy = guest.y - guestPointer.y;
        const dist = Math.hypot(dx, dy);
        if (!guest.skittish && dist < 150) {
          spookGuest(dx, dy, dist);
        }

        if (guest.skittish) {
          guest.x += guest.vx;
          guest.y += guest.vy;
          guest.vx *= 0.94;
          guest.vy *= 0.94;
          guest.vanishAlpha = Math.max(0, guest.vanishAlpha - 0.055);
          guest.scale = Math.max(0.7, guest.scale - 0.015);
        } else {
          guest.x += guest.vx + Math.cos(elapsed * 0.0018) * 0.14;
          guest.y += guest.vy + Math.sin(elapsed * 0.0021) * 0.14;
          guest.scale += (1 - guest.scale) * 0.05;
        }
        guest.angle += guest.vAngle;

        ectx.clearRect(0, 0, ew, eh);

        if (progress >= 1 || guest.vanishAlpha <= 0.01 || !pastHero) {
          guest = null;
          nextSpawnAt = now + rand(2500, 5500);
          guestRaf = requestAnimationFrame(tickEscaped);
          return;
        }

        const fadeBell = Math.sin(progress * Math.PI);
        const alpha = Math.min(0.36, fadeBell * 0.45) * guest.vanishAlpha;

        ectx.save();
        ectx.globalAlpha = alpha;
        ectx.translate(guest.x, guest.y);
        ectx.scale(guest.scale, guest.scale);
        ectx.rotate(guest.angle);
        ectx.lineWidth = guest.strokeWidth;
        ectx.lineJoin = 'round';
        ectx.lineCap = 'round';
        ectx.strokeStyle = guest.color;
        drawEscapedPath(guest);
        if (guest.type !== 'burst') {
          ectx.fillStyle = `${guest.color}16`;
          ectx.fill();
        }
        ectx.stroke();
        ectx.restore();

        guestRaf = requestAnimationFrame(tickEscaped);
      }

      function spookGuest(dx, dy, dist) {
        if (!guest || guest.skittish) return;
        guest.skittish = true;
        const nx = dist > 0.1 ? dx / dist : (guest.x < ew / 2 ? -1 : 1);
        const ny = dist > 0.1 ? dy / dist : -0.45;
        guest.vx = nx * rand(4.2, 6.2);
        guest.vy = ny * rand(3.2, 5.2);
        guest.vAngle = (nx >= 0 ? 1 : -1) * rand(0.08, 0.14);
      }

      window.addEventListener('pointermove', (e) => {
        if (e.pointerType === 'mouse') {
          guestPointer.x = e.clientX;
          guestPointer.y = e.clientY;
        }
      }, { passive: true });

      // On touch / mobile devices, scrolling spooks a visible stray shape so it darts away
      const isTouchMobile = window.matchMedia('(hover: none)').matches;
      if (isTouchMobile) {
        let lastScrollY = window.scrollY;
        window.addEventListener('scroll', () => {
          const dyScroll = window.scrollY - lastScrollY;
          lastScrollY = window.scrollY;
          if (!guest || guest.skittish) return;
          if (performance.now() - guest.bornAt < 400) return;
          if (Math.abs(dyScroll) > 10) {
            const awayX = guest.x < ew / 2 ? -1 : 1;
            const awayY = dyScroll > 0 ? -0.6 : 0.6;
            spookGuest(awayX, awayY, Math.hypot(awayX, awayY));
          }
        }, { passive: true });
      }

      window.addEventListener('resize', resizeEscaped);
      resizeEscaped();
      if (!isReducedMotion) {
        guestRaf = requestAnimationFrame(tickEscaped);
      }

      reducedMotionQuery.addEventListener('change', (e) => {
        if (!e.matches && !guestRaf) {
          guestRaf = requestAnimationFrame(tickEscaped);
        }
      });
    }
  }
})();
