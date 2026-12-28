// ألوان الثيمات والقيم المشتقة منها. درجات النص الثانوي تُحسب لتبقى مقروءة (٤٫٥ على الأقل) على كل سطح في كل ثيم
export const THEMES = {
  oasis: { name: 'الواحة الهادئة', hint: 'أخضر ميرمي هادئ', bg: '#F6F4EF', card: '#FFFFFF', primary: '#1F5E43', secondary: '#D4A373', text: '#18241E', dark: false },
  midnight: { name: 'السكينة الليلية', hint: 'وضع داكن مريح', bg: '#0E161E', card: '#17222D', primary: '#4DB6AC', secondary: '#E6C280', text: '#EDF2F7', dark: true },
  dawn: { name: 'رمال الفجر', hint: 'قراءة دافئة', bg: '#FAF6F0', card: '#FFFFFF', primary: '#8A5A36', secondary: '#C99E7A', text: '#2B2118', dark: false },
  royal: { name: 'الروضة الملكية', hint: 'بنفسجي هادئ', bg: '#F6F5FA', card: '#FFFFFF', primary: '#5E548E', secondary: '#9F86C0', text: '#231942', dark: false },
  beige: { name: 'البيج الدافئ', hint: 'بيج وأخضر داكن', bg: '#F5F2EB', card: '#FFFFFF', primary: '#2B4A3F', secondary: '#C29A5B', text: '#1E2A25', dark: false },
  olive: { name: 'الزيتون', hint: 'أخضر زيتوني دافئ', bg: '#F4F3EA', card: '#FFFFFF', primary: '#56662B', secondary: '#B9893F', text: '#23261A', dark: false },
  ocean: { name: 'البحر الهادئ', hint: 'أزرق بحري', bg: '#F1F5F8', card: '#FFFFFF', primary: '#1D5675', secondary: '#3E9BB3', text: '#12242F', dark: false },
  abyss: { name: 'الليل الحالك', hint: 'أسود يوفّر البطارية', bg: '#000000', card: '#0E1110', primary: '#44B98E', secondary: '#D9B36C', text: '#E8EEEB', dark: true },
};

export const MIN_CONTRAST = 4.5;
const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const hex = (c) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
export const rgba = (h, a) => `rgba(${rgb(h).join(',')},${a})`;
/** لون فوق لون بشفافية a */
export const mix = (top, under, a) => { const t = rgb(top); const u = rgb(under); return hex(t.map((v, i) => v * a + u[i] * (1 - a))); };
const lum = (h) => {
  const [r, g, b] = rgb(h).map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a, b) => { const x = lum(a); const y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

const PILL = { light: 0.13, dark: 0.22 };
/** كل سطح يُكتب عليه نص ثانوي في هذا الثيم */
export const surfaces = (t) => {
  const soft = t.dark ? 0.16 : 0.09;
  return [t.bg, t.card, mix(t.primary, t.bg, soft), mix(t.primary, t.card, soft), mix(t.secondary, t.bg, 0.16), mix(t.secondary, t.card, 0.16)];
};
/** أخفّ شفافية لنص الثيم تبقى مقروءة على كل السطوح */
export function mutedAlpha(t) {
  let a = t.dark ? 0.62 : 0.58;
  while (a < 1 && surfaces(t).some((s) => contrast(mix(t.text, s, a), s) < MIN_CONTRAST + 0.05)) a += 0.01;
  return Math.round(a * 100) / 100;
}
/** لون مقروء من لون الثيم: يُقرَّب من لون النص بالقدر اللازم فقط */
export function inkOf(color, t, on = surfaces(t)) {
  let k = 1;
  while (k > 0 && on.some((s) => contrast(mix(color, t.text, k), s) < MIN_CONTRAST + 0.05)) k -= 0.02;
  return mix(color, t.text, Math.max(0, k));
}
/** سطح الحبّة المختارة: لون الثيم مخففاً فوق البطاقة أو الخلفية */
export const pillSurfaces = (t) => [mix(t.primary, t.card, PILL[t.dark ? 'dark' : 'light']), mix(t.primary, t.bg, PILL[t.dark ? 'dark' : 'light'])];

/** ألوان المعاني: ثابتة في كل الثيمات (الحذف أحمر، والتنبيه برتقالي، والتعديل أزرق، والتحديد والنجاح أخضر) */
export const SIGNAL = {
  light: { danger: '#C0271F', warn: '#A34A00', edit: '#0B5FBF', ok: '#1A7339' },
  dark: { danger: '#FF8F86', warn: '#FFB45C', edit: '#82BBFF', ok: '#5FD68B' },
};
export const SIGNAL_BG = { light: 0.09, dark: 0.16 };

export function themeVars(t) {
  const mode = t.dark ? 'dark' : 'light';
  const sig = {};
  for (const k of Object.keys(SIGNAL[mode])) { sig[`--${k}`] = SIGNAL[mode][k]; sig[`--${k}-bg`] = rgba(SIGNAL[mode][k], SIGNAL_BG[mode]); }
  const pill = PILL[t.dark ? 'dark' : 'light'];
  return {
    ...sig, '--on-signal': t.dark ? '#0B1210' : '#FFFFFF',
    '--bg': t.bg, '--card': t.card, '--primary': t.primary, '--secondary': t.secondary, '--text': t.text,
    '--muted': rgba(t.text, mutedAlpha(t)),
    '--faint': rgba(t.text, t.dark ? 0.42 : 0.4),
    '--line': rgba(t.text, t.dark ? 0.11 : 0.08),
    '--primary-soft': rgba(t.primary, t.dark ? 0.16 : 0.09),
    '--primary-mid': rgba(t.primary, t.dark ? 0.3 : 0.18),
    '--secondary-soft': rgba(t.secondary, 0.16),
    // نص صغير بلون الثيم الثانوي أو داخل الحبّة المختارة
    '--secondary-ink': inkOf(t.secondary, t),
    '--pill-ink': inkOf(t.primary, t, pillSurfaces(t)),
    '--pill-bg': rgba(t.primary, pill),
    '--pill-line': rgba(t.primary, t.dark ? 0.55 : 0.34),
    '--glass': rgba(t.card, t.dark ? 0.82 : 0.86),
    // سطح البطاقة: ضوء خفيف من الأعلى في الداكن، وحافة مضيئة رفيعة
    '--surface': t.dark ? `linear-gradient(180deg, ${mix(t.text, t.card, 0.055)}, ${t.card})` : t.card,
    '--edge': t.dark ? `inset 0 1px 0 ${rgba(t.text, 0.08)}` : 'inset 0 1px 0 rgba(255,255,255,.9)',
    '--on-primary': t.dark ? '#0E161E' : '#FFFFFF',
    '--shadow': t.dark ? '0 1px 2px rgba(0,0,0,.3), 0 10px 30px rgba(0,0,0,.25)' : `0 1px 2px ${rgba(t.text, 0.04)}, 0 12px 32px ${rgba(t.text, 0.07)}`,
  };
}
