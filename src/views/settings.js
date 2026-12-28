// التبويب الخامس: التخصيص والأدوات
import { state, save, flush, clearAll, DEFAULTS, serialize, previewBackup, backupSummary, importBackup, undoImport, importUndoAt } from '../store.js';
import { icon } from '../icons.js';
import { num, esc, normalize } from '../text.js';
import { CITIES, CITIES_SORTED } from '../data/cities.js';
import { METHODS } from '../prayer.js';
import { location, deviceTz, rescheduleNotifications } from '../services.js';
import { fullHead, refresh, fmtDate, fmtTime } from './common.js';
import { VERSION } from '../version.js';
import { restart as restartSetup } from './setup.js';
import { THEMES, openSheet, confirmSheet, toast } from '../ui.js';
import { getPosition, saveTextFile, ensureNotifyPermission, isNative } from '../native.js';
import { timeButton, pickTime } from './pickers.js';
import { UI_FONTS, TEXT_FONTS, UI_SCALES } from '../fonts.js';
import { everyLabel } from '../phrases.js';

export const full = true;
export const tab = 'more';

const sw = (on, act, extra = '') => `<button class="switch ${on ? 'on' : ''}" role="switch" aria-checked="${on}" data-act="${act}" ${extra}><i></i></button>`;
const row = (ic, label, sub, control) => `<div class="set-row"><span class="set-ic">${icon(ic)}</span><div class="set-txt"><b>${label}</b>${sub ? `<small>${sub}</small>` : ''}</div>${control}</div>`;

function themes() {
  return `<div class="theme-grid">${Object.entries(THEMES).map(([k, t]) => `
    <button class="theme-card ${state.settings.theme === k ? 'on' : ''}" data-act="set-theme" data-k="${k}" aria-pressed="${state.settings.theme === k}" style="background:${t.bg};color:${t.text}">
      <span class="tc-preview" style="background:${t.card}">
        <i style="background:${t.primary}"></i><i style="background:${t.secondary}"></i><i style="background:${t.text};opacity:.25"></i>
      </span>
      <b>${t.name}</b><small style="color:${t.text}">${t.hint}</small>
      <span class="tc-check" style="background:${t.primary};color:${t.dark ? t.bg : '#fff'}">${icon('check')}</span>
    </button>`).join('')}</div>`;
}


const SNOOZE_OPTIONS = [5, 10, 15, 20, 30, 45, 60, 120];
const minLabel = (m) => (m % 60 === 0 ? (m === 60 ? 'ساعة' : m === 120 ? 'ساعتان' : `${num(m / 60)} ساعات`) : `${num(m)} د`);
const link = (to, ic, label, sub) => `<button class="set-row link" data-act="go" data-to="${to}"><span class="set-ic">${icon(ic)}</span><div class="set-txt"><b>${label}</b>${sub ? `<small>${sub}</small>` : ''}</div>${icon('chevron')}</button>`;

const card = (inner, title = '', note = '') => `${title ? `<h2 class="set-head">${title}</h2>` : ''}<section class="card set-card">${inner}</section>${note ? `<p class="set-note">${note}</p>` : ''}`;

