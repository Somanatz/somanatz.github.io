"""Mouth shapes for a recorded line: word times from the audio, sounds from the text, loudness from the audio.
   kit python lips.py IN.wav "text" OUT.json      30 values a second: open, wide (- round), teeth, loud, stress (0..99, wide -99..99)"""
import sys, os, json, re, subprocess, numpy as np
KIT = os.environ.get('WORDS_KIT', os.path.expanduser('~/claude-animation-skills/kit')); FPS = 30     # WORDS_KIT: the folder with words.py
import espeakng_loader
from phonemizer.backend.espeak.wrapper import EspeakWrapper
EspeakWrapper.set_library(espeakng_loader.get_library_path())
try: EspeakWrapper.set_data_path(espeakng_loader.get_data_path())
except Exception: pass
from phonemizer.backend import EspeakBackend
# sound -> (open, wide, teeth, how long it lasts compared with others)
V = {'ɑ': (.95, .10, 0, 1.5), 'a': (.95, .20, 0, 1.4), 'æ': (.85, .45, 0, 1.4), 'ʌ': (.55, .05, 0, 1.0), 'ə': (.36, .0, 0, .7), 'ɐ': (.42, .0, 0, .7), 'ɛ': (.60, .50, 0, 1.2), 'e': (.52, .60, 0, 1.2), 'ɪ': (.34, .52, 0, .9), 'i': (.26, .92, .1, 1.2), 'ɔ': (.66, -.55, 0, 1.4), 'o': (.52, -.72, 0, 1.2), 'ʊ': (.32, -.75, 0, .9), 'u': (.24, -1., 0, 1.2), 'ɜ': (.42, -.25, 0, 1.3), 'ɚ': (.36, -.30, 0, 1.0), 'ᵻ': (.32, .45, 0, .7),
     'm': (0, 0, 0, .9), 'b': (0, 0, 0, .7), 'p': (0, 0, 0, .8), 'f': (.10, .15, .9, 1.), 'v': (.10, .15, .8, .8), 'w': (.14, -1., 0, .8), 'ɹ': (.24, -.45, 0, .8), 'r': (.24, -.4, 0, .8), 'l': (.32, .18, .1, .8), 'ɾ': (.24, .25, .2, .5), 't': (.16, .30, .4, .7), 'd': (.18, .28, .3, .7), 'n': (.18, .22, .2, .8), 's': (.12, .45, .7, 1.), 'z': (.12, .42, .6, .9), 'ʃ': (.18, -.50, .6, 1.), 'ʒ': (.18, -.48, .5, .9), 'θ': (.18, .15, .4, .9), 'ð': (.18, .15, .3, .7), 'k': (.24, .10, 0, .8), 'ɡ': (.24, .08, 0, .8), 'ŋ': (.20, .12, 0, .8), 'h': (.32, .0, 0, .6), 'j': (.22, .72, 0, .6), 'ʔ': (.2, 0, 0, .4), 'x': (.24, .0, 0, .8)}
def words(wav, text):
    t = wav[:-4] + '.script.txt'; open(t, 'w', encoding='utf-8').write(text); subprocess.run([sys.executable, KIT + '/words.py', wav, t], capture_output=True); return json.load(open(wav[:-4] + '.words.json', encoding='utf-8'))
def heard(wav):
    out = wav[:-4] + '.heard.wav'; import shutil; shutil.copy(wav, out); subprocess.run([sys.executable, KIT + '/words.py', out], capture_output=True); w = json.load(open(out[:-4] + '.words.json', encoding='utf-8')); os.remove(out); return ' '.join(x['w'] for x in w)
def sounds(ws, be):
    ipa = be.phonemize([re.sub(r"[^A-Za-z0-9' -]", '', w) or 'a' for w in ws], strip=True, njobs=1); res = []
    for p in ipa: res.append([c for c in p if c in V] or ['ə'])
    return res
def track(wav, text):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', wav, '-f', 'f32le', '-ac', '1', '-ar', '16000', '-'], capture_output=True).stdout; x = np.frombuffer(raw, np.float32); n = int(np.ceil(len(x) / 16000 * FPS)) + 2; hop = 16000 / FPS
    rms = np.array([np.sqrt((np.append(x[max(0, int((i - .8) * hop)):int((i + .8) * hop) + 1], 0) ** 2).mean() + 1e-12) for i in range(n)]); rms = np.nan_to_num(rms); loud = np.clip(rms / (np.percentile(rms, 92) + 1e-9), 0, 1.25)
    ws = words(wav, text); be = EspeakBackend('en-us', with_stress=False, preserve_punctuation=False); ph = sounds([w['w'] for w in ws], be); K_ = 8; fine = np.zeros((n * K_, 3)); weight = np.zeros(n * K_)
    for w, p in zip(ws, ph):
        d = np.array([V[c][3] for c in p]); d = d / d.sum() * max(.06, w['e'] - w['s']); a = w['s']
        for c, k in zip(p, d): i, j = int(a * FPS * K_), max(int(a * FPS * K_) + 1, int((a + k) * FPS * K_)); fine[i:j] = V[c][:3]; weight[i:j] = 1; a += k
    g = np.exp(-.5 * (np.arange(-24, 25) / 9.) ** 2); g /= g.sum(); s = np.stack([np.convolve(fine[:, i], g, 'same') for i in range(3)], 1)[::K_][:n]
    closed = np.zeros(n)                                                                          # lips really meet on m, b, p
    for w, p in zip(ws, ph):
        d = np.array([V[c][3] for c in p]); d = d / d.sum() * max(.06, w['e'] - w['s']); a = w['s']
        for c, k in zip(p, d):
            if c in 'mbp': closed[min(n - 1, int(round((a + k * .5) * FPS)))] = 1
            a += k
    opened = s[:, 0] * (.50 + .55 * np.clip(loud, 0, 1.1)) * np.clip(loud * 5, 0, 1); opened *= 1 - .92 * np.maximum(closed, .35 * np.maximum(np.roll(closed, 1), np.roll(closed, -1)))
    slow = np.convolve(loud, np.ones(5) / 5, 'same'); base = np.convolve(loud, np.ones(31) / 31, 'same'); st = np.clip((slow - base) * 1.9, 0, 1); peak = np.array([st[i] if st[i] == st[max(0, i - 6):i + 7].max() and st[i] > .28 else 0 for i in range(n)]); st = np.convolve(peak, np.exp(-.5 * (np.arange(-6, 7) / 2.4) ** 2), 'same'); q = lambda v, lo=0: [int(round(max(lo, min(1, u)) * 99)) for u in v]
    return {'fps': FPS, 'secs': round(len(x) / 16000, 3), 'open': q(opened), 'wide': q(s[:, 1], -1), 'teeth': q(s[:, 2]), 'loud': q(loud), 'stress': q(st), 'words': [[w['w'], round(w['s'], 2), round(w['e'], 2)] for w in ws]}
if __name__ == '__main__':
    r = track(sys.argv[1], sys.argv[2]); json.dump(r, open(sys.argv[3], 'w'), separators=(',', ':')); print(os.path.basename(sys.argv[1]), r['secs'], 's |', ' '.join(f"{w}@{a}" for w, a, _ in r['words'][:8]), '... | heard as:', heard(sys.argv[1]))
