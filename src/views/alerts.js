// «حالة التنبيهات»: ما فعّله المستخدم، وما يسمح به النظام، وما جُدول فعلاً — ثلاثة أشياء مختلفة تُعرض منفصلة.
// لا نعد بوصول التنبيه: نعرض ما نعرفه فقط، ونذكر الأسباب المحتملة على أنها احتمالات.
import { state } from '../store.js';
import { icon } from '../icons.js';
import { num, plural } from '../text.js';
import { WEEKDAYS } from '../dates.js';
import { buildNotifications, nextAlert, rescheduleNotifications } from '../services.js';
import { phraseList, everyLabel } from '../phrases.js';
import { fullHead, fmtDate } from './common.js';
import { fmtClock } from './pickers.js';
import { toast } from '../ui.js';
import { isAndroid, diagnostics, openSystemScreen, openOverlaySettings, pendingCount, sendTestNotification, ensureNotifyPermission } from '../native.js';

export const full = true;
export const tab = 'more';

const when = (ms) => {
  if (!ms) return '—';
  const d = new Date(ms);
  const today = new Date();
  const days = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(today.getFullYear(), today.getMonth(), today.getDate())) / 86400000);
  const day = days === 0 ? 'اليوم' : days === 1 ? 'غداً' : days === -1 ? 'أمس' : `${WEEKDAYS[d.getDay()]} ${fmtDate(d)}`;
  return `${day} ${fmtClock(`${d.getHours()}:${d.getMinutes()}`)}`;
};
const alarms = (n) => plural(n, ['موعد واحد', 'موعدان', 'مواعيد', 'موعداً']);

const line = (ok, title, sub, btn = '') => `<div class="set-row al-row ${ok === true ? 'ok' : ok === false ? 'bad' : 'neutral'}"><span class="set-ic">${icon(ok === true ? 'check' : ok === false ? 'x' : 'info')}</span><div class="set-txt"><b>${title}</b><small>${sub}</small></div>${btn}</div>`;
const open = (screen, label = 'الإعداد') => `<button class="btn btn-soft sm-btn" data-act="al-open" data-s="${screen}">${label}</button>`;

function enabledList() {
  const n = state.settings.notif;
  const out = [];
  if (n.morning.on) out.push('أذكار الصباح');
  if (n.evening.on) out.push('أذكار المساء');
  if (n.sleep.on) out.push('أذكار النوم');
  if (n.prayers) out.push('أوقات الصلاة');
  if (state.khatma && state.khatma.remind) out.push('ورد القرآن');
  if (n.comeback) out.push('العودة بعد انقطاع');
  const c = state.reminders.filter((r) => r.on).length;
  if (c) out.push(plural(c, ['تذكير خاص', 'تذكيران خاصان', 'تذكيرات خاصة', 'تذكيراً خاصاً']));
  return out;
}

export function render() {
  const on = enabledList();
  const s = state.settings;
  return `${fullHead('حالة التنبيهات', 'ما فعّلته، وما يسمح به هاتفك، وما جُدول')}
    ${isAndroid ? '' : `<p class="note">${icon('info')} التنبيهات تعمل في تطبيق أندرويد. في المتصفح تظهر اختياراتك فقط.</p>`}
    <div data-al-sum></div>
    <section class="card set-card">
      <h2 class="set-title">${icon('bell')} ما فعّلته أنت</h2>
      ${line(on.length ? true : null, 'الإشعارات', on.length ? on.join('، ') : 'لم تفعّل أي تنبيه بعد')}
      ${line(s.overlay ? true : null, 'فقاعة الورد', s.overlay ? 'مفعّلة' : 'متوقفة')}
      ${line(s.phrases.on ? true : null, 'العبارات الدورية', s.phrases.on ? `كل ${everyLabel(s.phrases.every)}، ${plural(phraseList().length, ['عبارة واحدة', 'عبارتان', 'عبارات', 'عبارة'])}` : 'متوقفة')}
      <button class="link-row" data-act="go" data-to="#/reminders">${icon('settings')} تعديل التذكيرات</button>
    </section>
    <div data-al-sys>${isAndroid ? '<div class="mushaf-loading"><span class="spinner"></span></div>' : ''}</div>`;
}

let rootRef = null;
export function mount(root) { rootRef = root; if (isAndroid) draw(root); }
export function unmount() { rootRef = null; }