/** ستة تبويبات، وتحت كل واحد محتواه مباشرة بعناوين: [العنوان، الأيقونة، وصف قصير، المحتوى] */
const TABS = {
  look: ['المظهر', 'palette', 'الألوان وشكل الأرقام وترتيب الرئيسية', (s) => card(`
      ${row('sun', 'اتباع وضع الهاتف', 'الواحة الهادئة نهاراً، والسكينة الليلية في الوضع الداكن', sw(s.followSystem, 'set-toggle', 'data-k="followSystem"'))}
      ${s.followSystem ? '' : themes()}
`, 'الثيم') + card(`

      <div class="set-row"><span class="set-ic">${icon('list')}</span><div class="set-txt"><b>شكل الأرقام</b></div>
        <div class="seg sm">${[['arab', '١٢٣'], ['latn', '123']].map(([k, l]) => `<button class="seg-btn ${s.digits === k ? 'on' : ''}" data-act="set-digits" data-k="${k}" data-digit-sample>${l}</button>`).join('')}</div></div>
      ${link('#/customize', 'grid', 'ترتيب الرئيسية', 'إظهار البطاقات وإخفاؤها وترتيبها والاختصارات')}`, 'الأرقام والترتيب')],
  read: ['القراءة', 'type', 'الخطوط وأحجامها وما يحدث أثناء العدّ', (s) => card(`
      <div class="set-row"><span class="set-ic">${icon('type')}</span><div class="set-txt"><b>حجم خط التطبيق</b><small>${num(Math.round(s.uiScale * 100))}٪ للتطبيق كله</small></div>
        <div class="stepper sm"><button class="icon-btn" data-act="set-scale" data-d="-1" aria-label="تصغير خط التطبيق" ${s.uiScale <= UI_SCALES[0] ? 'disabled' : ''}>${icon('minus')}</button><button class="icon-btn" data-act="set-scale" data-d="1" aria-label="تكبير خط التطبيق" ${s.uiScale >= UI_SCALES[UI_SCALES.length - 1] ? 'disabled' : ''}>${icon('plus')}</button></div></div>
      <div class="set-row"><span class="set-ic">${icon('type')}</span><div class="set-txt"><b>حجم خط الأذكار</b><small>${num(s.fontSize)} بكسل</small></div>
        <div class="stepper sm"><button class="icon-btn" data-act="set-font" data-d="-2" aria-label="تصغير">${icon('minus')}</button><button class="icon-btn" data-act="set-font" data-d="2" aria-label="تكبير">${icon('plus')}</button></div></div>
      <p class="font-preview amiri" style="font-size:${s.fontSize}px">${s.tashkeel ? 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ' : 'سبحان الله وبحمده'}</p>
`, 'حجم الخط') + card(`
      <div class="set-sub"><b>${icon('type')} خط التطبيق</b>
        <div class="chips">${Object.entries(UI_FONTS).map(([k, f]) => `<button class="chip font-chip ${s.uiFont === k ? 'on' : ''}" data-act="set-uifont" data-k="${k}" style="font-family:${f.family}" aria-pressed="${s.uiFont === k}">${f.label}</button>`).join('')}</div></div>
      <div class="set-sub"><b>${icon('book')} خط الأذكار والأدعية</b>
        <div class="chips">${Object.entries(TEXT_FONTS).map(([k, f]) => `<button class="chip font-chip ${s.textFont === k ? 'on' : ''}" data-act="set-textfont" data-k="${k}" style="font-family:${f.family}" aria-pressed="${s.textFont === k}">${k === 'ruqaa' ? 'رقعة' : 'سُبْحَانَ اللَّهِ'} <small>${f.label}</small></button>`).join('')}</div></div>
`, 'نوع الخط') + card(`
      ${row('sparkle', 'إظهار التشكيل', 'الحركات على نصوص الأذكار', sw(s.tashkeel, 'set-toggle', 'data-k="tashkeel"'))}
      ${row('focus', 'الانتقال التلقائي', 'إلى الذكر التالي عند اكتمال العدد', sw(s.autoAdvance, 'set-toggle', 'data-k="autoAdvance"'))}
      ${row('volume', 'صوت النقر', 'نقرة ناعمة مع كل تسبيحة', sw(s.sound, 'set-toggle', 'data-k="sound"'))}
      ${row('vibrate', 'الاهتزاز', 'اهتزاز خفيف عند العدّ', sw(s.haptic, 'set-toggle', 'data-k="haptic"'))}
`, 'أثناء القراءة') + card(`
      ${link(`#/mushaf/${state.quran.lastPage || 1}`, 'quran', 'صفحة التلاوة', 'الورق والإطار وسماكة النص وتباعد الأسطر، من زر الألوان أعلى المصحف')}`, 'المصحف')],
  prayer: ['الصلاة', 'mosque', 'مدينتك وطريقة حساب المواقيت', (s, loc) => card(`
      <button class="set-row link" data-act="set-city">
        <span class="set-ic">${icon('pin')}</span><div class="set-txt"><b>الموقع</b><small>${esc(loc.name)}${loc.country ? ` · ${loc.country}` : ''}${loc.gps ? ' (GPS)' : ''}</small></div>${icon('chevron')}
      </button>
`, 'الموقع') + card(`
      <label class="set-row"><span class="set-ic">${icon('calendar')}</span><div class="set-txt"><b>طريقة الحساب</b></div>
        <select data-sel="method">
          <option value="auto" ${s.method === 'auto' ? 'selected' : ''}>تلقائي حسب البلد (${METHODS[loc.method].name})</option>
          ${Object.entries(METHODS).map(([k, m]) => `<option value="${k}" ${s.method === k ? 'selected' : ''}>${m.name}</option>`).join('')}
        </select></label>
      <label class="set-row"><span class="set-ic">${icon('sun')}</span><div class="set-txt"><b>حساب العصر</b></div>
        <select data-sel="asr"><option value="shafi" ${s.asr === 'shafi' ? 'selected' : ''}>الجمهور (المثل)</option><option value="hanafi" ${s.asr === 'hanafi' ? 'selected' : ''}>الحنفي (المثلين)</option></select></label>
      <label class="set-row"><span class="set-ic">${icon('moon')}</span><div class="set-txt"><b>تعديل التاريخ الهجري</b><small>حسب رؤية الهلال في بلدك</small></div>
        <select data-sel="hijriAdjust">${[-2, -1, 0, 1, 2].map((v) => `<option value="${v}" ${s.hijriAdjust === v ? 'selected' : ''}>${v === 0 ? 'بدون تعديل' : `${v > 0 ? '+' : ''}${num(v)} يوم`}</option>`).join('')}</select></label>
`, 'الحساب والتقويم') + card(`
      ${link('#/reminders', 'bell', 'تنبيه دخول الوقت', s.notif.prayers ? 'مفعّل' : 'متوقف')}`, 'التنبيه')],
  alerts: ['التنبيهات', 'bell', 'ما يذكّرك ومتى يسكت', (s) => card(`
      ${link('#/reminders', 'bell', 'التذكيرات', 'الأذكار والصلاة والصيام والجمعة وتذكيراتك الخاصة')}
      ${link('#/phrases', 'phrase', 'العبارات الدورية', s.phrases.on ? `كل ${everyLabel(s.phrases.every)}` : 'متوقفة')}
      ${row('leaf', 'العودة بعد انقطاع', 'رسالة لطيفة بعد ثلاثة أيام، وأخرى بعدها بأسبوع، ثم لا شيء', sw(s.notif.comeback, 'set-comeback'))}
`, 'ما يصلك') + card(`
      ${row('moon', 'ساعات الهدوء', 'لا تظهر فيها الفقاعة ولا تذكيراتك الخاصة، وتبقى تنبيهات الصلاة والأذكار', sw(s.quiet.on, 'set-quiet'))}
      ${s.quiet.on ? `<div class="quiet-row"><span>من</span>${timeButton(s.quiet.from, 'data-quiet="from"')}<span>إلى</span>${timeButton(s.quiet.to, 'data-quiet="to"')}</div>` : ''}
`, 'ساعات الهدوء') + card(`
      <div class="set-sub"><b>${icon('refresh')} مدد تأجيل الفقاعة</b><small>تظهر على الفقاعة عند الضغط على «تأجيل». اختر حتى ${num(4)} مدد.</small>
        <div class="chips">${SNOOZE_OPTIONS.map((m) => `<button class="chip ${s.snooze.indexOf(m) !== -1 ? 'on' : ''}" data-act="set-snooze" data-m="${m}" aria-pressed="${s.snooze.indexOf(m) !== -1}">${minLabel(m)}</button>`).join('')}</div></div>
`, 'الفقاعة') + card(`
      ${link('#/alerts', 'shield', 'حالة التنبيهات', 'هل تعمل؟ وما الذي يمنعها إن لم تصل')}`, 'إن لم يصلك تنبيه')],
  data: ['بياناتي', 'download', 'النسخ الاحتياطي وإعادة الضبط', () => card(`
      <p class="muted small">كل بياناتك محفوظة على جهازك فقط، ولا يوجد حساب ولا مزامنة ولا نسخ سحابي. احفظ نسخة احتياطية قبل أي تحديث، فإن أعدت تثبيت التطبيق استرجعت منها كل شيء.</p>
      <div class="data-btns">
        <button class="btn btn-soft" data-act="data-export">${icon('download')} تصدير نسخة</button>
        <label class="btn btn-soft">${icon('upload')} استيراد نسخة<input type="file" accept="application/json,.json" data-import hidden></label>
      </div>
${undoRow()}`, 'النسخ الاحتياطي') + card(`
      <button class="set-row link" data-act="home-reset"><span class="set-ic">${icon('grid')}</span><div class="set-txt"><b>استعادة ترتيب الرئيسية</b><small>يعيد البطاقات والاختصارات كما كانت فقط</small></div>${icon('chevron')}</button>
      <button class="set-row link" data-act="settings-reset"><span class="set-ic">${icon('refresh')}</span><div class="set-txt"><b>إعادة ضبط الإعدادات</b><small>المظهر والقراءة والتنبيهات، دون حذف تقدّمك وبياناتك</small></div>${icon('chevron')}</button>
      <button class="set-row link danger" data-act="data-clear"><span class="set-ic">${icon('trash')}</span><div class="set-txt"><b>حذف كل البيانات</b><small>كل شيء، ولا يمكن التراجع</small></div>${icon('chevron')}</button>
`, 'إعادة الضبط والحذف')],
  app: ['التطبيق', 'info', 'الإصدار والخصوصية والأذونات', () => card(`
      ${link('#/about', 'info', 'عن التطبيق', `الإصدار ${num(VERSION)}، ما الجديد، التحديثات`)}
      <button class="set-row link" data-act="setup-again"><span class="set-ic">${icon('sparkle')}</span><div class="set-txt"><b>إعادة التخصيص الأولي</b><small>خطوات الموقع والمظهر والقراءة والتذكيرات</small></div>${icon('chevron')}</button>
`, 'سكينة') + card(`
      <div class="perm-info"><b>لماذا نطلب كل إذن؟</b>
        <ul>
          <li><b>الموقع:</b> لحساب مواقيت الصلاة واتجاه القبلة والمساجد القريبة، ويمكنك اختيار مدينتك بدلاً منه.</li>
          <li><b>الإشعارات والمنبّهات الدقيقة:</b> للتذكيرات في وقتها.</li>
          <li><b>الظهور فوق التطبيقات:</b> للفقاعة العائمة والعبارات الدورية فقط، وتعمل التذكيرات بدونها.</li>
          <li><b>تثبيت التطبيقات:</b> لتثبيت تحديثات سكينة من داخلها.</li>
          <li><b>الإنترنت:</b> للتحقق من التحديثات وتنزيلها والمساجد القريبة فقط، وكل ما عداها يعمل دون اتصال.</li>
          <li><b>المساجد القريبة:</b> عند البحث فقط تُرسل إحداثيات موقعك إلى خادم خرائط OpenStreetMap المفتوح لجلب المساجد، وتُحفظ النتائج على جهازك. وزر «اذهب» يفتح خرائط جوجل باختيارك.</li>
          <li><b>النسخ الاحتياطي:</b> لا تُنسخ بيانات سكينة تلقائياً إلى السحابة ولا تُنقل بين الأجهزة؛ انقلها بنفسك عبر «تصدير نسخة».</li>
        </ul></div>
`, 'الخصوصية والأذونات')],
};
// روابط الصفحات السابقة تبقى صالحة
const OLD = { bubble: 'alerts', sound: 'read', privacy: 'app', reset: 'data' };
const has = (k) => Object.prototype.hasOwnProperty.call(TABS, k);

/** تراجع عن آخر استيراد: يظهر ما دامت نسخة التراجع محفوظة */
function undoRow() {
  const at = importUndoAt();
  if (!at) return '';
  return `<button class="set-row link" data-act="import-undo"><span class="set-ic tone-amber">${icon('undo')}</span><div class="set-txt"><b>التراجع عن آخر استيراد</b><small>يعيد بياناتك كما كانت قبل ${fmtDate(new Date(at))}، ${fmtTime(new Date(at), deviceTz())}</small></div>${icon('chevron')}</button>`;
}

/** ما يجده البحث الموحّد من الإعدادات: [العنوان، الصفحة، الأيقونة، كلمات أخرى] */
export const SETTINGS_INDEX = [
  ['المظهر والثيمات', 'look', 'palette', 'الوان لون ثيم داكن ليلي فاتح وضع الهاتف'],
  ['شكل الأرقام', 'look', 'list', 'عربية هندية 123'],
  ['شكل صفحة التلاوة', 'read', 'quran', 'المصحف ورق اطار سماكة تباعد الاسطر'],
  ['حجم الخط', 'read', 'type', 'تكبير تصغير الخط كبير صغير'],
  ['نوع الخط', 'read', 'type', 'خطوط اميري الاذكار التطبيق'],
  ['إظهار التشكيل', 'read', 'sparkle', 'حركات'],
  ['الانتقال التلقائي', 'read', 'focus', 'الذكر التالي'],
  ['الموقع والمدينة', 'prayer', 'pin', 'البلد gps تغيير المدينة'],
  ['طريقة حساب المواقيت', 'prayer', 'calendar', 'الصلاة ام القرى رابطة العالم'],
  ['حساب العصر', 'prayer', 'sun', 'حنفي الجمهور المثل المثلين'],
  ['تعديل التاريخ الهجري', 'prayer', 'moon', 'رؤية الهلال'],
  ['ساعات الهدوء', 'alerts', 'moon', 'عدم الازعاج نوم'],
  ['مدد تأجيل الفقاعة', 'alerts', 'bubble', 'غفوة تاجيل عائمة'],
  ['العودة بعد انقطاع', 'alerts', 'leaf', 'رسالة تحفيز تذكير لطيف'],
  ['صوت النقر', 'read', 'volume', 'كتم'],
  ['الاهتزاز', 'read', 'vibrate', ''],
  ['تصدير نسخة احتياطية', 'data', 'download', 'حفظ البيانات نقل'],
  ['استيراد نسخة احتياطية', 'data', 'upload', 'استرجاع استعادة البيانات'],
  ['الخصوصية والأذونات', 'app', 'lock', 'صلاحيات اذن'],
  ['إعادة ضبط الإعدادات', 'data', 'refresh', 'افتراضي'],
  ['حذف كل البيانات', 'data', 'trash', 'مسح'],
].map(([title, page, ic, words]) => ({ title, sub: `الإعدادات · ${TABS[page][0]}`, icon: ic, to: `#/settings/${page}`, words }));

export function render(param) {
  const s = state.settings;
  const want = OLD[param] || param;
  const id = has(want) ? want : has(state.app.setTab) ? state.app.setTab : 'look';
  if (state.app.setTab !== id) { state.app.setTab = id; save(); }
  return `${fullHead('الإعدادات')}
    <button class="search search-link" data-act="go" data-to="#/search">${icon('search')}<span>ابحث عن إعداد أو ذكر أو آية…</span></button>
    <div class="set-tabs" role="tablist" aria-label="أقسام الإعدادات">${Object.keys(TABS).map((k) => `<button class="set-tab ${k === id ? 'on' : ''}" role="tab" aria-selected="${k === id}" data-act="set-tab" data-k="${k}">${icon(TABS[k][1])}<span>${TABS[k][0]}</span></button>`).join('')}</div>
    <p class="set-intro">${TABS[id][2]}</p>
    <div role="tabpanel" aria-label="${TABS[id][0]}">${TABS[id][3](s, location())}</div>`;
}

export function mount(root) {
  root.querySelectorAll('[data-quiet]').forEach((b) => b.addEventListener('click', async () => {
    const k = b.dataset.quiet;
    const v = await pickTime(state.settings.quiet[k], k === 'from' ? 'بداية ساعات الهدوء' : 'نهاية ساعات الهدوء');
    if (!v) return;
    state.settings.quiet[k] = v;
    save();
    rescheduleNotifications();
    refresh();
  }));
  root.querySelectorAll('select[data-sel]').forEach((sel) => sel.addEventListener('change', () => {
    const k = sel.dataset.sel;
    state.settings[k] = k === 'hijriAdjust' ? +sel.value : sel.value;
    save();
    rescheduleNotifications();
    refresh();
  }));
  const imp = root.querySelector('[data-import]');
  if (imp) imp.addEventListener('change', async () => {
    const f = imp.files && imp.files[0];
    imp.value = '';
    if (!f) return;
    // حد أقصى ٥ ميغابايت: النسخ الحقيقية أصغر بكثير، والملف الضخم قد يجمّد التطبيق
    if (f.size > 5 * 1024 * 1024) { toast('الملف أكبر من أن يكون نسخة احتياطية من سكينة', 'info'); return; }
    let data;
    try { data = JSON.parse(await readFile(f)); } catch (e) { toast('تعذّرت قراءة الملف: ليس ملف نسخة احتياطية صالحاً', 'info'); return; }
    let incoming;
    // التحقق الكامل يحدث قبل أي عرض أو استبدال؛ عند الفشل تبقى بياناتك الحالية كما هي
    try { incoming = previewBackup(data); } catch (e) { toast('الملف ليس نسخة احتياطية من سكينة، ولم يتغيّر شيء في بياناتك', 'info'); return; }
    if (!(await importSheet(incoming, f))) return;
    if (!importBackup(data)) {
      if (!(await confirmSheet('لا مساحة لنسخة التراجع', 'مساحة التخزين لا تكفي لحفظ بياناتك الحالية جانباً، فلن تستطيع التراجع بعد الاستيراد. صدّر نسخة من بياناتك أولاً إن كنت تحتاجها.', 'استيراد دون تراجع', true))) return;
      importBackup(data, true);
    }
    await rescheduleNotifications();
    document.dispatchEvent(new Event('app:theme'));
    toast('تم استيراد بياناتك', 'check', importUndoAt() ? { label: 'تراجع', run: revertImport } : null);
  });
}

async function revertImport() {
  if (!undoImport()) { toast('لا توجد نسخة للتراجع إليها', 'info'); return; }
  await rescheduleNotifications();
  document.dispatchEvent(new Event('app:theme'));
  toast('عادت بياناتك كما كانت قبل الاستيراد', 'undo');
}

/** معاينة قبل الاستيراد: ما لديك الآن مقابل ما في الملف. تعيد true عند التأكيد */
function importSheet(incoming, file) {
  const now = backupSummary();
  const rows = incoming.map(([label, n], i) => [label, now[i][1], n]).filter(([, a, b]) => a || b);
  const less = rows.some(([, a, b]) => b < a);
  return new Promise((resolve) => {
    let ok = false;
    openSheet(`<h3 class="sheet-title">استيراد هذه النسخة؟</h3>
      <p class="sheet-text">تُستبدل كل بياناتك وإعداداتك الحالية بما في الملف${file.lastModified ? ` (${fmtDate(new Date(file.lastModified))})` : ''}. نحفظ بياناتك الحالية جانباً لتتراجع متى شئت.</p>
      <table class="imp-table"><thead><tr><th></th><th>لديك الآن</th><th>في الملف</th></tr></thead><tbody>
        ${rows.map(([label, a, b]) => `<tr class="${b < a ? 'less' : ''}"><th>${label}</th><td>${num(a)}</td><td>${num(b)}</td></tr>`).join('') || '<tr><th>لا بيانات محفوظة</th><td>—</td><td>—</td></tr>'}
      </tbody></table>
      ${less ? `<p class="note warn">${icon('info')} في الملف بيانات أقل مما لديك الآن. قد يكون نسخة أقدم.</p>` : ''}
      <div class="row-btns"><button class="btn btn-primary" data-ok>استيراد</button><button class="btn btn-ghost" data-close>إلغاء</button></div>`, {
      onMount: (el, close) => el.querySelector('[data-ok]').addEventListener('click', () => { ok = true; resolve(true); close(); }),
      onClose: () => { if (!ok) resolve(false); },
    });
  });
}

// FileReader بدل Blob.text() ليعمل على WebView القديم في أندرويد ٨
const readFile = (f) => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(r.result);
  r.onerror = reject;
  r.readAsText(f);
});

