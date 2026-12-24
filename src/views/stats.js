// إحصاءات الأسبوع والشهر داخل «رحلتي»: فئات مستقلة، كل صف له معناه وحدّه، وصفٌ لما سُجّل بلا لوم ولا مقارنة.
import { state } from '../store.js';
import { icon } from '../icons.js';
import { num, plural, pagesLabel } from '../text.js';
import { GREG_MONTHS, WEEKDAYS, WEEKDAY_LETTERS } from '../dates.js';
import { lastDays } from '../services.js';

const HABITS = ['morning', 'evening', 'prayer'];
const daysOf = (n) => plural(n, ['يوم واحد', 'يومان', 'أيام', 'يوماً']);
const times = (n) => plural(n, ['مرة واحدة', 'مرتان', 'مرات', 'مرة']);
/** أوراد أخرى أُتمّت في اليوم (النوم والحمد والمختارات وغيرها)، غير الثلاثة المعروضة وحدها */
export const otherWirds = (rec) => Object.keys(rec.w).filter((k) => HABITS.indexOf(k) === -1).length;

/** الصفوف: v قيمة اليوم، max حدّ العمود (null = أعلى قيمة في المدة)، sum ملخص المدة */
export const ROWS = [
  { k: 'm', group: 'الأذكار', label: 'أذكار الصباح', ic: 'sunrise', v: (r) => r.m, max: 1 },
  { k: 'e', label: 'أذكار المساء', ic: 'sunset', v: (r) => r.e, max: 1 },
  { k: 'p', label: 'بعد الصلاة', ic: 'mosque', v: (r) => r.p, max: 1 },
  { k: 'w', group: 'الأوراد', label: 'أوراد أخرى', ic: 'sparkle', v: otherWirds, max: null, sum: (t) => plural(t, ['ورد واحد', 'وردان', 'أوراد', 'ورداً']) },
  { k: 'q', group: 'القراءة', label: 'صفحات المصحف', ic: 'book', v: (r) => r.q, max: null, sum: pagesLabel },
  { k: 'pr', group: 'الصلاة', label: 'الصلوات المسجّلة', ic: 'mosque', v: (r) => r.pr.filter(Boolean).length, max: 5, sum: (t) => plural(t, ['صلاة واحدة', 'صلاتان', 'صلوات', 'صلاة']) },
];

export function summarize(days) {
  return ROWS.map((row) => {
    const vals = days.map((d) => row.v(d.rec));
    const total = vals.reduce((a, b) => a + b, 0);
    const top = row.max || Math.max(1, ...vals);
    return { ...row, vals, total, top, active: vals.filter(Boolean).length };
  });
}

const dayName = (d) => `${d.isToday ? 'اليوم، ' : ''}${WEEKDAYS[d.g.wd]} ${num(d.g.d)} ${GREG_MONTHS[d.g.m - 1]}`;
const valueText = (row, v) => (row.max === 1 ? (v ? 'تمّت' : '—') : v ? (row.sum ? row.sum(v) : num(v)) : '—');
const rowSummary = (r, n) => (r.max === 1 ? `${num(r.active)} من ${daysOf(n)}` : r.total ? r.sum(r.total) : '—');

