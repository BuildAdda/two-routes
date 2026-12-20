'use client';

/**
 * Steps block, layout "journey": a 3D diorama (pure CSS 3D, no WebGL/library) stays pinned while one step card
 * per screen scrolls past. Scrolling slowly orbits the camera; each step changes what happens on the model:
 *   0 the India warehouse lights up and your address card floats above it
 *   1 parcels from Indian stores drop out of the sky in front of the warehouse
 *   2 they are scanned, slide together and merge into one box
 *   3 the box lifts off with a plane, flies the route and lands at your home abroad; tracking ends "Delivered".
 * Card text and images come from the CMS; the model is illustrative. Other step counts map onto the 4 scenes.
 * Scroll values are written to CSS variables (no React re-render per frame); motion is off for reduced motion.
 */

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { ImageRef } from '@tworoutes/shared';
import { cn } from '@tworoutes/ui';
import { CmsImage } from '../CmsImage';

interface Step {
  title: string;
  text: string;
  image?: ImageRef | null;
}

// Design-space size of the stage (scaled to fit), the floor, and the camera tilt.
const W = 680;
const H = 560;
const F = 440;
const TILT = 56;
const SCENES = 4;
// Flight route on the floor: from the combined box in front of the warehouse to the house.
const BOX = { x: 262, y: 318 };
const HOME = { x: 352, y: 96 };
const DROP = { x: 352, y: 158 }; // in front of the house door
const ROUTE = `M ${BOX.x} ${BOX.y} C 340 330, 250 170, ${DROP.x} ${DROP.y}`;
const EASE = 'cubic-bezier(0.22,1,0.36,1)';
const KRAFT = ['#efcf9f', '#dcae6e', '#c79655'] as const;
// Scroll length per step, in % of the screen height (was a full screen; 60 keeps it calm without dead space).
const STEP_VH = 60;

function useJourney(ref: React.RefObject<HTMLDivElement | null>, steps: number) {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let raf = 0;
    const measure = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const span = Math.max(1, r.height - window.innerHeight);
      const p = Math.min(1, Math.max(0, -r.top / span));
      el.style.setProperty('--rz', `${(32 + p * 18).toFixed(2)}deg`);
      setStep(Math.min(steps - 1, Math.max(0, Math.round(p * (steps - 1)))));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [ref, steps]);
  return step;
}

