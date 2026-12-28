// تخصيص ورد مختصر: يختار المستخدم من أذكار الورد نفسه، بنصها وعددها الوارد
import { state, save } from '../store.js';
import { icon } from '../icons.js';
import { num, esc, plural } from '../text.js';
import { CATEGORY_BY_ID } from '../data/adhkar.js';
import { QUICK_BY_ID, quickPool, quickItems, toggleQuick, resetQuick, isCustomQuick } from '../data/quick.js';
import { fullHead, refresh, pickRow } from './common.js';
import { toast } from '../ui.js';

export const full = true;
export const tab = 'library';
let id = 'qmorning';
const times = (n) => plural(n, ['مرة واحدة', 'مرتان', 'مرات', 'مرة']);

export function render(param) {
  id = QUICK_BY_ID[param] ? param : 'qmorning';
  const q = QUICK_BY_ID[id];
  const on = quickItems(id).map((it) => it.id);
  const total = quickItems(id).reduce((s, it) => s + it.n, 0);
  return `${fullHead(q.title, `من ${CATEGORY_BY_ID[q.of].title}`)}
    <section class="card set-card">
      <div class="set-row"><span class="set-ic">${icon(q.icon)}</span><div class="set-txt"><b>${plural(on.length, ['ذكر واحد', 'ذكران', 'أذكار', 'ذكراً'])}</b><small>${times(total)} في المجموع، بالعدد الوارد لكل ذكر</small></div>
        ${isCustomQuick(id) ? `<button class="btn btn-ghost sm" data-act="qk-reset">${icon('undo')} الجاهز</button>` : '<span class="muted small">الجاهز</span>'}</div>
      <button class="btn btn-primary wide" data-act="go" data-to="#/read/${id}">${icon('book')} اقرأ الآن</button>
    </section>
    <div class="ph-list">${quickPool(id).map((it) => pickRow({ act: 'qk-pick', id: it.id, on: on.indexOf(it.id) !== -1, h: it.h, t: it.t, s: `${times(it.n)} · ${it.s || ''}` })).join('')}</div>
    ${q.of === 'prayer' ? `<p class="note">${icon('info')} التسبيح بعد الصلاة ورد بأكثر من عدد، ويُقتصر على صيغة واحدة: اختيار «عشراً عشراً» يلغي ${num(33)}، والعكس.</p>` : ''}`;
}

export const actions = {
  'qk-pick': (el) => {
    if (!toggleQuick(id, el.dataset.id)) { toast('اترك ذكراً واحداً على الأقل', 'info'); return; }
    save();
    refresh();
  },
  'qk-reset': () => {
    const old = state.quick;
    resetQuick(id);
    save();
    refresh();
    toast('عادت المختارات الجاهزة', 'check', { label: 'تراجع', run: () => { state.quick = old; save(); refresh(); } });
  },
};
