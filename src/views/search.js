// البحث الموحّد: الصفحات والإعدادات، والسور والآيات، والأذكار، والأحاديث. كله على الجهاز، ولا يُحفظ ما تكتبه
import { state } from '../store.js';
import { icon } from '../icons.js';
import { num, esc, normalize } from '../text.js';
import { CATEGORIES } from '../data/adhkar.js';
import { FEELINGS } from '../data/spirit.js';
import { SURAS } from '../data/quran-meta.js';
import { SHORTCUTS } from '../home-layout.js';
import { searchQuran, loadText, refOf, pageOf, suraName, ayahOnly, suraStartPage } from '../quran.js';
import { hadithList, keyOf } from './hadith.js';
import { SETTINGS_INDEX } from './settings.js';
import { fullHead } from './common.js';
import { dhikrText } from '../ui.js';

export const full = true;
export const tab = 'home';

const FILTERS = [['all', 'الكل', 'grid'], ['quran', 'القرآن', 'quran'], ['adhkar', 'الأذكار', 'book'], ['hadith', 'الأحاديث', 'journal'], ['pages', 'الصفحات والإعدادات', 'settings']];
const EXAMPLES = ['آية الكرسي', 'الاستخارة', 'الكهف', 'الصبر', 'حجم الخط'];
const PREVIEW = 4;
const STEP = 30;
const AYAT_LIMIT = 300;

let query = '';
let filter = 'all';
let shown = STEP;
let seq = 0;
// نتائج آخر بحث: null لقسم لم يصل بعد، و'failed' لقسم تعذّر تحميله؛ تبقى بعد فتح نتيجة ثم الرجوع
let found = null;

const uniqTo = (list) => { const seen = {}; return list.filter((x) => { if (seen[x.to]) return false; seen[x.to] = 1; return true; }); };
let pages;
const PAGES = () => {
  if (!pages) {
    pages = uniqTo([
      ...SHORTCUTS.map((x) => ({ title: x.label, sub: 'صفحة', icon: x.icon, to: x.to, words: '' })),
      ...CATEGORIES.map((c) => ({ title: c.title, sub: c.sub, icon: c.icon, to: `#/read/${c.id}`, words: '' })),
      { title: 'وردي الخاص', sub: 'ورد من اختيارك', icon: 'list', to: '#/mywird', words: '' },
      { title: 'عبارات دورية', sub: 'ذكر قصير فوق التطبيقات', icon: 'sparkle', to: '#/phrases', words: '' },
      { title: 'حالة التنبيهات', sub: 'ما الذي يمنع وصولها', icon: 'shield', to: '#/alerts', words: 'اشعارات لا تصل' },
      { title: 'الختمة الجماعية', sub: 'مع أهلك وأصحابك', icon: 'flag', to: '#/group', words: '' },
      { title: 'تخصيص الرئيسية', sub: 'البطاقات والاختصارات', icon: 'grid', to: '#/customize', words: 'ترتيب' },
      { title: 'عن التطبيق', sub: 'الإصدار والتحديثات والمصادر', icon: 'info', to: '#/about', words: 'تحديث المطور' },
    ]).concat(FEELINGS.map((f) => ({ title: f.label, sub: 'صيدلية الروح', icon: f.icon, to: `#/feel/${f.id}`, words: '' })), SETTINGS_INDEX)
      .map((x) => ({ ...x, key: normalize(`${x.title} ${x.sub} ${x.words}`), head: normalize(x.title) }));
  }
  return pages;
};
const ADHKAR = [].concat(...CATEGORIES.map((c) => c.items.map((it, i) => ({ t: it.t, title: `${c.title}${it.h ? ` · ${it.h}` : ''}`, to: `#/read/${c.id}:${i}`, key: normalize(`${it.h || ''} ${it.t}`) }))));

const words = () => normalize(query).split(' ').filter(Boolean);
const has = (key, ws) => ws.every((w) => key.indexOf(w) !== -1);

