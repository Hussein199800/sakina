// العبارات الدورية: اختيار العبارات والفاصل وساعات الهدوء وشكل البطاقة، مع معاينة حيّة
import { state, save } from '../store.js';
import { icon } from '../icons.js';
import { num, esc, normalize, plural } from '../text.js';
import { CATEGORIES } from '../data/adhkar.js';
import { PHRASE_IDS, EVERY, PHRASE_COLORS, SIDE, SHAPES, fontOf, everyLabel, secondsOf, widthOf, OWN_LABEL, phraseList, phraseItem, inPhrases, togglePhrase, phraseConfig } from '../phrases.js';
import { applyPhrases } from '../services.js';
import { fullHead, refresh, pickRow } from './common.js';
import { timeButton, pickTime } from './pickers.js';
import { openSheet, toast } from '../ui.js';
import { slider, bindSlider } from './slider.js';
import { overlaySupported, overlayGranted, showPhraseNow } from '../native.js';
import { askOverlay } from './reminders.js';

export const full = true;
export const tab = 'more';

const P = () => state.settings.phrases;
const sw = (on, act, extra = '') => `<button class="switch ${on ? 'on' : ''}" role="switch" aria-checked="${on}" data-act="${act}" ${extra}><i></i></button>`;
const pct = (v) => `${num(Math.round(v))}٪`;
let shown = 0;

const secs = (n) => plural(n, ['ثانية', 'ثانيتان', 'ثوانٍ', 'ثانية']);
const current = () => { const l = phraseList(); return l[shown % Math.max(1, l.length)] || { t: 'اختر عبارة واحدة على الأقل', s: '' }; };

/** شاشة هاتف مصغّرة (٣٩٠×٨٠٠) تُسحب فيها البطاقة إلى مكانها */
const SCREEN = { w: 390, h: 800, k: 0.52 };
function preview() {
  const it = current();
  const c = PHRASE_COLORS[P().color];
  return `<div class="phone" data-phone><div class="phone-in" style="transform:scale(${SCREEN.k})">
      <div class="ph-card" data-ph-card tabindex="0" role="group" aria-label="بطاقة العبارة: اسحبها، أو حرّكها بالأسهم" style="--phbg:${c.bg};color:${c.ink};border-color:${c.accent}">
      <span class="ph-x" aria-hidden="true">✕</span>
      <p>${esc(it.t)}</p>${it.s ? `<small style="color:${c.accent}">${esc(num(it.s))}</small>` : ''}</div></div></div>`;
}

/** يطبّق الشكل والحجم والشفافية والموضع على المعاينة، بالقواعد نفسها في PhraseCard.java */
function layout(root) {
  const card = root.querySelector('[data-ph-card]');
  if (!card) return;
  const p = P();
  // الخط المكبّر أو الشاشة الضيقة: يصغر الهاتف وتنزل الأشكال تحته
  const box = root.querySelector('.ph-design');
  const room = box.clientWidth;
  const k = Math.min(SCREEN.k, (room - 20) / SCREEN.w);
  box.classList.toggle('tight', room < 300);
  const phone = root.querySelector('[data-phone]');
  phone.style.width = `${Math.round(SCREEN.w * k)}px`;
  phone.style.height = `${Math.round(SCREEN.h * k)}px`;
  phone.firstElementChild.style.transform = `scale(${k})`;
  const text = current().t;
  let shape = p.shape;
  card.querySelector('p').style.fontSize = `${fontOf(p.side)}px`;
  if (shape === 'circle') {
    card.className = 'ph-card s-circle';
    let d = p.side;
    const need = () => { card.style.width = `${d}px`; card.style.height = 'auto'; card.style.minHeight = '0'; return card.offsetHeight; };
    while (d <= 300 && need() > d * 0.76) d += 10;
    if (d > 300) shape = 'square'; else card.style.height = `${d}px`;
  }
  if (shape !== 'circle') {
    const w = widthOf(text, { ...p, shape });
    card.className = `ph-card s-${shape}`;
    card.style.width = `${w}px`;
    card.style.height = 'auto';
    card.style.minHeight = shape === 'square' ? `${p.side}px` : '0';
  }
  card.style.setProperty('--pha', `${p.alpha}%`);
  card.style.background = hexA(PHRASE_COLORS[p.color].bg, p.alpha / 100);
  card.style.textShadow = p.alpha < 100 ? `0 0 4px ${PHRASE_COLORS[p.color].bg}` : 'none';
  place(card, p.x, p.y);
}
const hexA = (h, a) => `rgba(${parseInt(h.slice(1, 3), 16)},${parseInt(h.slice(3, 5), 16)},${parseInt(h.slice(5, 7), 16)},${a})`;
function place(card, x, y) {
  card.style.left = `${(SCREEN.w - card.offsetWidth) * x / 100}px`;
  card.style.top = `${Math.max(0, SCREEN.h - card.offsetHeight) * y / 100}px`;
}
const keep = async () => { save(); await applyPhrases(); };

