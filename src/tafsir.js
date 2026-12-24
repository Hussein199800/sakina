// التفسير الميسر: ملف لكل سورة يُحمَّل عند فتح التفسير فقط، وكل نص مربوط برقم سورته وآيته.
// النص يُعرض كما هو دون أي تعديل (شرط الناشر)، حتى أرقامه وعلاماته.
export const TAFSIR = {
  name: 'التفسير الميسر',
  publisher: 'مجمع الملك فهد لطباعة المصحف الشريف',
  source: 'QuranEnc.com',
  version: 'V1.0.1',
};

const cache = {};
/** تفسير سورة كاملة: مصفوفة نصوص بترتيب آياتها */
export function loadTafsir(s) {
  if (!cache[s]) {
    cache[s] = fetch(`build/tafsir/${s}.json`).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
      .then((list) => { if (!Array.isArray(list)) throw new Error('bad-tafsir'); return list; })
      .catch((e) => { delete cache[s]; throw e; });
  }
  return cache[s];
}

/**
 * تفسير آية a من نصوص السورة، مع مدى الآيات المتجاورة التي فسّرها الناشر بنص واحد.
 * @returns {{text: string, from: number, to: number}|null}
 */
export function tafsirAt(list, a) {
  const text = list[a - 1];
  if (typeof text !== 'string' || !text) return null;
  let from = a;
  let to = a;
  while (from > 1 && list[from - 2] === text) from -= 1;
  while (to < list.length && list[to] === text) to += 1;
  return { text, from, to };
}
