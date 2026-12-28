// صفحة قراءة الأذكار: وضع الخشوع والتركيز (بطاقة واحدة + حلقة تقدّم) ووضع القائمة الكلاسيكي
import { state, save, doneOf, holdDay, dayKey } from '../store.js';
import { icon } from '../icons.js';
import { num, esc, plural } from '../text.js';
import { CATEGORY_BY_ID } from '../data/adhkar.js';
import { QUICK_BY_ID, QUICK_OF, isCustomQuick } from '../data/quick.js';
import { startReading, beat, stopReading, endReading, hasDhikr, timeLine, nextLine } from '../encourage.js';
import { itemsOf, countOnce, resetCat, catProgress, dayRec, rescheduleNotifications } from '../services.js';
import { ring, refresh } from './common.js';
import { toolsRow } from './dhikr.js';
import { tapFeedback, confirmSheet, toast, dhikrText, applyTheme } from '../ui.js';

export const full = true;
export const tab = 'library';

let catId = '';
let items = [];
let idx = 0;
let advanceTimer;

const META = {
  favorites: { title: 'المفضلة', icon: 'heart', empty: 'لم تحفظ أي ذكر بعد. اضغط على أيقونة القلب في أي ذكر ليظهر هنا.' },
  custom: { title: 'أذكاري الخاصة', icon: 'edit', empty: 'أضف أدعيتك وأذكارك الخاصة، وحدّد عدد تكرارها، وستُحفظ على جهازك.' },
  mywird: { title: 'وردي الخاص', icon: 'edit', empty: 'ابنِ وردك اليومي من أذكار المكتبة، واختر عدد تكرار كل ذكر. هذا ورد شخصي يختاره المستخدم، والأعداد فيه من اختيارك.' },
};
const titleOf = (id) => (CATEGORY_BY_ID[id] || QUICK_BY_ID[id] || META[id]).title;

const totals = () => {
  const total = items.length;
  const done = items.filter((it) => doneOf(it.id) >= it.n).length;
  return { total, done };
};

function header() {
  const { total, done } = totals();
  const s = state.settings;
  const focus = s.readMode === 'focus';
  return `<header class="reader-bar">
    <div class="rb-top">
      <button class="icon-btn" data-act="back" aria-label="رجوع">${icon('back')}</button>
      <div class="rb-title"><b>${titleOf(catId)}</b><small data-rb-count>${num(done)} من ${num(total)} مكتمل</small></div>
      ${catId === 'mywird' ? `<button class="icon-btn" data-act="go" data-to="#/mywird" aria-label="تعديل وردي">${icon('edit')}</button>` : QUICK_BY_ID[catId] ? `<button class="icon-btn" data-act="go" data-to="#/quick/${catId}" aria-label="تخصيص المختارات">${icon('edit')}</button>` : catId === 'custom' ? `<button class="icon-btn" data-act="custom-add" aria-label="إضافة">${icon('plus')}</button>` : `<button class="icon-btn" data-act="r-reset" aria-label="إعادة ضبط العداد">${icon('refresh')}</button>`}
    </div>
    <div class="rb-tools" role="toolbar" aria-label="أدوات القراءة">
      <button class="rt" data-act="r-font" data-d="-2" aria-label="تصغير الخط"><span class="rt-a">A-</span></button>
      <button class="rt" data-act="r-font" data-d="2" aria-label="تكبير الخط"><span class="rt-a">A+</span></button>
      <button class="rt ${s.tashkeel ? 'on' : ''}" data-act="r-tashkeel" aria-pressed="${s.tashkeel}"><span class="rt-a amiri">تَشْ</span><small>التشكيل</small></button>
      <button class="rt" data-act="r-mode">${icon(focus ? 'list' : 'focus')}<small>${focus ? 'القائمة' : 'التركيز'}</small></button>
      ${catId === 'custom' ? '' : `<button class="rt" data-act="r-reset">${icon('refresh')}<small>تصفير</small></button>`}
    </div>
    <div class="reader-progress"><i data-rb-bar style="width:${total ? Math.round((done / total) * 100) : 0}%"></i></div>
  </header>`;
}

function meta(it) {
  return `${it.note ? `<p class="note">${icon('info')} ${esc(num(it.note))}</p>` : ''}
    ${it.v ? `<p class="virtue"><b>الفضل:</b> ${esc(num(it.v))}</p>` : ''}
    ${it.s ? `<p class="source">${esc(num(it.s))}</p>` : ''}`;
}

