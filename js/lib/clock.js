// Time in Bengaluru, and how much of a 9-to-6 day a visitor shares with it.

const HOME_OFFSET = 330; // minutes ahead of UTC, no daylight saving in India
const START = 9 * 60;
const END = 18 * 60;
const DAY = 24 * 60;

// Offsets are minutes ahead of UTC (so New York in winter is -300).
export function overlapHours(visitorOffset, homeOffset = HOME_OFFSET) {
  const shift = homeOffset - visitorOffset; // the visitor's 9:00 falls at 9:00 + shift in Bengaluru
  let minutes = 0;
  for (const wrap of [-DAY, 0, DAY]) {
    const from = Math.max(START, START + shift + wrap);
    const to = Math.min(END, END + shift + wrap);
    minutes += Math.max(0, to - from);
  }
  return minutes / 60;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
// The month and year for the copyright line, by the same clock
export function monthIn(date, offset = HOME_OFFSET) {
  const local = new Date(date.getTime() + offset * 60_000);
  return `${MONTHS[local.getUTCMonth()]} ${local.getUTCFullYear()}`;
}

export function clockIn(date, offset = HOME_OFFSET) {
  const local = new Date(date.getTime() + offset * 60_000);
  const two = (n) => String(n).padStart(2, '0');
  return `${two(local.getUTCHours())}:${two(local.getUTCMinutes())}`;
}
