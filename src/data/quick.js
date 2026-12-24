// «مختارات قصيرة» لوقت السفر والانشغال: أذكار كاملة بنصها ومصدرها وعددها كما في وردها الأصلي،
// مختارة لقلة تكرارها فقط. الذكر هنا هو نفسه (المعرّف نفسه) فلا نسخة ثانية من النص، والعدّ مشترك مع الورد الكامل.
export const QUICK = [
  { id: 'qmorning', of: 'morning', title: 'مختارات الصباح', icon: 'sunrise', tone: 'amber', items: ['morning-0', 'morning-1', 'morning-2', 'morning-3', 'morning-5', 'morning-6', 'morning-13'] },
  { id: 'qevening', of: 'evening', title: 'مختارات المساء', icon: 'sunset', tone: 'violet', items: ['evening-0', 'evening-2', 'evening-3', 'evening-4', 'evening-6', 'evening-7', 'evening-14'] },
  { id: 'qsleep', of: 'sleep', title: 'مختارات النوم', icon: 'moon', tone: 'indigo', items: ['sleep-0', 'sleep-1', 'sleep-3', 'sleep-5', 'sleep-6', 'sleep-11'] },
  // صيغ حمد غير مقيّدة بحال (لا عطاس ولا طعام ولا رؤية مبتلى)
  { id: 'qhamd', of: 'hamd', title: 'مختارات الحمد', icon: 'leaf', tone: 'teal', items: ['hamd-0', 'hamd-2', 'takbir-0', 'takbir-2', 'tasbihw-1'] },
];
export const QUICK_BY_ID = {};
export const QUICK_OF = {};
QUICK.forEach((q) => { QUICK_BY_ID[q.id] = q; QUICK_OF[q.of] = q; });