/** نافذة اختيار الموقع (تُستخدم أيضاً في شاشة الترحيب) */
export function cityPicker(onDone) {
  openSheet(`<h3 class="sheet-title">اختر موقعك</h3>
    <button class="btn btn-primary wide" data-gps>${icon('location')} استخدام موقعي الحالي</button>
    <label class="search in-sheet">${icon('search')}<input type="search" placeholder="ابحث عن مدينة أو دولة…" data-q></label>
    <div class="city-list" data-list></div>`, {
    cls: 'sheet-tall',
    onMount: (body, close) => {
      const list = body.querySelector('[data-list]');
      const draw = (q) => {
        const nq = normalize(q || '');
        const sel = state.settings.location;
        list.innerHTML = CITIES_SORTED.filter((c) => !nq || normalize(`${c.name} ${c.country}`).indexOf(nq) !== -1)
          .map((c) => `<button class="city ${sel.type === 'city' && sel.cityId === c.id ? 'on' : ''}" data-city="${c.id}"><b>${c.name}</b><small>${c.country}</small></button>`).join('')
          || '<p class="muted center">لا توجد مدينة بهذا الاسم</p>';
      };
      draw('');
      body.querySelector('[data-q]').addEventListener('input', (e) => draw(e.target.value));
      list.addEventListener('click', (e) => {
        const b = e.target.closest('[data-city]');
        if (!b) return;
        state.settings.location = { type: 'city', cityId: +b.dataset.city };
        save();
        rescheduleNotifications();
        close();
        toast(`تم اختيار ${CITIES[+b.dataset.city].name}`, 'pin');
        if (onDone) onDone();
        refresh();
      });
      body.querySelector('[data-gps]').addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        btn.disabled = true;
        btn.innerHTML = `${icon('location')} جارٍ تحديد الموقع…`;
        try {
          const p = await getPosition();
          // نقترح طريقة الحساب من أقرب مدينة مدمجة
          let near = CITIES[0];
          let best = Infinity;
          for (const c of CITIES) { const d = (c.lat - p.lat) ** 2 + (c.lng - p.lng) ** 2; if (d < best) { best = d; near = c; } }
          state.settings.location = { type: 'gps', lat: p.lat, lng: p.lng, tz: deviceTz(), method: near.method, name: best < 1.5 ? `قرب ${near.name}` : 'موقعي الحالي' };
          save();
          rescheduleNotifications();
          close();
          toast('تم تحديد موقعك بنجاح', 'location');
          if (onDone) onDone();
          refresh();
        } catch (err) {
          btn.disabled = false;
          btn.innerHTML = `${icon('location')} استخدام موقعي الحالي`;
          toast('تعذّر تحديد الموقع، اختر مدينتك من القائمة', 'info');
        }
      });
    },
  });
}

