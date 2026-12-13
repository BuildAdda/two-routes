'use client';

import { useEffect } from 'react';
import type { ThemeKey } from '@tworoutes/shared';

/*
 * Festival effects on the home page hero: one <canvas> (aria-hidden, pointer-events:none) appended to
 * the hero section, below the header/menus/dialogs in the z-index scale. Loaded lazily by ThemeBoot only
 * when a festival theme with effects is active and the visitor has not asked for reduced motion.
 * Effects are layered by depth (far = small, faint; near = large, out of focus) and lit with soft glow sprites
 * so they read as real snow, light and powder rather than cartoon shapes.
 * Pauses when the tab is hidden or the hero is scrolled out of view; particle counts scale with the
 * viewport (≤35 on phones). Bursts, bats and rockets stay out of the area covered by the hero's text and buttons.
 */

type Kind = 'snow' | 'fireworks' | 'holi' | 'bats' | 'petals';
const KIND: Partial<Record<ThemeKey, Kind>> = {
  winter: 'snow',
  christmas: 'snow',
  diwali: 'fireworks',
  holi: 'holi',
  halloween: 'bats',
  rakhi: 'petals',
};

interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
interface Scene {
  W: number;
  H: number;
  phone: boolean;
  /** Union of the hero's text, links and buttons (canvas coordinates); null when none. */
  text: Box | null;
  /** Where bursts may happen (beside or above the text). */
  zone: Box;
}
type Step = (ctx: CanvasRenderingContext2D, s: Scene, dt: number) => void;

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)] as T;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const inBox = (b: Box | null, x: number, y: number, pad = 8) =>
  !!b && x > b.x0 - pad && x < b.x1 + pad && y > b.y0 - pad && y < b.y1 + pad;

function measureText(host: HTMLElement): Box | null {
  const hr = host.getBoundingClientRect();
  let box: Box | null = null;
  for (const el of host.querySelectorAll<HTMLElement>('h1, h2, h3, p, a, button')) {
    if (el.closest('[aria-hidden="true"]')) continue; // inactive slides
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0 || r.right <= hr.left || r.left >= hr.right) continue;
    const b = { x0: r.left - hr.left, y0: r.top - hr.top, x1: r.right - hr.left, y1: r.bottom - hr.top };
    box = box
      ? {
          x0: Math.min(box.x0, b.x0),
          y0: Math.min(box.y0, b.y0),
          x1: Math.max(box.x1, b.x1),
          y1: Math.max(box.y1, b.y1),
        }
      : b;
  }
  return box;
}

function burstZone(W: number, H: number, text: Box | null): Box {
  const pad = 16;
  const bottom = Math.max(pad + 60, Math.min(H * 0.62, H - 80));
  if (!text) return { x0: pad, y0: pad, x1: W - pad, y1: bottom };
  if (W - text.x1 >= W * 0.28) return { x0: text.x1 + pad * 2, y0: pad, x1: W - pad, y1: bottom };
  return { x0: pad, y0: pad, x1: W - pad, y1: Math.max(pad + 60, text.y0 - 24) };
}

// ---------------------------------------------------------------- sprites (pre-rendered once, drawn scaled)
/*
 * Realism comes from three things used by every effect below:
 *  1. depth layers: far = small, slow, faint and sharp; near = big, fast and out of focus (bokeh);
 *  2. soft light: radial-gradient sprites drawn with "lighter" so overlapping lights add up like real glow;
 *  3. natural motion: wind gusts, drag, gravity, flicker and tumble instead of straight lines.
 * Sprites are drawn once into small off-screen canvases and stamped with drawImage (cheap on phones).
 */
type Sprite = HTMLCanvasElement;
const spriteCache = new Map<string, Sprite>();

function makeSprite(
  key: string,
  size: number,
  draw: (g: CanvasRenderingContext2D, size: number) => void,
): Sprite {
  const hit = spriteCache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d');
  if (g) draw(g, size);
  spriteCache.set(key, c);
  return c;
}

/** Round light with a soft edge. `core` 0..1 = how much of the radius is solid before it fades. */
function glow(color: string, core = 0.15, size = 64): Sprite {
  return makeSprite(`glow:${color}:${core}:${size}`, size, (g, s) => {
    const r = s / 2;
    const grad = g.createRadialGradient(r, r, 0, r, r, r);
    grad.addColorStop(0, color);
    grad.addColorStop(core, color);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
  });
}

