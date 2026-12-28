// قارئ المصحف: صفحة صفحة على تقسيم مصحف المدينة، مع السحب والعلامات وتقدّم الختمة
import { state, save } from '../store.js';
import { icon } from '../icons.js';
import { num, esc, plural, parseNum } from '../text.js';
import { SURAS, TOTAL_PAGES, TOTAL_AYAT, JUZ } from '../data/quran-meta.js';
import { loadText, pageRange, refOf, suraOf, suraName, pageOf, juzOf, splitBasmala, ayahOnly } from '../quran.js';
import { loadTafsir, tafsirAt, TAFSIR } from '../tafsir.js';
import { pageRead, logPage, todayRange, readToday } from '../khatma.js';
import { openSheet, toast, tapFeedback } from '../ui.js';
import { registerText, toolsRow } from './dhikr.js';
import { rescheduleNotifications } from '../services.js';
import { go } from './common.js';
import { slider, bindSlider } from './slider.js';

export const full = true;
export const tab = 'quran';

let page = 1;
let highlight = -1;
let text = null;
let rootRef;

function parse(param) {
  const [p, i] = String(param || '').split(':');
  page = Math.min(TOTAL_PAGES, Math.max(1, parseInt(p, 10) || state.quran.lastPage || 1));
  highlight = /^\d{1,4}$/.test(i || '') && +i < 6236 ? +i : -1;
}

function pageTitle() {
  const [a, b] = pageRange(page);
  const s1 = suraOf(a);
  const s2 = suraOf(b - 1);
  return s1 === s2 ? `سورة ${suraName(s1)}` : `${suraName(s1)} – ${suraName(s2)}`;
}

function khatmaPill() {
  const k = state.khatma;
  if (!k) return '';
  const r = todayRange(k);
  const target = Math.min(k.perDay, r.to - r.from + 1);
  const done = readToday(k);
  const onTrack = page === k.page;
  return `<span class="k-pill ${done >= target ? 'done' : ''} ${onTrack ? 'here' : ''}">${icon('flag')} ${done >= target ? 'أتممت ورد اليوم' : `الورد ${num(done)}/${num(target)}`}</span>`;
}

function pageHtml() {
  if (!text) return '<div class="mushaf-loading"><span class="spinner"></span><p>جارٍ فتح المصحف…</p></div>';
  const [a, b] = pageRange(page);
  let html = '';
  for (let i = a; i < b; i++) {
    const { s, a: ay } = refOf(i);
    const { basmala, text: body } = splitBasmala(i, text[i]);
    if (ay === 1) {
      const [name, ayas, , type] = SURAS[s - 1];
      if (html) html += '</p>';
      html += `<div class="sura-head"><span>سورة ${name}</span><small>${type === 'm' ? 'مكية' : 'مدنية'} · ${plural(ayas, ['', '', 'آيات', 'آية'])}</small></div>`;
      if (basmala) html += `<p class="basmala">${basmala}</p>`;
      html += '<p class="mushaf-text">';
    } else if (!html) html = '<p class="mushaf-text">';
    html += `<span class="ayah ${i === highlight ? 'hl' : ''} ${state.quran.bookmarks.indexOf(i) !== -1 ? 'marked' : ''}" data-ayah="${i}">${body} <span class="ayah-num" aria-label="الآية ${ay}">${num(ay)}</span></span> `;
  }
  return `${html}</p><span class="mushaf-pn" aria-hidden="true">${num(page)}</span>`;
}

// ---------- شكل الصفحة: من الشريط العلوي نفسه، والتغيير يظهر فوراً ----------
const PAPERS = [['auto', 'تلقائي'], ['cream', 'كريمي'], ['white', 'أبيض'], ['green', 'أخضر'], ['night', 'ليلي']];
const FRAMES = [['gold', 'مذهّب'], ['thin', 'رفيع'], ['none', 'بلا إطار']];
const WEIGHTS = [[0, 'عادي'], [1, 'أثقل'], [2, 'الأثقل']];
const leadLabel = (v) => (v < 212 ? 'متقارب' : v < 246 ? 'معتدل' : v < 275 ? 'مريح' : 'واسع');
const pageStyle = () => `font-size:${state.quran.fontSize}px;--mp-lead:${state.quran.leading / 100}`;
const pageLook = () => `paper-${state.quran.paper} frame-${state.quran.frame} weight-${state.quran.weight}`;
const opts = (k, list) => `<div class="seg" role="group">${list.map(([v, label]) => `<button class="seg-btn ${state.quran[k] === v ? 'on' : ''}" data-act="m-look" data-k="${k}" data-v="${v}" aria-pressed="${state.quran[k] === v}">${label}</button>`).join('')}</div>`;
function lookPanel() {
  const q = state.quran;
  return `<div class="ml-row"><b>الورق</b><div class="ml-papers">${PAPERS.map(([v, label]) => `<button class="ml-paper ${q.paper === v ? 'on' : ''}" data-act="m-look" data-k="paper" data-v="${v}" aria-pressed="${q.paper === v}"><i class="p-${v}"></i><span>${label}</span></button>`).join('')}</div></div>
    <div class="ml-row"><b>الإطار</b>${opts('frame', FRAMES)}</div>
    <div class="ml-row"><b>النص</b>${opts('weight', WEIGHTS)}</div>
    ${slider({ id: 'lead', label: 'تباعد الأسطر', value: leadLabel(q.leading), min: 195, max: 300, step: 5, at: q.leading, from: 'متقارب', to: 'واسع' })}`;
}
function applyLook() {
  const art = rootRef.querySelector('[data-page]');
  art.className = `mushaf-page ${pageLook()}`;
  art.style.setProperty('--mp-lead', state.quran.leading / 100);
}
function drawPanel() {
  const box = rootRef.querySelector('[data-look]');
  box.innerHTML = lookPanel();
  bindSlider(box, 'lead', (v) => { state.quran.leading = v; applyLook(); return leadLabel(v); }, () => save());
}