function counterLabel(it) {
  const left = Math.max(0, it.n - doneOf(it.id));
  return left ? `${num(left)} / ${num(it.n)}` : '✓';
}

/** داخل الدائرة: المتبقي كبيراً، والعدد الكلي تحته، فلا ينكسر السطر مع ١٠٠ */
function bigCount(it) {
  const left = Math.max(0, it.n - doneOf(it.id));
  return left ? `<b>${num(left)}</b><small>من ${num(it.n)}</small>` : '✓';
}

const undone = (from = 0) => items.findIndex((x, j) => j >= from && doneOf(x.id) < x.n);
const short = (t, n = 6) => { const w = dhikrText(t).replace(/\s+/g, ' ').split(' '); return w.length > n ? `${w.slice(0, n).join(' ').replace(/[،,]$/, '')}…` : w.join(' '); };

/** شريط الورد: المنتهي أخضر، ومكانك الآن أعرض بلون الثيم، والباقي خافت */
function trail() {
  if (items.length < 2) return '';
  return `<div class="trail" aria-hidden="true">${items.map((x, j) => `<i class="${j === idx ? 'here' : doneOf(x.id) >= x.n ? 'ok' : ''}"></i>`).join('')}</div>`;
}
function nextHint() {
  const n = undone(idx + 1);
  if (n === -1 || !items.some((x) => doneOf(x.id) > 0)) return 'اضغط على البطاقة أو العداد للتسبيح';
  return `التالي: <span class="amiri">${esc(items[n].h || short(items[n].t))}</span>`;
}

function focusView() {
  const it = items[idx];
  const done = doneOf(it.id);
  const isDone = done >= it.n;
  const editBtn = it.cat === 'custom' ? `<button class="tool" data-act="custom-edit" data-id="${it.id}" aria-label="تعديل">${icon('edit')}</button>` : '';
  return `<div class="focus" data-focus>
    <div class="focus-meta"><span class="chip chip-soft">${it.h ? esc(it.h) : titleOf(catId)}</span><span class="muted">${num(idx + 1)} من ${num(items.length)}</span></div>
    <article class="focus-card ${isDone ? 'done' : ''}" data-tap-zone>
      <p class="dhikr">${esc(dhikrText(it.t))}</p>
      ${meta(it)}
    </article>
    <div class="focus-foot">
      <button class="nav-btn" data-act="r-prev" ${idx === 0 ? 'disabled' : ''} aria-label="السابق">${icon('back')}</button>
      <button class="big-counter ${isDone ? 'done' : ''}" data-tap-zone aria-label="عدّ: ${counterLabel(it)}">
        ${ring(done / it.n, 112, 8)}
        <span class="bc-num" data-big>${bigCount(it)}</span>
      </button>
      <button class="nav-btn" data-act="r-next" ${idx === items.length - 1 ? 'disabled' : ''} aria-label="التالي">${icon('chevron')}</button>
    </div>
    ${trail()}
    <p class="tap-hint">${nextHint()}</p>
    ${toolsRow(`data-id="${it.id}"`, { fav: it.id, extraBtns: editBtn })}
  </div>`;
}

/** في القائمة: المنتهي سطر واحد يُفتح بلمسة، والحالي بإطار و«أنت هنا»، وبعده وسم «التالي» */
function listView() {
  const now = items[idx] && doneOf(items[idx].id) < items[idx].n ? idx : undone();
  const next = now === -1 ? -1 : undone(now + 1);
  return `${catProgress(catId) >= 1 ? doneNote() : ''}<div class="dlist">${items.map((it, i) => {
    const done = doneOf(it.id);
    const isDone = done >= it.n;
    const editBtn = it.cat === 'custom' ? `<button class="tool" data-act="custom-edit" data-id="${it.id}" aria-label="تعديل">${icon('edit')}</button>` : '';
    return `<article class="d-card ${isDone ? 'done' : ''} ${i === now ? 'here' : i === next ? 'upnext' : ''}" data-i="${i}" id="it-${i}">
      <button class="d-fold" data-fold aria-expanded="false"><span class="d-ok">${icon('check')}</span><b class="amiri">${esc(it.h || short(it.t))}</b>${icon('down')}</button>
      <div class="d-body">
      <span class="d-tag" data-tag>${i === now ? 'أنت هنا' : i === next ? 'التالي' : ''}</span>
      ${it.h ? `<h4>${esc(it.h)}</h4>` : ''}
      <p class="dhikr" data-tap-zone>${esc(dhikrText(it.t))}</p>
      ${meta(it)}
      <div class="d-foot">
        <button class="pill-counter ${isDone ? 'done' : ''}" data-tap-zone aria-label="عدّ">
          ${ring(done / it.n, 40, 4)}<span data-count>${counterLabel(it)}</span>
        </button>
        ${toolsRow(`data-id="${it.id}"`, { fav: it.id, extraBtns: editBtn })}
      </div></div>
    </article>`;
  }).join('')}</div>`;
}