/** Out-of-focus light (bokeh): flat disc, slightly brighter rim, soft edge. */
function bokeh(color: string, size = 64): Sprite {
  return makeSprite(`bokeh:${color}:${size}`, size, (g, s) => {
    const r = s / 2;
    const grad = g.createRadialGradient(r, r, 0, r, r, r);
    grad.addColorStop(0, color);
    grad.addColorStop(0.72, color);
    grad.addColorStop(0.86, color);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalAlpha = 0.55;
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
    g.globalAlpha = 0.35;
    g.strokeStyle = color;
    g.lineWidth = s * 0.03;
    g.beginPath();
    g.arc(r, r, r * 0.8, 0, Math.PI * 2);
    g.stroke();
  });
}

/** Six-armed ice crystal (dendrite) with a faint glow, drawn white. */
function crystal(size = 64): Sprite {
  return makeSprite(`crystal:${size}`, size, (g, s) => {
    const r = s / 2;
    g.translate(r, r);
    g.strokeStyle = 'rgba(255,255,255,0.95)';
    g.lineCap = 'round';
    g.shadowColor = 'rgba(200,225,255,0.9)';
    g.shadowBlur = s * 0.06;
    const arm = r * 0.86;
    for (let k = 0; k < 6; k++) {
      g.save();
      g.rotate((k * Math.PI) / 3);
      g.lineWidth = s * 0.035;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(0, -arm);
      g.stroke();
      g.lineWidth = s * 0.025;
      for (const [at, len] of [
        [0.38, 0.22],
        [0.62, 0.17],
        [0.82, 0.1],
      ] as const) {
        g.beginPath();
        g.moveTo(0, -arm * at);
        g.lineTo(-arm * len, -arm * (at + len * 0.75));
        g.moveTo(0, -arm * at);
        g.lineTo(arm * len, -arm * (at + len * 0.75));
        g.stroke();
      }
      g.restore();
    }
    g.fillStyle = 'rgba(255,255,255,0.9)';
    g.beginPath();
    g.arc(0, 0, s * 0.05, 0, Math.PI * 2);
    g.fill();
  });
}

/** A petal lit from the tip: darker base, light tip, central vein. Drawn pointing up. */
function petal(base: string, tip: string, size = 48): Sprite {
  return makeSprite(`petal:${base}:${tip}:${size}`, size, (g, s) => {
    const w = s * 0.3;
    const h = s * 0.46;
    g.translate(s / 2, s / 2);
    const grad = g.createLinearGradient(0, h, 0, -h);
    grad.addColorStop(0, base);
    grad.addColorStop(1, tip);
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(0, h);
    g.bezierCurveTo(w * 1.3, h * 0.4, w * 1.05, -h * 0.75, 0, -h);
    g.bezierCurveTo(-w * 1.05, -h * 0.75, -w * 1.3, h * 0.4, 0, h);
    g.fill();
    // soft sheen on one side
    const sheen = g.createLinearGradient(-w, 0, w, 0);
    sheen.addColorStop(0, 'rgba(255,255,255,0.28)');
    sheen.addColorStop(0.5, 'rgba(255,255,255,0)');
    g.fillStyle = sheen;
    g.fill();
    g.strokeStyle = 'rgba(80,20,0,0.22)';
    g.lineWidth = s * 0.02;
    g.beginPath();
    g.moveTo(0, h * 0.9);
    g.quadraticCurveTo(w * 0.12, 0, 0, -h * 0.8);
    g.stroke();
  });
}

/** Stamp a sprite centred on (x, y) with diameter d. */
function stamp(ctx: CanvasRenderingContext2D, sp: Sprite, x: number, y: number, d: number) {
  ctx.drawImage(sp, x - d / 2, y - d / 2, d, d);
}

/** Slow, gusty wind in px/s (sum of out-of-phase waves feels natural). */
const windAt = (t: number) =>
  Math.sin(t * 0.11) * 14 + Math.sin(t * 0.37 + 1.3) * 7 + Math.sin(t * 0.83 + 0.4) * 3;

/** Fewer particles on small screens; never above `max`. */
const budget = (s: Scene, perArea: number, min: number, max: number) =>
  clamp(Math.round((s.W * s.H) / perArea), min, s.phone ? Math.round(max * 0.45) : max);

