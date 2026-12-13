// Tiny SVG illustration kit for TwoRoutes artwork (flat, minimal, brand colours).
// Every function returns an SVG fragment string. Coordinates are in px.

export const C = {
  navy: '#0b2545',
  navy600: '#13315c',
  navy900: '#071a33',
  navy100: '#d5deec',
  navy50: '#eef2f8',
  teal: '#0d8b7e',
  teal700: '#0a7065',
  teal100: '#c4ebe6',
  teal50: '#e7f6f4',
  orange: '#f19d37',
  orange700: '#d9831c',
  orange100: '#fde3c2',
  orange50: '#fef4e7',
  ink: '#1f2937',
  soft: '#4b5563',
  surface: '#f7f9fc',
  white: '#ffffff',
  kraft: '#f2b866',
  kraftDark: '#dc9440',
  kraftLight: '#fbd9a6',
  red: '#e2574c',
};

let uid = 0;
const id = (p) => `${p}${++uid}`;
export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Text in Inter. */
export const text = (x, y, str, { size = 32, weight = 800, fill = C.navy, anchor = 'start', ls = 0, opacity = 1 } = {}) =>
  `<text x="${x}" y="${y}" font-family="Inter, 'Segoe UI', Arial, sans-serif" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}" letter-spacing="${ls}" opacity="${opacity}">${esc(str)}</text>`;

export const g = (inner, { x = 0, y = 0, s = 1, r = 0, o = 1 } = {}) =>
  `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})" opacity="${o}">${inner}</g>`;

/** Dot grid pattern over an area. */
export function dots(w, h, { color = C.navy100, gap = 28, r = 1.6, opacity = 0.6 } = {}) {
  const pid = id('dots');
  return `<defs><pattern id="${pid}" width="${gap}" height="${gap}" patternUnits="userSpaceOnUse"><circle cx="${gap / 2}" cy="${gap / 2}" r="${r}" fill="${color}"/></pattern></defs><rect width="${w}" height="${h}" fill="url(#${pid})" opacity="${opacity}"/>`;
}

/** Dark navy background with subtle grid and glow. */
export function darkBg(w, h, { glowX = w * 0.72, glowY = h * 0.5, glow = C.teal } = {}) {
  const gid = id('bg');
  const rid = id('glow');
  return `<defs>
<linearGradient id="${gid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${C.navy900}"/><stop offset="0.55" stop-color="${C.navy}"/><stop offset="1" stop-color="${C.navy600}"/></linearGradient>
<radialGradient id="${rid}" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="${glow}" stop-opacity="0.35"/><stop offset="1" stop-color="${glow}" stop-opacity="0"/></radialGradient>
</defs><rect width="${w}" height="${h}" fill="url(#${gid})"/>${dots(w, h, { color: '#ffffff', opacity: 0.07, gap: 32 })}
<circle cx="${glowX}" cy="${glowY}" r="${Math.max(w, h) * 0.42}" fill="url(#${rid})"/>`;
}

/** Light surface background with soft blobs. */
export function lightBg(w, h, { a = C.teal50, b = C.orange50 } = {}) {
  return `<rect width="${w}" height="${h}" fill="${C.surface}"/>
<circle cx="${w * 0.82}" cy="${h * 0.2}" r="${h * 0.42}" fill="${a}"/>
<circle cx="${w * 0.12}" cy="${h * 0.95}" r="${h * 0.38}" fill="${b}"/>
${dots(w, h, { color: C.navy100, opacity: 0.7, gap: 30 })}`;
}

/** Soft ground shadow ellipse. */
export const shadow = (cx, cy, rx, ry = rx * 0.12, o = 0.12) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${C.navy}" opacity="${o}"/>`;