function bindDrag(root) {
  const card = root.querySelector('[data-ph-card]');
  const phone = root.querySelector('[data-phone]');
  let from = null;
  const clamp = (v) => Math.max(0, Math.min(100, Math.round(v)));
  // قرب المنتصف تلتصق البطاقة به، فيسهل توسيطها
  const snap = (v) => (Math.abs(v - 50) < 4 ? 50 : v);
  const move = (x, y) => {
    P().x = clamp(x);
    P().y = clamp(y);
    phone.classList.toggle('mid-x', P().x === 50);
    phone.classList.toggle('mid-y', P().y === 50);
    place(card, P().x, P().y);
  };
  card.addEventListener('pointerdown', (e) => {
    from = { px: e.clientX, py: e.clientY, x: P().x, y: P().y };
    card.setPointerCapture(e.pointerId);
    phone.classList.add('drag');
  });
  card.addEventListener('pointermove', (e) => {
    if (!from) return;
    // النسبة من عرض الشاشة المصغّرة كما تُرى، فلا يتأثر السحب بتكبير الخط
    const r = phone.getBoundingClientRect();
    const dx = (e.clientX - from.px) / r.width * SCREEN.w;
    const dy = (e.clientY - from.py) / r.height * SCREEN.h;
    move(snap(from.x + dx / Math.max(1, SCREEN.w - card.offsetWidth) * 100), snap(from.y + dy / Math.max(1, SCREEN.h - card.offsetHeight) * 100));
  });
  const end = () => { if (!from) return; from = null; phone.classList.remove('drag', 'mid-x', 'mid-y'); keep(); };
  card.addEventListener('pointerup', end);
  card.addEventListener('pointercancel', end);
  card.addEventListener('keydown', (e) => {
    const d = { ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, -5], ArrowDown: [0, 5] }[e.key];
    if (!d) return;
    e.preventDefault();
    move(P().x + d[0], P().y + d[1]);
    keep();
  });
}

const shapes = () => `<div class="ph-shapes" role="group" aria-label="شكل البطاقة">${Object.keys(SHAPES).map((k) => `<button class="ph-shape ${P().shape === k ? 'on' : ''}" data-act="ph-set" data-k="shape" data-v="${k}" aria-pressed="${P().shape === k}"><i class="g-${k}"></i><small>${SHAPES[k]}</small></button>`).join('')}</div>`;
const paceLabel = () => secs(secondsOf(current().t, P().pace));

/** ما اختاره المستخدم من خارج الاقتراحات أولاً، ثم الاقتراحات في مكانها حتى لا تقفز القائمة */
const rows = () => P().picks.filter((id) => PHRASE_IDS.indexOf(id) === -1).concat(PHRASE_IDS)
  .map((id) => [id, phraseItem(id)]).filter(([, it]) => it)
  .map(([id, it]) => pickRow({ act: 'ph-pick', id, on: inPhrases(id), t: it.t, s: it.s })).join('');

