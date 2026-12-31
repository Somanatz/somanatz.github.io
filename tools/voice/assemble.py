"""Builds the tour from recorded takes: assets/voice/tour.mp3 and data/tour.json (words, mouth shapes, times).

  1. edit script.py                                                  what he says
  2. python record.py STUDIO_TOOLS takes [--only 07,08]              a few takes of each line (graphics card)
  3. python STUDIO_TOOLS/natural.py takes                            how natural each take sounds (optional, writes takes/natural.json)
  4. python assemble.py takes ../..                                  picks the clearest, most natural take of every line and joins them
  5. node --test                                                     tells you if a gesture in js/lib/plan.js lost its word

Speech is checked with words.py (Parakeet) from the folder in WORDS_KIT."""
import sys, os, json, glob, re, base64, subprocess, difflib, ctypes, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); sys.path.insert(0, os.environ.get('WORDS_KIT', os.path.expanduser('~/claude-animation-skills/kit'))); takes, site = sys.argv[1:3]; 
import words as W, lips; from script import LINES
if os.name == 'nt':                                                                        # ask Windows for the fast cores
    class _P(ctypes.Structure): _fields_ = [('v', ctypes.c_ulong), ('c', ctypes.c_ulong), ('s', ctypes.c_ulong)]
    _k = ctypes.WinDLL('kernel32'); _k.GetCurrentProcess.restype = ctypes.c_void_p; _s = _P(1, 1, 0); _k.SetProcessInformation(ctypes.c_void_p(_k.GetCurrentProcess()), 4, ctypes.byref(_s), ctypes.sizeof(_s))
SR = 44100; norm = lambda t: re.sub(r'[^a-z0-9 ]', '', t.lower().replace('-', ' ')).split()
SAME = {'quizify': 'quizify', 'facelock': 'face lock', 'staragile': 'star agile', 'stepwise': 'step wise', '150': 'a hundred and fifty', 'xrays': 'x rays', '518': 'five hundred and eighteen', '44': 'forty four', '95': 'ninety five', 'shl': 's h l', 'tmachine': 't machine', '10': 'ten', '5': 'five', '1000': 'a thousand', '6': 'six', '3': 'three', '4': 'four', 'percent': 'percent'}
def tidy(t):
    t = t.lower().replace('%', ' percent').replace('-', ' '); t = re.sub(r"[^a-z0-9' ]", ' ', t); return ' '.join(SAME.get(w.replace("'", ''), w.replace("'", '')) for w in t.split()).split()