export function render(param) {
  parse(param);
  return `<header class="mushaf-bar">
      <button class="icon-btn" data-act="back" aria-label="رجوع">${icon('back')}</button>
      <button class="mb-title" data-act="m-jump"><b data-m-title>${pageTitle()}</b><small data-m-sub>الجزء ${num(juzOf(pageRange(page)[0]))} · الصفحة ${num(page)}</small></button>
      <button class="icon-btn" data-act="m-look-open" aria-label="شكل الصفحة" aria-expanded="false">${icon('palette')}</button>
      <button class="icon-btn" data-act="m-font" data-d="-2" aria-label="تصغير الخط"><span class="rt-a">A-</span></button>
      <button class="icon-btn" data-act="m-font" data-d="2" aria-label="تكبير الخط"><span class="rt-a">A+</span></button>
      <div class="mushaf-look" data-look hidden></div>
    </header>
    <article class="mushaf-page ${pageLook()}" data-page style="${pageStyle()}">${pageHtml()}</article>
    <footer class="mushaf-foot">
      <button class="nav-btn" data-act="m-prev" ${page <= 1 ? 'disabled' : ''} aria-label="الصفحة السابقة">${icon('back')}</button>
      <div class="mf-mid"><b>${num(page)}</b><small>من ${num(TOTAL_PAGES)}</small><span data-k-pill>${khatmaPill()}</span></div>
      <button class="nav-btn primary" data-act="m-next" ${page >= TOTAL_PAGES && !state.khatma ? 'disabled' : ''} aria-label="الصفحة التالية">${icon('chevron')}</button>
    </footer>`;
}

let restoreY = 0; // موضع التمرير المحفوظ حين يتأخر تحميل النص
let shownAt = Date.now();
/** أقل مدة بقاء (ثوانٍ) لاحتساب صفحة مقروءة خارج الختمة، فلا يُعدّ التقليب السريع قراءة */
export const READ_SECONDS = 15;

function show(root, dir) {
  const art = root.querySelector('[data-page]');
  art.innerHTML = pageHtml();
  art.classList.remove('slide-next', 'slide-prev');
  if (dir) { void art.offsetWidth; art.classList.add(`slide-${dir}`); }
  root.querySelector('[data-m-title]').textContent = pageTitle();
  root.querySelector('[data-m-sub]').textContent = `الجزء ${num(juzOf(pageRange(page)[0]))} · الصفحة ${num(page)}`;
  root.querySelector('.mf-mid b').textContent = num(page);
  root.querySelector('[data-k-pill]').innerHTML = khatmaPill();
  root.querySelector('[data-act="m-prev"]').disabled = page <= 1;
  root.querySelector('[data-act="m-next"]').disabled = page >= TOTAL_PAGES && !state.khatma;
  state.quran.lastPage = page;
  save();
  history.replaceState(null, '', `#/mushaf/${page}`);
  if (dir) shownAt = Date.now();
  if (restoreY) window.scrollTo(0, restoreY);
  else if (highlight >= 0) {
    const el = art.querySelector('.ayah.hl');
    if (el) setTimeout(() => el.scrollIntoView({ block: 'center', behavior: 'smooth' }), 80);
  } else window.scrollTo(0, 0);
  restoreY = 0;
}