/** ينقل علامتي «أنت هنا» و«التالي» دون إعادة رسم القائمة */
function markList(root, now) {
  const next = now === -1 ? -1 : undone(now + 1);
  root.querySelectorAll('.d-card').forEach((c, i) => {
    c.classList.toggle('here', i === now);
    c.classList.toggle('upnext', i === next);
    c.querySelector('[data-tag]').textContent = i === now ? 'أنت هنا' : i === next ? 'التالي' : '';
  });
}
/** يعرض البطاقة في وسط المساحة تحت الشريط العلوي، أو من أولها إن كانت أطول من الشاشة */
function showCard(card, behavior = 'smooth') {
  card.scrollIntoView({ behavior, block: card.offsetHeight > window.innerHeight * 0.55 ? 'start' : 'center' });
}

function doneNote() {
  return `<div class="card done-note"><span class="d-ok">${icon('check')}</span><div><b>تقبّل الله منك</b><p>${[timeLine(catId, esc(titleOf(catId))), nextLine()].filter(Boolean).join('. ')}</p></div></div>`;
}

/** رابط المختارات القصيرة داخل الورد، ورابط الورد الكامل داخل المختارات */
function quickLink() {
  const q = QUICK_BY_ID[catId];
  if (q && catProgress(catId) >= 1) return '';
  if (q) return `<div class="quick-bar"><span>${icon('info')} ${isCustomQuick(catId) ? 'من اختيارك' : 'مختارات قصيرة بنصها وعددها الوارد'}، وليست الورد كله</span><button class="link-btn" data-act="go" data-to="#/quick/${catId}">تخصيص ${icon('chevron')}</button><button class="link-btn" data-act="go" data-to="#/read/${q.of}">فتح الورد الكامل ${icon('chevron')}</button></div>`;
  const s = QUICK_OF[catId];
  if (!s || catProgress(catId) > 0) return ''; // يظهر قبل البدء فقط
  const n = itemsOf(s.id).length;
  return `<div class="quick-bar"><span>${icon('route')} مسافر أو مشغول؟</span><button class="link-btn" data-act="go" data-to="#/read/${s.id}">${s.title} (${plural(n, ['ذكر واحد', 'ذكران', 'أذكار', 'ذكراً'])}) ${icon('chevron')}</button></div>`;
}

const spent = () => { const t = timeLine(catId, titleOf(catId)); return t ? `<p class="done-time">${icon('sun')} ${t}</p>` : ''; };

function quickDone(q) {
  const full = catProgress(q.of) >= 1;
  return `<div class="done-screen">
    <div class="done-glow">${icon('check')}</div>
    <h2>تقبّل الله منك</h2>
    ${spent()}
    <p>أتممت ${q.title}. ${full ? `وأتممت ${titleOf(q.of)} كاملة اليوم.` : `ما قرأته محسوب في «${titleOf(q.of)}»، وتبقى بقيته متاحة متى تيسّر لك.`}</p>
    <div class="row-btns">
      <button class="btn btn-primary" data-act="back">${icon('back')} العودة</button>
      ${full ? '' : `<button class="btn btn-soft" data-act="go" data-to="#/read/${q.of}">فتح الورد الكامل</button>`}
      <button class="btn btn-ghost" data-act="r-review">مراجعة الأذكار</button>
    </div>
  </div>`;
}

function doneScreen() {
  if (QUICK_BY_ID[catId]) return quickDone(QUICK_BY_ID[catId]);
  return `<div class="done-screen">
    <div class="done-glow">${icon('check')}</div>
    <h2>تقبّل الله منك</h2>
    ${spent()}
    <p>${nextLine()}</p>
    <div class="row-btns">
      <button class="btn btn-primary" data-act="back">${icon('back')} العودة</button>
      <button class="btn btn-ghost" data-act="r-review">مراجعة الأذكار</button>
    </div>
  </div>`;
}

