// Small decorative scenes for the festival theme cards. They reuse the same theme art
// the website shows (assets/sources/themes → apps/admin/public/themes, via
// apps/web/scripts/sync-theme-art.mjs), placed over a soft atmospheric backdrop, so the
// picker previews match the live site. Purely decorative.

import { useId, type ReactElement } from 'react';
import type { ThemeKey } from '@tworoutes/shared';

const NAVY = '#0b2545';
const ORANGE = '#f19d37';
const SKY = '#eef2f8';

type Art = { file: string; x: number; y: number; w: number; h: number; opacity?: number; rotate?: number };

/** One theme picture from /themes, positioned in the 120×72 card. */
function Pic({ file, x, y, w, h, opacity, rotate }: Art) {
  const transform = rotate ? `rotate(${rotate} ${x + w / 2} ${y + h / 2})` : undefined;
  return (
    <image
      href={`/themes/themes-${file}.svg`}
      x={x}
      y={y}
      width={w}
      height={h}
      opacity={opacity}
      transform={transform}
      preserveAspectRatio="xMidYMid meet"
    />
  );
}

/** Vertical backdrop gradient plus an optional radial glow. `id` must be unique per card. */
function Backdrop({ id, top, bottom, glow }: { id: string; top: string; bottom: string; glow?: { cx: number; cy: number; r: number; color: string } }) {
  return (
    <>
      <defs>
        <linearGradient id={`${id}-bg`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={top} />
          <stop offset="1" stopColor={bottom} />
        </linearGradient>
        {glow ? (
          <radialGradient id={`${id}-gl`} cx={glow.cx} cy={glow.cy} r={glow.r} gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor={glow.color} stopOpacity={0.55} />
            <stop offset="1" stopColor={glow.color} stopOpacity={0} />
          </radialGradient>
        ) : null}
      </defs>
      <rect width="120" height="72" fill={`url(#${id}-bg)`} />
      {glow ? <rect width="120" height="72" fill={`url(#${id}-gl)`} /> : null}
    </>
  );
}

const SCENES: Record<ThemeKey, (id: string) => ReactElement> = {
  default: () => (
    <>
      <rect width="120" height="72" fill={SKY} />
      <path d="M44 30l16-8 16 8v20l-16 8-16-8z" fill="#fff" stroke={NAVY} strokeWidth={2} strokeLinejoin="round" />
      <path d="M44 30l16 8 16-8M60 38v20" fill="none" stroke={NAVY} strokeWidth={2} strokeLinejoin="round" />
      <path d="M52 26l16 8" stroke={ORANGE} strokeWidth={3} strokeLinecap="round" />
    </>
  ),
  winter: (id) => (
    <>
      <Backdrop id={id} top="#dcebf8" bottom="#f7fbff" />
      <Pic file="winter-snowflake" x={14} y={10} w={14} h={14} opacity={0.8} />
      <Pic file="winter-snowflake" x={48} y={18} w={24} h={24} />
      <Pic file="winter-snowflake" x={92} y={8} w={12} h={12} opacity={0.7} />
      <Pic file="winter-snowflake" x={86} y={36} w={10} h={10} opacity={0.6} />
      <Pic file="winter-snowflake" x={24} y={40} w={9} h={9} opacity={0.55} />
      <rect y="58" width="120" height="14" fill="#ffffff" />
      <Pic file="winter-snowdrift" x={0} y={52} w={120} h={8} />
    </>
  ),
  christmas: (id) => (
    <>
      <Backdrop id={id} top="#07182e" bottom="#16365e" glow={{ cx: 60, cy: 40, r: 44, color: '#ffcf8a' }} />
      <Pic file="winter-snowflake" x={10} y={8} w={9} h={9} opacity={0.7} />
      <Pic file="winter-snowflake" x={100} y={12} w={8} h={8} opacity={0.6} />
      <Pic file="winter-snowflake" x={92} y={52} w={6} h={6} opacity={0.5} />
      <Pic file="christmas-santa-hat" x={36} y={14} w={48} h={40} />
      <Pic file="christmas-holly" x={0} y={46} w={40} h={25} />
      <Pic file="christmas-holly" x={82} y={46} w={40} h={25} rotate={-8} />
    </>
  ),
  diwali: (id) => (
    <>
      <Backdrop id={id} top="#140c2a" bottom="#3a1a2c" glow={{ cx: 60, cy: 52, r: 50, color: '#ffb347' }} />
      <g fill="#ffd27a">
        <circle cx="18" cy="14" r="0.9" opacity={0.8} />
        <circle cx="96" cy="10" r="1.1" opacity={0.9} />
        <circle cx="72" cy="18" r="0.6" opacity={0.7} />
        <circle cx="34" cy="22" r="0.6" opacity={0.6} />
      </g>
      <Pic file="diwali-diya" x={8} y={34} w={28} h={28} opacity={0.85} />
      <Pic file="diwali-diya" x={42} y={22} w={36} h={36} />
      <Pic file="diwali-diya" x={84} y={34} w={28} h={28} opacity={0.85} />
    </>
  ),
  holi: (id) => (
    <>
      <Backdrop id={id} top="#fffaf2" bottom="#fdf0f5" />
      <Pic file="holi-splash" x={4} y={-4} w={112} h={84} />
      <Pic file="holi-colour-dots" x={92} y={6} w={20} h={20} />
    </>
  ),
  rakhi: (id) => (
    <>
      <Backdrop id={id} top="#fff6e6" bottom="#fde8cf" glow={{ cx: 60, cy: 36, r: 40, color: '#ffd27a' }} />
      <Pic file="rakhi-flower" x={6} y={6} w={16} h={16} opacity={0.85} />
      <Pic file="rakhi-flower" x={98} y={50} w={14} h={14} opacity={0.8} />
      <Pic file="rakhi-rakhi" x={2} y={12} w={116} h={46} />
    </>
  ),
  halloween: (id) => (
    <>
      <Backdrop id={id} top="#0a0f24" bottom="#2a1838" glow={{ cx: 96, cy: 16, r: 26, color: '#ffe2a8' }} />
      <circle cx="96" cy="16" r="7.5" fill="#fff1cf" />
      <circle cx="93.5" cy="14" r="1.6" fill="#e9d6a8" opacity={0.6} />
      <Pic file="halloween-bat" x={12} y={8} w={26} h={13} />
      <Pic file="halloween-bat" x={64} y={20} w={16} h={8} opacity={0.8} />
      <Pic file="halloween-pumpkin" x={36} y={30} w={44} h={40} />
    </>
  ),
};

export function ThemeArt({ theme, className }: { theme: ThemeKey; className?: string }) {
  const id = `ta${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const scene = SCENES[theme] ?? SCENES.default;
  return (
    <svg viewBox="0 0 120 72" className={className} aria-hidden="true" focusable="false" preserveAspectRatio="xMidYMid slice">
      {scene(id)}
    </svg>
  );
}