function finishedSheet() {
  tapFeedback('done');
  openSheet(`<div class="done-screen in-sheet">
    <div class="done-glow">${icon('check')}</div>
    <h2>مبارك، أتممت ختمة القرآن الكريم</h2>
    <p>هذه ختمتك رقم ${num(state.khatmaDone)}. جعله الله شفيعاً لك وحجة لك لا عليك.</p>
    <p class="muted small">ويُستحب الدعاء عند الختم؛ فقد كان أنس بن مالك رضي الله عنه إذا ختم القرآن جمع أهله فدعا. رواه الدارمي.</p>
    <div class="row-btns"><button class="btn btn-primary" data-new>${icon('flag')} ختمة جديدة</button><button class="btn btn-ghost" data-close>لاحقاً</button></div>
  </div>`, {
    onMount: (body, close) => body.querySelector('[data-new]').addEventListener('click', () => { close(); go('#/quran'); setTimeout(() => import('./quran.js').then((m) => m.khatmaSheet()), 300); }),
  });
}

function next(root) {
  if (text && Date.now() - shownAt >= READ_SECONDS * 1000) logPage(page);
  const res = pageRead(page);
  if (res === 'finished') { rescheduleNotifications(); finishedSheet(); return; }
  if (res === 'advanced') {
    const k = state.khatma;
    const r = todayRange(k);
    if (readToday(k) === Math.min(k.perDay, r.to - r.from + 1)) { tapFeedback('item'); toast('أتممت ورد اليوم، تقبّل الله منك', 'flag'); }
    rescheduleNotifications();
  }
  if (page >= TOTAL_PAGES) return;
  page += 1;
  highlight = -1;
  show(root, 'next');
}

function prev(root) {
  if (page <= 1) return;
  page -= 1;
  highlight = -1;
  show(root, 'prev');
}

/** لوح التفسير فوق لوح الآية؛ إغلاقه يعيد إلى الآية نفسها والموضع نفسه */
function tafsirSheet(start) {
  let i = start;
  let seq = 0;
  openSheet('<div data-tf></div>', {
    cls: 'sheet-tall',
    onMount: (body) => {
      const box = body.querySelector('[data-tf]');
      const nav = () => `<div class="tf-nav"><button class="btn btn-soft" data-go="-1" ${i <= 0 ? 'disabled' : ''}>الآية السابقة</button><button class="btn btn-soft" data-go="1" ${i >= TOTAL_AYAT - 1 ? 'disabled' : ''}>الآية التالية</button></div>`;
      const draw = async () => {
        const my = ++seq;
        const { s, a } = refOf(i);
        const head = `<span class="eyebrow">${icon('book')} ${TAFSIR.name} · سورة ${suraName(s)} · الآية ${num(a)}</span>
          <p class="quran-text tf-ayah">${ayahOnly(text, i)} <span class="ayah-num">${num(a)}</span></p>`;
        box.innerHTML = `${head}<div class="mushaf-loading"><span class="spinner"></span></div>`;
        let html;
        try {
          const t = tafsirAt(await loadTafsir(s), a);
          if (!t) throw new Error('missing');
          registerText(`tafsir-${i}`, { text: t.text, source: `${TAFSIR.name}، ${TAFSIR.publisher} (${TAFSIR.source}) · سورة ${suraName(s)}: ${t.from === t.to ? a : `${t.from}–${t.to}`}`, title: TAFSIR.name });
          html = `${t.from === t.to ? '' : `<p class="note">${icon('info')} هذا تفسير واحد للآيات ${num(t.from)}–${num(t.to)} معاً</p>`}
            <p class="tf-text">${esc(t.text)}</p>
            <p class="tf-src">المصدر: ${TAFSIR.name}، ${TAFSIR.publisher}، عبر <bdi>${TAFSIR.source}</bdi>، الإصدار <bdi>${TAFSIR.version}</bdi></p>
            ${toolsRow(`data-key="tafsir-${i}"`)}`;
        } catch (e) {
          html = `<div class="empty">${icon('info')}<p>التفسير غير متاح الآن على هذا الجهاز. إن كنت تستخدم نسخة الويب فاتصل بالإنترنت ثم أعد المحاولة.</p><button class="btn btn-soft" data-retry>${icon('refresh')} إعادة المحاولة</button></div>`;
        }
        if (my !== seq) return;
        box.innerHTML = `${head}${html}${nav()}`;
      };
      box.addEventListener('click', (e) => {
        const b = e.target.closest('[data-go], [data-retry]');
        if (!b) return;
        if (b.dataset.go) i = Math.max(0, Math.min(TOTAL_AYAT - 1, i + +b.dataset.go));
        draw();
      });
      draw();
    },
  });
}