let review = false;
let stay = false; // إبقاء الذكر الحالي عند إعادة الرسم (تغيير التشكيل أو الوضع)

export function render(param) {
  const [id, start] = (param || '').split(':');
  if (id !== catId) review = false;
  catId = CATEGORY_BY_ID[id] || QUICK_BY_ID[id] || META[id] ? id : 'morning';
  items = itemsOf(catId);
  if (!items.length) {
    return `${header()}<div class="empty reader-empty">${icon(META[catId] ? META[catId].icon : 'book')}<p>${META[catId] ? META[catId].empty : ''}</p>
      ${catId === 'custom' ? `<button class="btn btn-primary" data-act="custom-add">${icon('plus')} إضافة ذكر جديد</button>` : catId === 'mywird' ? `<button class="btn btn-primary" data-act="go" data-to="#/mywird">${icon('plus')} ابنِ وردك</button>` : ''}</div>`;
  }
  if (stay) { idx = Math.min(idx, items.length - 1); stay = false; } else if (/^\d{1,4}$/.test(start || '')) { idx = Math.min(items.length - 1, Math.max(0, +start)); review = true; } else {
    const first = items.findIndex((it) => doneOf(it.id) < it.n);
    idx = first === -1 ? 0 : first;
  }
  const allDone = catProgress(catId) >= 1;
  const body = allDone && !review && state.settings.readMode === 'focus' ? doneScreen() : state.settings.readMode === 'focus' ? focusView() : listView();
  return `${header()}${quickLink()}<div class="reader-body ${state.settings.readMode}">${body}</div>`;
}

function updateHeader(root) {
  const { total, done } = totals();
  const c = root.querySelector('[data-rb-count]');
  if (c) c.textContent = `${num(done)} من ${num(total)} مكتمل`;
  const b = root.querySelector('[data-rb-bar]');
  if (b) b.style.width = `${Math.round((done / total) * 100)}%`;
}

function tap(root, i, scope) {
  const it = items[i];
  beat(catId);
  const first = !hasDhikr(dayRec(dayKey()));
  const res = countOnce(it, catId);
  if (first && !res.already) rescheduleNotifications(); // عاد إلى الذكر: يُعاد حساب موعد «العودة»
  if (res.already) { if (state.settings.readMode === 'focus' && i < items.length - 1) moveTo(root, i + 1); return; }
  tapFeedback(res.catDone ? 'done' : res.itemDone ? 'item' : 'tap');
  const done = doneOf(it.id);
  scope.querySelectorAll('[data-count]').forEach((el) => { el.textContent = counterLabel(it); });
  scope.querySelectorAll('[data-big]').forEach((el) => { el.innerHTML = bigCount(it); });
  const counter = scope.querySelector('.big-counter, .pill-counter');
  const big = counter.classList.contains('big-counter');
  counter.querySelector('.ring').outerHTML = ring(done / it.n, big ? 112 : 40, big ? 8 : 4);
  counter.classList.remove('pulse');
  void counter.offsetWidth;
  counter.classList.add('pulse');
  updateHeader(root);
  const listMode = state.settings.readMode !== 'focus';
  if (listMode && !res.itemDone && idx !== i) { idx = i; markList(root, i); }
  if (!res.itemDone) return;
  counter.classList.add('done');
  const fc = scope.querySelector('.focus-card');
  if (fc) fc.classList.add('done');
  if (res.catDone) {
    endReading();
    rescheduleNotifications(); // لا تظهر فقاعة اليوم بعد إتمام الأذكار
    clearTimeout(advanceTimer);
    advanceTimer = setTimeout(() => {
      review = false;
      refresh();
      window.scrollTo(0, 0);
    }, 650);
    return;
  }
  clearTimeout(advanceTimer);
  if (listMode) {
    const after = undone(i + 1);
    idx = after === -1 ? undone() : after;
    // مهلة قصيرة ليرى علامة الإتمام قبل أن تُطوى البطاقة
    advanceTimer = setTimeout(() => {
      // كل ما اكتمل، لا هذه وحدها: قد يُتمّ ذكرين متتابعين قبل انقضاء المهلة
      root.querySelectorAll('.d-card').forEach((c, j) => c.classList.toggle('done', doneOf(items[j].id) >= items[j].n));
      markList(root, idx);
      const card = root.querySelector(`#it-${idx}`);
      if (card && state.settings.autoAdvance) showCard(card);
    }, 420);
    return;
  }
  if (!state.settings.autoAdvance) return;
  const next = undone(i + 1);
  advanceTimer = setTimeout(() => moveTo(root, next === -1 ? Math.min(i + 1, items.length - 1) : next), 520);
}

