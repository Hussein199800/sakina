import { state, flush, today, dayKey, holdDay } from './store.js';
import { applyTheme, hasSheet, closeSheet, closeAllSheets, toast, labelSwitches } from './ui.js';
import { setDigits } from './text.js';
import { icon } from './icons.js';
import { App, isNative, onNotificationTap, onDeepLink, overlayGranted, cleanShareCache } from './native.js';
import { rescheduleNotifications } from './services.js';
import { state as appState, hadData, save } from './store.js';
import { checkForUpdate, updateAvailable } from './updates.js';
import { VERSION } from './version.js';
import * as home from './views/home.js';
import * as library from './views/library.js';
import * as reader from './views/reader.js';
import * as tasbih from './views/tasbih.js';
import * as journal from './views/journal.js';
import * as settings from './views/settings.js';
import * as qibla from './views/qibla.js';
import * as names from './views/names.js';
import * as quran from './views/quran.js';
import * as mushaf from './views/mushaf.js';
import * as more from './views/more.js';
import * as reminders from './views/reminders.js';
import * as zakat from './views/zakat.js';
import * as group from './views/group.js';
import * as mosques from './views/mosques.js';
import * as suras from './views/suras.js';
import * as qiyam from './views/qiyam.js';
import * as feel from './views/feel.js';
import * as customize from './views/customize.js';
import * as mywird from './views/mywird.js';
import * as loved from './views/loved.js';
import * as card from './views/card.js';
import * as hadith from './views/hadith.js';
import * as prophets from './views/prophets.js';
import * as hajj from './views/hajj.js';
import * as phrases from './views/phrases.js';
import * as hifz from './views/hifz.js';
import * as quick from './views/quick.js';
import * as alerts from './views/alerts.js';
import * as search from './views/search.js';
import * as setup from './views/setup.js';
import { actions as commonActions } from './views/common.js';
import { actions as dhikrActions } from './views/dhikr.js';

const TABS = [
  { id: 'home', label: 'الرئيسية', icon: 'home' },
  { id: 'quran', label: 'القرآن', icon: 'quran' },
  { id: 'library', label: 'الأذكار', icon: 'book' },
  { id: 'tasbih', label: 'المسبحة', icon: 'beads' },
  { id: 'more', label: 'المزيد', icon: 'grid' },
];
const ROUTES = { setup, home, quran, mushaf, suras, group, mosques, library, read: reader, tasbih, more, journal, reminders, settings, qibla, names, zakat, qiyam, feel, customize, mywird, loved, card, hadith, prophets, hajj, phrases, alerts, hifz, search, quick, whatsnew: more.whatsnew, about: more.about };
const ACTIONS = Object.assign({}, commonActions, dhikrActions, ...Object.values(ROUTES).map((v) => v.actions || {}));
const TAB_IDS = TABS.map((t) => t.id);

const root = document.getElementById('app');
root.innerHTML = `<main id="view" class="view"></main>
  <nav class="tabbar" aria-label="التبويبات"><span class="tab-pill"></span>${TABS.map((t) => `
    <a href="#/${t.id}" class="tab" data-tab="${t.id}">
      <span class="tab-ic">${icon(t.icon)}</span><span class="tab-label">${t.label}</span>
    </a>`).join('')}</nav>`;
const viewEl = document.getElementById('view');

let current = null;
let currentKey = '';

