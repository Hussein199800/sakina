// منطق التطبيق المشترك: الموقع والمواقيت، الفترة الزمنية، التقدّم والعادات، جدولة التنبيهات
import { state, save, today, doneOf, dayKey, dayRecord, setDayProvider } from './store.js';
import { CITIES, DEFAULT_CITY } from './data/cities.js';
import { CATEGORIES, CATEGORY_BY_ID, ITEM_BY_ID } from './data/adhkar.js';
import { QUICK_BY_ID, quickItems } from './data/quick.js';
import { computeTimes, PRAYERS } from './prayer.js';
import { ymdInTz, toHijri, addDays } from './dates.js';
import { scheduleAll, notifyAllowed, notificationsSupported, scheduleOverlays, overlaySupported, schedulePhrases, updateWidget } from './native.js';
import { phraseConfig } from './phrases.js';
import { occurrences, routeOf } from './reminders.js';
import { num, pagesLabel } from './text.js';
import { todayRange } from './khatma.js';
import { COMEBACK, lastDhikrDay } from './encourage.js';

export const deviceTz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch (e) { return 'UTC'; } };

export function location() {
  const l = state.settings.location;
  if (l.type === 'gps' && Number.isFinite(l.lat)) return { name: l.name || 'موقعي الحالي', lat: l.lat, lng: l.lng, tz: l.tz || deviceTz(), method: l.method || 'mwl', gps: true };
  const c = CITIES[l.cityId] || DEFAULT_CITY;
  return { name: c.name, country: c.country, lat: c.lat, lng: c.lng, tz: c.tz, method: c.method };
}

export const methodKey = () => (state.settings.method === 'auto' ? location().method : state.settings.method);

export const localToday = (now = new Date()) => ymdInTz(now, location().tz);
const keyOf = (g) => `${g.y}-${String(g.m).padStart(2, '0')}-${String(g.d).padStart(2, '0')}`;
// اليوم في التطبيق كله هو يوم المدينة المختارة
setDayProvider((now) => keyOf(localToday(now)));
export const hijriOf = (g) => toHijri(g, state.settings.hijriAdjust);

export function timesFor(g) {
  const loc = location();
  return computeTimes(g, loc, { method: methodKey(), asr: state.settings.asr, ramadan: hijriOf(g).m === 9 });
}

const FIVE = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];

/** الصلاة القادمة (من الخمس) مع وقتها، والسابقة */
export function nextPrayer(now = new Date()) {
  const g = localToday(now);
  const t = timesFor(g);
  for (const k of FIVE) if (t[k] && t[k] > now) return { key: k, at: t[k], times: t, tomorrow: false };
  const t2 = timesFor(addDays(g, 1));
  // أول صلاة متاحة غداً؛ وإن لم يتح شيء (خطوط العرض القصوى) فلا صلاة قادمة
  const k2 = FIVE.find((k) => t2[k]);
  return k2 ? { key: k2, at: t2[k2], times: t, tomorrow: true } : { key: null, at: null, times: t, tomorrow: true };
}

/** فترة اليوم لتلوين السماء واقتراح الورد */
export function dayPeriod(now = new Date()) {
  const t = timesFor(localToday(now));
  if (!t.fajr || !t.sunrise || !t.asr || !t.maghrib || !t.isha) return 'day'; // أوقات غير متاحة: لون محايد
  if (now < t.fajr) return 'night';
  if (now < t.sunrise) return 'fajr';
  if (now < t.asr) return 'day';
  if (now < t.maghrib) return 'asr';
  if (now < new Date(t.isha.getTime() + 30 * 60000)) return 'maghrib';
  return 'night';
}

export const GREETINGS = {
  fajr: { title: 'صباح النور والسكينة', sub: 'أشرق يومك بذكر الله' },
  day: { title: 'نهارك مبارك', sub: 'ألا بذكر الله تطمئن القلوب' },
  asr: { title: 'طاب عصرك بذكر الله', sub: 'وقت أذكار المساء قد أقبل' },
  maghrib: { title: 'مساء الخير والسكينة', sub: 'أمسينا وأمسى الملك لله' },
  night: { title: 'ليلة هادئة مطمئنة', sub: 'باسمك ربي وضعت جنبي' },
};