/** Cardboard parcel (front view) with tape and label. (x,y) = top-left. */
export function box(x, y, w, h, { label = true, tape = true, body = C.kraft, lid = C.kraftDark } = {}) {
  const lidH = Math.max(10, h * 0.2);
  return `<g>
<rect x="${x}" y="${y + lidH * 0.6}" width="${w}" height="${h - lidH * 0.6}" rx="${Math.min(10, w * 0.05)}" fill="${body}"/>
<rect x="${x - w * 0.03}" y="${y}" width="${w * 1.06}" height="${lidH}" rx="${Math.min(8, w * 0.04)}" fill="${lid}"/>
${tape ? `<rect x="${x + w * 0.44}" y="${y}" width="${w * 0.12}" height="${h * 0.55}" fill="${C.kraftLight}" opacity="0.9"/>` : ''}
${label ? `<rect x="${x + w * 0.1}" y="${y + h * 0.62}" width="${w * 0.36}" height="${h * 0.24}" rx="4" fill="#fff"/><rect x="${x + w * 0.14}" y="${y + h * 0.68}" width="${w * 0.24}" height="${Math.max(2, h * 0.035)}" rx="2" fill="${C.navy}"/><rect x="${x + w * 0.14}" y="${y + h * 0.76}" width="${w * 0.16}" height="${Math.max(2, h * 0.035)}" rx="2" fill="${C.navy100}"/>` : ''}
</g>`;
}

/** Map pin centred at (x, y = tip). */
export function pin(x, y, s = 1, fill = C.orange, inner = '#fff') {
  return g(`<path d="M0 0 C-6 -14 -22 -26 -22 -42 A22 22 0 1 1 22 -42 C22 -26 6 -14 0 0Z" fill="${fill}"/><circle cx="0" cy="-42" r="8.5" fill="${inner}"/>`, { x, y, s });
}

/** Simple aeroplane, nose pointing right. */
export function plane(x, y, s = 1, r = 0, fill = '#fff') {
  return g(
    `<path d="M-40 -4 L22 -4 C34 -4 42 -1 42 2 C42 5 34 8 22 8 L-40 8 Z" fill="${fill}"/>
<path d="M-2 -2 L-22 -34 L-10 -34 L18 -2Z" fill="${fill}"/><path d="M-2 6 L-22 38 L-10 38 L18 6Z" fill="${fill}"/>
<path d="M-38 -2 L-48 -20 L-40 -20 L-28 -2Z" fill="${fill}"/><path d="M-38 6 L-48 22 L-40 22 L-28 6Z" fill="${fill}"/>`,
    { x, y, s, r },
  );
}

/** Dashed route path. */
export const route = (d, color = C.orange, w = 4, dash = '10 12', o = 1) =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-dasharray="${dash}" opacity="${o}"/>`;

/** Globe with meridians. */
export function globe(cx, cy, r, { fill = C.teal50, line = C.teal, land = C.teal100 } = {}) {
  const cid = id('gl');
  return `<g><defs><clipPath id="${cid}"><circle cx="${cx}" cy="${cy}" r="${r}"/></clipPath></defs>
<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}"/>
<g clip-path="url(#${cid})">
<path d="M${cx - r * 0.7} ${cy - r * 0.55} q${r * 0.3} -${r * 0.25} ${r * 0.55} -${r * 0.05} t${r * 0.2} ${r * 0.35} q-${r * 0.1} ${r * 0.3} -${r * 0.45} ${r * 0.25} t-${r * 0.3} -${r * 0.55}Z" fill="${land}"/>
<path d="M${cx + r * 0.05} ${cy - r * 0.2} q${r * 0.35} -${r * 0.1} ${r * 0.6} ${r * 0.1} t${r * 0.1} ${r * 0.5} q-${r * 0.2} ${r * 0.35} -${r * 0.4} ${r * 0.3} t-${r * 0.3} -${r * 0.9}Z" fill="${land}"/>
<path d="M${cx - r * 0.5} ${cy + r * 0.3} q${r * 0.2} -${r * 0.05} ${r * 0.35} ${r * 0.15} t-${r * 0.05} ${r * 0.4} q-${r * 0.2} ${r * 0.05} -${r * 0.3} -${r * 0.2}Z" fill="${land}"/>
</g>
<ellipse cx="${cx}" cy="${cy}" rx="${r * 0.45}" ry="${r}" fill="none" stroke="${line}" stroke-width="${Math.max(1.5, r * 0.018)}" opacity="0.55"/>
<line x1="${cx - r}" y1="${cy}" x2="${cx + r}" y2="${cy}" stroke="${line}" stroke-width="${Math.max(1.5, r * 0.018)}" opacity="0.55"/>
<path d="M${cx - r * 0.95} ${cy - r * 0.35} Q${cx} ${cy - r * 0.48} ${cx + r * 0.95} ${cy - r * 0.35}" fill="none" stroke="${line}" stroke-width="${Math.max(1.5, r * 0.018)}" opacity="0.45"/>
<path d="M${cx - r * 0.95} ${cy + r * 0.35} Q${cx} ${cy + r * 0.48} ${cx + r * 0.95} ${cy + r * 0.35}" fill="none" stroke="${line}" stroke-width="${Math.max(1.5, r * 0.018)}" opacity="0.45"/>
<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${line}" stroke-width="${Math.max(2, r * 0.025)}"/></g>`;
}

