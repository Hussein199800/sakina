// الحفظ والمراجعة المتباعدة. مستقل عن الختمة: قراءة المصحف لا تُسجّل حفظاً، وفتح المقطع لا يغيّر موعده؛
// لا يتغيّر الموعد إلا بتقييم المستخدم نفسه. ١ ثم ٣ ثم ٧ ثم ١٤ ثم ٣٠ يوماً، و«بحاجة إلى مراجعة» تعيده إلى يوم.
import { state, save, dayKey } from './store.js';
import { SURAS } from './data/quran-meta.js';

export const STEPS = [1, 3, 7, 14, 30];
export const MAX_HIFZ = 300;

const pad = (v) => String(v).padStart(2, '0');
export function plusDays(key, n) {
  const [y, m, d] = key.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}
export const daysBetween = (a, b) => {
  const u = (k) => { const [y, m, d] = k.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  return Math.round((u(b) - u(a)) / 86400000);
};

export const byId = (id) => state.hifz.find((h) => h.id === id);
export const isDue = (h, day = dayKey()) => h.due <= day;
/** المستحق اليوم، الأقدم موعداً أولاً */
export const dueList = (day = dayKey()) => state.hifz.filter((h) => isDue(h, day)).sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : a.s - b.s || a.from - b.from));

/** يضيف مقطعاً ويعيده؛ أو يعيد سبب الرفض نصاً: range | exists | full */
export function addHifz(s, from, to) {
  if (!SURAS[s - 1] || !(from >= 1) || !(to >= from) || to > SURAS[s - 1][1]) return 'range';
  if (state.hifz.some((h) => h.s === s && h.from === from && h.to === to)) return 'exists';
  if (state.hifz.length >= MAX_HIFZ) return 'full';
  const day = dayKey();
  const h = { id: `h${s}_${from}_${to}`, s, from, to, added: day, due: day, step: 0, last: '', ok: 0 };
  state.hifz.push(h);
  save();
  return h;
}

/**
 * التقييم: «أتقنت» لا تُقدّم الموعد إلا عند الاستحقاق (مراجعة زائدة لا تقفز بالمواعيد)،
 * و«بحاجة إلى مراجعة» تعيد المقطع إلى الغد في أي وقت.
 */
export function grade(h, good, day = dayKey()) {
  if (!good) { h.step = 0; h.due = plusDays(day, STEPS[0]); h.ok = 0; } else if (isDue(h, day)) {
    h.due = plusDays(day, STEPS[h.step]);
    h.step = Math.min(STEPS.length - 1, h.step + 1);
    h.ok += 1;
  }
  h.last = day;
  save();
  return h;
}

export function removeHifz(id) { state.hifz = state.hifz.filter((h) => h.id !== id); save(); }