def close(a, b): return difflib.SequenceMatcher(a=tidy(a), b=tidy(b), autojunk=False).ratio()
def read(f, sr): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-f', 'f32le', '-ac', '1', '-ar', str(sr), '-'], capture_output=True).stdout, np.float32)
if __name__ == '__main__':
    rec = W.recognizer(); nat = json.load(open(takes + '/natural.json')) if os.path.exists(takes + '/natural.json') else {}; acc = json.load(open(takes + '/accent.json')) if os.path.exists(takes + '/accent.json') else {}; picked = {}; report = []; known = {}
    for f in glob.glob(takes + '/heard_*.json'): known.update(json.load(open(f)))
    for id_, place, how, text in LINES:
        rows = []
        for f in sorted(glob.glob(f'{takes}/{id_}_*.wav')):
            k = os.path.basename(f)[:-4]; x = read(f, 16000); heard = known.get(k)
            if heard is None: s = rec.create_stream(); s.accept_waveform(16000, x); rec.decode_stream(s); heard = s.result.text.strip()
            n = len(text.split()); loud = np.abs(x) > .02 * np.abs(x).max(); on = np.where(loud)[0]; secs = (on[-1] - on[0]) / 16000 if len(on) else 9; rate = n / secs * 60
            rows.append((3.2 * close(text, heard) + .45 * nat.get(k, 3) + .9 * acc.get(k, .5) - .0075 * max(0, abs(rate - 162) - 20) - (.8 if id_ == '25' and 'gaze' not in heard else 0), k, round(close(text, heard), 2), nat.get(k), acc.get(k), round(rate), heard))
        rows.sort(reverse=True); picked[id_] = rows[0][1]; report.append(f"{id_} {rows[0][1]} match {rows[0][2]} natural {rows[0][3]} indian {rows[0][4]} {rows[0][5]} wpm" + ('' if rows[0][2] > .985 else f"   HEARD: {rows[0][6]}"))
    print('\n'.join(report)); json.dump(picked, open(os.path.join(HERE, 'picked.json'), 'w'), indent=1)
    if '--pick' in sys.argv: sys.exit()
    # ---------------------------------------------------------------- one track
    REC = rec; W.recognizer = lambda: REC; lips.words = lambda wav, text: W.timings(wav, text); from scipy.signal import butter, sosfilt
    GAP = {'01': .45, '02': .45, '03': 1.95, '04': .45, '05': .80, '06': .75, '07': .45, '08': .45, '09': .55, '10': 1.75, '11': .45, '12': .50, '13': 1.70, '14': .55, '15': .50, '16': .45, '17': 1.60, '18': .60, '19': 1.60, '20': 1.35, '33': .50, '34': .55, '35': 1.60, '21': 2.10, '22': .75, '23': .60, '24': .60, '25': .70, '26': .60, '27': .60, '28': .65, '29': 1.10, '30': .95, '31': .50, '32': 2.2}
    def kw(x):
        from scipy.signal import lfilter
        y = lfilter([1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, 0.73248077421585], x); return lfilter([1, -2, 1], [1, -1.99004745483398, 0.99007225036621], y)
    def level(x):
        y = kw(x); n = int(.4 * SR); p = np.array([(y[i:i + n] ** 2).mean() for i in range(0, max(1, len(y) - n), n // 4)]) + 1e-12; p = p[p > p.max() * 10 ** -2.5]; return 10 * np.log10(p.mean()) - .691
    tmp = os.path.join(HERE, 'lines'); os.makedirs(tmp, exist_ok=True); track = [np.zeros(int(.35 * SR), np.float32)]; t = .35; lines = []; F = 30; bits = []
    for id_, place, how, text in LINES:
        x = read(f'{takes}/{picked[id_]}.wav', SR).astype(np.float64); x = sosfilt(butter(2, 72, 'hp', fs=SR, output='sos'), x); on = np.where(np.abs(x) > .012 * np.abs(x).max())[0]; a, b = max(0, on[0] - int(.03 * SR)), min(len(x), on[-1] + int(.10 * SR)); x = x[a:b]
        k = int(.008 * SR); x[:k] *= np.linspace(0, 1, k); k = int(.06 * SR); x[-k:] *= np.linspace(1, 0, k); x *= 10 ** ((-17.5 - level(x)) / 20); e = np.abs(x); top = .82; x = np.where(e > top * .8, np.sign(x) * (top * .8 + (top * .2) * np.tanh((e - top * .8) / (top * .2))), x)
        f = f'{tmp}/{id_}.wav'; subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f64le', '-ac', '1', '-ar', str(SR), '-i', '-', f], input=x.tobytes(), check=True); r = lips.track(f, text); d = len(x) / SR
        ws = [[re.sub(r'^S$', 'SHL', w[0]) if id_ == '11' else w[0], w[1], min(w[2], round(d, 2))] for w in r['words']]
        if id_ == '11': j = next(i for i, w in enumerate(ws) if w[0] == 'SHL'); ws = ws[:j] + [['SHL', ws[j][1], ws[j + 2][2]]] + ws[j + 3:]
        for said, seen in (('forty-four', '44'), ('five hundred and eighteen', '518'), ('ninety-five percent', '95%')):          # numbers read better as numbers
            k = said.split(); plain = [re.sub(r'[^a-z-]', '', w[0].lower()) for w in ws]
            for i in range(len(ws) - len(k) + 1):
                if plain[i:i + len(k)] == k: ws = ws[:i] + [[seen, ws[i][1], ws[i + len(k) - 1][2]]] + ws[i + len(k):]; break
        show = {'T': 'T-Machine', 'Star': 'StarAgile,', 'Step': 'StepWise,'}; out = []; skip = False
        for i, w in enumerate(ws):
            if skip: skip = False; continue
            if id_ in ('25', '27', '34') and w[0] in show: out.append([show[w[0]], w[1], ws[i + 1][2]]); skip = True
            else: out.append(w)
        lines.append({'id': id_, 'at': place, 'start': round(t, 3), 'end': round(t + d, 3), 'words': out}); bits.append((t, r)); track.append(x.astype(np.float32)); gap = GAP[id_]; track.append(np.zeros(int(gap * SR), np.float32)); t += len(x) / SR + int(gap * SR) / SR
    x = np.concatenate(track); secs = len(x) / SR; n = int(secs * F) + 3; M = np.zeros((5, n)); M[1] = 100
    for t0, r in bits:
        i0 = t0 * F; m = len(r['open'])
        for c, key in enumerate(('open', 'wide', 'teeth', 'loud', 'stress')):
            v = np.array(r[key], float); at = np.arange(int(np.ceil(i0)), min(n, int(i0 + m - 1))); M[c, at] = np.interp(at - i0, np.arange(m), v) + (100 if c == 1 else 0)
    os.makedirs(site + '/assets/voice', exist_ok=True); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-i', '-', '-c:a', 'libmp3lame', '-b:a', '80k', '-map_metadata', '-1', site + '/assets/voice/tour.mp3'], input=x.tobytes(), check=True)
    json.dump({'secs': round(secs, 3), 'fps': F, 'lines': lines, 'mouth': base64.b64encode(np.clip(np.round(M), 0, 200).astype(np.uint8).tobytes()).decode()}, open(site + '/data/tour.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print(f"{secs:.0f} s, {os.path.getsize(site + '/assets/voice/tour.mp3') / 1e6:.2f} MB voice, {os.path.getsize(site + '/data/tour.json') // 1024} KB data")
