// الحفظ والمراجعة: «مراجعة اليوم»، ومقاطعي، وشاشة المراجعة (إخفاء الآيات ثم كشفها ثم التقييم)
import { state } from '../store.js';
import { icon } from '../icons.js';
import { num, plural, daysLabel, parseNum } from '../text.js';
import { SURAS } from '../data/quran-meta.js';
import { suraName, indexOf, pageOf, loadText, ayahOnly } from '../quran.js';
import { dueList, byId, isDue, addHifz, grade, removeHifz, daysBetween } from '../hifz.js';
import { dayKey } from '../store.js';
import { fullHead, refresh, go } from './common.js';
import { openSheet, toast, confirmSheet, tapFeedback } from '../ui.js';

export const full = true;
export const tab = 'quran';

const ayat = (n) => plural(n, ['آية واحدة', 'آيتان', 'آيات', 'آية']);
const rangeText = (h) => (h.from === 1 && h.to === SURAS[h.s - 1][1] ? `كاملة · ${ayat(h.to)}` : h.from === h.to ? `الآية ${num(h.from)}` : `الآيات ${num(h.from)}–${num(h.to)}`);
export function dueText(h) {
  const n = daysBetween(dayKey(), h.due);
  if (n <= 0) return h.last ? 'مراجعتها اليوم' : 'ابدأ بأول مراجعة';
  return n === 1 ? 'المراجعة القادمة غداً' : `المراجعة القادمة بعد ${plural(n, ['يوم', 'يومين', 'أيام', 'يوماً'])}`;
}

const row = (h) => `<div class="sura-row mark-row">
  <button class="mark-go" data-act="go" data-to="#/hifz/${h.id}"><span class="sura-num">${num(h.s)}</span>
    <span class="sura-txt"><b>سورة ${suraName(h.s)}</b><small>${rangeText(h)}</small><small class="${isDue(h) ? 'hz-due' : ''}">${dueText(h)}</small></span></button>
  <button class="icon-btn sm" data-act="hz-del" data-id="${h.id}" aria-label="حذف سورة ${suraName(h.s)} ${rangeText(h)} من الحفظ">${icon('trash')}</button></div>`;

// حالة شاشة المراجعة (لا تُحفظ): الآيات المكشوفة
let open = { id: '', shown: new Set() };

function listView() {
  const due = dueList();
  const rest = state.hifz.filter((h) => !isDue(h)).sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : a.s - b.s || a.from - b.from));
  const extra = `<button class="icon-btn" data-act="hz-add" aria-label="إضافة مقطع">${icon('plus')}</button>`;
  if (!state.hifz.length) {
    return `${fullHead('الحفظ والمراجعة', 'راجع ما تحفظه قبل أن يتفلّت')}
      <div class="empty">${icon('book')}<p>أضف أول مقطع تحفظه</p><small>اختر سورة أو آيات منها. تراجعها غيباً ثم تكشفها، وتقيّم نفسك، فنحدد لك موعد المراجعة التالية.</small></div>
      <button class="btn btn-primary wide" data-act="hz-add">${icon('plus')} أضف مقطعاً</button>${help()}`;
  }
  return `${fullHead('الحفظ والمراجعة', 'راجع ما تحفظه قبل أن يتفلّت', extra)}
    <section class="block"><div class="block-head"><h2>مراجعة اليوم</h2><span class="muted">${due.length ? plural(due.length, ['مقطع واحد', 'مقطعان', 'مقاطع', 'مقطعاً']) : ''}</span></div>
      ${due.length ? `<div class="sura-list">${due.map(row).join('')}</div><button class="btn btn-primary wide hz-start" data-act="go" data-to="#/hifz/${due[0].id}">${icon('book')} ابدأ المراجعة</button>`
    : `<div class="card hz-none">${icon('check')}<p>لا مراجعة مستحقة اليوم. ${rest.length ? dueText(rest[0]) : ''}</p></div>`}</section>
    ${rest.length ? `<section class="block"><div class="block-head"><h2>بقية مقاطعي</h2></div><div class="sura-list">${rest.map(row).join('')}</div></section>` : ''}
    <button class="btn btn-soft wide" data-act="hz-add">${icon('plus')} أضف مقطعاً</button>${help()}`;
}
const help = () => `<p class="muted small center hz-help">المواعيد: بعد يوم، ثم ${num(3)} أيام، ثم ${num(7)}، ثم ${num(14)}، ثم كل ${daysLabel(30)}. إذا اخترت «بحاجة إلى مراجعة» عاد المقطع إلى الغد. القسم مستقل عن الختمة، ولا يُسجَّل شيء بمجرد فتحه.</p>`;

export function render(param) {
  const h = param && byId(param);
  if (!h) return listView();
  if (open.id !== h.id) open = { id: h.id, shown: new Set() };
  return `${fullHead(`سورة ${suraName(h.s)}`, rangeText(h), `<button class="icon-btn" data-act="go" data-to="#/mushaf/${pageOf(indexOf(h.s, h.from))}:${indexOf(h.s, h.from)}" aria-label="افتح في المصحف">${icon('book')}</button>`)}
    <p class="note">${icon('info')} اقرأ من حفظك أولاً، ثم اضغط على الآية لتكشفها وتتأكد.</p>
    <section class="card hz-card" data-hz><div class="mushaf-loading"><span class="spinner"></span></div></section>
    <div class="row-btns hz-tools"><button class="btn btn-soft" data-act="hz-all">${icon('focus')} كشف الكل</button><button class="btn btn-ghost" data-act="hz-hide">${icon('refresh')} إخفاء الكل</button></div>
    <section class="card hz-grade"><b>كيف كان حفظك؟</b><p class="muted small">${isDue(h) ? 'تقييمك يحدد موعد المراجعة التالية.' : `${dueText(h)}. هذه مراجعة إضافية لا تغيّر الموعد، إلا إذا احتجت إلى إعادتها.`}</p>
      <div class="row-btns"><button class="btn btn-primary" data-act="hz-grade" data-g="1">${icon('check')} أتقنت</button><button class="btn btn-soft" data-act="hz-grade" data-g="0">${icon('refresh')} بحاجة إلى مراجعة</button></div></section>`;
}