async function draw(root) {
  const s = state.settings;
  const all = buildNotifications();
  const [d, pending] = await Promise.all([diagnostics(), pendingCount()]);
  if (rootRef !== root) return;
  const box = root.querySelector('[data-al-sys]');
  if (!d) { box.innerHTML = `<p class="note">${icon('info')} تعذّرت قراءة حالة النظام على هذا الجهاز.</p>`; return; }
  const list = all.filter((x) => d.notifications || !x.optional);
  const last = state.app.lastSchedule;
  const wantsOverlay = s.overlay || s.phrases.on;
  const problems = [];
  if (list.length && !d.notifications) problems.push('الإشعارات موقوفة لسكينة في إعدادات الهاتف');
  if (list.length && d.notifications && !d.channel) problems.push('قناة «تذكيرات سكينة» موقوفة في إعدادات الإشعارات');
  if (wantsOverlay && !d.overlay) problems.push('الفقاعة أو العبارات مفعّلة دون إذن «الظهور فوق التطبيقات»');
  if (list.length && !pending) problems.push('لا توجد مواعيد مجدولة على الهاتف رغم أنك فعّلت تنبيهات');
  const n = nextAlert(list);
  root.querySelector('[data-al-sum]').innerHTML = !list.length && !wantsOverlay
    ? `<p class="note">${icon('info')} لا تنبيهات مفعّلة الآن.</p>`
    : problems.length
      ? `<div class="card al-sum bad"><b>${icon('info')} يوجد ما يمنع التنبيهات</b><ul>${problems.map((p) => `<li>${p}</li>`).join('')}</ul></div>`
      : `<div class="card al-sum ok"><b>${icon('check')} لا مانع ظاهراً</b><p>الأذونات ممنوحة والمواعيد مجدولة. يبقى الظهور الفعلي بيد نظام الهاتف، فجرّب التنبيه التجريبي للتأكد.</p></div>`;
  box.innerHTML = `
    <section class="card set-card">
      <h2 class="set-title">${icon('shield')} ما يسمح به هاتفك</h2>
      ${line(d.notifications && d.channel, 'إذن الإشعارات', d.notifications ? (d.channel ? 'ممنوح' : 'ممنوح، لكن قناة «تذكيرات سكينة» موقوفة') : 'غير ممنوح، فلا يظهر أي إشعار', d.notifications && d.channel ? '' : open('notifications', 'السماح'))}
      ${line(d.exact, 'المنبّهات الدقيقة', d.exact ? 'مسموحة' : 'غير مسموحة، فقد يتأخر التنبيه عن وقته', d.exact ? '' : open('exact', 'السماح'))}
      ${line(d.overlay ? true : wantsOverlay ? false : null, 'الظهور فوق التطبيقات', d.overlay ? 'ممنوح' : 'غير ممنوح، وتحتاجه الفقاعة والعبارات فقط', d.overlay ? '' : open('overlay', 'السماح'))}
      ${line(null, 'توفير البطارية', d.batteryFree ? 'سكينة مستثناة من قيود البطارية' : `سكينة غير مستثناة. هذا سبب محتمل للتأخر على بعض الهواتف، وليس مؤكداً${d.powerSave ? '. ووضع توفير الطاقة مفعّل الآن' : ''}`, d.batteryFree ? '' : open('battery'))}
    </section>
    <section class="card set-card">
      <h2 class="set-title">${icon('calendar')} ما جُدول فعلاً</h2>
      ${line(list.length ? pending > 0 : null, 'المواعيد على الهاتف', pending ? alarms(pending) : 'لا مواعيد')}
      ${line(null, 'التنبيه التالي', n && pending ? `${n.title} · ${when(n.at)}` : '—')}
      ${s.overlay ? line(null, 'الفقاعة التالية', d.overlay ? when(d.nextOverlay) : '—') : ''}
      ${s.phrases.on ? line(null, 'العبارة التالية', d.overlay ? `${when(d.nextPhrase)} أو عند فتح القفل بعدها` : '—') : ''}
      ${line(last && last.ok ? true : last ? false : null, 'آخر جدولة', last ? (last.ok ? `نجحت ${when(last.at)}` : `تعذّرت ${when(last.at)}${state.app.lastScheduleOk ? `، وآخر جدولة ناجحة ${when(state.app.lastScheduleOk)}` : ''}`) : 'لم تُسجَّل بعد')}
      <p class="muted small">تُجدول المواعيد لنحو ${num(30)} يوماً وتتجدد كلما فتحت سكينة، فافتحها مرة في الشهر على الأقل.</p>
      <div class="row-btns"><button class="btn btn-primary" data-act="al-test">${icon('bell')} تنبيه تجريبي</button><button class="btn btn-soft" data-act="al-again">${icon('refresh')} إعادة الجدولة</button></div>
    </section>`;
}

export const actions = {
  'al-open': (el) => (el.dataset.s === 'overlay' ? openOverlaySettings() : openSystemScreen(el.dataset.s)),
  'al-again': async () => {
    const r = await rescheduleNotifications();
    toast(r && r.ok ? 'أُعيدت جدولة المواعيد' : 'تعذّرت الجدولة على هذا الهاتف', r && r.ok ? 'refresh' : 'info');
    if (rootRef) draw(rootRef);
  },
  'al-test': async () => {
    if (!(await ensureNotifyPermission())) { toast('إذن الإشعارات غير ممنوح', 'info'); if (rootRef) draw(rootRef); return; }
    toast('طُلب من الهاتف إظهار تنبيه بعد ٥ ثوانٍ', 'bell');
    const seen = await sendTestNotification();
    toast(seen ? 'ظهر التنبيه التجريبي في لوحة الإشعارات' : 'لم نرصد التنبيه التجريبي بعد. راجع البنود أعلاه', seen ? 'check' : 'info');
  },
};