// ---------------------------------------------------------------- snow (winter, christmas)
function snow(christmas: boolean): Step {
  type Flake = {
    x: number;
    y: number;
    d: number;
    vy: number;
    depth: number;
    ph: number;
    sway: number;
    a: number;
    rot: number;
    vr: number;
    crystal: boolean;
  };
  type Light = {
    x: number;
    y: number;
    d: number;
    a: number;
    ph: number;
    sp: number;
    vx: number;
    vy: number;
    c: string;
  };
  const LIGHTS = christmas
    ? ['#ffd28a', '#ffb347', '#ff7b6b', '#9fe3c0', '#fff1c9']
    : ['#cfe6ff', '#e8f3ff', '#a9d0ff'];
  let flakes: Flake[] = [];
  const lights: Light[] = [];
  let t = 0;
  const make = (s: Scene, top: boolean): Flake => {
    // depth 0 = far, 1 = near. Most flakes are far away; a few big ones drift right past the "camera".
    const roll = Math.random();
    const depth = roll < 0.6 ? rand(0, 0.35) : roll < 0.93 ? rand(0.35, 0.75) : rand(0.85, 1);
    const near = depth > 0.8;
    return {
      x: rand(-20, s.W + 20),
      y: top ? rand(-40, -8) : rand(-20, s.H),
      d: near ? rand(10, 18) : 1.6 + depth * 5.5,
      vy: 16 + depth * 62 + rand(0, 8),
      depth,
      ph: rand(0, Math.PI * 2),
      sway: 4 + depth * 14,
      a: near ? rand(0.22, 0.38) : 0.35 + depth * 0.55,
      rot: rand(0, Math.PI * 2),
      vr: rand(-0.8, 0.8),
      crystal: !near && depth > 0.45 && Math.random() < 0.28,
    };
  };
  const makeLight = (s: Scene): Light => ({
    x: rand(0, s.W),
    y: rand(0, s.H * 0.9),
    d: rand(14, s.phone ? 34 : 56),
    a: rand(0.1, 0.24),
    ph: rand(0, Math.PI * 2),
    sp: rand(0.4, 1.1),
    vx: rand(-4, 4),
    vy: rand(-3, 2),
    c: pick(LIGHTS),
  });
  const soft = glow('rgba(255,255,255,1)', 0.35, 32);
  const blur = glow('rgba(255,255,255,1)', 0.05, 64);
  const ice = crystal(64);
  return (ctx, s, dt) => {
    t += dt;
    const target = budget(s, 9000, 18, 140);
    while (flakes.length < target) flakes.push(make(s, flakes.length > 0));
    if (flakes.length > target) flakes = flakes.slice(0, target);
    const nLights = christmas ? (s.phone ? 7 : 14) : s.phone ? 4 : 8;
    while (lights.length < nLights) lights.push(makeLight(s));

    // 1. distant out-of-focus lights (behind everything)
    ctx.globalCompositeOperation = 'lighter';
    for (const l of lights) {
      l.ph += dt * l.sp;
      l.x += l.vx * dt;
      l.y += l.vy * dt;
      if (l.x < -60 || l.x > s.W + 60 || l.y < -60 || l.y > s.H + 60) Object.assign(l, makeLight(s));
      ctx.globalAlpha = l.a * (0.65 + 0.35 * Math.sin(l.ph)) * (inBox(s.text, l.x, l.y, 20) ? 0.45 : 1);
      stamp(ctx, bokeh(l.c), l.x, l.y, l.d);
    }
    ctx.globalCompositeOperation = 'source-over';

    // 2. snow, far to near, all pushed by the same gusts (near flakes feel the wind more)
    const wind = windAt(t);
    flakes.sort((a, b) => a.depth - b.depth);
    for (const f of flakes) {
      f.ph += dt * (0.8 + f.depth);
      f.rot += f.vr * dt;
      f.y += f.vy * dt;
      f.x += (wind * (0.4 + f.depth) + Math.cos(f.ph) * f.sway) * dt;
      if (f.y > s.H + 20 || f.x < -40 || f.x > s.W + 40) Object.assign(f, make(s, true));
      const behindText = f.depth < 0.8 && inBox(s.text, f.x, f.y);
      ctx.globalAlpha = f.a * (behindText ? 0.3 : 1);
      if (f.depth > 0.8) stamp(ctx, blur, f.x, f.y, f.d * 2.2);
      else if (f.crystal) {
        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.rotate(f.rot);
        ctx.drawImage(ice, -f.d * 1.1, -f.d * 1.1, f.d * 2.2, f.d * 2.2);
        ctx.restore();
      } else stamp(ctx, soft, f.x, f.y, f.d);
    }
    ctx.globalAlpha = 1;
  };
}