/** Phone frame; `screen` is SVG drawn in a 0..w-2p x 0..h-2p space. */
export function phone(x, y, w, h, screen = '') {
  const p = w * 0.06;
  return `<g><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${w * 0.14}" fill="${C.navy900}"/>
<rect x="${x + p}" y="${y + p}" width="${w - 2 * p}" height="${h - 2 * p}" rx="${w * 0.09}" fill="#fff"/>
<rect x="${x + w * 0.38}" y="${y + p + 6}" width="${w * 0.24}" height="${w * 0.045}" rx="${w * 0.02}" fill="${C.navy100}"/>
<g transform="translate(${x + p} ${y + p})">${screen}</g></g>`;
}

/** Shopping bag (x,y top-left of body). */
export function bag(x, y, w, h, { fill = C.teal, handle = C.navy } = {}) {
  return `<g><path d="M${x + w * 0.3} ${y} v-${h * 0.12} a${w * 0.2} ${w * 0.2} 0 0 1 ${w * 0.4} 0 v${h * 0.12}" fill="none" stroke="${handle}" stroke-width="${w * 0.05}" stroke-linecap="round"/>
<path d="M${x} ${y} h${w} l-${w * 0.05} ${h} h-${w * 0.9}Z" fill="${fill}"/>
<rect x="${x + w * 0.05}" y="${y}" width="${w * 0.9}" height="${h * 0.12}" fill="#000" opacity="0.08"/></g>`;
}

/** House. */
export function house(x, y, w, { wall = '#fff', roof = C.teal, door = C.orange } = {}) {
  const h = w * 0.7;
  return `<g><path d="M${x - w * 0.08} ${y + h * 0.38} L${x + w / 2} ${y - h * 0.15} L${x + w * 1.08} ${y + h * 0.38}Z" fill="${roof}"/>
<rect x="${x}" y="${y + h * 0.3}" width="${w}" height="${h * 0.75}" fill="${wall}"/>
<rect x="${x + w * 0.4}" y="${y + h * 0.62}" width="${w * 0.2}" height="${h * 0.43}" rx="3" fill="${door}"/>
<rect x="${x + w * 0.12}" y="${y + h * 0.5}" width="${w * 0.18}" height="${w * 0.14}" rx="2" fill="${C.navy100}"/>
<rect x="${x + w * 0.7}" y="${y + h * 0.5}" width="${w * 0.18}" height="${w * 0.14}" rx="2" fill="${C.navy100}"/></g>`;
}