function paint(root, h, text) {
  const box = root.querySelector('[data-hz]');
  if (!box) return;
  let html = '';
  for (let a = h.from; a <= h.to; a++) {
    const on = open.shown.has(a);
    html += `<button class="hz-ayah ${on ? 'on' : ''}" data-act="hz-show" data-a="${a}" aria-expanded="${on}" ${on ? '' : `aria-label="الآية ${num(a)} مخفية، اضغط لكشفها"`}><span class="hz-n">${num(a)}</span>${on ? `<span class="quran-text">${ayahOnly(text, indexOf(h.s, a))}</span>` : '<span class="hz-mask"><i></i><i></i></span>'}</button>`;
  }
  box.innerHTML = html;
}

let ctx = null;
export function mount(root, param) {
  const h = param && byId(param);
  if (!h) { ctx = null; return; }
  const mine = ctx = { root, h, text: null };
  loadText().then((t) => { if (ctx === mine) { mine.text = t; paint(root, h, t); } })
    .catch(() => { if (ctx === mine) root.querySelector('[data-hz]').innerHTML = `<div class="empty">${icon('info')}<p>تعذّر تحميل نص المصحف</p></div>`; });
}
export function unmount() {
  ctx = null;
  // تبقى الآيات المكشوفة عند إعادة الرسم في المكان، وتُخفى عند المغادرة
  if (window.location.hash !== `#/hifz/${open.id}`) open = { id: '', shown: new Set() };
}

function addSheet() {
  let s = 1;
  openSheet(`<h3 class="sheet-title">مقطع جديد للحفظ</h3>
    <label class="field"><span>السورة</span><select id="hz-s">${SURAS.map((x, i) => `<option value="${i + 1}">${num(i + 1)}. ${x[0]}</option>`).join('')}</select></label>
    <div class="hz-range"><label class="field"><span>من الآية</span><input id="hz-from" type="text" inputmode="numeric"></label><label class="field"><span>إلى الآية</span><input id="hz-to" type="text" inputmode="numeric"></label></div>
    <p class="muted small" data-hz-info></p>
    <div class="row-btns"><button class="btn btn-primary" data-ok>${icon('check')} إضافة</button><button class="btn btn-ghost" data-close>إلغاء</button></div>`, {
    onMount: (body, close) => {
      const sel = body.querySelector('#hz-s');
      const f = body.querySelector('#hz-from');
      const t = body.querySelector('#hz-to');
      const fill = () => {
        s = +sel.value;
        f.value = num(1);
        t.value = num(SURAS[s - 1][1]);
        body.querySelector('[data-hz-info]').textContent = `سورة ${suraName(s)}: ${ayat(SURAS[s - 1][1])}. المقاطع القصيرة أسهل في المراجعة.`;
      };
      sel.addEventListener('change', fill);
      fill();
      body.querySelector('[data-ok]').addEventListener('click', () => {
        const r = addHifz(s, Math.round(parseNum(f.value)), Math.round(parseNum(t.value)));
        if (r === 'range') { toast(`اختر آيات بين ${num(1)} و${num(SURAS[s - 1][1])}`, 'info'); return; }
        if (r === 'exists') { toast('هذا المقطع موجود في قائمتك', 'info'); return; }
        if (r === 'full') { toast('بلغت الحد الأعلى للمقاطع', 'info'); return; }
        close();
        toast('أُضيف المقطع إلى مراجعة اليوم', 'book');
        refresh();
      });
    },
  });
}

export const actions = {
  'hz-add': addSheet,
  'hz-del': async (el) => {
    const h = byId(el.dataset.id);
    if (!h || !(await confirmSheet('حذف المقطع', `ستُحذف سورة ${suraName(h.s)} (${rangeText(h)}) ومواعيد مراجعتها.`, 'حذف', true))) return;
    removeHifz(h.id);
    refresh();
  },
  'hz-show': (el) => {
    if (!ctx || !ctx.text) return;
    const a = +el.dataset.a;
    if (open.shown.has(a)) open.shown.delete(a); else open.shown.add(a);
    paint(ctx.root, ctx.h, ctx.text);
    const b = ctx.root.querySelector(`[data-a="${a}"]`);
    if (b) b.focus({ preventScroll: true });
  },
  'hz-all': () => { if (ctx && ctx.text) { for (let a = ctx.h.from; a <= ctx.h.to; a++) open.shown.add(a); paint(ctx.root, ctx.h, ctx.text); } },
  'hz-hide': () => { if (ctx && ctx.text) { open.shown.clear(); paint(ctx.root, ctx.h, ctx.text); } },
  'hz-grade': (el) => {
    if (!ctx) return;
    const h = ctx.h;
    grade(h, el.dataset.g === '1');
    tapFeedback('item');
    toast(dueText(h), 'calendar');
    const next = dueList().find((x) => x.id !== h.id);
    if (next) location.replace(`#/hifz/${next.id}`); else if (history.length > 1) history.back(); else go('#/hifz');
  },
};
