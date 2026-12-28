// العبارات الدورية: اختيار العبارات والفاصل وساعات الهدوء وشكل البطاقة، مع معاينة حيّة
import { state, save } from '../store.js';
import { icon } from '../icons.js';
import { num, esc } from '../text.js';
import { ITEM_BY_ID } from '../data/adhkar.js';
import { PHRASE_IDS, EVERY, PHRASE_COLORS, SIDE, fontOf, everyLabel, PHRASE_POS, OWN_LABEL, phraseList, phraseConfig } from '../phrases.js';
import { applyPhrases } from '../services.js';
import { fullHead, refresh } from './common.js';
import { timeButton, pickTime } from './pickers.js';
import { openSheet, toast } from '../ui.js';
import { slider, bindSlider } from './slider.js';
import { overlaySupported, overlayGranted, showPhraseNow } from '../native.js';
import { askOverlay } from './reminders.js';

export const full = true;
export const tab = 'more';

const P = () => state.settings.phrases;
const sw = (on, act, extra = '') => `<button class="switch ${on ? 'on' : ''}" role="switch" aria-checked="${on}" data-act="${act}" ${extra}><i></i></button>`;
const sideLabel = (v) => `${num(Math.round((v / 150) * 100))}٪`;
let shown = 0;

function preview() {
  const list = phraseList();
  const it = list[shown % Math.max(1, list.length)] || { t: 'اختر عبارة واحدة على الأقل', s: '' };
  const c = PHRASE_COLORS[P().color];
  return `<div class="ph-stage pos-${P().pos}"><div class="ph-card" style="background:${c.bg};color:${c.ink};border-color:${c.accent};width:${P().side}px;min-height:${P().side}px">
      <span class="ph-x" aria-hidden="true">✕</span>
      <p style="font-size:${fontOf(P().side)}px">${esc(it.t)}</p>${it.s ? `<small style="color:${c.accent}">${esc(num(it.s))}</small>` : ''}</div></div>`;
}

const seg = (k, opts) => `<div class="seg">${opts.map(([v, l]) => `<button class="seg-btn ${String(P()[k]) === String(v) ? 'on' : ''}" data-act="ph-set" data-k="${k}" data-v="${v}" aria-pressed="${String(P()[k]) === String(v)}">${l}</button>`).join('')}</div>`;

