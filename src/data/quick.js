// الأوراد المختصرة لوقت السفر والانشغال: لكل ورد فيه ستة أذكار فأكثر مختارات جاهزة، وللمستخدم أن يبدّلها من أذكار الورد نفسه.
// الذكر هنا هو نفسه بنصه ومصدره وعدده (المعرّف نفسه)، والعدّ مشترك مع الورد الكامل. ولا يُنقص عدد من عندنا:
// الاستثناء الوحيد هو التسبيح دبر الصلاة عشراً عشراً، لأنه صيغة ثابتة بحديثها.
import { state } from '../store.js';
import { CATEGORY_BY_ID, ITEM_BY_ID, PRAYER_TEN } from './adhkar.js';

const q = (of, title, icon, tone, nums) => ({ id: `q${of}`, of, title, icon, tone, items: nums.map((n) => (typeof n === 'number' ? `${of}-${n}` : n)) });
export const QUICK = [
  q('morning', 'مختارات الصباح', 'sunrise', 'amber', [0, 1, 2, 3, 5, 6, 13]),
  q('evening', 'مختارات المساء', 'sunset', 'violet', [0, 2, 3, 4, 6, 7, 14]),
  q('prayer', 'مختارات بعد الصلاة', 'mosque', 'teal', [0, 1, 'prayer-t0', 'prayer-t1', 'prayer-t2', 7]),
  q('sleep', 'مختارات النوم', 'moon', 'indigo', [0, 1, 3, 5, 6, 11]),
  // صيغ حمد غير مقيّدة بحال (لا عطاس ولا طعام ولا رؤية مبتلى)
  q('hamd', 'مختارات الحمد', 'leaf', 'teal', [0, 2, 'takbir-0', 'takbir-2', 'tasbihw-1']),
  q('quran', 'مختارات الأدعية القرآنية', 'quran', 'teal', [0, 3, 5, 7, 8, 10, 11]),
  q('sunnah', 'مختارات الأدعية النبوية', 'hands', 'amber', [2, 5, 6, 8, 11, 12]),
  q('ruqyah', 'مختارات الرقية', 'shield', 'indigo', [0, 1, 3, 4, 5, 8, 9]),
  q('distress', 'مختارات الهمّ والكرب', 'cloud', 'violet', [1, 2, 4, 5]),
  q('rain', 'مختارات المطر', 'drop', 'teal', [0, 1, 4]),
  q('joy', 'مختارات الفرح', 'sparkle', 'amber', [0, 1, 2]),
  q('misc', 'مختارات المواقف', 'star', 'sand', [0, 2, 3]),
];
export const QUICK_BY_ID = {};
export const QUICK_OF = {};
QUICK.forEach((x) => { QUICK_BY_ID[x.id] = x; QUICK_OF[x.of] = x; });

const FULL_TASBIH = ['prayer-3', 'prayer-4', 'prayer-5', 'prayer-6'];
const TEN_IDS = PRAYER_TEN.map((it) => it.id);

/** كل ما يمكن اختياره للورد المختصر، بترتيب الورد */
export function quickPool(id) {
  const { of, items } = QUICK_BY_ID[id];
  const list = CATEGORY_BY_ID[of].items.slice();
  if (of === 'prayer') list.splice(3, 0, ...PRAYER_TEN);
  return list.concat(items.map((x) => ITEM_BY_ID[x]).filter((it) => list.indexOf(it) === -1));
}
export const isCustomQuick = (id) => !!(state.quick && state.quick[id]);
/** المختار فعلاً: اختيار المستخدم إن وُجد، وإلا الجاهز */
export function quickItems(id) {
  const mine = state.quick && state.quick[id];
  if (!mine) return QUICK_BY_ID[id].items.map((x) => ITEM_BY_ID[x]);
  const l = quickPool(id).filter((it) => mine.indexOf(it.id) !== -1);
  return l.length ? l : QUICK_BY_ID[id].items.map((x) => ITEM_BY_ID[x]);
}
/** يبدّل ذكراً في الورد المختصر. يعيد false إن كان آخر ذكر فيه */
export function toggleQuick(id, item) {
  let ids = quickItems(id).map((it) => it.id);
  if (ids.indexOf(item) !== -1) {
    if (ids.length === 1) return false;
    ids = ids.filter((x) => x !== item);
  } else {
    // صيغتا التسبيح دبر الصلاة لا تجتمعان: يُقتصر على إحدى الروايات
    const other = TEN_IDS.indexOf(item) !== -1 ? FULL_TASBIH : FULL_TASBIH.indexOf(item) !== -1 ? TEN_IDS : [];
    ids = ids.filter((x) => other.indexOf(x) === -1).concat(item);
  }
  state.quick = { ...state.quick, [id]: ids };
  return true;
}
export function resetQuick(id) { const rest = { ...state.quick }; delete rest[id]; state.quick = rest; }