/** الورد المقترح الآن حسب الوقت وما أُنجز */
export function suggestedWird(now = new Date()) {
  const t = timesFor(localToday(now));
  if (!t.fajr || !t.dhuhr || !t.asr || !t.isha) return 'morning';
  const last = ['isha', 'maghrib', 'asr', 'dhuhr', 'fajr'].find((k) => t[k] && now >= t[k]);
  return last ? wirdAfter(last, today())[0] : 'sleep';
}

const RESUME_MS = 2 * 3600000;
const RESUMABLE = CATEGORIES.filter((c) => c.group === 'daily' || c.group === 'wird').map((c) => c.id);
/** بطاقة «الآن» في الرئيسية: وردٌ بدأته قبل قليل ولم تتمّه أولاً، وإلا فالمقترح لهذا الوقت */
export function currentWird(now = new Date()) {
  const wird = suggestedWird(now);
  const open = (id) => { const p = catProgress(id); return p > 0 && p < 1; };
  if (!open(wird) && now - state.progress.at < RESUME_MS) {
    // أذكار مشتركة بين وردين: الأكثر تقدّماً هو الذي بدأه المستخدم
    const started = RESUMABLE.filter(open).sort((a, b) => catProgress(b) - catProgress(a))[0];
    if (started) return { id: started, resumed: true };
  }
  return { id: wird, resumed: open(wird) };
}

// الورد المناسب بعد كل صلاة: الصباح حتى العصر، والمساء حتى العشاء، ثم النوم (القاعدة نفسها في التطبيق والويدجت)
const WIRD_AFTER = { fajr: ['morning', 'أذكار الصباح'], dhuhr: ['morning', 'أذكار الصباح'], asr: ['evening', 'أذكار المساء'], maghrib: ['evening', 'أذكار المساء'], isha: ['sleep', 'أذكار النوم'] };
/** بعد الظهر وقد أُتمّت أذكار الصباح: أذكار بعد السلام */
const wirdAfter = (k, rec) => (k === 'dhuhr' && rec && rec.m ? ['prayer', 'أذكار بعد السلام'] : WIRD_AFTER[k]);

// ---------- التقدّم ----------
export function itemsOf(catId) {
  if (catId === 'custom') return state.custom.map((c) => ({ ...c, cat: 'custom' }));
  // «وردي الخاص»: أذكار من المكتبة بعدد يحدده المستخدم (التقدّم مشترك مع الذكر الأصلي)
  if (catId === 'mywird') {
    return (state.mywird || []).map((w) => {
      const base = w.id.startsWith('custom-') ? state.custom.find((x) => x.id === w.id) : ITEM_BY_ID[w.id];
      return base && { ...base, cat: base.cat || 'custom', n: w.n };
    }).filter(Boolean);
  }
  if (catId === 'favorites') {
    return state.favorites.map((id) => {
      if (id.startsWith('custom-')) { const c = state.custom.find((x) => x.id === id); return c && { ...c, cat: 'custom' }; }
      return ITEM_BY_ID[id];
    }).filter(Boolean);
  }
  if (QUICK_BY_ID[catId]) return quickItems(catId);
  return CATEGORY_BY_ID[catId] ? CATEGORY_BY_ID[catId].items : [];
}

export function catProgress(catId) {
  const items = itemsOf(catId);
  if (!items.length) return 0;
  return items.reduce((s, it) => s + Math.min(doneOf(it.id), it.n) / it.n, 0) / items.length;
}

const HABIT_FLAG = { morning: 'm', evening: 'e', prayer: 'p' };

/** تسجيل تكرار واحد لذكر. يعيد {itemDone, catDone} */
export function countOnce(item, catId) {
  const h = today();
  const done = doneOf(item.id);
  if (done >= item.n) return { itemDone: true, catDone: false, already: true };
  const pg = state.progress;
  pg.counts[item.id] = done + 1;
  pg.at = Date.now();
  // إعادة القراءة بعد التصفير تُعدّ على الشاشة ولا تزيد إحصاء اليوم
  if (done + 1 > (pg.max[item.id] || 0)) { pg.max[item.id] = done + 1; h.r += 1; }
  const itemDone = done + 1 >= item.n;
  let catDone = false;
  if (itemDone) {
    catDone = itemsOf(catId).every((it) => doneOf(it.id) >= it.n);
    // يُحتسب إتمام التصنيف الأصلي للذكر أيضاً (مثلاً عند قراءة أذكار الصباح من المفضلة)
    for (const c of new Set([catId, item.cat])) {
      if (!(c === catId ? catDone : c && itemsOf(c).length && itemsOf(c).every((it) => doneOf(it.id) >= it.n))) continue;
      h.w[c] = 1;
      if (HABIT_FLAG[c]) h[HABIT_FLAG[c]] = 1;
    }
  }
  save();
  return { itemDone, catDone };
}