export function render() {
  const p = P();
  const n = phraseList().length;
  return `${fullHead('عبارات دورية', 'ذكر أو دعاء قصير يمرّ أمامك ثم يختفي')}
    ${overlaySupported ? '' : `<p class="note">${icon('info')} تظهر البطاقة فوق التطبيقات في تطبيق أندرويد فقط. يمكنك هنا إعدادها ومعاينتها.</p>`}
    <p class="note warn" data-ph-perm hidden></p>
    <section class="card set-card">
      <div class="set-row"><span class="set-ic">${icon('sparkle')}</span><div class="set-txt"><b>إظهار العبارات</b><small>بطاقة مربعة صامتة تبقى ${num(5)} ثوانٍ</small></div>${sw(p.on, 'ph-toggle')}</div>
      ${slider({ id: 'every', label: 'تظهر كل', value: everyLabel(p.every), min: 0, max: EVERY.length - 1, at: Math.max(0, EVERY.indexOf(p.every)), from: everyLabel(EVERY[0]), to: everyLabel(EVERY[EVERY.length - 1]) })}
      <div class="set-row"><span class="set-ic">${icon('moon')}</span><div class="set-txt"><b>ساعات الهدوء</b><small>لا تظهر العبارات فيها</small></div>${sw(p.quiet.on, 'ph-quiet')}</div>
      ${p.quiet.on ? `<div class="quiet-row"><span>من</span>${timeButton(p.quiet.from, 'data-act="ph-time" data-k="from"')}<span>إلى</span>${timeButton(p.quiet.to, 'data-act="ph-time" data-k="to"')}</div>` : ''}
      <p class="muted small">تظهر والشاشة مفتوحة فقط، وتُتخطى قرب وقت الصلاة وعند ظهور فقاعة الورد. وما فات موعده لا يُعوَّض.</p>
    </section>

    <section class="card set-card">
      <h2 class="set-title">${icon('palette')} شكل البطاقة</h2>
      ${preview()}
      ${n > 1 ? `<button class="link-row" data-act="ph-next">${icon('refresh')} عاين عبارة أخرى</button>` : ''}
      <div class="field"><span>اللون</span><div class="cd-bgs">${Object.keys(PHRASE_COLORS).map((k) => { const c = PHRASE_COLORS[k]; return `<button class="cd-bg ${p.color === k ? 'on' : ''}" data-act="ph-set" data-k="color" data-v="${k}" style="background:${c.bg}" aria-label="${c.label}" aria-pressed="${p.color === k}"><span style="color:${c.accent}">${icon('check')}</span></button>`; }).join('')}</div></div>
      ${slider({ id: 'side', label: 'الحجم', value: sideLabel(p.side), min: SIDE.min, max: SIDE.max, step: SIDE.step, at: p.side, from: 'أصغر', to: 'أكبر' })}
      <div class="field"><span>الموضع</span>${seg('pos', Object.keys(PHRASE_POS).map((k) => [k, PHRASE_POS[k]]))}</div>
      ${overlaySupported ? `<button class="btn btn-soft wide" data-act="ph-test">${icon('sparkle')} جرّبها على الشاشة الآن</button>` : ''}
    </section>

    <section class="card set-card">
      <h2 class="set-title">${icon('list')} العبارات <span class="muted small">(${num(n)} مختارة)</span></h2>
      <div class="ph-list">${p.own.map((o) => `<div class="ph-item own"><div><b class="amiri">${esc(o.t)}</b><small>${OWN_LABEL}</small></div><button class="icon-btn" data-act="ph-del" data-id="${o.id}" aria-label="حذف العبارة">${icon('trash')}</button></div>`).join('')}
        ${PHRASE_IDS.map((id) => { const it = ITEM_BY_ID[id]; const on = p.picks.indexOf(id) !== -1; return `<button class="ph-item ${on ? 'on' : ''}" data-act="ph-pick" data-id="${id}" role="checkbox" aria-checked="${on}"><div><b class="amiri">${esc(it.t)}</b><small>${esc(num(it.s || ''))}</small></div><span class="ph-check">${icon('check')}</span></button>`; }).join('')}</div>
      <button class="btn btn-soft wide" data-act="ph-add">${icon('plus')} أضف عبارة من كتابتك</button>
    </section>`;
}

export function mount(root) {
  // أثناء السحب تتغير القيمة والمعاينة فقط، ويُحفظ الاختيار ويُجدول عند رفع الإصبع
  bindSlider(root, 'every', (i) => everyLabel(EVERY[i]), async (i) => { P().every = EVERY[i]; save(); await applyPhrases(); });
  bindSlider(root, 'side', (v) => {
    const card = root.querySelector('.ph-card');
    card.style.width = `${v}px`;
    card.style.minHeight = `${v}px`;
    card.querySelector('p').style.fontSize = `${fontOf(v)}px`;
    return sideLabel(v);
  }, async (v) => { P().side = v; save(); await applyPhrases(); });
  if (!overlaySupported || !P().on) return;
  overlayGranted().then((ok) => {
    const el = root.querySelector('[data-ph-perm]');
    if (ok || !el) return;
    el.hidden = false;
    el.innerHTML = `${icon('info')} العبارات مفعّلة لكنها لن تظهر: إذن «الظهور فوق التطبيقات» غير ممنوح. <button class="link-btn" data-act="ph-grant">منح الإذن</button>`;
  });
}

const commit = async () => { save(); await applyPhrases(); refresh(); };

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
  'ph-pick': async (el) => {
    const p = P();
    const i = p.picks.indexOf(el.dataset.id);
    if (i !== -1 && phraseList().length === 1 && p.on) { toast('اترك عبارة واحدة على الأقل، أو أوقف العبارات', 'info'); return; }
    if (i === -1) p.picks.push(el.dataset.id); else p.picks.splice(i, 1);
    await commit();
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
    const list = phraseList();
    if (!list.length) { toast('اختر عبارة واحدة على الأقل', 'info'); return; }
    if (!(await showPhraseNow({ ...phraseConfig(), ...list[shown % list.length] }))) askOverlay('phrases');
  },
};
