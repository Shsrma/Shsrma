// Picks the colours: day / twilight / night by India time, and festival colours by date.
import { readFile } from 'node:fs/promises';
const cfg = JSON.parse(await readFile(new URL('festivals.json', import.meta.url), 'utf8'));

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const mix = (a, b, f) => `#${rgb(a).map((v, i) => Math.round(v + (rgb(b)[i] - v) * f).toString(16).padStart(2, '0')).join('')}`;
export const along = (list, f) => { const k = Math.max(0, Math.min(1, f)) * (list.length - 1), i = Math.min(list.length - 2, Math.floor(k)); return mix(list[i], list[i + 1], k - i); };
const lum = (h) => { const [r, g, b] = rgb(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
/** Moves a colour towards black or white until it is readable on the card. */
const readable = (c, bg, target = 4.5) => { let out = c; const to = lum(bg) > 0.3 ? '#000000' : '#ffffff'; for (let i = 0; i < 20 && contrast(out, bg) < target; i++) out = mix(out, to, 0.08); return out; };

// "dark" is for visitors using GitHub in dark mode, "light" for light mode
const PERIODS = {
  day: {
    dark: { card: '#0A2450', card2: '#0F3670', border: '#2A559A', text: '#FFFFFF', soft: '#BCD3F2', accent: '#5CEBFF', sq: ['#14397A', '#1A5CB5', '#1E90FF', '#45C4FF', '#7DF3FF'], face: ['#1B4C9C', '#1566CC', '#1E86F0', '#35A6FF', '#5CC8FF', '#94E6FF', '#E0FBFF'], grad: ['#7DF3FF', '#2E9BFF', '#8093FF'] },
    light: { card: '#F3F9FD', card2: '#E4F1FA', border: '#CFE0EC', text: '#0F1B2E', soft: '#51647E', accent: '#0F52BA', sq: ['#DDE9F3', '#A9D8F5', '#4FB3F0', '#007FFF', '#0F52BA'], face: ['#0B2A66', '#0F52BA', '#0069D9', '#1E90FF', '#4FB3F0', '#86CCF5', '#B5DFF8'], grad: ['#0096FF', '#0F52BA', '#5268FF'] },
  },
  twilight: {
    dark: { card: '#170D30', card2: '#33164F', border: '#51306F', text: '#FFF7FB', soft: '#CDB3DB', accent: '#FFB36B', sq: ['#2A1A4A', '#5B2A86', '#A33FB0', '#F0608C', '#FFB36B'], face: ['#3E2068', '#6A2C91', '#9A3BA6', '#CF4C98', '#F26F86', '#FF9F78', '#FFE0B0'], grad: ['#FFB36B', '#F0608C', '#8B6BFF'] },
    light: { card: '#FFF7F2', card2: '#FBE6EE', border: '#EBCFDB', text: '#2B1238', soft: '#765572', accent: '#A62D6B', sq: ['#F4E1E8', '#F7C2B4', '#F08A7E', '#C94C8A', '#6E35A8'], face: ['#43206E', '#6E35A8', '#A03C9C', '#D05587', '#EE8480', '#F6AE98', '#FAD2BF'], grad: ['#E8703A', '#C93C7E', '#6E35A8'] },
  },
  night: {
    dark: { card: '#071022', card2: '#0C1A38', border: '#1C2F4A', text: '#F5F9FF', soft: '#9DB2CE', accent: '#0AFFFF', sq: ['#0E1D3B', '#0F3C78', '#007FFF', '#0AB8FF', '#0AFFFF'], face: ['#15356B', '#0F52BA', '#0069D9', '#0090FF', '#0AB8FF', '#4FE3FF', '#C4FBFF'], grad: ['#0AFFFF', '#0096FF', '#6E82FF'] },
    light: { card: '#EEF1FB', card2: '#DDE3F7', border: '#C5CEEA', text: '#10163A', soft: '#505A86', accent: '#3A3FB8', sq: ['#D8DEF2', '#AEB9EE', '#7C8BE6', '#4F5BD5', '#2B2F96'], face: ['#191C5C', '#2B2F96', '#4149C0', '#5F6CDE', '#8A98EA', '#ABB7F0', '#C7D0F5'], grad: ['#1673D6', '#3A3FB8', '#7A46D6'] },
  },
};

function india(now) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(now).map((x) => [x.type, x.value]));
  return { year: +p.year, date: `${p.year}-${p.month}-${p.day}`, md: `${p.month}-${p.day}`, hour: +p.hour };
}
const iso = (d) => d.toISOString().slice(0, 10);
function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = b >> 2, e = b % 4, g = Math.floor((8 * b + 13) / 25), h = (19 * a + b - d - g + 15) % 30, i = c >> 2, k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
  return iso(new Date(Date.UTC(y, Math.floor(n / 31) - 1, (n % 31) + 1)));
}
function thanksgiving(y) { const first = new Date(Date.UTC(y, 10, 1)).getUTCDay(); return iso(new Date(Date.UTC(y, 10, 1 + ((11 - first) % 7) + 21))); }

export function pick(now = new Date()) {
  const t = india(now);
  const period = 'night'; // fixed look
  const calculated = { easter, thanksgiving };
  // festivals.json is in order of priority: the first match wins
  const festival = cfg.enabled === false ? null : cfg.festivals.find((f) => (f.on ?? []).some((range) => {
    const [from, to = from] = range.split('..');
    const today = from.length === 5 ? t.md : t.date;
    return today >= from && today <= to;
  }) || (f.rule && calculated[f.rule](t.year) === t.date)) ?? null;
  const themes = {};
  for (const mode of ['dark', 'light']) {
    const base = { ...PERIODS[period][mode], dark: mode === 'dark', edge: '#FFFFFF' };
    base.glow = base.dark ? 0.22 : 0.14;
    if (festival) {
      const [a, b, c] = festival.colors.map((x) => readable(x, base.card, 3));
      base.grad = [a, b, c];
      base.accent = readable(festival.colors[0], base.card2);
      base.sq = [base.sq[0], mix(base.card, b, base.dark ? 0.45 : 0.35), b, mix(b, a, 0.5), a];
      base.party = [a, b, c];
    }
    themes[mode] = base;
  }
  return { period, festival, themes, date: t.date };
}