export function resetCat(catId) {
  for (const it of itemsOf(catId)) delete state.progress.counts[it.id];
  if (state.progress.time) delete state.progress.time[catId];
  save();
}

// ---------- العادات ----------
export const dayRec = (k) => state.history[k] || dayRecord({});
export const lit = (k) => { const r = dayRec(k); return r.m || r.e ? (r.m && r.e ? 2 : 1) : 0; };

export function streak(now = new Date()) {
  today();
  // أيام تقويمية (لا ٢٤ ساعة) حتى لا يُقفز يوم عند تغيّر التوقيت الصيفي
  let g = localToday(now);
  if (!lit(keyOf(g))) g = addDays(g, -1);
  let n = 0;
  while (lit(keyOf(g)) && n < 3650) { n += 1; g = addDays(g, -1); }
  return n;
}

/** آخر n يوماً (الأقدم أولاً) بتقويم المدينة المختارة؛ g.wd يوم الأسبوع */
export function lastDays(n, now = new Date()) {
  today();
  const t = localToday(now);
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const g = addDays(t, -i);
    const k = keyOf(g);
    out.push({ key: k, g, rec: dayRec(k), isToday: i === 0 });
  }
  return out;
}
export const lastWeek = () => lastDays(7);

/** أُتمّ الورد اليوم فعلاً (لا وردٌ من أمس لا يزال مفتوحاً) */
export const doneToday = (cat) => catProgress(cat) >= 1 && state.progress.date === dayKey();

export const palms = () => Object.keys(state.history).filter((k) => lit(k) === 2).length;

// ---------- التنبيهات ----------
const parseTime = (s) => { const [h, m] = s.split(':').map(Number); return { hour: h || 0, minute: m || 0 }; };

// الجدولة متسلسلة: نداءان متزامنان (مثلاً عند العودة للتطبيق مع تغيير إعداد) لا يتداخلان
let scheduling = Promise.resolve();
/** آخر حالة جدولة فعلية (لا رغبة المستخدم): { ok, count, error? } */
export let scheduleStatus = null;

export function rescheduleNotifications() {
  scheduling = scheduling.then(doReschedule, doReschedule);
  return scheduling;
}

// حدّ أعلى لعدد الإشعارات المجدولة (أندرويد يرفض أكثر من ٥٠٠ منبّه للتطبيق)
export const MAX_SCHEDULED = 300;
/** نافذة الجدولة بالأيام (بديل المحرك الأصلي المؤجّل): تكفي شهراً دون فتح التطبيق */
export const WINDOW_DAYS = 30;
const daysUntil = (date, now) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date || ''); if (!m) return 0; return Math.ceil((new Date(+m[1], +m[2] - 1, +m[3]) - now) / 86400000); };

const toMin = (t) => { const [h, m] = String(t).split(':').map(Number); return (h || 0) * 60 + (m || 0); };
/** هل الموعد داخل ساعات الهدوء؟ (تمتد عبر منتصف الليل إذا كانت البداية بعد النهاية) */
export function inQuiet(at, q = state.settings.quiet) {
  if (!q || !q.on) return false;
  const m = at.getHours() * 60 + at.getMinutes();
  const from = toMin(q.from);
  const to = toMin(q.to);
  if (from === to) return false;
  return from < to ? m >= from && m < to : m >= from || m < to;
}

