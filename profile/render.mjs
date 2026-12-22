// Draws every card (light and dark) and writes the README. Edit config.json, not this file.
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import subsetFont from 'subset-font';
import * as icons from 'simple-icons';
import { along, pick } from './themes.mjs';

const dir = new URL('./', import.meta.url);
const cfg = JSON.parse(await readFile(new URL('config.json', dir), 'utf8'));
const LOOP = 13;
const look = pick(process.env.PREVIEW_AT ? new Date(process.env.PREVIEW_AT) : new Date());
const THEMES = look.themes;

// ---------- data ----------
let data, sample = false;
try {
  data = JSON.parse(await readFile(new URL('data/github.json', dir), 'utf8'));
} catch {
  sample = true;
  data = sampleData();
}
function rng(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
function sampleData() {
  const r = rng(42), end = new Date();
  const start = new Date(end); start.setUTCDate(end.getUTCDate() - 364 - end.getUTCDay());
  const weeks = [];
  for (let d = new Date(start), w = []; d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    w.push({ date: d.toISOString().slice(0, 10), count: r() > 0.55 ? Math.ceil(r() * 7) : 0 });
    if (w.length === 7 || +d + 864e5 > +end) { weeks.push(w); w = []; }
  }
  return { commits: 120, prs: 12, issues: 6, stars: 9, repos: 20, total: weeks.flat().reduce((a, d) => a + d.count, 0), weeks,
    languages: [['JavaScript', '#f1e05a', 48], ['Python', '#3572A5', 27], ['TypeScript', '#3178c6', 15], ['CSS', '#663399', 10]].map(([name, color, size]) => ({ name, color, size })) };
}

// Pinned repos are shown as the projects. Wording in config.json wins for repos listed there.
const same = (a, b) => a.toLowerCase().replace(/\/$/, '') === b.toLowerCase().replace(/\/$/, '');
if (data.pinned?.length) {
  cfg.projects = data.pinned.map((r) => cfg.projects.find((p) => same(p.url, r.url)) ?? { ...r, name: r.name.replace(/[-_]+/g, ' ').trim(), text: r.text || 'See the code on GitHub' });
}

// ---------- helpers ----------
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const n = (x) => +x.toFixed(2);
/** Many rounded squares of one colour as a single small path. */
const squares = (list, size, r = size * 0.2) => {
  const i = r, s = size - 2 * r;
  return `<path d="${list.map(([x, y]) => `M${n(x + i)} ${n(y + i)}h${n(s)}v${n(s)}h-${n(s)}z`).join('')}" stroke-width="${n(2 * r)}"/>`;
};
const tint = (color, inner) => `<g fill="${color}" stroke="${color}" stroke-linejoin="round">${inner}</g>`;
const at = (delay, inner, cls = 'p') => `<g class="${cls}" style="animation-delay:${n(delay)}s">${inner}</g>`;
const fonts = {};
for (const w of [400, 700]) fonts[w] = await readFile(new URL(`node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-${w}-normal.woff2`, dir));

class Card {
  constructor(w, h, theme, title) { Object.assign(this, { w, h, t: theme, title, body: '', css: '', defs: '', chars: { 400: '', 700: '' } }); }
  text(x, y, size, str, { fill = this.t.text, bold = false, anchor = 'start' } = {}) {
    this.chars[bold ? 700 : 400] += str;
    return `<text x="${n(x)}" y="${n(y)}" font-size="${size}" fill="${fill}"${bold ? ' font-weight="700"' : ''}${anchor === 'start' ? '' : ` text-anchor="${anchor}"`}>${esc(str)}</text>`;
  }
  add(s) { this.body += s; }
  async svg(usesData = false) {
    if (usesData && sample) this.add(this.text(this.w - 26, 36, 17, 'Sample data', { fill: this.t.soft, anchor: 'end' }));
    let face = '';
    for (const w of [400, 700]) if (this.chars[w]) {
      const font = await subsetFont(fonts[w], [...new Set(this.chars[w])].join(''), { targetFormat: 'woff2' });
      face += `@font-face{font-family:J;font-weight:${w};src:url(data:font/woff2;base64,${font.toString('base64')})}`;
    }
    const { w, h, t } = this;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${esc(this.title)}"><title>${esc(this.title)}</title><defs><linearGradient id="bg" x2="1" y2="1"><stop stop-color="${t.card2}"/><stop offset=".55" stop-color="${t.card}"/></linearGradient><radialGradient id="gl" cx="1" cy="0" r="1"><stop stop-color="${t.grad[0]}" stop-opacity="${t.glow}"/><stop offset=".6" stop-color="${t.grad[1]}" stop-opacity="0"/></radialGradient><linearGradient id="ac"><stop stop-color="${t.grad[0]}"/><stop offset=".5" stop-color="${t.grad[1]}"/><stop offset="1" stop-color="${t.grad[2]}"/></linearGradient>${this.defs}</defs><style>${face}text{font-family:J,ui-monospace,Menlo,Consolas,monospace;font-variant-ligatures:none}@keyframes p{0%,97%,to{opacity:0}3%,93%{opacity:1}}@keyframes u{0%,97%,to{opacity:0;transform:translateY(14px)}4%,93%{opacity:1;transform:none}}@keyframes f{0%,97%,to{opacity:0;transform:scaleX(0)}4%,93%{opacity:1;transform:none}}@keyframes d{0%,97%,to{opacity:0;transform:translateY(-46px)}3%,93%{opacity:1;transform:none}}.p,.u,.f,.d{animation:p ${LOOP}s ease-out infinite backwards}.u{animation-name:u}.f{animation-name:f;transform-box:fill-box;transform-origin:center}.d{animation-name:d;animation-timing-function:cubic-bezier(.3,1.3,.6,1)}${this.css}${this.stay ? `@keyframes p{0%{opacity:0}5%,to{opacity:1}}@keyframes u{0%{opacity:0;transform:translateY(14px)}5%,to{opacity:1;transform:none}}@keyframes f{0%{opacity:0;transform:scaleX(0)}5%,to{opacity:1;transform:none}}.p,.u,.f{animation-iteration-count:1}` : ''}@media(prefers-reduced-motion:reduce){*{animation:none!important}.m{display:none}}</style><rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="22" fill="url(#bg)" stroke="${t.border}" stroke-width="2"/><rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="22" fill="url(#gl)"/><path d="M24 3.2H${w - 24}" stroke="${t.edge}" stroke-opacity=".28" stroke-width="1.5"/>${this.body}</svg>`;
  }
}

// 5x7 letters
const FONT = { A: '01110 10001 10001 11111 10001 10001 10001', B: '11110 10001 10001 11110 10001 10001 11110', C: '01111 10000 10000 10000 10000 10000 01111', D: '11110 10001 10001 10001 10001 10001 11110', E: '11111 10000 10000 11110 10000 10000 11111', F: '11111 10000 10000 11110 10000 10000 10000', G: '01111 10000 10000 10011 10001 10001 01111', H: '10001 10001 10001 11111 10001 10001 10001', I: '11111 00100 00100 00100 00100 00100 11111', J: '00111 00010 00010 00010 00010 10010 01100', K: '10001 10010 10100 11000 10100 10010 10001', L: '10000 10000 10000 10000 10000 10000 11111', M: '10001 11011 10101 10101 10001 10001 10001', N: '10001 11001 10101 10011 10001 10001 10001', O: '01110 10001 10001 10001 10001 10001 01110', P: '11110 10001 10001 11110 10000 10000 10000', Q: '01110 10001 10001 10001 10101 10010 01101', R: '11110 10001 10001 11110 10100 10010 10001', S: '01111 10000 10000 01110 00001 00001 11110', T: '11111 00100 00100 00100 00100 00100 00100', U: '10001 10001 10001 10001 10001 10001 01110', V: '10001 10001 10001 10001 10001 01010 00100', W: '10001 10001 10001 10101 10101 11011 10001', X: '10001 10001 01010 00100 01010 10001 10001', Y: '10001 10001 01010 00100 00100 00100 00100', Z: '11111 00001 00010 00100 01000 10000 11111' };

// ---------- photo as a 40x40 grid ----------
const GRID = 40, SUB = 4;
const px = await sharp(new URL('avatar.jpg', dir).pathname.replace(/^\/([A-Za-z]:)/, '$1')).resize(GRID * SUB, GRID * SUB, { fit: 'cover' }).greyscale().raw().toBuffer();
const photo = [];
for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) {
  let sum = 0, count = 0;
  for (let j = 0; j < SUB; j++) for (let i = 0; i < SUB; i++) {
    const v = px[(y * SUB + j) * GRID * SUB + x * SUB + i];
    if (v < 226) { sum += v; count++; }
  }
  photo.push(count > (SUB * SUB) / 2 ? sum / count : -1);
}
const tones = photo.filter((v) => v >= 0).sort((a, b) => a - b);
const lo = tones[Math.floor(tones.length * 0.04)], hi = tones[Math.floor(tones.length * 0.94)];
const shade = (v) => (v < 0 ? -1 : Math.max(0, Math.min(6, Math.floor(((v - lo) / (hi - lo)) * 7))));

// ---------- cards ----------
function header(t) {
  const c = new Card(1280, 420, t, `${cfg.name}, ${cfg.role}, ${cfg.location}`);
  const cell = 9.1, x0 = 30, y0 = 28;
  const groups = new Map();
  photo.forEach((v, i) => {
    const x = i % GRID, y = (i / GRID) | 0, wave = Math.floor((x + y) / 3), k = shade(v);
    const key = `${wave}|${k}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push([x0 + x * cell, y0 + y * cell]);
  });
  for (let w = 0; w <= 26; w++) {
    const parts = [...groups].filter(([k]) => +k.split('|')[0] === w).map(([k, l]) => tint(+k.split('|')[1] < 0 ? t.sq[0] : t.face[+k.split('|')[1]], squares(l, 7.4))).join('');
    if (parts) c.add(at(w * 0.05, parts));
  }
  // name
  const r = rng(20), name = cfg.headerName.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 8);
  const cols = 40, rows = 11, s = 19.6, nx = 446, ny = 30, width = name.length * 6 - 1;
  const zoom = width <= cols - 2 ? 1 : 0;
  if (!zoom) throw new Error('headerName is too long. Use up to 6 letters.');
  const left = Math.floor((cols - width) / 2), lit = new Set();
  [...name].forEach((ch, i) => FONT[ch].split(' ').forEach((row, y) => [...row].forEach((b, x) => b === '1' && lit.add(`${left + i * 6 + x},${y + 2}`))));
  const base = [], noise = [[], [], [], []], letters = {};
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const p = [nx + x * s, ny + y * s];
    base.push(p);
    const v = r(); if (v > 0.5) noise[Math.min(3, Math.floor((v - 0.5) * 8))].push(p);
    if (lit.has(`${x},${y}`)) (letters[x] ??= []).push(p);
  }
  c.add(at(0.1, tint(t.sq[0], squares(base, 16))));
  c.css += `@keyframes n{0%,18%,to{opacity:0}3%,9%{opacity:.75}}.n{animation:n ${LOOP}s linear infinite backwards;opacity:0}@keyframes s{0%,24%{transform:translateX(-260px)}40%,to{transform:translateX(900px)}}.s{animation:s ${LOOP}s ease-in-out infinite}`;
  noise.forEach((l, i) => l.length && c.add(`<g class="n m" style="animation-delay:${n(0.1 + i * 0.12)}s">${tint(t.sq[i + 1], squares(l, 16))}</g>`));
  const mix = (f) => along(t.grad, f);
  Object.entries(letters).forEach(([x, l]) => c.add(at(1.2 + (x - left) * 0.05, tint(mix((x - left) / width), squares(l, 16)))));
  c.defs += `<clipPath id="nm"><path d="${Object.values(letters).flat().map(([x, y]) => `M${n(x)} ${n(y)}h16v16h-16z`).join('')}"/></clipPath><linearGradient id="sw"><stop stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".85"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>`;
  c.add(`<g clip-path="url(#nm)" class="m"><rect class="s" x="${nx}" y="${ny}" width="200" height="${rows * s}" fill="url(#sw)"/></g>`);
  c.add(at(1.7, c.text(446, 301, 38, cfg.role, { bold: true }), 'u'));
  c.add(at(1.9, c.text(446, 344, 28, cfg.focus, { fill: t.accent }), 'u'));
  c.add(at(2.1, tint(t.sq[3], squares([[447, 367]], 15)) + c.text(476, 383, 24, cfg.location, { fill: t.soft }), 'u'));
  if (look.festival) {
    // coloured lights twinkle around the name, and a greeting appears
    c.css += `@keyframes k{0%,to{opacity:.12}50%{opacity:.95}}.k{animation:k 3.2s ease-in-out infinite}`;
    const lights = Array.from({ length: 6 }, () => []);
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const near = [-1, 0, 1].some((dx) => [-1, 0, 1].some((dy) => lit.has(`${x + dx},${y + dy}`)));
      if (!near && r() > 0.72) lights[Math.floor(r() * 6)].push([nx + x * s, ny + y * s]);
    }
    lights.forEach((l, i) => l.length && c.add(`<g class="k" style="animation-delay:-${n(i * 0.53)}s">${tint(t.party[i % 3], squares(l, 16))}</g>`));
    const g = look.festival.greeting, w = g.length * 15.6 + 44;
    c.add(`<rect x="${n(1236 - w)}" y="363" width="${n(w)}" height="42" rx="21" fill="${t.sq[0]}" stroke="url(#ac)" stroke-width="2.5"/>${c.text(1236 - w / 2, 393, 26, g, { bold: true, anchor: 'middle', fill: t.accent })}`);
  }
  return c.svg();
}

function about(t) {
  const rowH = 80, c = new Card(1280, 104 + cfg.about.length * rowH, t, `About: ${cfg.about.map((a) => `${a.text} (${a.when})`).join('; ')}`);
  c.add(c.text(40, 56, 26, '$', { fill: t.accent, bold: true }) + c.text(66, 56, 26, 'git log --graph', { fill: t.soft }));
  const top = 100, len = (cfg.about.length - 1) * rowH;
  c.css += `@keyframes l{0%,97%,to{transform:scaleY(0)}14%,93%{transform:none}}.l{animation:l ${LOOP}s ease-out infinite backwards;transform-origin:0 ${top}px}`;
  c.add(`<rect class="l" x="51" y="${top}" width="5" height="${len}" rx="2" fill="url(#ac)"/>`);
  cfg.about.forEach((a, i) => {
    const y = top + i * rowH, hash = createHash('sha1').update(a.text).digest('hex').slice(0, 7);
    let sub = c.text(94, y + 39, 21, hash, { fill: t.sq[3] }) + c.text(200, y + 39, 21, a.when, { fill: t.soft });
    if (!i) sub += c.text(200 + a.when.length * 12.6 + 22, y + 39, 21, '(HEAD -> main)', { fill: t.accent, bold: true });
    c.add(at(0.25 + i * 0.4, tint(i ? t.sq[3] : t.accent, squares([[42, y - 9]], 23)) + c.text(94, y + 9, 28, a.text, { bold: !i }) + sub, 'u'));
  });
  return c.svg();
}

const GLOBE = 'M12 0a12 12 0 1 0 0 24 12 12 0 0 0 0-24zm8.2 7h-3.5a17 17 0 0 0-1.7-4.2A10 10 0 0 1 20.200 7zM12 2.100c.900 1.100 1.900 2.800 2.500 4.900h-5c.600-2.100 1.600-3.800 2.500-4.900zM2.300 14.400a10 10 0 0 1 0-4.800h4a22 22 0 0 0 0 4.800zM3.800 17h3.500c.400 1.600 1 3 1.700 4.200A10 10 0 0 1 3.800 17zm3.500-10H3.800A10 10 0 0 1 9 2.800 17 17 0 0 0 7.300 7zM12 21.900c-.900-1.100-1.900-2.800-2.500-4.900h5c-.600 2.100-1.600 3.800-2.500 4.900zm2.900-7.500H9.100a19 19 0 0 1 0-4.800h5.800a19 19 0 0 1 0 4.800zm.1 6.800c.700-1.200 1.300-2.600 1.700-4.200h3.500a10 10 0 0 1-5.200 4.200zm2.700-6.800a22 22 0 0 0 0-4.800h4a10 10 0 0 1 0 4.800z';
const LINKEDIN = 'M3 1h18a2 2 0 0 1 2 2v18a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V3a2 2 0 0 1 2-2zm1.500 8.300v10.200h3.200V9.300zM6.100 4.400a1.850 1.850 0 1 0 0 3.700 1.850 1.850 0 0 0 0-3.700zM9.700 9.300v10.200h3.200v-5.400c0-1.500.700-2.200 1.800-2.200s1.600.800 1.600 2.200v5.400h3.200v-6c0-3-1.500-4.400-3.600-4.400-1.500 0-2.500.700-3 1.600V9.300z';
function icon(slug, x, y, size, fill) {
  const path = slug === 'globe' ? GLOBE : slug === 'linkedin' ? LINKEDIN : icons[`si${slug[0].toUpperCase()}${slug.slice(1)}`]?.path ?? 'M8 5 1 12l7 7 2-2-5-5 5-5zm8 0-2 2 5 5-5 5 2 2 7-7z';
  return `<path fill="${fill}" fill-rule="evenodd" transform="translate(${n(x)} ${n(y)}) scale(${n(size / 24)})" d="${path}"/>`;
}

function stack(t) {
  const rows = Math.ceil(cfg.stack.length / 8), c = new Card(1280, 86 + rows * 152, t, `Tech stack: ${cfg.stack.map((s) => s[0]).join(', ')}`);
  c.add(c.text(40, 54, 26, 'Tech stack', { bold: true }));
  cfg.stack.forEach(([label, slug], i) => {
    const x = 36 + (i % 8) * 152.4, y = 80 + ((i / 8) | 0) * 152;
    c.add(at(0.15 + i * 0.1, `<rect x="${n(x)}" y="${y}" width="140" height="138" rx="18" fill="${t.sq[0]}" stroke="${t.border}" stroke-width="1.5"/>${icon(slug, x + 44, y + 24, 52, t.accent)}${c.text(x + 70, y + 113, 20, label, { anchor: 'middle' })}`, 'f'));
  });
  return c.svg();
}

const fmt = (v) => (v >= 10000 ? `${(v / 1000).toFixed(1)}k` : String(v));
function stats(t) {
  const items = [['Commits', data.commits], ['PRs', data.prs], ['Issues', data.issues], ['Stars', data.stars], ['Repos', data.repos]];
  const c = new Card(630, 420, t, `GitHub stats: ${items.map(([a, b]) => `${b} ${a.toLowerCase()}`).join(', ')}`);
  c.add(c.text(32, 52, 26, 'GitHub stats', { bold: true }));
  const max = Math.log10(Math.max(...items.map((i) => i[1]), 10) + 1);
  items.forEach(([label, value], i) => {
    const x = 34 + i * 115, count = value ? Math.max(1, Math.round((Math.log10(value + 1) / max) * 9)) : 0;
    for (let b = 0; b < count; b++) {
      const y = 342 - b * 25;
      c.add(at(0.2 + i * 0.12 + b * 0.11, `<rect x="${x}" y="${y}" width="94" height="20" rx="5" fill="${t.sq[Math.min(4, 1 + Math.floor((b / 9) * 4))]}"/>`, 'd'));
    }
    c.add(at(0.5 + i * 0.12 + count * 0.11, c.text(x + 47, 330 - (count - 1) * 25, 28, fmt(value), { bold: true, anchor: 'middle' })));
    c.add(at(0.2 + i * 0.12, c.text(x + 47, 392, 20, label, { fill: t.soft, anchor: 'middle' })));
  });
  return c.svg(true);
}

function percents(list) {
  const total = list.reduce((a, l) => a + l.size, 0) || 1;
  const top = list.slice(0, 5).map((l) => ({ ...l }));
  const rest = list.slice(5).reduce((a, l) => a + l.size, 0);
  if (rest) top.push({ name: 'Other', color: '#8b949e', size: rest });
  top.forEach((l) => { l.exact = (l.size / total) * 100; l.pct = Math.floor(l.exact); });
  let left = 100 - top.reduce((a, l) => a + l.pct, 0);
  for (const l of [...top].sort((a, b) => b.exact - b.pct - (a.exact - a.pct))) if (left-- > 0) l.pct++;
  return top.filter((l) => l.pct > 0);
}
function languages(t) {
  const list = percents(data.languages), c = new Card(630, 420, t, `Languages: ${list.map((l) => `${l.name} ${l.pct}%`).join(', ')}`);
  c.add(c.text(32, 52, 26, 'Languages', { bold: true }));
  const owner = list.flatMap((l) => Array(l.pct).fill(l));
  const byRow = (i) => [34 + (i % 10) * 31, 84 + ((i / 10) | 0) * 31];
  for (let i = 0; i < owner.length; i += 2) {
    const [a, b] = [owner[i], owner[i + 1]];
    c.add(at(0.2 + i * 0.022, tint(a.color, squares([byRow(i)], 26)) + tint(b.color, squares([byRow(i + 1)], 26))));
  }
  list.forEach((l, i) => c.add(at(0.4 + i * 0.25, tint(l.color, squares([[368, 90 + i * 51]], 20)) + c.text(400, 107 + i * 51, 20, l.name.slice(0, 12)) + c.text(598, 107 + i * 51, 20, `${l.pct}%`, { fill: t.soft, anchor: 'end' }), 'u')));
  return c.svg(true);
}

const pretty = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
function streaks(days) {
  let best = { len: 0 }, run = null;
  for (const d of days) {
    if (d.count) { run = run ? { ...run, len: run.len + 1, to: d.date } : { len: 1, from: d.date, to: d.date }; if (run.len > best.len) best = run; }
    else run = null;
  }
  // today may still be empty, so a streak that ended yesterday still counts
  let i = days.length - 1, len = 0, to = null;
  if (i >= 0 && !days[i].count) i--;
  for (; i >= 0 && days[i].count; i--) { len++; to ??= days[i].date; }
  return { best, current: { len, from: len ? days[i + 1].date : null, to } };
}
function streak(t) {
  const days = data.weeks.flat(), { best, current } = streaks(days);
  const c = new Card(1280, 400, t, `${data.total} contributions in the last year. Current streak ${current.len} days, longest streak ${best.len} days`);
  c.add(c.text(40, 54, 26, 'My year on GitHub', { bold: true }));
  const max = Math.max(...days.map((d) => d.count), 1), step = Math.min(22.6, 1200 / data.weeks.length), size = step - 4;
  const level = (v) => (v ? Math.min(4, Math.ceil((v / max) * 4)) : 0), streakSquares = [];
  data.weeks.forEach((week, w) => {
    const g = [[], [], [], [], []];
    week.forEach((d) => {
      const p = [40 + w * step, 82 + new Date(`${d.date}T00:00:00Z`).getUTCDay() * step];
      g[level(d.count)].push(p);
      if (best.len && d.date >= best.from && d.date <= best.to) streakSquares.push(p);
    });
    c.add(at(0.1 + w * 0.028, g.map((l, i) => (l.length ? tint(t.sq[i], squares(l, size)) : '')).join('')));
  });
  const gap = Math.min(0.12, 1.1 / Math.max(1, streakSquares.length));
  streakSquares.forEach(([x, y], i) => c.add(at(1.7 + i * gap, `<rect x="${n(x - 1)}" y="${n(y - 1)}" width="${n(size + 2)}" height="${n(size + 2)}" rx="4" fill="${t.accent}" stroke="${t.text}" stroke-width="2"/>`)));
  const range = (s) => (s.len ? (s.from === s.to ? pretty(s.from) : `${pretty(s.from)} - ${pretty(s.to)}`) : 'Next commit starts one');
  [['Contributions', data.total, 'in the last year'], ['Current streak', current.len, range(current)], ['Longest streak', best.len, range(best)]].forEach(([label, value, sub], i) => {
    const x = 40 + i * 410, num = String(value);
    c.add(at(0.6 + i * 0.3, c.text(x, 338, 58, num, { bold: true, fill: t.accent }) + c.text(x + num.length * 34.8 + 18, 312, 22, label, { bold: true }) + c.text(x + num.length * 34.8 + 18, 340, 19, sub, { fill: t.soft }), 'u'));
  });
  return c.svg(true);
}

function heading(t) {
  const c = new Card(1280, 96, t, 'Featured projects');
  c.add(c.text(40, 59, 28, 'Featured projects', { bold: true }));
  for (let i = 0; i < 24; i++) c.add(at(0.1 + i * 0.05, tint(t.sq[1 + (i % 4)], squares([[1242 - (24 - i) * 26, 38]], 19))));
  return c.svg();
}
const clip = (str, max) => (str.length > max ? `${str.slice(0, max - 3).trim()}...` : str);
function wrap(str, max) {
  const lines = [''];
  for (const w of str.split(' ')) (lines.at(-1) + w).length > max ? lines.push(`${w} `) : (lines[lines.length - 1] += `${w} `);
  return lines.map((l) => l.trim());
}
function project(p, t) {
  const c = new Card(630, 250, t, `${p.name}: ${p.text}. ${[p.lang, ...p.tags].filter(Boolean).join(', ')}`);
  c.stay = true; // links: build once, then stay readable
  c.add(at(0.1, tint(t.sq[1], squares([[32, 34]], 9)) + tint(t.sq[3], squares([[44, 34], [32, 46]], 9)) + tint(t.accent, squares([[44, 46]], 9)) + c.text(70, 55, 28, clip(p.name, 30), { bold: true }), 'u'));
  const lines = wrap(p.text, 38);
  if (lines.length > 3) lines[2] = `${clip(lines[2], 35).replace(/\W+$/, '')}...`;
  lines.slice(0, 3).forEach((l, i) => c.add(at(0.35 + i * 0.15, c.text(32, 103 + i * 32, 23, l, { fill: t.soft }), 'u')));
  let x = 32;
  if (p.lang) {
    c.add(at(0.8, tint(p.color, squares([[x, 201]], 17)) + c.text(x + 27, 217, 20, p.lang), 'u'));
    x += 27 + p.lang.length * 12 + 22;
  }
  p.tags.forEach((tag, i) => {
    const w = tag.length * 11.4 + 26;
    if (x + w > 604) return;
    c.add(at(1 + i * 0.15, `<rect x="${n(x)}" y="193" width="${n(w)}" height="34" rx="17" fill="${t.sq[0]}" stroke="${t.border}" stroke-width="1.5"/>${c.text(x + w / 2, 217, 19, tag, { fill: t.accent, anchor: 'middle' })}`, 'f'));
    x += w + 10;
  });
  return c.svg();
}
function link(l, t) {
  const c = new Card(300, 92, t, l.label), w = 40 + 14 + l.label.length * 16.2, x = (300 - w) / 2;
  c.stay = true;
  c.add(at(0.2, icon(l.icon, x, 26, 40, t.accent) + c.text(x + 54, 56, 27, l.label, { bold: true }), 'u'));
  return c.svg();
}
function footer(t) {
  const c = new Card(1280, 190, t, 'git push origin main. Everything up-to-date');
  c.add(c.text(40, 56, 26, '$', { fill: t.accent, bold: true }) + c.text(66, 56, 26, 'git push origin main'));
  const all = Array.from({ length: 50 }, (_, i) => [40 + i * 24.1, 82]);
  c.add(tint(t.sq[0], squares(all, 19)));
  all.forEach((p, i) => c.add(at(0.2 + i * 0.045, `<rect x="${n(p[0])}" y="82" width="19" height="19" rx="4" fill="${along(t.grad, i / 49)}"/>`)));
  c.add(at(2.55, c.text(40, 152, 24, 'Everything up-to-date', { fill: t.accent, bold: true }), 'u'));
  return c.svg();
}

// ---------- write ----------
const out = new URL('cards/', dir);
await mkdir(out, { recursive: true });
for (const file of await readdir(out)) if (file.startsWith('project-')) await rm(new URL(file, out));
const cards = { header, about, stack, stats, languages, streak, heading, footer };
cfg.projects.forEach((p, i) => (cards[`project-${i + 1}`] = (t) => project(p, t)));
cfg.links.forEach((l, i) => (cards[`link-${i + 1}`] = (t) => link(l, t)));
const alts = {};
for (const [name, draw] of Object.entries(cards)) for (const [mode, t] of Object.entries(THEMES)) {
  const svg = await draw(t);
  alts[name] = svg.match(/<title>(.*?)<\/title>/)[1];
  await writeFile(new URL(`${name}-${mode}.svg`, out), svg);
}
const pic = (name, width) => `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${name}-dark.svg"><img src="profile/cards/${name}-light.svg" width="${width}" alt="${alts[name]}"></picture>`;
const a = (url, inner) => `<a href="${url}">${inner}</a>`;
const pairs = [];
for (let i = 0; i < cfg.projects.length; i += 2) pairs.push(cfg.projects.slice(i, i + 2).map((p, j) => a(p.url, pic(`project-${i + j + 1}`, '49%'))).join('\n'));
await writeFile(new URL('../README.md', dir), `<!-- Made by profile/render.mjs. Edit profile/config.json, not this file. -->
<div align="center">

${pic('header', '100%')}

${pic('about', '100%')}

${pic('stack', '100%')}

${pic('stats', '49%')}
${pic('languages', '49%')}

${pic('streak', '100%')}

${pic('heading', '100%')}

${pairs.join('\n\n')}

${cfg.links.map((l, i) => a(l.url, pic(`link-${i + 1}`, '23%'))).join('\n')}

${pic('footer', '100%')}

</div>

**${cfg.name}** | ${cfg.role} | ${cfg.focus.replaceAll('|', '·')}

${cfg.projects.map((p) => `- [${esc(p.name)}](${p.url}): ${esc(p.text)}`).join('\n')}

Portfolio: ${cfg.links[0].url} · LinkedIn: ${cfg.links[1].url} · Email: ${cfg.email}
`);
console.log(`Rendered ${Object.keys(cards).length * 2} cards${sample ? ' with sample data' : ''}. Look: ${look.period}${look.festival ? `, ${look.festival.name}` : ''} (${look.date} in India).`);
