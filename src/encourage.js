// عبارات لطيفة بعد إتمام الورد وعند العودة بعد انقطاع. كلها من كتابة التطبيق: لا تُنسب إلى حديث، ولا تعد بأجر، ولا لوم فيها ولا عدّ لما فات.
import { state, save, today, dayKey } from './store.js';
import { plural } from './text.js';

export const DONE_LINES = [
  'جعلها الله نوراً في قلبك وطمأنينة في يومك.',
  'وقت هادئ منحته لنفسك، فاحمل سكينته معك.',
  'أعانك الله على ذكره وشكره وحسن عبادته.',
  'خطوة صغيرة كل يوم تصنع عادة جميلة.',
  'اللهم اجعل ألسنتنا رطبة بذكرك.',
  'أراح الله قلبك كما أرحته بذكره.',
];
export const BACK_LINES = [
  ['أهلاً بعودتك', 'ذكر واحد بداية جميلة، والباقي على مهلك.'],
  ['سعدنا برؤيتك', 'وردك في مكانه، ابدأ بما تيسّر.'],
  ['يوم جديد، وبداية هادئة', 'دقيقة مع ذكر الله تكفي للبدء.'],
];
/** إشعاران فقط بعد آخر يوم ذكر: بعد ٣ أيام، ثم بعدها بأسبوع، ثم سكوت */
export const COMEBACK = [
  { after: 3, title: 'ذكر واحد يكفي للبداية', body: 'دقيقة هادئة مع ذكر الله، متى تيسّر لك.' },
  { after: 10, title: 'وردك في مكانه', body: 'مختارات قصيرة تنتظرك متى أحببت أن تعود.' },
];
export const AWAY_DAYS = 3;

const utc = (k) => { const [y, m, d] = k.split('-').map(Number); return Date.UTC(y, m - 1, d); };
/** هل في هذا اليوم ذكر؟ من الأوراد أو المسبحة */
export const hasDhikr = (r) => !!r && (r.r > 0 || r.t > 0);
/** آخر يوم ذكر، أو '' */
export function lastDhikrDay() {
  return Object.keys(state.history).filter((k) => hasDhikr(state.history[k])).sort().pop() || '';
}
/** هل نعرض بطاقة العودة؟ تختفي مع أول ذكر أو عند إغلاقها */
export function welcomeBack() {
  today();
  const last = lastDhikrDay();
  const now = dayKey();
  if (!last || state.app.backSeen === now || (utc(now) - utc(last)) / 86400000 < AWAY_DAYS) return null;
  return BACK_LINES[Math.floor(utc(now) / 86400000) % BACK_LINES.length];
}

// ---------- وقت القراءة ----------
// يُحسب ما بين اللمسات والشاشة مفتوحة على الورد. وقفة أطول من دقيقتين تُحسب دقيقتين، فلا يُعدّ هاتف متروك
const MAX_GAP = 120000;
let beatAt = 0;
export function startReading(now = Date.now()) { beatAt = now; }
export function beat(catId, now = Date.now()) {
  if (beatAt && now > beatAt) {
    const pg = state.progress;
    if (!pg.time) pg.time = {};
    pg.time[catId] = (pg.time[catId] || 0) + Math.min(MAX_GAP, now - beatAt);
    save();
  }
  beatAt = now;
}
export function stopReading(catId, now = Date.now()) { if (beatAt) beat(catId, now); beatAt = 0; }
/** اكتمل الورد: ما بعده تصفّح لا قراءة */
export function endReading() { beatAt = 0; }
export const minutesOf = (catId) => Math.round(((state.progress.time || {})[catId] || 0) / 60000);

/** «قضيت ١٠ دقائق مع أذكار الصباح»، أو '' إن كان أقل من دقيقة */
export function timeLine(catId, title) {
  const m = minutesOf(catId);
  return m ? `قضيت ${plural(m, ['دقيقة', 'دقيقتين', 'دقائق', 'دقيقة'])} مع ${title}` : '';
}
let turn = Math.floor(Math.random() * DONE_LINES.length);
export const nextLine = () => { turn = (turn + 1) % DONE_LINES.length; return DONE_LINES[turn]; };