export function buildNotifications(now = new Date()) {
  const n = state.settings.notif;
  const list = [];
  if (n.morning.on) list.push({ id: 1, title: 'أذكار الصباح', body: 'أصبحنا وأصبح الملك لله، حان وقت وردك الصباحي', daily: parseTime(n.morning.time), route: '#/read/morning' });
  if (n.evening.on) list.push({ id: 2, title: 'أذكار المساء', body: 'أمسينا وأمسى الملك لله، لا تنسَ أذكار المساء', daily: parseTime(n.evening.time), route: '#/read/evening' });
  if (n.sleep.on) list.push({ id: 3, title: 'أذكار النوم', body: 'باسمك ربي وضعت جنبي، اختم يومك بذكر الله', daily: parseTime(n.sleep.time), route: '#/read/sleep' });
  const k = state.khatma;
  if (k && k.remind) {
    const r = todayRange(k);
    list.push({ id: 5, title: 'وردك من القرآن', body: `${pagesLabel(k.perDay)} اليوم، ابدأ من الصفحة ${num(r.from)}. «اقرؤوا القرآن فإنه يأتي يوم القيامة شفيعاً لأصحابه»`, daily: parseTime(k.time), route: `#/mushaf/${Math.min(604, k.page)}` });
  }
  const timed = [];
  // نافذة الجدولة: شهر تقريباً، وتُجدَّد عند كل فتح للتطبيق
  if (n.prayers) {
    let g = localToday(now);
    for (let day = 0; day < WINDOW_DAYS; day++) {
      const t = timesFor(g);
      FIVE.forEach((key, i) => {
        if (t[key] && t[key] > now) { // لا جدولة لوقت غير متاح
          const name = PRAYERS.find((p) => p.key === key).name;
          timed.push({ id: 100 + day * 10 + i, prayer: true, title: `حان وقت صلاة ${name}`, body: `حيّ على الصلاة، حيّ على الفلاح — ${location().name}`, at: t[key], route: '#/home' });
        }
      });
      g = addDays(g, 1);
    }
  }
  // التذكيرات المخصّصة: الأحادي يُجدول مهما بعُد تاريخه (حتى سنة)، والبقية ضمن النافذة
  for (const r of state.reminders) {
    const days = r.repeat === 'once' ? Math.min(400, Math.max(WINDOW_DAYS, daysUntil(r.date, now) + 1)) : WINDOW_DAYS;
    for (const o of occurrences(r, now, days, state.settings.hijriAdjust).filter((x) => !inQuiet(x.at))) timed.push({ title: o.title, body: o.body, at: o.at, route: routeOf(r) });
  }
  // عودة لطيفة بعد انقطاع: تُحسب من آخر يوم ذكر، فمن يقرأ كل يوم لا تصله أبداً
  const last = n.comeback && lastDhikrDay();
  if (last) {
    const [y, m, d] = last.split('-').map(Number);
    for (const c of COMEBACK) {
      const at = new Date(y, m - 1, d + c.after, 17, 30);
      if (at > now && !inQuiet(at)) timed.push({ title: c.title, body: c.body, at, route: '#/home', optional: true });
    }
  }
  // الأقرب زمناً أولاً، والصلاة تتقدّم عند التساوي؛ وصلوات الأسبوع الأول محجوزة فلا يُسقطها الحدّ
  timed.sort((a, b) => a.at - b.at || (b.prayer ? 1 : 0) - (a.prayer ? 1 : 0));
  const room = MAX_SCHEDULED - list.length;
  const weekEnd = now.getTime() + 7 * 86400000;
  const reserved = timed.filter((x) => x.prayer && x.at.getTime() < weekEnd);
  const picked = new Set(reserved.slice(0, room));
  for (const x of timed) { if (picked.size >= room) break; picked.add(x); }
  let rid = 1000;
  for (const x of timed) {
    if (!picked.has(x)) continue;
    const { prayer, ...item } = x;
    list.push(prayer ? item : { ...item, id: rid++ });
  }
  return list;
}

/**
 * مواعيد الفقاعة العائمة لشهر، كالإشعارات: لأذكار الصباح والمساء والنوم المفعّلة.
 * يُتخطّى موعد اليوم إن كانت الأذكار قد أُتمّت قبله.
 */