// ---------------------------------------------------------------- diwali (warm lights, embers, distant fireworks)
function diwali(): Step {
  type Orb = { x: number; y: number; d: number; vy: number; ph: number; a: number; c: string };
  type Ember = { x: number; y: number; vx: number; vy: number; life: number; max: number; ph: number };
  type Rocket = { x: number; y: number; ty: number; vy: number; c: string };
  type Spark = {
    x: number;
    y: number;
    px: number;
    py: number;
    vx: number;
    vy: number;
    life: number;
    max: number;
    c: string;
    glitter: boolean;
  };
  type Flash = { x: number; y: number; life: number; c: string };
  const ORB = ['#ffcf6e', '#ffb347', '#ffe3a3', '#ff9a3c'] as const;
  const FW = ['#ffd27a', '#fff4d6', '#ffb347', '#ff8a5c', '#ffe08a'] as const;
  const orbs: Orb[] = [];
  let embers: Ember[] = [];
  const rockets: Rocket[] = [];
  let sparks: Spark[] = [];
  let flashes: Flash[] = [];
  let wait = 1.2;
  let t = 0;
  const makeOrb = (s: Scene, bottom: boolean): Orb => ({
    x: rand(0, s.W),
    y: bottom ? s.H + rand(10, 60) : rand(s.H * 0.2, s.H),
    d: rand(10, s.phone ? 30 : 46),
    vy: rand(6, 16),
    ph: rand(0, 6),
    a: rand(0.14, 0.32),
    c: pick(ORB),
  });
  const core = glow('rgba(255,236,190,1)', 0.25, 32);
  return (ctx, s, dt) => {
    t += dt;
    ctx.globalCompositeOperation = 'lighter';

    // 1. warm light breathing up from the bottom edge, like a row of diyas just out of frame
    const flick = 0.82 + 0.1 * Math.sin(t * 7.3) * Math.sin(t * 2.1) + 0.08 * Math.sin(t * 13.7);
    const g = ctx.createLinearGradient(0, s.H, 0, s.H * 0.55);
    g.addColorStop(0, `rgba(255,170,70,${0.2 * flick})`);
    g.addColorStop(1, 'rgba(255,170,70,0)');
    ctx.globalAlpha = 1;
    ctx.fillStyle = g;
    ctx.fillRect(0, s.H * 0.55, s.W, s.H * 0.45);

    // 2. golden bokeh drifting slowly upwards
    const nOrbs = s.phone ? 8 : 16;
    while (orbs.length < nOrbs) orbs.push(makeOrb(s, orbs.length > 0));
    for (const o of orbs) {
      o.ph += dt;
      o.y -= o.vy * dt;
      o.x += Math.sin(o.ph * 0.6) * 4 * dt;
      if (o.y < -60) Object.assign(o, makeOrb(s, true));
      ctx.globalAlpha = o.a * (0.75 + 0.25 * Math.sin(o.ph * 1.7)) * (inBox(s.text, o.x, o.y, 20) ? 0.4 : 1);
      stamp(ctx, bokeh(o.c), o.x, o.y, o.d);
    }

    // 3. embers rising from the flames, flickering and curling in the heat
    const nEmbers = s.phone ? 10 : 22;
    if (embers.length < nEmbers && Math.random() < dt * 9)
      embers.push({
        x: rand(0, s.W),
        y: s.H + 4,
        vx: rand(-6, 6),
        vy: -rand(28, 60),
        life: 0,
        max: rand(2.2, 4.2),
        ph: rand(0, 6),
      });
    embers = embers.filter((e) => (e.life += dt) < e.max);
    for (const e of embers) {
      e.ph += dt * 3;
      e.vx += Math.sin(e.ph) * 14 * dt;
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      const k = 1 - e.life / e.max;
      ctx.globalAlpha =
        k * (0.55 + 0.45 * Math.abs(Math.sin(e.ph * 2.3))) * (inBox(s.text, e.x, e.y) ? 0.3 : 1);
      stamp(ctx, core, e.x, e.y, 4 + 3 * k);
    }

    // 4. now and then a firework far away (small, beside the text): trail, flash, sparks with gravity, glitter
    wait -= dt;
    if (wait <= 0 && rockets.length < 1) {
      wait = rand(3.2, 5.5);
      const z = s.zone;
      const ty = rand(z.y0 + 20, z.y0 + Math.max(24, (z.y1 - z.y0) * 0.45));
      rockets.push({
        x: rand(z.x0 + 30, Math.max(z.x0 + 31, z.x1 - 30)),
        y: z.y1,
        ty,
        vy: -(z.y1 - ty) / 1.1,
        c: pick(FW),
      });
    }
    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i] as Rocket;
      r.y += r.vy * dt;
      r.x += Math.sin(r.y * 0.05) * 0.3;
      ctx.globalAlpha = 0.9;
      stamp(ctx, core, r.x, r.y, 5);
      ctx.globalAlpha = 0.35;
      stamp(ctx, core, r.x + rand(-1, 1), r.y + rand(6, 14), 3);
      if (r.y <= r.ty) {
        rockets.splice(i, 1);
        flashes.push({ x: r.x, y: r.y, life: 0, c: r.c });
        const n = s.phone ? 40 : 70;
        const speed = s.phone ? 70 : 105;
        const glitter = Math.random() < 0.6;
        for (let k = 0; k < n; k++) {
          // points on a sphere seen from the side: uneven speeds give a real 3D shell look
          const a = rand(0, Math.PI * 2);
          const v = speed * Math.sqrt(Math.random()) * rand(0.75, 1);
          sparks.push({
            x: r.x,
            y: r.y,
            px: r.x,
            py: r.y,
            vx: Math.cos(a) * v,
            vy: Math.sin(a) * v,
            life: 0,
            max: rand(1.4, 2.2),
            c: k % 4 === 0 ? pick(FW) : r.c,
            glitter,
          });
        }
      }
    }
    flashes = flashes.filter((f) => (f.life += dt) < 0.5);
    for (const f of flashes) {
      ctx.globalAlpha = 0.5 * (1 - f.life / 0.5);
      stamp(ctx, glow(f.c, 0.05, 64), f.x, f.y, 120);
    }
    const drag = Math.exp(-1.5 * dt);
    sparks = sparks.filter((p) => (p.life += dt) < p.max);
    ctx.lineCap = 'round';
    for (const p of sparks) {
      p.px = p.x;
      p.py = p.y;
      p.vx *= drag;
      p.vy = p.vy * drag + 34 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const k = 1 - p.life / p.max;
      const twinkle = p.glitter && p.life > p.max * 0.55 ? (Math.random() < 0.5 ? 1 : 0.15) : 1;
      ctx.globalAlpha = k * k * twinkle;
      ctx.strokeStyle = p.c;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(p.px - (p.x - p.px) * 2, p.py - (p.y - p.py) * 2);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      if (twinkle === 1 && k > 0.4) stamp(ctx, core, p.x, p.y, 3.5);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  };
}