function moveTo(root, i) {
  if (i < 0 || i >= items.length || i === idx) return;
  const dir = i > idx ? 'next' : 'prev';
  idx = i;
  const body = root.querySelector('.reader-body');
  body.innerHTML = focusView();
  body.firstElementChild.classList.add(`slide-${dir}`);
  bindFocus(root);
}

function bindFocus(root) {
  const f = root.querySelector('[data-focus]');
  if (!f) return;
  f.addEventListener('click', (e) => {
    if (!e.target.closest('[data-tap-zone]') || e.target.closest('[data-act]')) return;
    tap(root, idx, f);
  });
  // السحب الأفقي للتنقل بين الأذكار
  let x0 = null;
  f.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
  f.addEventListener('touchend', (e) => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0;
    x0 = null;
    if (Math.abs(dx) > 70) moveTo(root, dx > 0 ? idx + 1 : idx - 1);
  }, { passive: true });
}

let rootRef;
const resumeReading = () => { if (items.length && catProgress(catId) < 1) startReading(); else endReading(); };
export function mount(root, param, { restore } = {}) {
  rootRef = root;
  // ورد مفتوح عند منتصف الليل يُكمل ليوم بدايته
  holdDay(true);
  resumeReading();
  bindFocus(root);
  const list = root.querySelector('.dlist');
  if (list) {
    list.addEventListener('click', (e) => {
      const fold = e.target.closest('[data-fold]');
      if (fold) { const open = fold.closest('.d-card').classList.toggle('open'); fold.setAttribute('aria-expanded', open); return; }
      if (!e.target.closest('[data-tap-zone]') || e.target.closest('[data-act]')) return;
      const card = e.target.closest('.d-card');
      tap(root, +card.dataset.i, card);
    });
    // من نتيجة بحث: الذكر المطلوب مفتوحاً. وإلا فمكانك في الورد إن كنت بدأته
    const start = (param || '').split(':')[1];
    const card = root.querySelector(`#it-${idx}`);
    if (card && !restore && (start || (idx > 0 && catProgress(catId) < 1))) { if (start) card.classList.add('open'); setTimeout(() => showCard(card, 'auto'), 60); }
  }
}
export function unmount() { clearTimeout(advanceTimer); stopReading(catId); }
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('visibilitychange', () => {
    if (!rootRef || !rootRef.querySelector('.reader-body')) return;
    if (document.hidden) stopReading(catId); else resumeReading();
  });
}

export const actions = {
  'r-font': (el) => {
    state.settings.fontSize = Math.max(18, Math.min(44, state.settings.fontSize + +el.dataset.d));
    save();
    applyTheme();
  },
  'r-tashkeel': () => { state.settings.tashkeel = !state.settings.tashkeel; stay = true; save(); refresh(); },
  'r-mode': () => { state.settings.readMode = state.settings.readMode === 'focus' ? 'list' : 'focus'; review = true; stay = true; save(); refresh(); },
  'r-prev': () => moveTo(rootRef, idx - 1),
  'r-next': () => moveTo(rootRef, idx + 1),
  'r-review': () => { review = true; idx = 0; rootRef.querySelector('.reader-body').innerHTML = focusView(); bindFocus(rootRef); },
  'r-reset': async () => {
    if (!(await confirmSheet('إعادة ضبط العداد', `سيُصفَّر عدّاد «${titleOf(catId)}» لتبدأ من جديد، ويبقى ما أتممته محفوظاً في «رحلتي».${catId === 'favorites' || catId === 'mywird' || QUICK_BY_ID[catId] ? ' هذه الأذكار مشتركة مع أورادها الأصلية، فيُصفَّر عدّها هناك أيضاً.' : ''}`, 'تصفير'))) return;
    resetCat(catId);
    review = false;
    toast('تم تصفير العداد', 'refresh');
    refresh();
  },
};