function searchPages(ws) {
  const head = (x) => (x.head.indexOf(ws[0]) === 0 ? 0 : has(x.head, ws) ? 1 : 2);
  return PAGES().filter((x) => has(x.key, ws)).map((x) => ({ x, r: head(x) })).sort((a, b) => a.r - b.r).map((o) => o.x);
}
function searchAdhkar(ws) {
  return ADHKAR.concat(state.custom.map((c, i) => ({ t: c.t, title: 'أذكاري الخاصة', to: `#/read/custom:${i}`, key: normalize(c.t) }))).filter((x) => has(x.key, ws));
}
async function searchAyat(q, ws) {
  const nameWords = ws.filter((w) => w !== 'سوره');
  const suras = nameWords.length ? SURAS.map((s, i) => ({ n: i + 1, key: normalize(s[0]) })).filter((s) => has(s.key, nameWords)) : [];
  const [hits, text] = await Promise.all([searchQuran(q, AYAT_LIMIT), loadText()]);
  return suras.map(({ n }) => ({ sura: true, title: `سورة ${suraName(n)}`, sub: `الصفحة ${suraStartPage(n)}`, icon: 'quran', to: `#/mushaf/${suraStartPage(n)}` }))
    .concat(hits.map((i) => { const { s, a } = refOf(i); return { t: ayahOnly(text, i), quran: true, title: `سورة ${suraName(s)} · الآية ${a}`, to: `#/mushaf/${pageOf(i)}:${i}` }; }));
}
async function searchHadith(ws) {
  const [n, r] = await Promise.all([hadithList('nawawi'), hadithList('riyad')]);
  const pick = (list, b) => list.filter((h) => has(keyOf(h.t), ws)).map((h) => ({ t: h.t, title: h.src, to: `#/hadith/${b}:${h.n}` }));
  return pick(n, 'nawawi').concat(pick(r, 'riyad'));
}

const LEAD = 6;
/** يبدأ المقتطف قرب أول كلمة مطابقة، ويميّز الكلمات المطابقة كاملةً دون تغيير أي حرف */
function snippet(text, ws) {
  const list = text.replace(/\s+/g, ' ').split(' ');
  const match = list.map((w) => { const k = normalize(w); return !!k && ws.some((q) => k.indexOf(q) !== -1); });
  const first = match.indexOf(true);
  const from = first > LEAD * 2 ? first - LEAD : 0;
  return `${from ? '… ' : ''}${list.slice(from, from + 60).map((w, i) => (match[from + i] ? `<mark>${esc(w)}</mark>` : esc(w))).join(' ')}${list.length > from + 60 ? ' …' : ''}`;
}

const pageRow = (x) => `<button class="set-row link" data-act="go" data-to="${x.to}"><span class="set-ic">${icon(x.icon)}</span><div class="set-txt"><b>${esc(x.title)}</b><small>${esc(num(x.sub))}</small></div>${icon('chevron')}</button>`;
const textRow = (x, ws) => `<button class="result" data-act="go" data-to="${x.to}"><small>${esc(num(x.title))}</small><p class="${x.quran ? 'quran-text' : ''}">${snippet(x.quran ? x.t : dhikrText(x.t), ws)}</p></button>`;

function section(id, label, list, ws) {
  if (filter !== 'all' && filter !== id) return '';
  if (list === null) return `<h2 class="set-head">${label}</h2><div class="se-wait"><span class="spinner sm"></span> جارٍ البحث…</div>`;
  if (list === 'failed') return `<h2 class="set-head">${label}</h2><p class="note">${icon('info')} تعذّر تحميل هذا القسم، حاول مرة أخرى.</p>`;
  if (!list.length) return '';
  const max = filter === 'all' ? PREVIEW : shown;
  const part = list.slice(0, max);
  const rows = part.filter((x) => !x.t);
  const texts = part.filter((x) => x.t);
  const total = `${num(list.length)}${id === 'quran' && list.length >= AYAT_LIMIT ? '+' : ''}`;
  return `<div class="se-head"><h2 class="set-head">${label} <small>${total}</small></h2>
      ${filter === 'all' && list.length > max ? `<button class="link-btn" data-act="se-filter" data-k="${id}">عرض الكل ${icon('chevron')}</button>` : ''}</div>
    ${rows.length ? `<section class="card set-card">${rows.map(pageRow).join('')}</section>` : ''}
    ${texts.length ? `<div class="results">${texts.map((x) => textRow(x, ws)).join('')}</div>` : ''}
    ${filter !== 'all' && list.length > max ? `<button class="btn btn-soft wide" data-act="se-more">عرض المزيد (${num(list.length - max)})</button>` : ''}`;
}