// ---------------------------------------------------------------- holi (gulal plumes and floating powder)
function holi(): Step {
  const COLORS = ['#ff3d8b', '#ffb703', '#14b8a6', '#3b82f6', '#8b5cf6', '#22c55e'] as const;
  type Puff = {
    x: number;
    y: number;
    vx: number;
    vy: number;
    d: number;
    grow: number;
    life: number;
    max: number;
    c: string;
    a: number;
  };
  type Grain = {
    x: number;
    y: number;
    vx: number;
    vy: number;
    life: number;
    max: number;
    c: string;
    r: number;
  };
  type Mote = { x: number; y: number; vx: number; vy: number; ph: number; c: string; d: number };
  let puffs: Puff[] = [];
  let grains: Grain[] = [];
  const motes: Mote[] = [];
  let wait = 0.6;
  let t = 0;
  const makeMote = (s: Scene): Mote => ({
    x: rand(0, s.W),
    y: rand(0, s.H),
    vx: rand(-6, 6),
    vy: rand(-5, 3),
    ph: rand(0, 6),
    c: pick(COLORS),
    d: rand(3, 7),
  });
  return (ctx, s, dt) => {
    t += dt;
    wait -= dt;
    if (wait <= 0) {
      wait = rand(2.4, 4);
      const z = s.zone;
      const x = rand(z.x0 + 30, Math.max(z.x0 + 31, z.x1 - 30));
      const y = rand(z.y0 + 40, Math.max(z.y0 + 41, z.y1 - 10));
      const c = pick(COLORS);
      const scale = s.phone ? 0.65 : 1;
      // A thrown handful: a dense core plus a plume that is carried up and sideways by the throw.
      const dir = rand(-Math.PI * 0.85, -Math.PI * 0.15);
      for (let k = 0; k < (s.phone ? 14 : 22); k++) {
        const a = dir + rand(-0.9, 0.9);
        const v = rand(10, 70) * scale;
        puffs.push({
          x: x + rand(-8, 8),
          y: y + rand(-8, 8),
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v,
          d: rand(20, 46) * scale,
          grow: rand(22, 48) * scale,
          life: 0,
          max: rand(2.6, 4),
          c: Math.random() < 0.85 ? c : pick(COLORS),
          a: rand(0.12, 0.26),
        });
      }
      for (let k = 0; k < (s.phone ? 26 : 50); k++) {
        const a = dir + rand(-1.3, 1.3);
        const v = rand(40, 160) * scale;
        grains.push({
          x,
          y,
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v,
          life: 0,
          max: rand(1.2, 2.4),
          c,
          r: rand(0.6, 1.6),
        });
      }
    }
    // soft powder clouds: expand, slow down, drift with a little turbulence, fade
    const drag = Math.exp(-1.6 * dt);
    puffs = puffs.filter((p) => (p.life += dt) < p.max);
    for (const p of puffs) {
      p.vx = p.vx * drag + Math.sin(t * 0.9 + p.y * 0.02) * 6 * dt;
      p.vy = p.vy * drag - 3 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.d += p.grow * dt * (1 - p.life / p.max);
      const k = p.life / p.max;
      const fade = k < 0.12 ? k / 0.12 : 1 - (k - 0.12) / 0.88;
      ctx.globalAlpha = p.a * fade * (inBox(s.text, p.x, p.y, 10) ? 0.35 : 1);
      stamp(ctx, glow(p.c, 0.0, 64), p.x, p.y, p.d);
    }
    // grains: the fine powder thrown out fast that falls back
    const gdrag = Math.exp(-2.2 * dt);
    grains = grains.filter((g) => (g.life += dt) < g.max);
    for (const g of grains) {
      g.vx *= gdrag;
      g.vy = g.vy * gdrag + 30 * dt;
      g.x += g.vx * dt;
      g.y += g.vy * dt;
      ctx.globalAlpha = 0.75 * (1 - g.life / g.max);
      ctx.fillStyle = g.c;
      ctx.fillRect(g.x, g.y, g.r, g.r);
    }
    // a few specks of colour hanging in the air
    const nMotes = s.phone ? 8 : 18;
    while (motes.length < nMotes) motes.push(makeMote(s));
    for (const m of motes) {
      m.ph += dt;
      m.x += (m.vx + Math.sin(m.ph) * 4) * dt;
      m.y += m.vy * dt;
      if (m.x < -10 || m.x > s.W + 10 || m.y < -10 || m.y > s.H + 10) Object.assign(m, makeMote(s));
      ctx.globalAlpha = 0.35 * (inBox(s.text, m.x, m.y) ? 0.4 : 1);
      stamp(ctx, glow(m.c, 0.3, 32), m.x, m.y, m.d);
    }
    ctx.globalAlpha = 1;
  };
}