export const actions = {
  // استبدال العنوان لا إضافته: زر الرجوع يخرج من الإعدادات ولا يمر على كل تبويب فتحته
  'set-tab': (el) => { state.app.setTab = el.dataset.k; save(); window.history.replaceState(window.history.state, '', '#/settings'); refresh(); },
  'set-comeback': async () => {
    const n = state.settings.notif;
    n.comeback = !n.comeback;
    save();
    refresh();
    if (n.comeback && isNative && !(await ensureNotifyPermission())) toast('إذن الإشعارات غير ممنوح، فلن تصلك الرسالة', 'info');
    rescheduleNotifications();
  },
  'set-theme': (el) => { state.settings.theme = el.dataset.k; save(); document.dispatchEvent(new Event('app:theme')); },
  'set-font': (el) => { state.settings.fontSize = Math.max(18, Math.min(44, state.settings.fontSize + +el.dataset.d)); save(); document.dispatchEvent(new Event('app:theme')); },
  'set-toggle': (el) => {
    const k = el.dataset.k;
    state.settings[k] = !state.settings[k];
    save();
    if (k === 'followSystem') document.dispatchEvent(new Event('app:theme')); else refresh();
  },
  'set-uifont': (el) => { state.settings.uiFont = el.dataset.k; save(); document.dispatchEvent(new Event('app:theme')); },
  'set-textfont': (el) => { state.settings.textFont = el.dataset.k; save(); document.dispatchEvent(new Event('app:theme')); },
  'set-scale': (el) => {
    const i = UI_SCALES.indexOf(state.settings.uiScale);
    state.settings.uiScale = UI_SCALES[Math.max(0, Math.min(UI_SCALES.length - 1, (i === -1 ? 2 : i) + +el.dataset.d))];
    save();
    document.dispatchEvent(new Event('app:theme'));
  },
  'set-snooze': (el) => {
    const m = +el.dataset.m;
    const list = state.settings.snooze;
    const i = list.indexOf(m);
    if (i !== -1) { if (list.length === 1) { toast('اترك مدة واحدة على الأقل', 'info'); return; } list.splice(i, 1); }
    else { if (list.length >= 4) { toast('أربع مدد على الأكثر', 'info'); return; } list.push(m); list.sort((x, y) => x - y); }
    save();
    rescheduleNotifications();
    refresh();
  },
  'set-quiet': () => { state.settings.quiet.on = !state.settings.quiet.on; save(); rescheduleNotifications(); refresh(); },
  'home-reset': async () => {
    if (!(await confirmSheet('استعادة ترتيب الرئيسية', 'تعود بطاقات الرئيسية واختصاراتها إلى الترتيب الافتراضي. لا تُحذف أي بيانات ولا تتغير بقية الإعدادات.', 'استعادة'))) return;
    state.settings.home = null;
    save();
    toast('عادت الرئيسية إلى ترتيبها الافتراضي', 'grid');
  },
  'settings-reset': async () => {
    if (!(await confirmSheet('إعادة ضبط الإعدادات', 'تعود إعدادات المظهر والقراءة والصلاة والتنبيهات والفقاعة إلى الافتراضي، ويبقى موقعك. لا يُحذف تقدّمك ولا المفضلة ولا الختمة ولا تذكيراتك الخاصة ولا سجلّك.', 'إعادة الضبط'))) return;
    const keep = { location: state.settings.location, home: state.settings.home };
    Object.assign(state.settings, JSON.parse(JSON.stringify(DEFAULTS.settings)), keep);
    save();
    await rescheduleNotifications();
    toast('أُعيد ضبط الإعدادات', 'refresh');
    document.dispatchEvent(new Event('app:theme'));
  },
  'set-digits': (el) => { state.settings.digits = el.dataset.k; save(); document.dispatchEvent(new Event('app:theme')); },
  'set-city': () => cityPicker(),
  'setup-again': () => { restartSetup(); document.location.hash = '#/setup'; },
  'data-export': async () => {
    flush();
    const r = await saveTextFile(`sakina-backup-${new Date().toISOString().slice(0, 10)}.json`, serialize(1));
    if (r === 'failed') toast('تعذّر تصدير النسخة، حاول مرة أخرى', 'info');
    else if (r !== 'cancelled') toast('تم تجهيز نسخة من بياناتك', 'download');
  },
  'import-undo': async () => {
    if (await confirmSheet('التراجع عن آخر استيراد', 'تعود بياناتك وإعداداتك كما كانت قبل الاستيراد، ويُفقد ما سجّلته بعده.', 'تراجع')) await revertImport();
  },
  'data-clear': async () => {
    if (!(await confirmSheet('حذف كل البيانات', 'ستُحذف الإعدادات والتقدّم والمفضلة وأذكارك الخاصة ووردك والختمة والتذكيرات وسجلّ الالتزام. لا يمكن التراجع، فصدّر نسخة احتياطية أولاً إن أردت.', 'حذف نهائي', true))) return;
    clearAll();
    await rescheduleNotifications();
    toast('تم مسح البيانات', 'trash');
    document.dispatchEvent(new Event('app:theme'));
  },
};