export function render() {
  const p = P();
  const n = phraseList().length;
  return `${fullHead('عبارات دورية', 'ذكر أو دعاء قصير يمرّ أمامك ثم يختفي')}
    ${overlaySupported ? '' : `<p class="note">${icon('info')} تظهر البطاقة فوق التطبيقات في تطبيق أندرويد فقط. يمكنك هنا إعدادها ومعاينتها.</p>`}
    <p class="note warn" data-ph-perm hidden></p>
    <section class="card set-card">
      <div class="set-row"><span class="set-ic">${icon('sparkle')}</span><div class="set-txt"><b>إظهار العبارات</b><small>بطاقة صامتة تبقى بقدر قراءتها ثم تختفي</small></div>${sw(p.on, 'ph-toggle')}</div>
      ${slider({ id: 'every', label: 'تظهر كل', value: everyLabel(p.every), min: 0, max: EVERY.length - 1, at: Math.max(0, EVERY.indexOf(p.every)), from: everyLabel(EVERY[0]), to: everyLabel(EVERY[EVERY.length - 1]) })}
      <div class="set-row"><span class="set-ic">${icon('moon')}</span><div class="set-txt"><b>ساعات الهدوء</b><small>لا تظهر العبارات فيها</small></div>${sw(p.quiet.on, 'ph-quiet')}</div>
      ${p.quiet.on ? `<div class="quiet-row"><span>من</span>${timeButton(p.quiet.from, 'data-act="ph-time" data-k="from"')}<span>إلى</span>${timeButton(p.quiet.to, 'data-act="ph-time" data-k="to"')}</div>` : ''}
      <p class="muted small">إن حان الموعد والهاتف مغلق ظهرت عبارة واحدة عند فتحه. ولا تظهر قرب وقت الصلاة ولا فوق فقاعة الورد.</p>
    </section>

    <section class="card set-card">
      <h2 class="set-title">${icon('palette')} شكل البطاقة</h2>
      <div class="ph-design">${preview()}${shapes()}</div>
      <p class="muted small center">اسحب البطاقة إلى المكان الذي تريده${n > 1 ? ' · <button class="link-btn" data-act="ph-next">عبارة أخرى</button>' : ''}</p>
      ${slider({ id: 'side', label: 'الحجم', value: pct(p.side / 1.5), min: SIDE.min, max: SIDE.max, step: SIDE.step, at: p.side, from: 'أصغر', to: 'أكبر' })}
      ${slider({ id: 'alpha', label: 'لون الخلفية', value: pct(p.alpha), min: 50, max: 100, step: 5, at: p.alpha, from: 'شفاف', to: 'كامل' })}
      ${slider({ id: 'pace', label: 'تبقى هذه العبارة', value: paceLabel(), min: 60, max: 200, step: 10, at: p.pace, from: 'قراءة سريعة', to: 'على مهل' })}
      <div class="field"><span>اللون</span><div class="cd-bgs">${Object.keys(PHRASE_COLORS).map((k) => { const c = PHRASE_COLORS[k]; return `<button class="cd-bg ${p.color === k ? 'on' : ''}" data-act="ph-set" data-k="color" data-v="${k}" style="background:${c.bg}" aria-label="${c.label}" aria-pressed="${p.color === k}"><span style="color:${c.accent}">${icon('check')}</span></button>`; }).join('')}</div></div>
      ${overlaySupported ? `<button class="btn btn-soft wide" data-act="ph-test">${icon('sparkle')} جرّبها على الشاشة الآن</button>` : ''}
    </section>

    <section class="card set-card">
      <h2 class="set-title">${icon('list')} العبارات <span class="muted small">(${num(n)} مختارة)</span></h2>
      <p class="muted small">وزر ${icon('phrase')} تحت أي ذكر في التطبيق يضيفه هنا مباشرة.</p>
      <div class="ph-list">${p.own.map((o) => `<div class="ph-item own"><div><b class="amiri">${esc(o.t)}</b><small>${OWN_LABEL}</small></div><button class="icon-btn" data-act="ph-del" data-id="${o.id}" aria-label="حذف العبارة">${icon('trash')}</button></div>`).join('')}
        ${rows()}</div>
      <button class="btn btn-primary wide" data-act="ph-all">${icon('search')} اختر من كل الأذكار</button>
      <button class="btn btn-soft wide" data-act="ph-add">${icon('plus')} أضف عبارة من كتابتك</button>
    </section>`;
}

export function mount(root) {
  // أثناء السحب تتغير القيمة والمعاينة فقط، ويُحفظ الاختيار ويُجدول عند رفع الإصبع
  bindSlider(root, 'every', (i) => everyLabel(EVERY[i]), async (i) => { P().every = EVERY[i]; await keep(); });
  bindSlider(root, 'side', (v) => { P().side = v; layout(root); return pct(v / 1.5); }, keep);
  bindSlider(root, 'alpha', (v) => { P().alpha = v; layout(root); return pct(v); }, keep);
  bindSlider(root, 'pace', (v) => { P().pace = v; return paceLabel(); }, keep);
  layout(root);
  bindDrag(root);
  if (!overlaySupported || !P().on) return;
  overlayGranted().then((ok) => {
    const el = root.querySelector('[data-ph-perm]');
    if (ok || !el) return;
    el.hidden = false;
    el.innerHTML = `${icon('info')} العبارات مفعّلة لكنها لن تظهر: إذن «الظهور فوق التطبيقات» غير ممنوح. <button class="link-btn" data-act="ph-grant">منح الإذن</button>`;
  });
}

const commit = async () => { await keep(); refresh(); };
function toggled(id) {
  const r = togglePhrase(id);
  if (r === 'last') toast('اترك عبارة واحدة على الأقل، أو أوقف العبارات', 'info');
  if (r === 'full') toast(`${num(100)} عبارة على الأكثر`, 'info');
  return r === 'added' || r === 'removed';
}

