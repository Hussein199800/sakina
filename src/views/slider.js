// شريط سحب عريض على هيئة شريط الإضاءة: يمتلئ من اليمين، والقيمة مكتوبة فوقه
export const slider = ({ id, label, value, min, max, step = 1, at, from, to }) => `<div class="lux" data-lux="${id}" style="--p:${(at - min) / (max - min)}">
    <div class="lux-top"><span>${label}</span><b data-lux-val>${value}</b></div>
    <div class="lux-bar"><i class="lux-fill"></i><input type="range" min="${min}" max="${max}" step="${step}" value="${at}" aria-label="${label}" aria-valuetext="${value}"></div>
    <div class="lux-ends" aria-hidden="true"><small>${from}</small><small>${to}</small></div></div>`;

/** onMove يعيد نص القيمة أثناء السحب، وonDone عند الاستقرار */
export function bindSlider(root, id, onMove, onDone) {
  const box = root.querySelector(`[data-lux="${id}"]`);
  const input = box.querySelector('input');
  input.addEventListener('input', () => {
    const text = onMove(+input.value);
    box.style.setProperty('--p', (input.value - input.min) / (input.max - input.min));
    box.querySelector('[data-lux-val]').textContent = text;
    input.setAttribute('aria-valuetext', text);
  });
  input.addEventListener('change', () => onDone(+input.value));
}