function ayahSheet(i) {
  const { s, a } = refOf(i);
  const ref = `سورة ${suraName(s)}: ${a}`;
  registerText(`ayah-${i}`, { text: `﴿${ayahOnly(text, i)}﴾`, source: ref, title: 'آية' });
  const marked = state.quran.bookmarks.indexOf(i) !== -1;
  openSheet(`<span class="eyebrow">${icon('book')} سورة ${suraName(s)} · الآية ${num(a)}</span>
    <p class="quran-text big">${ayahOnly(text, i)} <span class="ayah-num">${num(a)}</span></p>
    <p class="muted small">الصفحة ${num(pageOf(i))} · الجزء ${num(juzOf(i))}</p>
    <button class="btn btn-primary wide" data-tafsir>${icon('book')} التفسير</button>
    ${toolsRow(`data-key="ayah-${i}"`)}
    <button class="btn ${marked ? 'btn-danger-soft' : 'btn-soft'} wide" data-mark>${icon('bookmark')} ${marked ? 'إزالة العلامة' : 'حفظ علامة عند هذه الآية'}</button>`, {
    onMount: (body, close) => { body.querySelector('[data-tafsir]').addEventListener('click', () => tafsirSheet(i)); body.querySelector('[data-mark]').addEventListener('click', () => {
      const b = state.quran.bookmarks;
      const at = b.indexOf(i);
      if (at === -1) b.unshift(i); else b.splice(at, 1);
      save();
      close();
      toast(at === -1 ? 'حُفظت العلامة' : 'أُزيلت العلامة', 'bookmark');
      const el = rootRef.querySelector(`[data-ayah="${i}"]`);
      if (el) el.classList.toggle('marked', at === -1);
    }); },
  });
}

let shownPage = 0;
export function mount(root, param, { restore, y } = {}) {
  rootRef = root;
  restoreY = !text && restore ? y : 0;
  if (shownPage !== page || !restore) shownAt = Date.now();
  shownPage = page;
  const art = root.querySelector('[data-page]');
  if (!text) {
    loadText().then((t) => { text = t; if (rootRef === root) show(root); })
      .catch(() => { art.innerHTML = `<div class="empty">${icon('info')}<p>تعذّر فتح المصحف</p></div>`; });
  } else {
    state.quran.lastPage = page;
    save();
    if (highlight >= 0 && !restore) { const el = art.querySelector('.ayah.hl'); if (el) setTimeout(() => el.scrollIntoView({ block: 'center' }), 60); }
  }
  art.addEventListener('click', (e) => {
    const el = e.target.closest('[data-ayah]');
    if (el && text) ayahSheet(+el.dataset.ayah);
  });
  // السحب: إلى اليمين للصفحة التالية (اتجاه تقليب المصحف)، وإلى اليسار للسابقة
  let x0 = null;
  let y0 = 0;
  art.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  art.addEventListener('touchend', (e) => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0;
    const dy = e.changedTouches[0].clientY - y0;
    x0 = null;
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5) { if (dx > 0) next(root); else prev(root); }
  }, { passive: true });
}
export function unmount() { rootRef = null; }

function jumpSheet() {
  openSheet(`<h3 class="sheet-title">انتقل إلى</h3>
    <div class="field"><span>رقم الصفحة (${num(1)}–${num(604)})</span>
      <div class="stepper"><input id="m-page" type="text" inputmode="numeric" value="${num(page)}" aria-label="رقم الصفحة"><button class="btn btn-primary" data-goto>${icon('chevron')} انتقل</button></div></div>
    <div class="field"><span>الجزء</span><div class="juz-chips">${JUZ.map((st, j) => `<button class="chip" data-p="${pageOf(st)}">${num(j + 1)}</button>`).join('')}</div></div>`, {
    onMount: (body, close) => {
      const goto = (p) => { close(); page = Math.min(604, Math.max(1, p)); highlight = -1; show(rootRef); };
      body.querySelector('[data-goto]').addEventListener('click', () => goto(Math.round(parseNum(body.querySelector('#m-page').value)) || 1));
      body.querySelectorAll('[data-p]').forEach((b) => b.addEventListener('click', () => goto(+b.dataset.p)));
    },
  });
}

export const actions = {
  'm-next': () => next(rootRef),
  'm-prev': () => prev(rootRef),
  'm-jump': () => jumpSheet(),
  'm-look-open': (el) => {
    const box = rootRef.querySelector('[data-look]');
    box.hidden = !box.hidden;
    el.setAttribute('aria-expanded', !box.hidden);
    el.classList.toggle('on', !box.hidden);
    if (!box.hidden) drawPanel();
  },
  'm-look': (el) => {
    const { k, v } = el.dataset;
    state.quran[k] = k === 'weight' ? +v : v;
    save();
    applyLook();
    drawPanel();
    const same = rootRef.querySelector(`[data-look] [data-k="${k}"][data-v="${v}"]`);
    if (same) same.focus({ preventScroll: true });
  },
  'm-font': (el) => {
    state.quran.fontSize = Math.max(20, Math.min(44, state.quran.fontSize + +el.dataset.d));
    save();
    rootRef.querySelector('[data-page]').style.fontSize = `${state.quran.fontSize}px`;
  },
};