const BUBBLES = [
  ['morning', 1, 'أذكار الصباح', 'أصبحنا وأصبح الملك لله'],
  ['evening', 2, 'أذكار المساء', 'أمسينا وأمسى الملك لله'],
  ['sleep', 3, 'أذكار النوم', 'باسمك ربي وضعت جنبي'],
];
export function buildOverlays(now = new Date()) {
  if (!state.settings.overlay) return [];
  const out = [];
  for (const [key, slot, title, body] of BUBBLES) {
    const n = state.settings.notif[key];
    if (!n || !n.on) continue;
    const { hour, minute } = parseTime(n.time);
    for (let d = 0; d < WINDOW_DAYS; d++) {
      const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + d, hour, minute, 0, 0);
      if (at <= now) continue;
      if (d === 0 && doneToday(key)) continue;
      if (inQuiet(at)) continue;
      const p2 = (v) => String(v).padStart(2, '0');
      // local: الساعة المحلية، ليعيد أندرويد حسابها عند تغيّر المنطقة الزمنية
      out.push({ id: 7000 + slot * 100 + d, at, local: `${at.getFullYear()}-${p2(at.getMonth() + 1)}-${p2(at.getDate())}T${p2(hour)}:${p2(minute)}`, title, body, route: `/read/${key}` });
    }
  }
  return out;
}

/** بيانات الويدجت: مواقيت الصلوات الخمس لنحو شهر (من آخر صلاة مضت) بلا أي وقت غير متاح */
export function widgetData(now = new Date(), days = WINDOW_DAYS) {
  const loc = location();
  const items = [];
  let g = addDays(localToday(now), -1);
  for (let d = 0; d <= days; d++) {
    const t = timesFor(g);
    for (const k of FIVE) {
      if (!t[k]) continue;
      const [wird, wirdLabel] = wirdAfter(k, state.history[keyOf(g)]);
      items.push({ k, d: keyOf(g), name: PRAYERS.find((p) => p.key === k).name, at: t[k].getTime(), wird, wirdLabel });
    }
    g = addDays(g, 1);
  }
  items.sort((a, b) => a.at - b.at);
  const firstFuture = items.findIndex((x) => x.at > now.getTime());
  // آخر صلاة مضت، وكل صلوات يوم الصلاة القادمة ليكتمل صف الويدجت العريض
  const dayStart = firstFuture === -1 ? -1 : items.findIndex((x) => x.d === items[firstFuture].d);
  const from = firstFuture > 0 ? Math.min(firstFuture - 1, dayStart) : 0;
  return { city: loc.name || '', tz: loc.tz || '', arab: state.settings.digits !== 'latn', items: items.slice(from) };
}

/** أقرب تنبيه قادم من القائمة: {title, at (ms)} أو null */
export function nextAlert(list, now = new Date()) {
  let best = null;
  for (const n of list) {
    let at = n.at;
    if (!at && n.daily) {
      at = new Date(now.getFullYear(), now.getMonth(), now.getDate(), n.daily.hour, n.daily.minute);
      if (at <= now) at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, n.daily.hour, n.daily.minute);
    }
    if (at && at > now && (!best || at.getTime() < best.at)) best = { title: n.title, at: at.getTime() };
  }
  return best;
}

export const applyPhrases = () => schedulePhrases(phraseConfig());

async function doReschedule() {
  const r = await scheduleEverything();
  if (notificationsSupported) {
    state.app.lastSchedule = { at: Date.now(), ok: r.ok, count: r.count };
    if (r.ok) state.app.lastScheduleOk = state.app.lastSchedule.at;
    save();
  }
  return r;
}

async function scheduleEverything() {
  updateWidget(widgetData()).catch(() => {});
  let overlayOk = true;
  if (overlaySupported) {
    overlayOk = await applyPhrases();
    const q = state.settings.quiet;
    overlayOk = (await scheduleOverlays(buildOverlays(), { snooze: state.settings.snooze, quiet: { on: q.on, from: toMin(q.from), to: toMin(q.to) }, digits: state.settings.digits, enabled: !!state.settings.overlay })) && overlayOk;
  }
  if (!notificationsSupported) { scheduleStatus = { ok: true, count: 0 }; return scheduleStatus; }
  // إشعار العودة مفعّل من البداية، فلا يُعدّ فشلاً عند من لم يمنح إذن الإشعارات أصلاً
  const allowed = await notifyAllowed();
  try { scheduleStatus = await scheduleAll(buildNotifications().filter((x) => allowed || !x.optional)); } catch (e) { scheduleStatus = { ok: false, count: 0, error: 'schedule-failed' }; }
  if (scheduleStatus.ok && !overlayOk) scheduleStatus = { ...scheduleStatus, ok: false, error: 'overlay-failed' };
  return scheduleStatus;
}