export const actions = {
  'ph-toggle': async () => {
    const p = P();
    if (p.on) { p.on = false; await commit(); return; }
    if (!phraseList().length) { toast('اختر عبارة واحدة على الأقل', 'info'); return; }
    if (overlaySupported && !(await overlayGranted())) { askOverlay('phrases'); return; }
    p.on = true;
    await commit();
    toast(overlaySupported ? 'فُعّلت العبارات الدورية' : 'حُفظ الاختيار، ويعمل في تطبيق أندرويد', 'sparkle');
  },
  'ph-grant': () => askOverlay('phrases'),
  'ph-set': async (el) => { const { k, v } = el.dataset; P()[k] = v; await commit(); },
  'ph-quiet': async () => { P().quiet.on = !P().quiet.on; await commit(); },
  'ph-time': async (el) => {
    const v = await pickTime(P().quiet[el.dataset.k], el.dataset.k === 'from' ? 'بداية ساعات الهدوء' : 'نهاية ساعات الهدوء');
    if (v) { P().quiet[el.dataset.k] = v; await commit(); }
  },
  'ph-next': () => { shown += 1; refresh(); },
  'ph-pick': async (el) => { if (toggled(el.dataset.id)) await commit(); },
  'ph-all': () => {
    const all = [].concat(...CATEGORIES.map((c) => c.items.map((it) => ({ id: it.id, h: c.title, it: phraseItem(it.id), key: normalize(`${c.title} ${it.h || ''} ${it.t}`) }))))
      .concat(state.custom.map((c) => ({ id: c.id, h: 'أذكاري الخاصة', it: phraseItem(c.id), key: normalize(c.t) })))
      .filter((x) => x.it);
    openSheet(`<h3 class="sheet-title">كل الأذكار</h3>
      <label class="search in-sheet">${icon('search')}<input type="search" placeholder="ابحث، أو اكتب اسم الورد مثل: الصباح" data-q></label>
      <div class="ph-list" data-list></div>
      <p class="muted small">الأذكار الأطول من أن تتسع لها البطاقة غير معروضة هنا.</p>`, {
      cls: 'sheet-tall',
      onClose: commit,
      onMount: (body) => {
        const box = body.querySelector('[data-list]');
        const draw = (q) => {
          const words = normalize(q).split(' ').filter(Boolean);
          box.innerHTML = all.filter((x) => words.every((w) => x.key.indexOf(w) !== -1))
            .map((x) => pickRow({ act: '', id: x.id, on: inPhrases(x.id), h: x.h, t: x.it.t, s: x.it.s })).join('') || '<p class="muted center">لا نتائج</p>';
        };
        draw('');
        body.querySelector('[data-q]').addEventListener('input', (e) => draw(e.target.value));
        box.addEventListener('click', (e) => {
          const b = e.target.closest('[data-id]');
          if (!b || !toggled(b.dataset.id)) return;
          b.classList.toggle('on', inPhrases(b.dataset.id));
          b.setAttribute('aria-checked', inPhrases(b.dataset.id));
        });
      },
    });
  },
  'ph-del': async (el) => {
    const p = P();
    p.own = p.own.filter((o) => o.id !== el.dataset.id);
    if (!phraseList().length) p.on = false;
    await commit();
  },
  'ph-add': () => {
    if (P().own.length >= 30) { toast('ثلاثون عبارة على الأكثر', 'info'); return; }
    openSheet(`<h3 class="sheet-title">عبارة من كتابتك</h3>
      <label class="field"><span>النص</span><textarea id="ph-text" rows="3" maxlength="140" placeholder="دعاء أو تذكير قصير"></textarea></label>
      <p class="muted small">تظهر على البطاقة بعلامة «${OWN_LABEL}» حتى لا تختلط بالمأثور.</p>
      <div class="row-btns"><button class="btn btn-primary" data-ok>${icon('check')} إضافة</button><button class="btn btn-ghost" data-close>إلغاء</button></div>`, {
      onMount: (body, close) => body.querySelector('[data-ok]').addEventListener('click', () => {
        const t = body.querySelector('#ph-text').value.replace(/\s+/g, ' ').trim();
        if (!t) { toast('اكتب العبارة أولاً', 'info'); return; }
        P().own.unshift({ id: `ph-${Date.now().toString(36)}`, t });
        close();
        commit();
      }),
    });
  },
  'ph-test': async () => {
    const cfg = phraseConfig();
    if (!cfg.list.length) { toast('اختر عبارة واحدة على الأقل', 'info'); return; }
    if (!(await showPhraseNow({ ...cfg, ...cfg.list[shown % cfg.list.length], list: [] }))) askOverlay('phrases');
  },
};
