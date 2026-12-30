// Motion preference: the visitor's switch wins, otherwise the system setting.

const KEY = 'motion';
const listeners = new Set();
const system = matchMedia('(prefers-reduced-motion: reduce)');

function read() {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved) return saved === 'on';
  } catch { /* storage can be blocked */ }
  return !system.matches;
}

export const motion = {
  on: read(),
  set(on) {
    this.on = on;
    try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* fine */ }
    apply();
  },
  onChange(fn) { listeners.add(fn); },
};

function apply() {
  document.documentElement.dataset.motion = motion.on ? 'on' : 'off';
  for (const b of document.querySelectorAll('[data-motion-toggle]')) {
    b.hidden = false;
    b.textContent = motion.on ? 'Motion on' : 'Motion off';
    b.setAttribute('aria-pressed', String(motion.on));
  }
  for (const fn of listeners) fn(motion.on);
}

system.addEventListener('change', () => { motion.on = read(); apply(); });
document.addEventListener('click', (e) => {
  if (e.target.closest('[data-motion-toggle]')) motion.set(!motion.on);
});

apply();
