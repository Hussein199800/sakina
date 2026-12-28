// العبارات الدورية: بطاقة مربعة صامتة تظهر ٥ ثوانٍ فوق التطبيقات. النصوص المقترحة هي أذكار المكتبة نفسها بمصادرها،
// وما يضيفه المستخدم يُعرض مميّزاً بأنه من كتابته ولا يُنسب إلى مصدر.
import { state } from './store.js';
import { ITEM_BY_ID } from './data/adhkar.js';
import { num, stripTashkeel } from './text.js';

/** معرّفات أذكار قصيرة من المكتبة (النص والمصدر من المكتبة مباشرة) */
export const PHRASE_IDS = [
  'salawat-1', 'tasbihw-0', 'tasbihw-1', 'takbir-2', 'istighfar-0', 'hamd-1', 'tasbihw-4', 'tasbihw-3',
  'quran-0', 'quran-4', 'quran-10', 'quran-11', 'quran-7', 'sunnah-6', 'sunnah-8', 'sunnah-5', 'sunnah-7', 'sunnah-15', 'istighfar-2',
];
/** درجات شريط الوقت بالدقائق. كلها تقسم اليوم بالتساوي، فتبقى المواعيد على رأس الساعة ولا تتقارب عند منتصف الليل */
export const EVERY = [5, 10, 15, 20, 30, 40, 45, 60, 90, 120, 180, 240];
export function everyLabel(m) {
  if (m < 60) return `${num(m)} ${m <= 10 ? 'دقائق' : 'دقيقة'}`;
  return { 60: 'ساعة', 90: 'ساعة ونصف', 120: 'ساعتين' }[m] || `${num(m / 60)} ساعات`;
}
export const PHRASE_COLORS = {
  emerald: { label: 'زمردي', bg: '#1F5E43', ink: '#FFFFFF', accent: '#E3B98A' },
  night: { label: 'ليلي', bg: '#101B2C', ink: '#F3EEDF', accent: '#E6C280' },
  lavender: { label: 'بنفسجي', bg: '#4A4178', ink: '#FFFFFF', accent: '#D9C8F5' },
  sand: { label: 'رملي', bg: '#F0DCC0', ink: '#3A2A1C', accent: '#7A4C2A' },
  paper: { label: 'ورقي', bg: '#FFFDF7', ink: '#1F2A24', accent: '#1F5E43' },
  sky: { label: 'سماوي', bg: '#1E4E66', ink: '#FFFFFF', accent: '#A9DDF0' },
};
/** ضلع البطاقة، ويتبعه حجم الخط. النص الطويل يزيد الارتفاع ولا يُقص */
export const SIDE = { min: 120, max: 240, step: 10 };
export const fontOf = (side) => Math.round(side * 0.075 + 5.5);
export const SHAPES = { square: 'مربعة', wide: 'عريضة', pill: 'كبسولة', circle: 'دائرة' };
const letters = (t) => stripTashkeel(t).length;
/** أطول من هذا لا تتسع له الشاشة بخط مقروء */
export const MAX_LETTERS = 300;
export const fits = (t) => letters(t) <= MAX_LETTERS;
/** مدة البقاء بالثواني: تكفي لقراءة النص بهدوء (نحو ١١ حرفاً في الثانية)، والوتيرة يضبطها المستخدم */
export const secondsOf = (t, pace = 100) => Math.min(60, Math.max(3, Math.round(Math.max(5, 2 + letters(t) / 11) * pace / 100)));
/** عرض البطاقة، ويتسع للنص الطويل. قطر الدائرة يزيد عند العرض حتى يحتوي النص */
export function widthOf(t, p) {
  const long = letters(t) > 90;
  if (p.shape === 'circle') return p.side;
  if (p.shape === 'square') return long ? Math.max(p.side, 210) : p.side;
  return Math.min(320, Math.max(Math.round(p.side * 1.8), long ? 290 : 0));
}
export const OWN_LABEL = 'من كتابتي';

/** العبارات المختارة بالترتيب: {t: النص، s: المصدر أو «من كتابتي»} */
export function phraseList(p = state.settings.phrases) {
  return p.picks.map(phraseItem).filter(Boolean).map((it) => ({ t: it.t, s: it.s || '' }))
    .concat(p.own.map((o) => ({ t: o.t, s: OWN_LABEL })));
}
/** أي ذكر في المكتبة أو في «أذكاري الخاصة». مناسبة الذكر المقيّد بحال تظهر مع مصدره */
export function phraseItem(id) {
  const c = ITEM_BY_ID[id];
  if (c) return fits(c.t) ? { t: c.t, s: [c.h, c.s].filter(Boolean).join(' · '), cat: c.cat } : null;
  const own = state.custom.find((x) => x.id === id);
  return own && fits(own.t) ? { t: own.t, s: 'من أذكاري الخاصة' } : null;
}
export const inPhrases = (id) => state.settings.phrases.picks.indexOf(id) !== -1;
/** يضيف ذكراً إلى العبارات أو يزيله. يعيد 'added' أو 'removed' أو سبب الرفض */
export function togglePhrase(id) {
  const p = state.settings.phrases;
  const i = p.picks.indexOf(id);
  if (i !== -1) {
    if (p.on && phraseList(p).length === 1) return 'last';
    p.picks.splice(i, 1);
    return 'removed';
  }
  if (!phraseItem(id)) return 'long';
  if (p.picks.length >= 100) return 'full';
  p.picks.push(id);
  return 'added';
}

const min = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
/** الإعداد كما يقرؤه أندرويد */
export function phraseConfig(p = state.settings.phrases) {
  const { bg, ink, accent } = PHRASE_COLORS[p.color];
  return { on: p.on, every: p.every, list: phraseList(p).map((it) => ({ ...it, ms: secondsOf(it.t, p.pace) * 1000, w: widthOf(it.t, p) })), quiet: { on: p.quiet.on, from: min(p.quiet.from), to: min(p.quiet.to) }, bg, ink, accent, sp: fontOf(p.side), side: p.side, shape: p.shape, alpha: p.alpha, x: p.x, y: p.y };
}
