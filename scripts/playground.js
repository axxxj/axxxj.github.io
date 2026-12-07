/**
 * Tactile Geometric Playground — Hero Header
 * Evolved from ajames.co.uk's colourful floating geometric shapes.
 * Supports: gentle float, pointer repulsion, click-to-morph + sparks,
 * drag-and-flick with soft elastic collisions, and prefers-reduced-motion.
 */

(function initPlayground() {
  const canvas = document.getElementById('hero-canvas');
  const hero = document.getElementById('top');
  const card = document.querySelector('.hero__card');
  const shuffleBtn = document.getElementById('playground-shuffle');

  if (!canvas || !hero) return;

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

  function getCardRect() {
    if (!card) return null;
    const heroRect = hero.getBoundingClientRect();
    const r = card.getBoundingClientRect();
    return {
      left: r.left - heroRect.left,
      right: r.right - heroRect.left,
      top: r.top - heroRect.top,
      bottom: r.bottom - heroRect.top,
      cx: r.left - heroRect.left + r.width / 2,
      cy: r.top - heroRect.top + r.height / 2,
    };
  }

  function createShape(index, total) {
    const type = SHAPE_TYPES[index % SHAPE_TYPES.length];
    const color = PALETTE[index % PALETTE.length];
    const radius = rand(18, 34);
    const cardRect = getCardRect();

    // Distribute shapes nicely across the hero, preferring open space around the card
    let x = rand(radius + 20, Math.max(radius + 40, width - radius - 20));
    let y = rand(radius + 20, Math.max(radius + 40, height - radius - 20));

    if (cardRect && width > 780) {
      // Bias ~70% of shapes to the right & outer edges on desktop so they frame the card beautifully
      if (index % 3 !== 0) {
        x = rand(Math.min(cardRect.right + 20, width * 0.58), Math.max(width - radius - 24, width * 0.65));
      } else {
        // Place along top/bottom/left margins
        const edge = index % 2;
        if (edge === 0) {
          x = rand(radius + 20, width - radius - 20);
          y = Math.random() < 0.5 ? rand(radius + 12, Math.max(radius + 20, cardRect.top - 10)) : rand(Math.min(height - radius - 12, cardRect.bottom + 10), height - radius - 12);
        }
      }
    }

    return {
      x,
      y,
      vx: rand(-0.45, 0.45),
      vy: rand(-0.45, 0.45),
      radius,
      baseRadius: radius,
      scale: 1,
      scaleVel: 0,
      angle: rand(0, Math.PI * 2),
      vAngle: rand(-0.008, 0.008),
      type,
      color,
      strokeWidth: rand(3, 4.2),
      filled: Math.random() < 0.18,
      driftPhase: rand(0, Math.PI * 2),
      driftSpeed: rand(0.006, 0.014),
    };
  }

  function initShapes() {
    const count = width < 640 ? 12 : width < 1024 ? 17 : 22;
    shapes = [];
    for (let i = 0; i < count; i++) {
      shapes.push(createShape(i, count));
    }
  }

  function resize() {
    const rect = hero.getBoundingClientRect();
    width = rect.width;
    height = rect.height;
    dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (shapes.length === 0) {
      initShapes();
    } else {
      // Keep shapes inside new bounds
      for (const s of shapes) {
        s.x = Math.min(Math.max(s.radius + 10, s.x), width - s.radius - 10);
        s.y = Math.min(Math.max(s.radius + 10, s.y), height - s.radius - 10);
      }
    }

    if (isReducedMotion) {
      drawFrame();
    }
  }

  function spawnSparks(x, y, color, count = 8) {
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + rand(-0.25, 0.25);
      const speed = rand(2.2, 5.2);
      sparks.push({
        x,
        y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        size: rand(3.5, 6.5),
        color: Math.random() < 0.65 ? color : pick(PALETTE),
        life: 1,
        decay: rand(0.024, 0.04),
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
        const sides = 3;
        for (let i = 0; i < sides; i++) {
          const a = (i * Math.PI * 2) / sides - Math.PI / 2;
          const px = Math.cos(a) * r;
          const py = Math.sin(a) * r;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        break;
      }

      case 'pentagon': {
        const sides = 5;
        for (let i = 0; i < sides; i++) {
          const a = (i * Math.PI * 2) / sides - Math.PI / 2;
          const px = Math.cos(a) * r * 0.92;
          const py = Math.sin(a) * r * 0.92;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        break;
      }

      case 'hexagon': {
        const sides = 6;
        for (let i = 0; i < sides; i++) {
          const a = (i * Math.PI * 2) / sides;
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

      // Gentle ambient float
      s.driftPhase += s.driftSpeed;
      s.vx += Math.cos(s.driftPhase) * 0.012;
      s.vy += Math.sin(s.driftPhase * 0.9) * 0.012;

      // Pointer magnetic repulsion
      if (pointer.active) {
        const dx = s.x - pointer.x;
        const dy = s.y - pointer.y;
        const dist = Math.hypot(dx, dy);
        const influenceRadius = 135;
        if (dist > 0.1 && dist < influenceRadius) {
          const strength = (1 - dist / influenceRadius) * 0.65;
          s.vx += (dx / dist) * strength + pointer.vx * 0.018;
          s.vy += (dy / dist) * strength + pointer.vy * 0.018;
          s.vAngle += (dx > 0 ? 1 : -1) * strength * 0.004;
        }
      }

      // Soft repulsion from the hero card so shapes frame it cleanly on desktop
      if (cardRect && width > 780) {
        const pad = 16;
        const clampedX = Math.max(cardRect.left - pad, Math.min(s.x, cardRect.right + pad));
        const clampedY = Math.max(cardRect.top - pad, Math.min(s.y, cardRect.bottom + pad));
        const dx = s.x - clampedX;
        const dy = s.y - clampedY;
        const dist = Math.hypot(dx, dy);
        if (dist < s.radius) {
          if (dist > 0.1) {
            const push = (s.radius - dist) * 0.035;
            s.vx += (dx / dist) * push;
            s.vy += (dy / dist) * push;
          } else {
            // Inside card bounds — gently nudge toward nearest horizontal edge
            s.vx += s.x < cardRect.cx ? -0.25 : 0.25;
          }
        }
      }

      // Damping & speed cap
      s.vx *= 0.975;
      s.vy *= 0.975;
      s.vAngle *= 0.985;

      const speed = Math.hypot(s.vx, s.vy);
      if (speed > 9) {
        s.vx = (s.vx / speed) * 9;
        s.vy = (s.vy / speed) * 9;
      }

      s.x += s.vx;
      s.y += s.vy;
      s.angle += s.vAngle;

      // Soft wall bounce
      const margin = s.radius + 10;
      if (s.x < margin) {
        s.x = margin;
        s.vx = Math.abs(s.vx) * 0.8;
      } else if (s.x > width - margin) {
        s.x = width - margin;
        s.vx = -Math.abs(s.vx) * 0.8;
      }

      if (s.y < margin) {
        s.y = margin;
        s.vy = Math.abs(s.vy) * 0.8;
      } else if (s.y > height - margin) {
        s.y = height - margin;
        s.vy = -Math.abs(s.vy) * 0.8;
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
            const impulse = -0.75 * relVel;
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
      ctx.lineWidth = s.strokeWidth;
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

    // Draw sparks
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
    s.vAngle = rand(-0.08, 0.08);
    spawnSparks(s.x, s.y, s.color, 9);
  }

  // Pointer Events on Hero
  hero.addEventListener('pointermove', (e) => {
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

  hero.addEventListener('pointerleave', () => {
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
      // Clicked empty canvas space: playful radial nudge + spark burst
      const burstColor = pick(PALETTE);
      spawnSparks(pos.x, pos.y, burstColor, 7);
      for (const s of shapes) {
        const dx = s.x - pos.x;
        const dy = s.y - pos.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 0.1 && dist < 240) {
          const force = (1 - dist / 240) * 6;
          s.vx += (dx / dist) * force;
          s.vy += (dy / dist) * force;
          s.scale = 1.16;
        }
      }
    }

    pointer.down = false;
  });

  // Shuffle button
  if (shuffleBtn) {
    shuffleBtn.addEventListener('click', () => {
      for (const s of shapes) {
        s.type = pick(SHAPE_TYPES);
        s.color = pick(PALETTE);
        s.vx = rand(-5.5, 5.5);
        s.vy = rand(-5.5, 5.5);
        s.vAngle = rand(-0.09, 0.09);
        s.scale = 1.28;
      }
      spawnSparks(width * 0.72, height * 0.45, pick(PALETTE), 12);
      if (isReducedMotion) {
        drawFrame();
      }
    });
  }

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
  resize();

  if (isReducedMotion) {
    drawFrame();
  } else {
    tick();
  }
})();