// ---------------------------------------------------------------- halloween (moonlit mist, bats, fireflies)
function halloween(): Step {
  type Mist = { x: number; y: number; w: number; h: number; vx: number; a: number; ph: number };
  type Bat = { x: number; y: number; vx: number; base: number; ph: number; s: number; amp: number };
  type Fly = { x: number; y: number; vx: number; vy: number; ph: number; sp: number };
  const mist: Mist[] = [];
  let bats: Bat[] = [];
  const flies: Fly[] = [];
  let wait = 1.5;
  let t = 0;
  const fog = glow('rgba(214,205,240,1)', 0.0, 64);
  const ember = glow('rgba(255,190,90,1)', 0.2, 32);
  const makeMist = (s: Scene, x?: number): Mist => ({
    x: x ?? rand(-s.W * 0.3, s.W),
    y: rand(s.H * 0.55, s.H * 1.05),
    w: rand(s.W * 0.35, s.W * 0.7),
    h: rand(60, 140),
    vx: rand(5, 14),
    a: rand(0.05, 0.11),
    ph: rand(0, 6),
  });
  const drawBat = (ctx: CanvasRenderingContext2D, b: Bat) => {
    // Wing beat: fast down-stroke, slower up-stroke; the finger bones make the scalloped trailing edge.
    const beat = Math.sin(b.ph);
    const lift = beat > 0 ? beat : beat * 0.6;
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.scale(b.s * (b.vx < 0 ? -1 : 1), b.s);
    for (const side of [-1, 1]) {
      const tipY = -14 * lift;
      ctx.beginPath();
      ctx.moveTo(0, -1);
      ctx.bezierCurveTo(side * 8, -4 - 8 * lift, side * 16, tipY - 2, side * 24, tipY);
      ctx.quadraticCurveTo(side * 21, tipY + 5, side * 19, tipY + 7);
      ctx.quadraticCurveTo(side * 15, tipY * 0.5 + 3, side * 13, tipY * 0.45 + 7);
      ctx.quadraticCurveTo(side * 9, tipY * 0.2 + 4, side * 7, 6);
      ctx.quadraticCurveTo(side * 4, 4, 0, 5);
      ctx.closePath();
      ctx.fill();
    }
    ctx.beginPath();
    ctx.ellipse(0, 2, 3.2, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-2.6, -2.5);
    ctx.lineTo(-1.8, -6.5);
    ctx.lineTo(-0.6, -3.4);
    ctx.lineTo(0.6, -3.4);
    ctx.lineTo(1.8, -6.5);
    ctx.lineTo(2.6, -2.5);
    ctx.fill();
    ctx.restore();
  };
  return (ctx, s, dt) => {
    t += dt;
    // 1. moon glow in the upper corner away from the text
    const mx = s.text && s.text.x1 < s.W * 0.6 ? s.W * 0.84 : s.W * 0.86;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.16 + 0.02 * Math.sin(t * 0.5);
    stamp(ctx, glow('rgba(255,236,200,1)', 0.04, 64), mx, s.H * 0.16, Math.min(s.W, s.H) * 0.7);
    ctx.globalCompositeOperation = 'source-over';

    // 2. low mist rolling across the bottom, in two speeds for depth
    const nMist = s.phone ? 4 : 7;
    while (mist.length < nMist) mist.push(makeMist(s));
    for (const m of mist) {
      m.ph += dt * 0.3;
      m.x += m.vx * dt;
      if (m.x - m.w / 2 > s.W) Object.assign(m, makeMist(s, -m.w / 2));
      ctx.globalAlpha = m.a * (0.8 + 0.2 * Math.sin(m.ph));
      ctx.drawImage(fog, m.x - m.w / 2, m.y - m.h / 2, m.w, m.h);
    }

    // 3. fireflies / embers blinking in the mist
    const nFlies = s.phone ? 5 : 10;
    while (flies.length < nFlies)
      flies.push({
        x: rand(0, s.W),
        y: rand(s.H * 0.45, s.H),
        vx: rand(-8, 8),
        vy: rand(-6, 6),
        ph: rand(0, 6),
        sp: rand(1, 2.4),
      });
    ctx.globalCompositeOperation = 'lighter';
    for (const f of flies) {
      f.ph += dt * f.sp;
      f.vx += rand(-12, 12) * dt;
      f.vy += rand(-12, 12) * dt;
      f.vx = clamp(f.vx, -12, 12);
      f.vy = clamp(f.vy, -10, 10);
      f.x = clamp(f.x + f.vx * dt, 0, s.W);
      f.y = clamp(f.y + f.vy * dt, s.H * 0.35, s.H);
      ctx.globalAlpha = Math.max(0, Math.sin(f.ph)) ** 3 * 0.85 * (inBox(s.text, f.x, f.y) ? 0.3 : 1);
      stamp(ctx, ember, f.x, f.y, 9);
    }
    ctx.globalCompositeOperation = 'source-over';

    // 4. a small colony of bats now and then, in the band above the text
    wait -= dt;
    if (wait <= 0) {
      wait = rand(6, 10);
      const above = !!s.text && s.text.y0 > 70;
      const top = above ? 18 : s.zone.y0 + 18;
      const bottom = above && s.text ? s.text.y0 - 30 : s.zone.y1 - 18;
      const dir = Math.random() < 0.5 ? 1 : -1;
      const count = s.phone ? Math.round(rand(1, 2)) : Math.round(rand(2, 4));
      for (let k = 0; k < count; k++) {
        const sc = rand(0.55, 1.05); // smaller = further away = slower
        bats.push({
          x: dir > 0 ? -40 - k * rand(30, 60) : s.W + 40 + k * rand(30, 60),
          y: 0,
          vx: dir * (55 + 60 * sc),
          base: rand(top, Math.max(top + 1, bottom)),
          ph: rand(0, 6),
          s: sc,
          amp: rand(5, 12),
        });
      }
    }
    bats = bats.filter((b) => (b.vx > 0 ? b.x < s.W + 50 : b.x > -50));
    for (const b of bats) {
      b.ph += dt * (13 + 4 * b.s);
      b.x += b.vx * dt;
      b.y = b.base + Math.sin(b.x * 0.025) * b.amp;
      ctx.globalAlpha = 0.55 + 0.4 * b.s;
      ctx.fillStyle = '#1c1426';
      ctx.shadowColor = 'rgba(200,180,255,0.35)';
      ctx.shadowBlur = 4;
      drawBat(ctx, b);
      ctx.shadowBlur = 0;
    }
    ctx.globalAlpha = 1;
  };
}