export function JourneySteps({ items }: { items: Step[] }) {
  const wrap = useRef<HTMLDivElement>(null);
  const n = Math.max(items.length, 1);
  const step = useJourney(wrap, n);
  const scene = n === 1 ? SCENES - 1 : Math.round((step * (SCENES - 1)) / (n - 1));

  return (
    <div ref={wrap} className="jr relative" style={{ height: `calc(100svh + ${(n - 1) * STEP_VH}svh)`, ['--rz' as string]: '32deg' }}>
      {/* ---------- Pinned 3D stage ---------- */}
      <div className="sticky top-0 flex h-[100svh] items-start pt-[4.75rem] lg:items-center lg:pt-16" aria-hidden="true">
        <div className="container grid w-full lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-12">
          <div className="hidden lg:block" />
          <div>
            <StepRail items={items} step={step} />
            <Stage scene={scene} />
            <div className="relative mt-4 lg:hidden">
              {items.map((s, i) => (
                <div
                  key={`${i}-${s.title}`}
                  className={cn(
                    'transition duration-500',
                    i === step ? 'relative translate-y-0 opacity-100' : 'pointer-events-none absolute inset-x-0 top-0 translate-y-2 opacity-0',
                  )}
                >
                  <StepCard step={s} index={i} />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ---------- Step cards (the readable content; on small screens read by screen readers only,
           the visible copy is the one under the scene) ---------- */}
      <ol className="relative -mt-[100svh]" style={{ paddingBlock: `${(100 - STEP_VH) / 2}svh` }}>
        {items.map((s, i) => (
          <li key={`${i}-${s.title}`} className="flex items-center" style={{ height: `${STEP_VH}svh` }}>
            <div className="container w-full">
              <div
                className={cn(
                  'sr-only transition duration-500 lg:not-sr-only lg:block lg:w-[38%] lg:max-w-[440px]',
                  i === step ? 'lg:opacity-100' : 'lg:opacity-50',
                )}
              >
                <StepCard step={s} index={i} active={i === step} />
              </div>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

function StepCard({ step: s, index: i, active = true }: { step: Step; index: number; active?: boolean }) {
  return (
    <article className={cn('w-full rounded-3xl border border-line bg-white p-5 transition-shadow duration-500 sm:p-7', active ? 'shadow-float' : 'shadow-none')}>
      <div className="flex items-center gap-4">
        {s.image?.url ? <CmsImage image={s.image} sizes="96px" className="h-14 w-14 shrink-0 rounded-2xl sm:h-16 sm:w-16" /> : null}
        <div>
          <p className="text-sm font-medium text-teal">Step {i + 1}</p>
          <h3 className="mt-0.5 text-xl font-semibold tracking-tight text-navy sm:text-2xl">
            <span className="sr-only">Step {i + 1}: </span>
            {s.title}
          </h3>
        </div>
      </div>
      <p className="mt-4 leading-7 text-ink-soft">{s.text}</p>
    </article>
  );
}

/** Labelled segments, filled up to the active step. */
function StepRail({ items, step }: { items: Step[]; step: number }) {
  return (
    <ol className="mb-4 grid gap-2" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
      {items.map((s, i) => (
        <li key={`${i}-${s.title}`} className="min-w-0">
          <div className="h-1 overflow-hidden rounded-full bg-line">
            <div className={cn('h-full rounded-full bg-teal transition-all duration-700', i <= step ? 'w-full' : 'w-0')} />
          </div>
          <p className={cn('mt-2 hidden truncate text-xs sm:block', i === step ? 'font-semibold text-navy' : 'text-ink-mute')}>{s.title}</p>
        </li>
      ))}
    </ol>
  );
}

/* ================================== 3D stage ================================== */

/** Scales the fixed-size design stage to the column width. */
function Stage({ scene }: { scene: number }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => el.style.setProperty('--s', String(el.clientWidth / W)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div
      ref={box}
      className="relative w-full overflow-hidden rounded-[2rem] border border-line shadow-float"
      style={{
        aspectRatio: `${W} / ${H}`,
        ['--s' as string]: 0.8,
        background:
          'radial-gradient(60% 50% at 15% 10%, rgba(204,251,241,0.7), transparent 70%), radial-gradient(50% 45% at 90% 15%, rgba(254,243,199,0.7), transparent 70%), linear-gradient(180deg,#f8fbfb,#ffffff)',
      }}
    >
      <div className="absolute left-0 top-0 origin-top-left" style={{ width: W, height: H, transform: 'scale(var(--s))', perspective: '1800px', perspectiveOrigin: '50% 30%' }}>
        <World scene={scene} />
      </div>
      <SceneCaption scene={scene} />
    </div>
  );
}

function SceneCaption({ scene }: { scene: number }) {
  const text = ['Your Indian address is ready', 'Parcels arrive from Indian stores', 'Photographed, weighed, combined', 'Flying to your door'][scene];
  return (
    <div className="absolute bottom-3 left-3 rounded-full border border-line bg-white/90 px-3 py-1.5 text-xs font-medium text-navy shadow-soft sm:bottom-5 sm:left-5 sm:text-sm">
      <span className="mr-2 inline-block h-2 w-2 rounded-full bg-teal align-middle" />
      {text}
    </div>
  );
}

// Parcels (where they land) and the store label each one drops from (spread out in the sky).
const PARCELS = [
  { x: 214, y: 270, s: 40, h: 34, d: 0, store: 'Amazon India', lx: 170, ly: 150 },
  { x: 276, y: 300, s: 46, h: 40, d: 160, store: 'Myntra', lx: 330, ly: 250 },
  { x: 222, y: 336, s: 36, h: 30, d: 320, store: 'FabIndia', lx: 250, ly: 420 },
];

function World({ scene }: { scene: number }) {
  const shopping = scene >= 1;
  const combined = scene >= 2;
  const flying = scene >= 3;

  return (
    <div
      className="absolute"
      style={{
        width: F,
        height: F,
        left: (W - F) / 2,
        top: 150,
        transformStyle: 'preserve-3d',
        transform: `rotateX(${TILT}deg) rotateZ(var(--rz))`,
        transformOrigin: '50% 50%',
      }}
    >
      {/* Ground shadow + floor slab */}
      <div className="absolute -inset-10" style={{ transform: 'translateZ(-26px)', background: 'radial-gradient(closest-side, rgba(15,23,42,0.16), transparent)' }} />
      <Cube x={0} y={0} z={-18} w={F} d={F} h={18} c={['#ffffff', '#e6ecef', '#d7dfe3']}>
        <div
          className="absolute inset-0"
          style={{
            backgroundImage: 'linear-gradient(rgba(15,118,110,0.07) 1px, transparent 1px), linear-gradient(90deg, rgba(15,118,110,0.07) 1px, transparent 1px)',
            backgroundSize: '40px 40px',
          }}
        />
      </Cube>

      {/* Route on the floor */}
      <svg width={F} height={F} viewBox={`0 0 ${F} ${F}`} className="absolute left-0 top-0" style={{ transform: 'translateZ(1px)' }}>
        <path d={ROUTE} fill="none" stroke="#cbd5e1" strokeWidth="3" strokeDasharray="2 10" strokeLinecap="round" />
        <path
          d={ROUTE}
          fill="none"
          stroke="#0f766e"
          strokeWidth="4"
          strokeLinecap="round"
          pathLength={1}
          strokeDasharray="1"
          style={{ strokeDashoffset: flying ? 0 : 1, transition: `stroke-dashoffset 2.4s ${EASE}` }}
        />
      </svg>

      {/* Scenery */}
      <Tree x={40} y={60} />
      <Tree x={70} y={110} small />
      <Tree x={400} y={230} />
      <Tree x={360} y={390} small />
      <Cube x={44} y={384} w={34} d={30} h={20} c={['#e8eef0', '#d5dde1', '#c6d0d5']} />
      <Cube x={84} y={392} w={30} d={26} h={14} c={['#e8eef0', '#d5dde1', '#c6d0d5']} />

      {/* India warehouse */}
      <Cube
        x={40}
        y={240}
        w={150}
        d={120}
        h={84}
        c={['#0f766e', '#f4f7f7', '#e2e9e8']}
        front={
          <>
            <div className="absolute bottom-0 left-[38%] h-[62%] w-[26%] rounded-t-sm bg-[#134e4a]" />
            <div className="absolute left-[10%] top-[22%] h-[18%] w-[18%] rounded-sm bg-teal-100" />
            <div className="absolute right-[10%] top-[22%] h-[18%] w-[18%] rounded-sm bg-teal-100" />
          </>
        }
        side={<div className="absolute inset-x-[18%] top-[30%] h-[22%] rounded-sm bg-teal-100" />}
      >
        <div className="absolute inset-[14%] rounded-md border-2 border-white/25" />
      </Cube>
      <Billboard x={115} y={300} z={96}>
        <Pin label="TwoRoutes, India" tone="teal" />
      </Billboard>

      {/* Scene 0: the address card floating above the warehouse */}
      <Billboard x={150} y={250} z={150} show={scene === 0}>
        <div className="w-[250px] rounded-2xl border border-line bg-white p-4 text-left shadow-float motion-safe:animate-floaty">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-medium text-ink-mute">Your Indian address</span>
            <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[12px] font-semibold text-teal">Free</span>
          </div>
          <p className="mt-1.5 text-[17px] font-semibold text-navy">Suite TR10001</p>
          <p className="text-[13px] text-ink-soft">TwoRoutes Warehouse, India</p>
        </div>
      </Billboard>

      {/* Scene 1: stores in the sky, parcels drop out of them */}
      {PARCELS.map((p, i) => (
        <Billboard key={p.store} x={p.lx} y={p.ly} z={250 + i * 20} show={scene === 1} delay={i * 120}>
          <span className="whitespace-nowrap rounded-full border border-line bg-white px-3.5 py-1.5 text-[14px] font-semibold text-navy shadow-soft">{p.store}</span>
        </Billboard>
      ))}
      {PARCELS.map((p, i) => (
        <Cube
          key={p.store}
          x={combined ? BOX.x - p.s / 2 : p.x}
          y={combined ? BOX.y - p.s / 2 : p.y}
          z={shopping ? 0 : 280}
          w={p.s}
          d={p.s}
          h={p.h}
          show={shopping && !combined}
          c={KRAFT}
          transition={
            combined
              ? `transform 700ms ${EASE} ${i * 90}ms`
              : shopping
                ? `transform 900ms cubic-bezier(0.5,0,0.75,0) ${p.d}ms`
                : `transform 500ms ${EASE}`
          }
        >
          <Tape />
        </Cube>
      ))}

      {/* Scene 2: scanner sweep + result label */}
      {scene === 2 && (
        <div
          className="absolute left-0 top-0 motion-safe:animate-[jr-scan_1.8s_ease-in-out_infinite_alternate]"
          style={{ width: 110, height: 120, transformOrigin: 'left', background: 'linear-gradient(90deg, rgba(20,184,166,0.32), rgba(20,184,166,0))' }}
        />
      )}
      <Billboard x={BOX.x + 80} y={BOX.y + 10} z={110} show={scene === 2} delay={400}>
        <div className="w-[230px] rounded-2xl border border-line bg-white p-3.5 text-left shadow-float">
          {['Photographed', 'Weighed · 2.4 kg', '3 parcels → 1 box'].map((t) => (
            <p key={t} className="flex items-center gap-2 py-0.5 text-[14px] text-navy">
              <span className="grid h-5 w-5 place-items-center rounded-full bg-teal text-[11px] text-white">✓</span>
              {t}
            </p>
          ))}
        </div>
      </Billboard>

      {/* The combined box (+ plane): sits in front of the warehouse, then flies the route */}
      <div
        className="absolute left-0 top-0"
        style={{
          transformStyle: 'preserve-3d',
          offsetPath: `path('${ROUTE}')`,
          offsetDistance: flying ? '100%' : '0%',
          offsetRotate: 'auto',
          transition: 'offset-distance 2.4s cubic-bezier(0.45,0,0.25,1)',
        }}
      >
        <div className="absolute -left-10 -top-10 h-20 w-20 rounded-full" style={{ transform: 'translateZ(1px)', background: 'radial-gradient(closest-side, rgba(15,23,42,0.22), transparent)' }} />
        <div style={{ transformStyle: 'preserve-3d', animation: flying ? 'jr-hop 2.4s cubic-bezier(0.45,0,0.25,1) both' : undefined }}>
          <Cube x={-32} y={-32} w={64} d={64} h={54} c={KRAFT} show={combined} transition={`transform 700ms ${EASE} 450ms`}>
            <Tape />
            <div className="absolute bottom-[12%] right-[12%] h-[22%] w-[34%] rounded-sm bg-white/90" />
          </Cube>
        </div>
        <div
          className="absolute left-0 top-0"
          style={{ transformStyle: 'preserve-3d', transform: 'scale3d(0.001,0.001,0.001)', animation: flying ? 'jr-plane 2.4s cubic-bezier(0.45,0,0.25,1) both' : undefined }}
        >
          <Plane />
        </div>
      </div>

      {/* Home abroad */}
      <Cube
        x={HOME.x - 46}
        y={HOME.y - 60}
        w={92}
        d={70}
        h={58}
        c={[flying ? '#f59e0b' : '#cbd5e1', '#fffaf2', '#f3e6d3']}
        front={<div className="absolute bottom-0 left-[40%] h-[55%] w-[22%] rounded-t-sm bg-[#92400e]/80" />}
        side={<div className="absolute inset-x-[25%] top-[30%] h-[25%] rounded-sm bg-amber-100" />}
      />
      <Billboard x={HOME.x - 30} y={HOME.y - 20} z={66}>
        <Pin label={flying ? 'Delivered' : 'Your home abroad'} tone={flying ? 'amber' : 'grey'} />
      </Billboard>
      <Billboard x={HOME.x - 70} y={HOME.y - 30} z={160} show={flying} delay={2300}>
        <div className="w-[210px] rounded-2xl border border-line bg-white p-3.5 text-left shadow-float">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-medium text-ink-mute">Tracking</span>
            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[12px] font-semibold text-amber-700">Delivered</span>
          </div>
          <div className="mt-2 flex items-center gap-1.5">
            {[0, 1, 2, 3, 4].map((i) => (
              <span key={i} className="h-1.5 flex-1 rounded-full bg-teal" />
            ))}
          </div>
          <p className="mt-2 text-[13px] text-ink-soft">India → your door</p>
        </div>
      </Billboard>
    </div>
  );
}

/* ================================== 3D primitives ================================== */

/**
 * A box on the floor. (x, y) is its back-left corner on the floor, z its height above it; w × d footprint, h tall.
 * c = [top, front/back, sides]. Children go on the top face; `front`/`side` decorate those faces.
 * Hidden boxes are scaled to ~0 (opacity would flatten the 3D context).
 */
function Cube({
  x,
  y,
  z = 0,
  w,
  d,
  h,
  c,
  show = true,
  transition,
  children,
  front,
  side,
}: {
  x: number;
  y: number;
  z?: number;
  w: number;
  d: number;
  h: number;
  c: readonly [string, string, string];
  show?: boolean;
  transition?: string;
  children?: ReactNode;
  front?: ReactNode;
  side?: ReactNode;
}) {
  const s = show ? 1 : 0.001;
  const face: CSSProperties = { position: 'absolute', overflow: 'hidden' };
  return (
    <div
      className="absolute left-0 top-0"
      style={{
        width: w,
        height: d,
        transformStyle: 'preserve-3d',
        transformOrigin: `${w / 2}px ${d / 2}px`,
        transform: `translate3d(${x}px, ${y}px, ${z}px) scale3d(${s}, ${s}, ${s})`,
        transition: transition ?? `transform 900ms ${EASE}`,
      }}
    >
      <div style={{ ...face, left: 0, top: 0, width: w, height: h, transformOrigin: 'top', transform: 'rotateX(90deg)', background: c[1] }} />
      <div style={{ ...face, left: 0, top: 0, width: h, height: d, transformOrigin: 'left', transform: 'rotateY(-90deg)', background: c[2] }} />
      {/* Front (+y) wall. Its local y runs ground → roof, so decorations are drawn in a flipped box (bottom = ground). */}
      <div style={{ ...face, left: 0, top: d, width: w, height: h, transformOrigin: 'top', transform: 'rotateX(90deg)', background: c[1] }}>
        {front && <div className="absolute inset-0 -scale-y-100">{front}</div>}
      </div>
      {/* Right (+x) wall. Its local x runs ground → roof; decorations get a d × h box turned upright (bottom = ground). */}
      <div style={{ ...face, left: w, top: 0, width: h, height: d, transformOrigin: 'left', transform: 'rotateY(-90deg)', background: c[2] }}>
        {side && (
          <div className="absolute left-0 top-0" style={{ width: d, height: h, transformOrigin: '0 0', transform: `translateX(${h}px) rotate(90deg)` }}>
            {side}
          </div>
        )}
      </div>
      <div style={{ ...face, left: 0, top: 0, width: w, height: d, transform: `translateZ(${h}px)`, background: c[0], boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.35)' }}>
        {children}
      </div>
    </div>
  );
}

function Tape() {
  return <div className="absolute inset-x-0 top-1/2 h-[16%] -translate-y-1/2 bg-[#0f766e]/80" />;
}

/** Flat content that always faces the camera, anchored by its bottom-centre at (x, y, z). */
function Billboard({ x, y, z, show = true, delay = 0, children }: { x: number; y: number; z: number; show?: boolean; delay?: number; children: ReactNode }) {
  return (
    <div className="absolute left-0 top-0" style={{ transform: `translate3d(${x}px, ${y}px, ${z}px) rotateZ(calc(-1 * var(--rz))) rotateX(-${TILT}deg)` }}>
      <div
        className="absolute bottom-0 left-0 -translate-x-1/2"
        style={{
          opacity: show ? 1 : 0,
          translate: show ? '0 0' : '0 12px',
          transition: `opacity 500ms ${EASE} ${show ? delay : 0}ms, translate 700ms ${EASE} ${show ? delay : 0}ms`,
        }}
      >
        {children}
      </div>
    </div>
  );
}

function Pin({ label, tone }: { label: string; tone: 'teal' | 'amber' | 'grey' }) {
  const dot = tone === 'teal' ? 'bg-teal' : tone === 'amber' ? 'bg-orange' : 'bg-ink-mute';
  return (
    <div className="flex flex-col items-center">
      <span className="flex items-center gap-2 whitespace-nowrap rounded-full border border-line bg-white px-3 py-1.5 text-[14px] font-semibold text-navy shadow-soft">
        <span className={cn('h-2.5 w-2.5 rounded-full', dot)} />
        {label}
      </span>
      <span className="h-6 w-px bg-ink-mute/40" />
    </div>
  );
}

function Tree({ x, y, small = false }: { x: number; y: number; small?: boolean }) {
  const r = small ? 18 : 26;
  return (
    <>
      <div
        className="absolute left-0 top-0 rounded-full"
        style={{ width: r * 2, height: r * 1.2, transform: `translate3d(${x - r + 8}px, ${y - 4}px, 1px)`, background: 'radial-gradient(closest-side, rgba(15,23,42,0.14), transparent)' }}
      />
      <Billboard x={x} y={y} z={0}>
        <svg width={r * 2} height={r * 2 + 14} viewBox={`0 0 ${r * 2} ${r * 2 + 14}`}>
          <rect x={r - 2.5} y={r * 1.5} width="5" height={r * 0.5 + 14} rx="2" fill="#a16207" />
          <circle cx={r} cy={r} r={r} fill="#34d399" />
          <circle cx={r * 0.8} cy={r * 0.75} r={r * 0.55} fill="#6ee7b7" />
        </svg>
      </Billboard>
    </>
  );
}

/** A small plane lying flat (it flies above the box, pointing along the route). */
function Plane() {
  return (
    <svg width="96" height="80" viewBox="0 0 96 80" style={{ transform: 'translate(-48px, -40px)' }}>
      <ellipse cx="48" cy="40" rx="40" ry="7" fill="#ffffff" stroke="#cbd5e1" />
      <path d="M40 40 L24 4 L34 4 L60 40 L34 76 L24 76 Z" fill="#0f766e" />
      <path d="M12 40 L4 26 L10 26 L20 40 L10 54 L4 54 Z" fill="#134e4a" />
      <circle cx="80" cy="40" r="4" fill="#99f6e4" />
    </svg>
  );
}
