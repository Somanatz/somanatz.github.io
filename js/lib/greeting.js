// What the page says when it opens, based on the visitor's own clock.

export function partOfDay(date) {
  const h = date.getHours();
  if (h >= 5 && h < 12) return 'morning';
  if (h >= 12 && h < 17) return 'afternoon';
  if (h >= 17 && h < 21) return 'evening';
  return 'night';
}

const TITLES = {
  morning: 'Good morning',
  afternoon: 'Good afternoon',
  evening: 'Good evening',
  night: 'Hello, night owl', // "Good night" is a goodbye, not a hello
};

const AGAIN = {
  morning: 'Good morning again',
  afternoon: 'Good afternoon again',
  evening: 'Good evening again',
  night: 'Still up?',
};

// How much daylight the eye sees: 0 at midnight, 1 at midday.
// The pupil opens wide in the dark and tightens in the light.
export function daylight(date) {
  const h = date.getHours() + date.getMinutes() / 60;
  return Math.max(0, Math.sin(((h - 5.5) / 13.5) * Math.PI)) * (h >= 5.5 && h <= 19 ? 1 : 0);
}

export function greetingFor(date, { returning = false, role = null } = {}) {
  const part = partOfDay(date);
  const lines = returning
    ? ['Somanath here. Welcome back.']
    : ['I\u2019m Somanath Reddy.', 'I build AI, then I check its work.'];
  if (role) lines[lines.length - 1] = `${returning ? 'Somanath here. ' : ''}Here\u2019s my work for ${role.phrase}.`;
  return { part, title: (returning ? AGAIN : TITLES)[part], lines, sun: daylight(date) };
}