/** Storage shelf with parcels. */
export function shelf(x, y, w, h, rows = 3) {
  const rh = h / rows;
  let out = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="${C.navy600}"/>`;
  for (let i = 0; i < rows; i++) {
    const ry = y + i * rh;
    out += `<rect x="${x + 10}" y="${ry + rh - 12}" width="${w - 20}" height="8" rx="3" fill="${C.navy100}"/>`;
    const n = 3;
    const bw = (w - 40) / n - 10;
    for (let j = 0; j < n; j++) {
      const bh = rh * (0.45 + ((i + j) % 3) * 0.1);
      out += box(x + 20 + j * (bw + 10) + 4, ry + rh - 12 - bh, bw, bh, { label: bh > 40 });
    }
  }
  return `<g>${out}</g>`;
}

/** Camera. */
export function camera(x, y, w, { body = C.navy, lens = C.teal } = {}) {
  const h = w * 0.68;
  return `<g><rect x="${x + w * 0.3}" y="${y - h * 0.12}" width="${w * 0.3}" height="${h * 0.18}" rx="4" fill="${body}"/>
<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${w * 0.1}" fill="${body}"/>
<circle cx="${x + w / 2}" cy="${y + h / 2}" r="${h * 0.32}" fill="#fff"/><circle cx="${x + w / 2}" cy="${y + h / 2}" r="${h * 0.22}" fill="${lens}"/>
<circle cx="${x + w * 0.45}" cy="${y + h * 0.44}" r="${h * 0.06}" fill="#fff" opacity="0.8"/>
<circle cx="${x + w * 0.85}" cy="${y + h * 0.2}" r="${h * 0.06}" fill="${C.orange}"/></g>`;
}

/** Weighing scale with display. */
export function scale(x, y, w, reading = '2.5 kg') {
  return `<g><rect x="${x}" y="${y}" width="${w}" height="${w * 0.12}" rx="6" fill="${C.navy600}"/>
<rect x="${x + w * 0.05}" y="${y + w * 0.12}" width="${w * 0.9}" height="${w * 0.22}" rx="8" fill="${C.navy}"/>
<rect x="${x + w * 0.3}" y="${y + w * 0.16}" width="${w * 0.4}" height="${w * 0.13}" rx="4" fill="${C.teal50}"/>
${text(x + w / 2, y + w * 0.255, reading, { size: w * 0.085, weight: 800, fill: C.teal700, anchor: 'middle' })}</g>`;
}

/** Calendar sheet with big text. */
export function calendar(x, y, w, big = '30', small = 'DAYS FREE') {
  const h = w * 1.05;
  return `<g><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${w * 0.1}" fill="#fff"/>
<rect x="${x}" y="${y}" width="${w}" height="${h * 0.26}" rx="${w * 0.1}" fill="${C.teal}"/><rect x="${x}" y="${y + h * 0.15}" width="${w}" height="${h * 0.11}" fill="${C.teal}"/>
<rect x="${x + w * 0.22}" y="${y - h * 0.06}" width="${w * 0.08}" height="${h * 0.16}" rx="${w * 0.04}" fill="${C.navy}"/>
<rect x="${x + w * 0.7}" y="${y - h * 0.06}" width="${w * 0.08}" height="${h * 0.16}" rx="${w * 0.04}" fill="${C.navy}"/>
${text(x + w / 2, y + h * 0.68, big, { size: w * 0.42, weight: 900, fill: C.navy, anchor: 'middle' })}
${text(x + w / 2, y + h * 0.88, small, { size: w * 0.1, weight: 800, fill: C.teal700, anchor: 'middle', ls: 1 })}</g>`;
}

/** Coin with currency symbol. */
export function coin(cx, cy, r, sym = '₹', { fill = C.orange, edge = C.orange700, ink = C.navy } = {}) {
  return `<g><circle cx="${cx}" cy="${cy + r * 0.1}" r="${r}" fill="${edge}"/><circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}"/>
<circle cx="${cx}" cy="${cy}" r="${r * 0.78}" fill="none" stroke="#fff" stroke-opacity="0.5" stroke-width="${r * 0.06}"/>
${text(cx, cy + r * 0.36, sym, { size: r * 1.05, weight: 900, fill: ink, anchor: 'middle' })}</g>`;
}

/** Gift box with ribbon. */
export function gift(x, y, w, { body = C.teal, ribbon = C.orange } = {}) {
  const h = w * 0.85;
  return `<g><rect x="${x}" y="${y + h * 0.22}" width="${w}" height="${h * 0.78}" rx="8" fill="${body}"/>
<rect x="${x - w * 0.05}" y="${y + h * 0.08}" width="${w * 1.1}" height="${h * 0.2}" rx="6" fill="${body}"/><rect x="${x - w * 0.05}" y="${y + h * 0.08}" width="${w * 1.1}" height="${h * 0.2}" rx="6" fill="#000" opacity="0.1"/>
<rect x="${x + w * 0.43}" y="${y + h * 0.08}" width="${w * 0.14}" height="${h * 0.92}" fill="${ribbon}"/>
<path d="M${x + w / 2} ${y + h * 0.08} C${x + w * 0.2} ${y - h * 0.25} ${x + w * 0.05} ${y + h * 0.05} ${x + w / 2} ${y + h * 0.08}Z" fill="${ribbon}"/>
<path d="M${x + w / 2} ${y + h * 0.08} C${x + w * 0.8} ${y - h * 0.25} ${x + w * 0.95} ${y + h * 0.05} ${x + w / 2} ${y + h * 0.08}Z" fill="${ribbon}"/></g>`;
}

/** Starburst sticker badge: optional small top line, big line, optional small bottom line. */
export function badge(cx, cy, r, { top = '', big = '', bottom = '', fill = C.orange, ink = C.navy, rotate = -8, points = 16, bigSize } = {}) {
  let d = '';
  for (let i = 0; i < points * 2; i++) {
    const a = (Math.PI * i) / points;
    const rr = i % 2 ? r * 0.88 : r;
    d += `${i ? 'L' : 'M'}${(Math.cos(a) * rr).toFixed(1)} ${(Math.sin(a) * rr).toFixed(1)}`;
  }
  const b = bigSize ?? r * (big.length > 4 ? 0.4 : big.length > 3 ? 0.48 : 0.58);
  const sm = r * 0.17;
  const bigY = b * 0.36 + (top ? sm * 0.75 : 0) - (bottom ? sm * 0.75 : 0);
  return g(
    `<path d="${d}Z" fill="${fill}"/><circle r="${r * 0.76}" fill="none" stroke="${ink}" stroke-opacity="0.2" stroke-width="${r * 0.025}" stroke-dasharray="${r * 0.05} ${r * 0.05}"/>
