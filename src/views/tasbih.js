// التبويب الثالث: المسبحة والخشوع
import { state, save, today } from '../store.js';
import { hasDhikr } from '../encourage.js';
import { rescheduleNotifications } from '../services.js';
import { icon } from '../icons.js';
import { num, esc } from '../text.js';
import { TASBIHAT } from '../data/spirit.js';
import { pageHead, refresh } from './common.js';
import { tapFeedback, openSheet, confirmSheet, toast, dhikrText } from '../ui.js';

const TARGETS = [33, 100, 1000, 0];
let breathing = false;
let breathTimer;
let phaseTimer;

// لقطات ما قبل كل ضغطة في هذه الجلسة، للتراجع عن ضغطة زائدة
const MAX_UNDO = 100;
let taps = [];
const clearTaps = () => { taps = []; };

const current = () => TASBIHAT.find((x) => x.id === state.tasbih.selected) || TASBIHAT[0];

// عقد المسبحة: ٣٣ خرزة حول العدّاد تضيء مع التقدّم. في هدف ٣٣ كل خرزة تسبيحة، وفي غيره نسبة من الهدف
const BEADS = 33;
const POS = Array.from({ length: BEADS }, (_, i) => { const a = ((i + 0.5) / BEADS) * 2 * Math.PI - Math.PI / 2; return [(130 + 117 * Math.cos(a)).toFixed(1), (130 + 117 * Math.sin(a)).toFixed(1)]; });
function strand(frac) {
  const lit = Math.floor(frac * BEADS + 1e-6);
  return `<svg class="ring strand" viewBox="0 0 260 260" aria-hidden="true">${POS.map(([x, y], i) => `<circle class="bd ${i < lit ? 'lit' : ''} ${i === lit - 1 ? 'last' : ''}" cx="${x}" cy="${y}" r="${i === lit - 1 ? 10 : 8.2}"/>`).join('')}</svg>`;
}

function bead() {
  const tb = state.tasbih;
  const frac = tb.target ? tb.count / tb.target : (tb.count % 100) / 100;
  return `${strand(frac)}
    <span class="tb-count" data-tb-count>${num(tb.count)}</span>
    <span class="tb-target" data-tb-target>${tb.target ? `من ${num(tb.target)}` : 'عدّ مفتوح'}</span>`;
}

export function render() {
  const tb = state.tasbih;
  const d = current();
  const h = today();
  return `${pageHead('المسبحة', 'سبّح بقلب حاضر ونفَس هادئ')}
    <button class="tb-select card" data-act="tb-pick">
      <span class="eyebrow">${icon('beads')} التسبيحة</span>
      <b class="tb-text">${esc(dhikrText(d.t))}</b>
      <span class="tb-change">تغيير ${icon('down')}</span>
    </button>
    <p class="tb-virtue">${esc(d.v)} <small>${d.s}</small></p>

    <div class="tb-stage ${breathing ? 'breathing' : ''}">
      <div class="breath-ring"></div>
      <button class="tb-bead" data-tb-tap aria-label="سبّح، العدد الحالي ${num(tb.count)}">${bead()}</button>
      <p class="breath-cue" data-cue>${breathing ? 'شهيق هادئ…' : ''}</p>
    </div>

    <div class="seg" role="radiogroup" aria-label="الهدف">${TARGETS.map((t) => `
      <button class="seg-btn ${tb.target === t ? 'on' : ''}" data-act="tb-target" data-t="${t}" role="radio" aria-checked="${tb.target === t}">${t ? num(t) : '∞'}</button>`).join('')}
    </div>

    <div class="tb-tools">
      <button class="tb-tool" data-act="tb-undo" ${taps.length ? '' : 'disabled'}>${icon('undo')}<small>تراجع</small></button>
      <button class="tb-tool" data-act="tb-reset">${icon('refresh')}<small>تصفير</small></button>
      <button class="tb-tool ${state.settings.sound ? 'on' : ''}" data-act="tb-sound">${icon(state.settings.sound ? 'volume' : 'mute')}<small>الصوت</small></button>
      <button class="tb-tool ${state.settings.haptic ? 'on' : ''}" data-act="tb-haptic">${icon('vibrate')}<small>الاهتزاز</small></button>
      <button class="tb-tool ${breathing ? 'on' : ''}" data-act="tb-breath">${icon('wind')}<small>التنفس</small></button>
    </div>

    <div class="stats3">
      <div><b data-tb-today>${num(h.t)}</b><small>تسبيحات اليوم</small></div>
      <div><b data-tb-total>${num(tb.total)}</b><small>المجموع الكلي</small></div>
      <div><b data-tb-rounds>${num(tb.rounds)}</b><small>دورات مكتملة</small></div>
    </div>
    ${breathing ? '' : '<p class="tap-hint">اضغط على الدائرة للتسبيح، أو فعّل «التنفس» ليعدّ معك مع كل نفَس</p>'}`;
}