function body() {
  const ws = words();
  if (!ws.length || !found) {
    return `<div class="se-hint"><span class="se-orb">${icon('search')}</span><p>آية أو ذكر أو حديث أو إعداد</p><small>اكتب بلا تشكيل، والبحث كله على جهازك</small>
      <div class="chips">${EXAMPLES.map((e) => `<button class="chip" data-act="se-try" data-q="${e}">${e}</button>`).join('')}</div></div>`;
  }
  const html = section('pages', 'الصفحات والإعدادات', found.pages, ws) + section('quran', 'القرآن', found.quran, ws) + section('adhkar', 'الأذكار والأدعية', found.adhkar, ws) + section('hadith', 'الأحاديث', found.hadith, ws);
  return html || `<div class="empty">${icon('search')}<p>لا نتائج لـ «${esc(query.trim())}»</p><small>${filter === 'all' ? 'جرّب كلمة أقصر أو كلمة أخرى' : 'جرّب البحث في «الكل»'}</small></div>`;
}

const chips = () => FILTERS.map(([k, l, ic]) => `<button class="chip ${filter === k ? 'on' : ''}" data-act="se-filter" data-k="${k}" aria-pressed="${filter === k}">${icon(ic)} ${l}</button>`).join('');

export function render() {
  return `${fullHead('البحث')}
    <label class="search">${icon('search')}<input type="search" data-se value="${esc(query)}" placeholder="ابحث في سكينة…" aria-label="البحث في سكينة" autocomplete="off" enterkeyhint="search">
      <button class="icon-btn sm ${query ? '' : 'hidden'}" data-act="se-clear" aria-label="مسح">${icon('x')}</button></label>
    <div class="chip-scroll" data-se-chips>${chips()}</div>
    <div data-se-body aria-live="polite">${body()}</div>`;
}

let rootEl;
function paint() {
  if (!rootEl || !rootEl.isConnected) return;
  rootEl.querySelector('[data-se-body]').innerHTML = body();
  rootEl.querySelector('[data-se-chips]').innerHTML = chips();
  rootEl.querySelector('[data-act="se-clear"]').classList.toggle('hidden', !query);
}

function run() {
  const mine = ++seq;
  const ws = words();
  shown = STEP;
  // حرف واحد يطابق كل شيء تقريباً
  if (!ws.some((w) => w.length > 1)) { found = null; paint(); return; }
  const res = { pages: searchPages(ws), adhkar: searchAdhkar(ws), quran: null, hadith: null };
  found = res;
  paint();
  const fill = (k, p) => p.catch(() => 'failed').then((list) => { res[k] = list; if (mine === seq) paint(); });
  fill('quran', searchAyat(query, ws));
  fill('hadith', searchHadith(ws));
}

let typing;
export function mount(root, param, { restore } = {}) {
  rootEl = root;
  const input = root.querySelector('[data-se]');
  input.addEventListener('input', () => { query = input.value; clearTimeout(typing); typing = setTimeout(run, 220); });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') input.blur(); });
  if (!restore && !query) input.focus({ preventScroll: true });
}
export function unmount() { clearTimeout(typing); rootEl = null; }

const set = (q) => { query = q; const i = rootEl && rootEl.querySelector('[data-se]'); if (i) { i.value = q; if (!q) i.focus(); } run(); };
export const actions = {
  'se-filter': (el) => { filter = el.dataset.k; shown = STEP; paint(); window.scrollTo(0, 0); },
  'se-more': () => { shown += STEP; paint(); },
  'se-try': (el) => set(el.dataset.q),
  'se-clear': () => set(''),
};