${top ? text(0, bigY - b * 0.8, top, { size: sm, weight: 800, fill: ink, anchor: 'middle', ls: 1 }) : ''}
${text(0, bigY, big, { size: b, weight: 900, fill: ink, anchor: 'middle' })}
${bottom ? text(0, bigY + sm * 1.6, bottom, { size: sm, weight: 800, fill: ink, anchor: 'middle', ls: 1 }) : ''}`,
    { x: cx, y: cy, r: rotate },
  );
}

/** Pill tag. */
export function pill(x, y, label, { size = 22, fill = C.teal, ink = '#fff', padX = 18 } = {}) {
  const w = label.length * size * 0.62 + padX * 2;
  const h = size * 1.8;
  return `<g><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" fill="${fill}"/>${text(x + w / 2, y + h * 0.66, label, { size, weight: 800, fill: ink, anchor: 'middle' })}</g>`;
}

/** Delivery truck facing right. */
export function truck(x, y, w, { body = '#fff', cab = C.teal } = {}) {
  const h = w * 0.5;
  return `<g><rect x="${x}" y="${y}" width="${w * 0.66}" height="${h * 0.78}" rx="8" fill="${body}"/>
<rect x="${x + w * 0.08}" y="${y + h * 0.2}" width="${w * 0.24}" height="${h * 0.3}" rx="4" fill="${C.orange}"/>
<path d="M${x + w * 0.68} ${y + h * 0.18} h${w * 0.18} l${w * 0.14} ${h * 0.25} v${h * 0.35} h-${w * 0.32}Z" fill="${cab}"/>
<rect x="${x + w * 0.74}" y="${y + h * 0.25}" width="${w * 0.1}" height="${h * 0.16}" rx="3" fill="${C.teal50}"/>
<circle cx="${x + w * 0.18}" cy="${y + h * 0.82}" r="${h * 0.15}" fill="${C.navy900}"/><circle cx="${x + w * 0.18}" cy="${y + h * 0.82}" r="${h * 0.06}" fill="${C.navy100}"/>
<circle cx="${x + w * 0.8}" cy="${y + h * 0.82}" r="${h * 0.15}" fill="${C.navy900}"/><circle cx="${x + w * 0.8}" cy="${y + h * 0.82}" r="${h * 0.06}" fill="${C.navy100}"/></g>`;
}

/** Chat bubble. */
export function bubble(x, y, w, h, { fill = '#fff', tail = 'left', lines = 2, line = C.navy100 } = {}) {
  const t = tail === 'left' ? `M${x + w * 0.12} ${y + h} l-${w * 0.06} ${h * 0.35} l${w * 0.2} -${h * 0.35}Z` : `M${x + w * 0.88} ${y + h} l${w * 0.06} ${h * 0.35} l-${w * 0.2} -${h * 0.35}Z`;
  let ls = '';
  for (let i = 0; i < lines; i++) ls += `<rect x="${x + w * 0.1}" y="${y + h * (0.28 + i * 0.3)}" width="${w * (i === lines - 1 ? 0.5 : 0.8)}" height="${h * 0.14}" rx="${h * 0.07}" fill="${line}"/>`;
  return `<g><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${Math.min(h / 2, 22)}" fill="${fill}"/><path d="${t}" fill="${fill}"/>${ls}</g>`;
}