function parse() {
  const [name, raw] = location.hash.replace(/^#\/?/, '').split('/');
  let param = '';
  // رابط تالف (مثل % منفردة) لا يعطّل التطبيق: يُعامل كأنه بلا معامل
  try { param = raw ? decodeURIComponent(raw) : ''; } catch (e) { param = ''; }
  if (param.length > 64 || /[<>"'`]/.test(param)) param = '';
  return { name: ROUTES[name] ? name : 'home', param };
}

export function render(keepScroll = false) {
  const { name, param } = parse();
  const view = ROUTES[name];
  const key = `${name}/${param}`;
  const same = key === currentKey;
  if (!same && !keepScroll) closeAllSheets();
  // الرجوع إلى صفحة سابقة يعيد موضعها: الموضع محفوظ في سجل التصفح نفسه
  const saved = history.state && Number.isFinite(history.state.y) ? history.state.y : 0;
  const y = same || keepScroll ? window.scrollY : saved;
  clearTimeout(scrollTimer);
  if (current && current.unmount) current.unmount();
  current = view;
  currentKey = key;
  if (name !== 'read' || !same) holdDay(false);
  today();
  viewEl.innerHTML = view.render(param);
  viewEl.className = `view ${view.full ? 'is-full' : ''} ${same ? '' : 'enter'}`;
  document.body.classList.toggle('no-tabbar', !!view.full);
  const tab = view.tab || name;
  // الحبّة المختارة تنزلق إلى التبويب الحالي (الأول أقصى اليمين)
  const at = TAB_IDS.indexOf(tab);
  const pill = root.querySelector('.tab-pill');
  pill.style.opacity = at === -1 ? '0' : '1';
  if (at !== -1) pill.style.transform = `translateX(${-100 * at}%)`;
  root.querySelectorAll('.tab').forEach((a) => {
    a.classList.toggle('active', a.dataset.tab === tab);
    if (a.dataset.tab === 'more') a.classList.toggle('badge', updateAvailable());
  });
  if (view.mount) view.mount(viewEl, param, { restore: same || keepScroll || y > 0, y });
  labelSwitches(viewEl);
  window.scrollTo(0, y);
}

let scrollTimer;
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
window.addEventListener('scroll', () => {
  clearTimeout(scrollTimer);
  scrollTimer = setTimeout(() => {
    const y = Math.round(window.scrollY);
    if (!history.state || history.state.y !== y) history.replaceState({ ...(history.state || {}), y }, '');
  }, 120);
}, { passive: true });

window.addEventListener('hashchange', () => render());
document.addEventListener('app:refresh', () => render(true));
document.addEventListener('app:save-failed', () => toast('تعذّر حفظ التغييرات: مساحة التخزين ممتلئة. صدّر نسخة احتياطية من الإعدادات.', 'info'));
document.addEventListener('app:theme', () => { applyTheme(); setDigits(state.settings.digits); render(true); });

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const fn = ACTIONS[el.dataset.act];
  if (!fn) return;
  e.preventDefault();
  // لا يبقى خطأ غير ملتقط من إجراء غير متزامن، ويعود الزر من حالة الانشغال
  const fail = (err) => { console.error(err); toast('تعذّر إتمام العملية، حاول مرة أخرى', 'info'); };
  try {
    const r = fn(el, e);
    if (r && typeof r.then === 'function') {
      el.setAttribute('aria-busy', 'true');
      Promise.resolve(r).catch(fail).then(() => el.removeAttribute('aria-busy'));
    }
  } catch (err) { fail(err); }
});

// تغيّر اليوم المحلي أثناء بقاء التطبيق مفتوحاً (منتصف الليل): تجديد العرض والمواعيد
let shownDay = dayKey();
setInterval(() => {
  const k = dayKey();
  if (k === shownDay) return;
  shownDay = k;
  if (!document.hidden) render(true);
  rescheduleNotifications();
}, 60000);

// زر الرجوع في أندرويد: يغلق اللوح المفتوح، ثم يرجع للصفحة السابقة، ثم للرئيسية، ثم يخرج
if (isNative) {
  App.addListener('backButton', () => {
    if (hasSheet()) { closeSheet(); return; }
    const { name } = parse();
    if (current && current.full) { if (history.length > 1) history.back(); else location.hash = '#/home'; return; }
    if (name !== 'home') { location.hash = '#/home'; return; }
    App.exitApp();
  });
  App.addListener('resume', async () => {
    // العودة من صفحة إذن الفقاعة: تُفعَّل تلقائياً إن مُنح الإذن
    if (appState.app.overlayPending) {
      const what = appState.app.overlayPending;
      appState.app.overlayPending = '';
      if (await overlayGranted()) {
        if (what === 'phrases') appState.settings.phrases.on = true; else appState.settings.overlay = true;
        toast(what === 'phrases' ? 'فُعّلت العبارات الدورية' : 'تم تفعيل الفقاعة العائمة', 'bubble');
      }
      save();
    }
    render(true);
    rescheduleNotifications();
  });
  App.addListener('pause', flush);
}
document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); else render(true); });
window.addEventListener('pagehide', flush);

applyTheme();
setDigits(state.settings.digits);
if (!location.hash) history.replaceState(null, '', '#/home');
render();
rescheduleNotifications();
cleanShareCache();
onNotificationTap((route) => { location.hash = route; });
onDeepLink((route) => { location.hash = route; });

// أول تشغيل: شاشة ترحيب لتحديد الموقع؛ وبعد كل تحديث: «ما الجديد» مرة واحدة
if (!hadData && !appState.app.welcomed) {
  // تثبيت جديد: شاشة التخصيص الأولي، ولا تظهر «ما الجديد»
  appState.app.lastSeenVersion = VERSION;
  save();
  location.hash = '#/setup';
} else {
  if (!appState.app.welcomed) { appState.app.welcomed = true; save(); }
  // لا تغطّي «ما الجديد» صفحةً فُتحت من إشعار أو من الفقاعة؛ تظهر على الرئيسية فقط (أو في التشغيل التالي)
  setTimeout(() => { if (/^#\/home$/.test(location.hash)) more.maybeShowWhatsNew(true); }, 700);
}
// التحقق من التحديثات مرة يومياً في الخلفية
setTimeout(() => checkForUpdate(false).then((r) => {
  if (r !== 'update') return;
  render(true);
  if (!hasSheet()) more.showUpdateSheet();
}), 3000);

if (!isNative && 'serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
