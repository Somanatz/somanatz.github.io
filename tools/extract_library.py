"""Place the SHL catalogue in 3D by meaning and run sample searches, into data/library.json.

    python extract_library.py <shl_product_catalog_combined.csv> <model.onnx> <tokenizer.json> <out.json>

Same model (all-MiniLM-L6-v2), same text (title + test types + description) and same cosine ranking
as the project's recommend.py. The 3D layout is a small t-SNE of those embeddings.
"""
import ast, csv, io, json, sys
import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

csv_path, onnx_path, tok_path, out_path = sys.argv[1:5]
blob = open(csv_path, 'rb').read()
try: text = blob.decode('utf-8')
except UnicodeDecodeError: text = blob.decode('cp1252')
rows = list(csv.DictReader(io.StringIO(text)))
assert len(rows) == 518

tok = Tokenizer.from_file(tok_path).compile()  # tokenizers >= 1.0
MAX_TOKENS = 256  # the model's own limit
so = ort.SessionOptions(); so.intra_op_num_threads = 4
net = ort.InferenceSession(onnx_path, so, providers=['CPUExecutionProvider'])
names = {i.name for i in net.get_inputs()}

def embed(texts):
    enc = [list(tok.encode(x, padding=None, truncation=None).ids) for x in texts]
    enc = [t if len(t) <= MAX_TOKENS else t[:MAX_TOKENS - 1] + t[-1:] for t in enc]  # keep the closing token
    out = [None] * len(texts)
    order = sorted(range(len(texts)), key=lambda i: len(enc[i]))  # batch similar lengths together, far less padding
    for k in range(0, len(order), 16):
        ix = order[k:k + 16]; width = max(len(enc[i]) for i in ix)
        ids = np.array([enc[i] + [0] * (width - len(enc[i])) for i in ix], np.int64)
        mask = np.array([[1] * len(enc[i]) + [0] * (width - len(enc[i])) for i in ix], np.int64)
        feed = {'input_ids': ids, 'attention_mask': mask, 'token_type_ids': np.zeros_like(ids)}
        h = net.run(None, {n: v for n, v in feed.items() if n in names})[0]
        v = (h * mask[..., None]).sum(1) / mask.sum(1)[:, None]
        v /= np.linalg.norm(v, axis=1, keepdims=True)
        for j, i in enumerate(ix): out[i] = v[j]
    return np.array(out)

docs = [f"{r['title'] or ''} {r['test_types'] or ''} {r['description'] or ''}" for r in rows]
E = embed(docs)

# (search text, titles that should not be there, why)
QUERIES = [
    ('Java developer', ['JavaScript (New)'],
     'JavaScript shares a name with Java, not a skill set.'),
    ('Python and SQL data analyst', ['General Entry Level \u2013 Data Entry 7.0 Solution'],
     'Data entry is not data analysis.'),
    ('Network security engineer', ['Sales Engineer Solution', 'Industrial - Semi-skilled 7.1 (International)', 'Industrial - Semi-skilled 7.1 (Americas)', 'Industrial Professional and Skilled 7.1 Solution'],
     'The catalogue has little on security, and the app always returns ten. A minimum score would hide these.'),
    ('Bank teller who handles cash and serves customers', ['Bank Operations Supervisor - Short Form'],
     'A supervisor test is a step too senior for a teller.'),
    ('Contact centre agent answering customer calls', [], ''),
    ('Front end developer with JavaScript, HTML and CSS', ['Node.js (New)', 'ASP.NET 4.5', 'ExpressJS (New)'],
     'Node.js, ASP.NET and Express run on the server, not in the browser.'),
]
Q = embed([q[0] for q in QUERIES])
S = Q @ E.T

# --- 3D t-SNE
def tsne(X, dims=3, perp=28, steps=700, seed=4):
    n = len(X); D = np.maximum(2 - 2 * X @ X.T, 0); np.fill_diagonal(D, 0)
    P = np.zeros((n, n)); target = np.log(perp)
    for i in range(n):
        lo, hi, beta = 0.0, np.inf, 1.0; d = np.delete(D[i], i)
        for _ in range(60):
            p = np.exp(-d * beta); s = p.sum(); H = np.log(s) + beta * (d * p).sum() / s
            if abs(H - target) < 1e-4: break
            if H > target: lo = beta; beta = beta * 2 if hi == np.inf else (beta + hi) / 2
            else: hi = beta; beta = (beta + lo) / 2
        P[i, np.arange(n) != i] = p / s
    P = np.maximum((P + P.T) / (2 * n), 1e-12)
    rng = np.random.default_rng(seed); u, s_, _ = np.linalg.svd(X - X.mean(0), full_matrices=False)
    Y = u[:, :dims] * 1e-2 + rng.normal(0, 1e-4, (n, dims)); V = np.zeros_like(Y); G = np.ones_like(Y)
    for t in range(steps):
        sq = (Y ** 2).sum(1); num = 1 / (1 + sq[:, None] + sq[None] - 2 * Y @ Y.T); np.fill_diagonal(num, 0)
        R = ((P * (12 if t < 200 else 1)) - num / num.sum()) * num
        g = 4 * (np.diag(R.sum(1)) - R) @ Y
        G = np.where(np.sign(g) != np.sign(V), G + .2, np.maximum(G * .8, .01))
        V = (.5 if t < 200 else .8) * V - 120 * G * g; Y = Y + V; Y -= Y.mean(0)
    return Y

Y = tsne(E)
Y -= np.median(Y, 0); Y /= np.abs(Y).max()

def kind(r):
    try: k = ast.literal_eval(r['test_types'] or '[]')
    except (ValueError, SyntaxError): k = []
    return k[0] if k else 'Other'
kinds_all = [kind(r) for r in rows]
kinds = sorted(set(kinds_all), key=lambda k: -kinds_all.count(k))

queries = []
for (text, misses, why), s in zip(QUERIES, S):
    top = np.argsort(s)[::-1][:10]; w = s[top] ** 4; at = (Y[top] * w[:, None]).sum(0) / w.sum()
    titles = [rows[i]['title'].strip() for i in top]
    assert all(m in titles for m in misses), (text, titles)
    queries.append({'text': text, 'at': np.round(at, 4).tolist(), 'top': [[int(i), round(float(s[i]), 4)] for i in top],
                    'misses': sorted(titles.index(m) for m in misses), 'why': why})
    print(text.ljust(50), ' | '.join(f"{t} {s[i]:.2f}" for t, i in zip(titles[:4], top)))
json.dump({'kinds': kinds, 'items': [[r['title'].strip(), kinds.index(k), *np.round(p, 4).tolist()] for r, k, p in zip(rows, kinds_all, Y)], 'queries': queries},
          open(out_path, 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)
print('kinds', {k: kinds_all.count(k) for k in kinds}); print('odd titles', [r['title'] for r in rows if not r['title'].isascii()][:12])