/** Small diya (clay lamp) with flame. */
export function diya(cx, cy, w) {
  return `<g><path d="M${cx - w / 2} ${cy} Q${cx} ${cy + w * 0.55} ${cx + w / 2} ${cy} Q${cx + w * 0.2} ${cy - w * 0.05} ${cx} ${cy - w * 0.02} Q${cx - w * 0.2} ${cy - w * 0.05} ${cx - w / 2} ${cy}Z" fill="${C.orange700}"/>
<path d="M${cx - w * 0.38} ${cy + w * 0.06} Q${cx} ${cy + w * 0.4} ${cx + w * 0.38} ${cy + w * 0.06}" fill="none" stroke="${C.orange100}" stroke-width="${w * 0.04}"/>
<path d="M${cx + w * 0.3} ${cy - w * 0.02} C${cx + w * 0.2} ${cy - w * 0.3} ${cx + w * 0.42} ${cy - w * 0.45} ${cx + w * 0.4} ${cy - w * 0.6} C${cx + w * 0.55} ${cy - w * 0.4} ${cx + w * 0.5} ${cy - w * 0.15} ${cx + w * 0.3} ${cy - w * 0.02}Z" fill="#ffd166"/></g>`;
}

/** String of festive lights between two points (sagging). */
export function lights(x1, y1, x2, y2, n = 12, sag = 40) {
  const mx = (x1 + x2) / 2;
  let out = `<path d="M${x1} ${y1} Q${mx} ${(y1 + y2) / 2 + sag * 2} ${x2} ${y2}" fill="none" stroke="#ffffff" stroke-opacity="0.35" stroke-width="2"/>`;
  const cols = [C.orange, '#ffd166', C.teal100, '#ffffff'];
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const x = (1 - t) * (1 - t) * x1 + 2 * (1 - t) * t * mx + t * t * x2;
    const y = (1 - t) * (1 - t) * y1 + 2 * (1 - t) * t * ((y1 + y2) / 2 + sag * 2) + t * t * y2;
    out += `<circle cx="${x}" cy="${y + 9}" r="7" fill="${cols[i % cols.length]}"/><circle cx="${x}" cy="${y + 9}" r="16" fill="${cols[i % cols.length]}" opacity="0.18"/>`;
  }
  return `<g>${out}</g>`;
}

/** Confetti dots / sparkles. */
export function sparkle(cx, cy, r, fill = '#ffd166') {
  return `<path d="M${cx} ${cy - r} Q${cx + r * 0.15} ${cy - r * 0.15} ${cx + r} ${cy} Q${cx + r * 0.15} ${cy + r * 0.15} ${cx} ${cy + r} Q${cx - r * 0.15} ${cy + r * 0.15} ${cx - r} ${cy} Q${cx - r * 0.15} ${cy - r * 0.15} ${cx} ${cy - r}Z" fill="${fill}"/>`;
}

/** Card (rounded rect with shadow). */
export function card(x, y, w, h, { fill = '#fff', r = 18, shadowO = 0.12 } = {}) {
  return `<rect x="${x + 4}" y="${y + 10}" width="${w}" height="${h}" rx="${r}" fill="${C.navy}" opacity="${shadowO}"/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`;
}

/** Credit card. */
export function payCard(x, y, w, { fill = C.teal, r = 0 } = {}) {
  const h = w * 0.62;
  return g(
    `<rect width="${w}" height="${h}" rx="${w * 0.07}" fill="${fill}"/><rect y="${h * 0.2}" width="${w}" height="${h * 0.16}" fill="${C.navy900}" opacity="0.5"/>
<rect x="${w * 0.08}" y="${h * 0.5}" width="${w * 0.16}" height="${h * 0.16}" rx="4" fill="#ffd166"/>
<rect x="${w * 0.08}" y="${h * 0.76}" width="${w * 0.5}" height="${h * 0.07}" rx="3" fill="#fff" opacity="0.8"/>`,
    { x, y, r },
  );
}

/** Check mark circle. */
export const check = (cx, cy, r, fill = C.teal) =>
  `<g><circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}"/><path d="M${cx - r * 0.45} ${cy} l${r * 0.3} ${r * 0.32} l${r * 0.6} -${r * 0.62}" fill="none" stroke="#fff" stroke-width="${r * 0.22}" stroke-linecap="round" stroke-linejoin="round"/></g>`;

/** India-ish origin marker (generic pin with "IN" label) — no maps of borders. */
export function originTag(x, y, label = 'India', { fill = C.orange } = {}) {
  return `${pin(x, y, 1.1, fill)}${pill(x - (label.length * 20 * 0.62 + 36) / 2, y + 10, label, { size: 20, fill: '#fff', ink: C.navy })}`;
}