export function statsCard(range, picked) {
  const days = lastDays(range);
  const rows = summarize(days);
  const at = Math.max(0, days.findIndex((d) => d.key === picked) === -1 ? days.length - 1 : days.findIndex((d) => d.key === picked));
  const cols = `grid-template-columns:repeat(${range},minmax(0,1fr))`;
  const axis = days.map((d, i) => {
    const show = range === 7 || i === 0 || i === range - 1 || (range - 1 - i) % 7 === 0 && i > 3;
    return `<span class="${i === at ? 'on' : ''}">${show ? (range === 7 ? `<small>${WEEKDAY_LETTERS[d.g.wd]}</small>` : '') + num(d.g.d) : ''}</span>`;
  }).join('');
  const any = rows.some((r) => r.total);
  const d = days[at];
  return `<section class="card stats-card">
    <div class="block-head"><h2>ما سجّلته</h2><span class="muted">آخر ${daysOf(range)}</span></div>
    <div class="seg"><button class="seg-btn ${range === 7 ? 'on' : ''}" data-act="st-range" data-n="7" aria-pressed="${range === 7}">الأسبوع</button><button class="seg-btn ${range === 30 ? 'on' : ''}" data-act="st-range" data-n="30" aria-pressed="${range === 30}">الشهر</button></div>
    ${any ? '' : '<p class="muted center small">لا شيء مسجّلاً في هذه المدة بعد. يظهر هنا ما تتمّه من أذكار وقراءة وصلاة.</p>'}
    <div class="st-rows ${range === 30 ? 'month' : ''}">
      ${rows.map((r) => `${r.group ? `<h3 class="st-group">${r.group}</h3>` : ''}
        <div class="st-row">
          <div class="st-head"><span>${icon(r.ic)}${r.label}</span><b>${rowSummary(r, range)}</b></div>
          <div class="st-cols ${r.max === 1 ? 'flag' : ''}" style="${cols}" data-st-cols role="img" aria-label="${r.label}: ${rowSummary(r, range)}">${r.vals.map((v, i) => `<i class="${i === at ? 'at' : ''}"><u style="height:${v ? Math.max(14, Math.round(v / r.top * 100)) : 0}%"></u></i>`).join('')}</div>
        </div>`).join('')}
      <div class="st-axis" style="${cols}" aria-hidden="true">${axis}</div>
    </div>
    <div class="st-day">
      <div class="st-nav"><button class="icon-btn sm" data-act="st-day" data-k="${at > 0 ? days[at - 1].key : ''}" ${at > 0 ? '' : 'disabled'} aria-label="اليوم السابق">${icon('chevron')}</button><b aria-live="polite">${dayName(d)}</b><button class="icon-btn sm" data-act="st-day" data-k="${at < days.length - 1 ? days[at + 1].key : ''}" ${at < days.length - 1 ? '' : 'disabled'} aria-label="اليوم التالي">${icon('chevron')}</button></div>
      <dl>${rows.map((r) => `<div><dt>${r.label}</dt><dd>${valueText(r, r.vals[at])}</dd></div>`).join('')}
        <div><dt>تكرارات الذكر</dt><dd>${d.rec.r ? times(d.rec.r) : '—'}</dd></div><div><dt>تسبيحات المسبحة</dt><dd>${d.rec.t ? num(d.rec.t) : '—'}</dd></div></dl>
    </div>
    <details class="st-more"><summary>عرض كجدول</summary><div class="st-table"><table><thead><tr><th>اليوم</th>${rows.map((r) => `<th>${r.label}</th>`).join('')}</tr></thead>
      <tbody>${days.slice().reverse().map((x) => `<tr><th>${num(`${x.g.d}/${x.g.m}`)}</th>${rows.map((r) => { const v = r.v(x.rec); return `<td>${v ? (r.max === 1 ? '✓' : num(v)) : '—'}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div></details>
    <details class="st-more"><summary>ماذا تعني هذه الأرقام؟</summary><ul>
      <li><b>الأذكار والأوراد:</b> تُحسب عند إتمام الورد كاملاً، لا عند فتحه. وإعادة قراءته في اليوم نفسه لا تزيد العدد.</li>
      <li><b>صفحات المصحف:</b> صفحة بقيت مفتوحة ${num(15)} ثانية على الأقل، وتُحسب مرة واحدة في اليوم.</li>
      <li><b>الصلوات:</b> ما تعلّمه بنفسك في «صلواتي». الخانة الفارغة تعني أنه لم يُسجَّل شيء، لا أنك لم تصلِّ.</li>
      <li>اليوم يبدأ وينتهي بتوقيت مدينتك، والورد الذي تبدؤه قبل منتصف الليل يُحسب ليوم بدايته. كل هذا محفوظ على هاتفك وحده.</li></ul></details>
  </section>`;
}

export function khatmasCard() {
  if (!state.khatmas.length) return '';
  const f = (k) => { const [y, m, d] = k.split('-').map(Number); return `${num(d)} ${GREG_MONTHS[m - 1]} ${num(y)}`; };
  return `<section class="card"><div class="block-head"><h2>ختماتي</h2>${icon('flag')}</div>
    <ul class="kh-log">${state.khatmas.slice(-5).reverse().map((k) => `<li><b>${f(k.to)}</b><small>بدأت ${f(k.from)}</small></li>`).join('')}</ul></section>`;
}
