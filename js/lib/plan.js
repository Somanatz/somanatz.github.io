// The guided tour on paper: what happens at which word. Times come from the recording (data/tour.json), so the plan
// still fits if a line is recorded again. Nothing here touches the page.

import { curve } from './curve.js';

// chapters: the name shown in the top bar, where he stands (share of the width), how tall he is (share of the free height), the light on him;
// phone: place and height on a small screen, where they differ
export const CHAPTERS = {
  hero: { name: 'Hello', x: 0.565, tall: 0.80, light: 'eye', phone: [0.55, 0.42] },
  roles: { name: 'What I do', x: 0.79, tall: 0.86, light: 'paper' },
  city: { name: 'AI Finance', x: 0.90, tall: 0.70, light: 'city' },
  library: { name: 'SHL Recommender', x: 0.085, tall: 0.62, light: 'library' },
  face: { name: 'FaceLock', x: 0.85, tall: 0.76, light: 'face' },
  stage: { name: 'Quizify', x: 0.14, tall: 0.70, light: 'stage' },
  more: { name: 'Smaller things', x: 0.12, tall: 0.50, light: 'paper', phone: [0.85, 0.34] },
  github: { name: 'From my GitHub', x: 0.492, tall: 0.50, light: 'paper', phone: [0.85, 0.32] },
  review: { name: 'Reviewing', x: 0.13, tall: 0.62, light: 'paper', phone: [0.85, 0.33] },
  career: { name: 'My career, backwards', x: 0.91, tall: 0.68, light: 'tunnel', phone: [0.84, 0.36] },
  credits: { name: 'Tools I use', x: 0.14, tall: 0.74, light: 'dark', phone: [0.16, 0.40] },
  contact: { name: 'Write to me', x: 0.90, tall: 0.56, light: 'dark', phone: [0.84, 0.36] },
};

// [line, word he is saying (which one, if it comes twice), what he does, seconds earlier than the word]
export const ACTS = [
  ['01', 'Hi', 'wave'], ['01', 'build', 'beatR'], ['01', 'check', 'tell'],
  ['02', 'Give', 'small'], ['02', 'walk', 'offerL'], ['02', 'scroll', 'shrug'], ['02', 'sit', 'narrow'],
  ['03', 'me', 'heart'], ['03', 'voice', 'tell'], ['03', 'real', 'thumb'],
  ['04', 'six', 'wide'], ['04', 'analyst', 'pointR'], ['04', 'developer', 'beatL'], ['04', 'And', 'one'], ['04', 'cyber', 'heart'],
  ['05', 'pick', 'pointR'], ['05', 'underline', 'cross'],
  ['06', 'four', 'four'], ['06', 'First', 'one'],
  ['07', 'This', 'rain'], ['07', 'every', 'pointUpR'], ['08', 'blue', 'pointR'], ['08', 'gone', 'shrug'],
  ['09', 'built', 'explain'], ['09', 'warns', 'stay'], ['10', 'whole', 'wide'], ['10', 'know', 'tell'],
  ['11', 'SHL', 'offerL'], ['11', 'describe', 'explain'], ['11', 'ten', 'pointL'], ['12', 'scraped', 'beatR'], ['12', '518', 'beatL'], ['12', 'meaning', 'narrow'], ['13', 'cross', 'cross', 0.45], ['13', 'JavaScript', 'explain'], ['13', 'not', 'shrug'],
  ['14', 'FaceLock', 'pointR'], ['14', 'face', 'heart'], ['15', 'finds', 'stay'], ['15', 'compares', 'narrow'], ['16', 'hard', 'think'], ['16', 'strict', 'narrow', 0.2, 2], ['16', 'loose', 'wide'], ['17', 'pulls', 'heart'],
  ['18', 'Quizify', 'bow', -0.35], ['18', 'pick', 'pointUpR'], ['18', 'marks', 'thumb'], ['19', 'quiz', 'offerL'], ['19', 'Come', 'hello'],
  ['20', 'smaller', 'small'], ['20', 'Tweet', 'beatR'], ['20', 'X-rays,', 'beatL'], ['20', 'video,', 'pointL'],
  ['33', 'tins', 'pointL'], ['33', 'thicker', 'wide'], ['34', 'full', 'thumb'], ['34', 'students', 'explain'], ['34', 'commits', 'tell'], ['35', 'gold', 'pointL'], ['35', 'person', 'shrug'], ['35', 'wrong', 'narrow'],
  ['21', 'This', 'pointL'], ['21', 'three', 'three'], ['21', 'find', 'think'],
  ['22', 'backwards', 'back'], ['23', 'review', 'beatR'], ['23', '95%', 'thumb'], ['24', 'five', 'explain'], ['25', 'built', 'beatL'], ['25', 'why', 'tell'], ['26', 'scored', 'beatR'], ['27', 'Python,', 'explain'], ['28', 'degree', 'heart'], ['29', 'started', 'small'],
  ['30', 'tools', 'offerL'], ['30', 'rolling', 'pointUpL'], ['31', "that's", 'heart'], ['31', 'open', 'wide'], ['32', 'write', 'pointDown'], ['32', 'Thank', 'namaste', 0.15],
];
export const WINK = ['25', 'eye'];