// ---------------------------------------------------------------- raksha bandhan (marigold and rose petals)
function petals(): Step {
  const KINDS = [
    ['#e46a00', '#ffb020'],
    ['#f08a00', '#ffd25a'],
    ['#b3123a', '#ff5a7a'],
    ['#d4462a', '#ff9b5c'],
  ] as const;
  type P = {
    x: number;
    y: number;
    vy: number;
    rot: number;
    vr: number;
    flip: number;
    vf: number;
    ph: number;
    k: number;
    d: number;
    depth: number;
  };
  let list: P[] = [];
  let t = 0;
  const make = (s: Scene, top: boolean): P => {
    const depth = Math.random() < 0.8 ? rand(0, 0.6) : rand(0.8, 1);
    return {
      x: rand(-20, s.W + 20),
      y: top ? rand(-40, -10) : rand(-20, s.H),
      vy: 18 + depth * 34,
      rot: rand(0, Math.PI * 2),
      vr: rand(-1.4, 1.4),
      flip: rand(0, Math.PI * 2),
      vf: rand(1.5, 3.5),
      ph: rand(0, 6),
      k: Math.floor(rand(0, KINDS.length)),
      d: 9 + depth * 14,
      depth,
    };
  };
  return (ctx, s, dt) => {
    t += dt;
    const target = budget(s, 40000, 8, 26);
    while (list.length < target) list.push(make(s, list.length > 0));
    if (list.length > target) list = list.slice(0, target);
    const wind = windAt(t) * 0.8;
    list.sort((a, b) => a.depth - b.depth);
    for (const p of list) {
      p.ph += dt;
      p.rot += p.vr * dt;
      p.flip += p.vf * dt;
      // A tumbling petal falls slower while it is flat to the air, faster when edge-on.
      const flat = Math.abs(Math.cos(p.flip));
      p.y += p.vy * (0.55 + 0.45 * (1 - flat)) * dt;
      p.x += (wind * (0.5 + p.depth) + Math.sin(p.ph * 1.3) * 12) * dt;
      if (p.y > s.H + 20 || p.x < -40 || p.x > s.W + 40) Object.assign(p, make(s, true));
      const [base, tip] = KINDS[p.k] ?? KINDS[0];
      ctx.globalAlpha = (p.depth > 0.8 ? 0.55 : 0.92) * (p.depth < 0.8 && inBox(s.text, p.x, p.y) ? 0.25 : 1);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.scale(0.25 + 0.75 * flat, 1);
      if (p.depth > 0.8) ctx.filter = 'blur(1.5px)';
      ctx.drawImage(petal(base, tip), -p.d / 2, -p.d / 2, p.d, p.d);
      ctx.filter = 'none';
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  };
}

function makeStep(kind: Kind, key: ThemeKey): Step {
  switch (kind) {
    case 'snow':
      return snow(key === 'christmas');
    case 'fireworks':
      return diwali();
    case 'holi':
      return holi();
    case 'bats':
      return halloween();
    case 'petals':
      return petals();
  }
}

function start(host: HTMLElement, kind: Kind, key: ThemeKey): () => void {
  const canvas = document.createElement('canvas');
  canvas.className = 'theme-fx';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.setAttribute('role', 'presentation');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    console.warn('Festival effects: canvas 2D is not available');
    return () => undefined;
  }
  host.appendChild(canvas);
  const step = makeStep(kind, key);
  const scene: Scene = { W: 0, H: 0, phone: true, text: null, zone: { x0: 0, y0: 0, x1: 0, y1: 0 } };

  const measure = () => {
    const r = host.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    scene.W = r.width;
    scene.H = r.height;
    scene.phone = r.width < 640;
    canvas.width = Math.max(1, Math.round(r.width * dpr));
    canvas.height = Math.max(1, Math.round(r.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    scene.text = measureText(host);
    scene.zone = burstZone(scene.W, scene.H, scene.text);
  };
  measure();

  let raf = 0;
  let last = 0;
  let running = false;
  let inView = true;
  let sinceText = 0;
  const frame = (t: number) => {
    raf = requestAnimationFrame(frame);
    const dt = last ? Math.min(0.05, (t - last) / 1000) : 1 / 60;
    last = t;
    // Slides change: re-read where the text is every few seconds (cheap, no layout writes).
    sinceText += dt;
    if (sinceText > 3) {
      sinceText = 0;
      scene.text = measureText(host);
      scene.zone = burstZone(scene.W, scene.H, scene.text);
    }
    ctx.clearRect(0, 0, scene.W, scene.H);
    step(ctx, scene, dt);
  };
  const sync = () => {
    const should = !document.hidden && inView && scene.W > 0;
    if (should && !running) {
      running = true;
      last = 0;
      raf = requestAnimationFrame(frame);
    } else if (!should && running) {
      running = false;
      cancelAnimationFrame(raf);
    }
  };
  const io = new IntersectionObserver((entries) => {
    inView = entries.some((e) => e.isIntersecting);
    sync();
  });
  io.observe(host);
  const ro = new ResizeObserver(() => measure());
  ro.observe(host);
  document.addEventListener('visibilitychange', sync);
  sync();

  return () => {
    cancelAnimationFrame(raf);
    io.disconnect();
    ro.disconnect();
    document.removeEventListener('visibilitychange', sync);
    canvas.remove();
  };
}

/** Mounted by ThemeBoot on the home page only; renders nothing itself (the canvas lives inside the hero). */
export default function ThemeLayer({ themeKey }: { themeKey: ThemeKey }) {
  useEffect(() => {
    const kind = KIND[themeKey];
    const host = document.querySelector<HTMLElement>('[data-theme-scope="home"] [data-hero]');
    if (!kind || !host) return undefined;
    try {
      return start(host, kind, themeKey);
    } catch (err) {
      // Decoration only: an old browser (no IntersectionObserver/ResizeObserver) just gets no effects.
      console.warn('Festival effects could not start', err);
      return undefined;
    }
  }, [themeKey]);
  return null;
}
