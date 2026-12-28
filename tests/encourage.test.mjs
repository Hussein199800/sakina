import test from 'node:test';
import assert from 'node:assert/strict';
const mem = {};
globalThis.localStorage = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
const { state, dayKey, sanitize, replaceAll } = await import('../src/store.js');
const { buildNotifications } = await import('../src/services.js');
const e = await import('../src/encourage.js');

const key = (ago) => dayKey(new Date(Date.now() - ago * 86400000));
const reset = (ago) => { state.history = {}; if (ago !== null) state.history[key(ago)] = { r: 5, w: {} }; state.app.backSeen = ''; };
const isBack = (x) => e.COMEBACK.some((c) => c.title === x.title);

test('بطاقة العودة: بعد ثلاثة أيام فقط، وتُغلق ليومها، ولا تظهر لمستخدم جديد', () => {
  reset(null); assert.equal(e.welcomeBack(), null);
  reset(2); assert.equal(e.welcomeBack(), null);
  reset(3); assert.ok(e.welcomeBack());
  state.app.backSeen = dayKey(); assert.equal(e.welcomeBack(), null);
});
test('إشعار العودة: اثنان على الأكثر ثم سكوت، ويتوقف بالمفتاح', () => {
  reset(0); assert.equal(buildNotifications().filter(isBack).length, 2);
  reset(5); assert.equal(buildNotifications().filter(isBack).length, 1);
  reset(20); assert.equal(buildNotifications().filter(isBack).length, 0);
  reset(null); assert.equal(buildNotifications().filter(isBack).length, 0);
  reset(0); state.settings.notif.comeback = false;
  assert.equal(buildNotifications().filter(isBack).length, 0);
  state.settings.notif.comeback = true;
});
test('وقت القراءة: ما بين اللمسات، والهاتف المتروك لا يُحسب أكثر من دقيقتين', () => {
  state.progress.time = {};
  e.startReading(1000);
  for (let i = 1; i <= 10; i++) e.beat('morning', 1000 + i * 60000);
  assert.equal(e.minutesOf('morning'), 10);
  assert.equal(e.timeLine('morning', 'أذكار الصباح'), 'قضيت ١٠ دقائق مع أذكار الصباح');
  e.stopReading('morning', 1000 + 5 * 3600000);
  assert.equal(e.minutesOf('morning'), 12);
  e.beat('morning', 1000 + 6 * 3600000);
  assert.equal(e.minutesOf('morning'), 12, 'لا يُحسب الوقت بعد الخروج');
  assert.equal(e.timeLine('evening', 'x'), '');
});
test('العبارات بلا لوم ولا نسبة إلى حديث', () => {
  const all = JSON.stringify([e.DONE_LINES, e.BACK_LINES, e.COMEBACK]);
  assert.ok(!/قال رسول|رواه|فاتك|قصّرت|هجرت|تركت|أجر|ثواب/.test(all));
});
test('الحالة: الوقت والتبويب يُنقّيان عند التلف', () => {
  const s = sanitize({ progress: { date: '', counts: {}, time: { morning: -4, evening: 'x', sleep: 60000 } }, app: { setTab: 'zz', backSeen: 5 }, settings: { notif: { comeback: 'x' } } });
  assert.deepEqual(s.progress.time, { sleep: 60000 });
  assert.equal(s.app.setTab, 'look'); assert.equal(s.app.backSeen, '');
});
test('المسبحة ذكر أيضاً: من يسبّح بها لا يُعدّ منقطعاً', () => {
  reset(9); state.history[key(1)] = { r: 0, t: 33, w: {} };
  assert.equal(e.lastDhikrDay(), key(1)); assert.equal(e.welcomeBack(), null);
});
test('إشعار العودة اختياري: يُستثنى دون إذن فلا يظهر تحذير كاذب', () => {
  reset(0); assert.ok(buildNotifications().filter(isBack).every((x) => x.optional));
});
test('بعد اكتمال الورد لا يزيد الوقت بالتصفّح', () => {
  state.progress.time = {}; e.startReading(1000); e.beat('sleep', 61000); e.endReading();
  e.stopReading('sleep', 600000); assert.equal(e.minutesOf('sleep'), 1);
});
test('الترقية من 1.5.2: حجم العبارة وموضعها ينتقلان بعد دمج الافتراضيات', () => {
  replaceAll({ settings: { phrases: { on: true, every: 15, size: 'l', pos: 'bottom', picks: ['salawat-1'], own: [] } } });
  const p = state.settings.phrases;
  assert.deepEqual([p.side, p.y, p.size, p.pos], [190, 94, undefined, undefined]);
  p.side = 130; p.y = 20; replaceAll(JSON.parse(JSON.stringify(state)));
  assert.deepEqual([state.settings.phrases.side, state.settings.phrases.y], [130, 20]);
});