const plain = (w) => w.toLowerCase().replace(/[^a-z0-9'-]/g, '');
export function wordAt(tour, id, word, nth = 1) {
  const line = tour.lines.find((l) => l.id === id); if (!line) throw new Error(`no line ${id}`);
  let n = 0; for (const [w, s] of line.words) if (plain(w).startsWith(plain(word)) && ++n === nth) return line.start + s;
  throw new Error(`line ${id} has no "${word}"`);
}
// a gesture whose word is gone is left out: the tour goes on without it (tests/guide.test.mjs would tell you)
export const acts = (tour) => ACTS.flatMap(([id, word, act, lead = 0.28, nth = 1]) => { try { return [{ t: Math.max(0, wordAt(tour, id, word, nth) - lead), act }]; } catch { return []; } }).sort((a, b) => a.t - b.t);
export const maybe = (tour, id, word) => { try { return wordAt(tour, id, word); } catch { return Infinity; } };

// captions: whole sentences where they fit, otherwise cut where a reader would pause
const JOINTS = new Set(['and', 'into', 'that', 'with', 'but', 'when', 'for', 'or', 'to', 'in', 'of', 'which']);
export function captions(tour, most = 64) {
  const out = [];
  for (const line of tour.lines) {
    const sentences = [[]]; line.words.forEach((w, i) => { sentences.at(-1).push(w); if (/[.?!]$/.test(w[0]) && i < line.words.length - 1) sentences.push([]); });
    const split = (ws) => {
      const size = (x) => x.map(([w]) => w).join(' ').length; if (size(ws) <= most) return [ws];
      let best = 1, score = 1e9; for (let i = 2; i < ws.length - 1; i++) { const l = size(ws.slice(0, i)), all = size(ws), parts = Math.ceil(all / most); const even = Math.abs(l - all / parts) / 10; const pause = /,$/.test(ws[i - 1][0]) ? -3.2 : JOINTS.has(ws[i][0].toLowerCase()) ? -1.6 : 0; const gap = -Math.min(2, (ws[i][1] - ws[i - 1][2]) * 8); const v = even + pause + gap + (l > most ? 50 : 0); if (v < score) { score = v; best = i; } }
      return [ws.slice(0, best), ...split(ws.slice(best))];
    };
    for (const sentence of sentences) for (const ws of split(sentence)) out.push({ t: line.start + ws[0][1], end: line.start + ws.at(-1)[2], text: ws.map(([w]) => w).join(' ') });
  }
  // very short sentences share a caption with their neighbour
  for (let i = out.length - 2; i >= 0; i--) { const p = out[i], q = out[i + 1]; if ((p.text.length < 16 || q.text.length < 16) && p.text.length + q.text.length < most && q.t - p.end < 0.45) { p.text += ` ${q.text}`; p.end = q.end; out.splice(i + 1, 1); } }
  out.forEach((c, i) => { const next = out[i + 1]; c.end = next && next.t - c.end < 0.7 ? next.t : c.end + 0.45; }); return out;
}

// when each chapter begins: a moment before its first line
export function chapters(tour) { const out = []; for (const l of tour.lines) if (out.at(-1)?.id !== l.at) out.push({ id: l.at, t: l.start }); return out; }
export const chapterAt = (list, t, early = 0.6) => { let c = list[0]; for (const x of list) if (t >= x.t - early) c = x; return c; };

// Where the page is at any moment. at = functions that give scroll positions for places on this screen:
//   top(), roles(), work(), film(id, t), home(id), more(), tin(i, how) (how: 0 closed .. 1 open), review(), job(id), credits(k), contact()
export function route(tour, at) {
  const L = (id) => tour.lines.find((l) => l.id === id), s = (id) => L(id).start, e = (id) => L(id).end; const keys = []; const go = (t, y) => { const last = keys.at(-1); keys.push([last ? Math.max(t, last[0] + 0.05) : t, last ? Math.max(y, last[1]) : y]); };
  go(0, at.top()); go(e('03') + 0.10, at.top()); go(s('04') + 0.20, at.roles(0)); go(s('04') + 4.2, at.roles(0)); go(e('04') - 2.2, at.roles(1)); go(e('05') + 0.05, at.roles(1));
  go(s('06') + 0.9, at.work()); go(e('06') + 0.1, at.film('ai-finance', 0));
  go(s('07') + 0.6, at.film('ai-finance', 0.10)); go(s('08') - 0.2, at.film('ai-finance', 0.35)); go(e('09') - 0.8, at.film('ai-finance', 0.72)); go(s('10') + 2.2, at.film('ai-finance', 0.96)); go(e('10') + 0.05, at.film('ai-finance', 1)); go(e('10') + 1.15, at.home('ai-finance'));
  go(s('11') + 0.3, at.film('shl', 0)); go(s('11') + 1.6, at.film('shl', 0.12)); go(e('11'), at.film('shl', 0.44)); go(e('12') - 0.7, at.film('shl', 0.86)); go(s('13') + 0.6, at.film('shl', 0.97)); go(e('13') + 0.1, at.film('shl', 1)); go(e('13') + 1.1, at.home('shl'));
  go(s('14') + 0.3, at.film('facelock', 0)); go(s('14') + 1.5, at.film('facelock', 0.10)); go(s('15'), at.film('facelock', 0.22)); go(s('15') + 2.6, at.film('facelock', 0.60)); go(e('15') + 0.1, at.film('facelock', 0.83)); go(e('17') + 0.1, at.film('facelock', 1)); go(e('17') + 1.0, at.home('facelock'));
  go(s('18') + 0.3, at.film('quizify', 0)); go(s('18') + 1.7, at.film('quizify', 0.30)); go(e('18') - 0.3, at.film('quizify', 0.74)); go(s('19') + 0.7, at.film('quizify', 0.98)); go(e('19') + 0.1, at.film('quizify', 1.02)); go(e('19') + 1.0, at.home('quizify'));
  go(s('20') + 0.7, at.more()); go(e('20'), at.more());
  go(s('33') + 0.9, at.tin(0, 0.1)); go(e('33') - 0.4, at.tin(0, 0.75)); go(e('34') - 0.3, at.tin(0, 1)); go(s('35') + 0.5, at.tin(1, 0)); go(s('35') + 2.2, at.tin(1, 0.9)); go(e('35') + 0.1, at.tin(1, 1)); go(s('21') + 0.7, at.review()); go(e('21') + 0.2, at.review());
  go(s('22') + 0.9, at.job(null));
  for (const [id, job] of [['23', 'shift'], ['24', 'annotation'], ['25', 't-machine'], ['26', 'soul-ai'], ['27', 'staragile'], ['28', 'degree']]) { go(s(id) + 0.55, at.job(job)); go(e(id) - 0.05, at.job(job)); }
  go(s('29') + 0.6, at.job('takeoff')); go(s('29') + 1.6, at.job('takeoff')); go(e('29') - 0.2, at.job('diploma')); go(e('29') + 0.15, at.job('diploma'));
  go(s('30') + 0.3, at.credits(0.10)); go(e('30') + 0.1, at.credits(0.86)); go(s('31') + 0.9, at.contact()); go(tour.secs, at.contact());
  const f = curve(keys); return { keys, y: (t) => f(Math.max(0, Math.min(tour.secs, t)))[0] };
}