function count(root) {
  const tb = state.tasbih;
  const h = today();
  taps.push({ count: tb.count, rounds: tb.rounds, total: tb.total, day: state.progress.date });
  if (taps.length > MAX_UNDO) taps.shift();
  tb.count += 1;
  tb.total += 1;
  const first = !hasDhikr(h);
  h.t += 1;
  if (first) rescheduleNotifications(); // أول ذكر اليوم يؤخّر موعد «العودة»
  let kind = 'tap';
  if (tb.target && tb.count >= tb.target) {
    tb.rounds += 1;
    kind = 'done';
    toast(`أتممت ${num(tb.target)} تسبيحة، تقبّل الله منك`, 'sparkle');
    tb.count = 0;
  } else if (!tb.target && tb.count % 100 === 0) kind = 'item';
  save();
  tapFeedback(kind);
  const b = root.querySelector('[data-tb-tap]');
  b.setAttribute('aria-label', `سبّح، العدد الحالي ${num(tb.count)}`);
  b.innerHTML = bead();
  root.querySelector('[data-act="tb-undo"]').disabled = false;
  b.classList.remove('pulse');
  void b.offsetWidth;
  b.classList.add('pulse');
  root.querySelector('[data-tb-today]').textContent = num(h.t);
  root.querySelector('[data-tb-total]').textContent = num(tb.total);
  root.querySelector('[data-tb-rounds]').textContent = num(tb.rounds);
}

/** يعيد العدّاد وإحصاء اليوم إلى ما قبل آخر ضغطة، حتى لو أتمّت دورة */
export function undoTap() {
  const last = taps.pop();
  if (!last) return false;
  const tb = state.tasbih;
  // استُبدلت البيانات (استيراد أو حذف) بعد هذه الضغطة: اللقطات لم تعد تخصّها
  if (tb.total !== last.total + 1) { clearTaps(); return false; }
  tb.count = last.count;
  tb.rounds = last.rounds;
  tb.total = Math.max(0, tb.total - 1);
  const rec = state.history[last.day];
  if (rec) rec.t = Math.max(0, rec.t - 1);
  save();
  return true;
}

/** تغيير الهدف يُبقي العدّ ما دام أقل من الهدف الجديد؛ ولا يضيع عدّ جارٍ دون سؤال */
async function setTarget(t) {
  const tb = state.tasbih;
  if (t === tb.target) return;
  if (t && tb.count >= t) {
    if (!(await confirmSheet('تغيير الهدف', `وصلت إلى ${num(tb.count)}، وهو أكثر من الهدف الجديد. سيبدأ العدّ من الصفر، وتبقى إحصائياتك محفوظة.`, 'ابدأ من الصفر'))) return;
    tb.count = 0;
  }
  tb.target = t;
  clearTaps();
  save();
  refresh();
}

async function pickDhikr(id) {
  const tb = state.tasbih;
  if (id === tb.selected) return true;
  if (tb.count && !(await confirmSheet('تغيير التسبيحة', `وصلت إلى ${num(tb.count)}. سيبدأ عدّ التسبيحة الجديدة من الصفر، وتبقى إحصائياتك محفوظة.`, 'تغيير'))) return false;
  tb.selected = id;
  tb.count = 0;
  clearTaps();
  save();
  return true;
}

function stopBreath() { clearInterval(breathTimer); clearTimeout(phaseTimer); }

// دورة نفَس كاملة ٨ ثوانٍ: شهيق ٤ ثوانٍ ثم زفير مع الذكر، ويُحسب تسبيح مع كل زفير
function startBreath(root) {
  stopBreath();
  const cue = root.querySelector('[data-cue]');
  const cycle = () => {
    cue.textContent = 'شهيق هادئ…';
    phaseTimer = setTimeout(() => {
      cue.textContent = `زفير: ${current().t}`;
      count(root);
    }, 4000);
  };
  cycle();
  breathTimer = setInterval(cycle, 8000);
}

export function mount(root) {
  root.querySelector('[data-tb-tap]').addEventListener('click', () => count(root));
  if (breathing) startBreath(root);
}
export function unmount() { stopBreath(); }

export const actions = {
  'tb-target': (el) => setTarget(+el.dataset.t),
  'tb-undo': () => { undoTap(); refresh(); },
  'tb-reset': async () => {
    if (!state.tasbih.count) return;
    if (await confirmSheet('تصفير المسبحة', 'سيُصفَّر العدّ الحالي فقط، وتبقى إحصائياتك محفوظة.', 'تصفير')) { state.tasbih.count = 0; clearTaps(); save(); refresh(); }
  },
  'tb-sound': () => { state.settings.sound = !state.settings.sound; save(); refresh(); },
  'tb-haptic': () => { state.settings.haptic = !state.settings.haptic; save(); refresh(); },
  'tb-breath': () => { breathing = !breathing; refresh(); },
  'tb-pick': () => openSheet(`<h3 class="sheet-title">اختر التسبيحة</h3>
    <div class="pick-list">${TASBIHAT.map((d) => `
      <button class="pick ${d.id === state.tasbih.selected ? 'on' : ''}" data-pick="${d.id}">
        <b class="amiri">${esc(dhikrText(d.t))}</b><small>${esc(d.v)}</small>
      </button>`).join('')}</div>`, {
    onMount: (body, close) => body.querySelectorAll('[data-pick]').forEach((b) => b.addEventListener('click', async () => {
      if (!(await pickDhikr(b.dataset.pick))) return;
      close();
      refresh();
    })),
  }),
};
