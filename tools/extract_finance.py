"""Turn the AI Finance project's dataset and trained Keras model into data/finance.json.

    python extract_finance.py <cleaned_financial_data.csv> <OverSpendingIndicator_model.h5> <scaler.pkl> <out.json>

The scaler file is a pickle, and unpickling runs code, so it is never loaded:
its three float64 arrays are located by value instead.
"""
import csv, datetime as dt, json, struct, sys
import h5py
import numpy as np

csv_path, h5_path, pkl_path, out_path = sys.argv[1:5]
FEATURES = ['Spending-to-Income Ratio', 'Subscription Burden (%)', 'Goal Impact (%)', 'Amount', 'Remaining Budget']

rows = list(csv.DictReader(open(csv_path, encoding='utf-8')))
X = np.array([[float(r[f]) for f in FEATURES] for r in rows])
y = np.array([int(r['Overspending Indicator']) for r in rows])

# --- scaler: find mean_, var_, scale_ as raw little-endian doubles
raw = open(pkl_path, 'rb').read()
def find(target, tol):
    for i in range(len(raw) - 40 + 1):
        v = np.array(struct.unpack_from('<5d', raw, i))
        if np.all(np.isfinite(v)) and np.all(np.abs(v - target) <= tol * np.abs(target)):
            return v
    raise SystemExit('scaler array not found')
mean = find(X.mean(0), 0.06)
scale = find(X.std(0), 0.20)
var = find(X.var(0), 0.40)
assert np.allclose(scale ** 2, var), 'scale and variance disagree'

# --- weights
layers = []
with h5py.File(h5_path, 'r') as f:
    found = {}
    f['model_weights'].visititems(lambda n, o: found.__setitem__(n, o[()]) if isinstance(o, h5py.Dataset) else None)
kernels = sorted((n for n in found if 'kernel' in n), key=lambda n: {64: 0, 32: 1, 1: 2}[found[n].shape[1]])
for n, act in zip(kernels, ['relu', 'relu', 'sigmoid']):
    layers.append((found[n].astype(np.float64), found[n.replace('kernel', 'bias')].astype(np.float64), act))

def forward(x):
    a = (x - mean) / scale
    for w, b, act in layers:
        a = a @ w + b
        a = np.maximum(a, 0) if act == 'relu' else 1 / (1 + np.exp(-a))
    return a[:, 0]

p = forward(X)
print('layers', [l[0].shape for l in layers], 'parameters', sum(w.size + b.size for w, b, _ in layers))
print('agreement with its own labels: %.4f on %d rows' % (((p > .5).astype(int) == y).mean(), len(y)))

# --- payments: one row per transaction, using the budget row for its own category
cats = sorted({r['Category_trans'] for r in rows})
start = dt.date(2024, 1, 1)
pay = [[(dt.date.fromisoformat(r['Date']) - start).days, cats.index(r['Category_trans']), float(r['Amount']), int(r['Overspending Indicator'])]
       for r in rows if r['Category_trans'] == r['Category_budget']]
pay.sort()
assert len(pay) == 1000

rng = np.random.default_rng(7)
pick = rng.choice(len(X), 24, replace=False)
round_ = lambda a, n: np.round(a, n).tolist()
json.dump({
    'categories': cats,
    'payments': pay,
    'features': FEATURES,
    'typical': round_(np.median(X, 0), 4),
    'model': {'mean': mean.tolist(), 'scale': scale.tolist(),
              'layers': [{'w': round_(w, 5), 'b': round_(b, 5), 'act': act} for w, b, act in layers]},
    'check': [{'x': X[i].tolist(), 'p': round(float(p[i]), 6)} for i in pick],
}, open(out_path, 'w'), separators=(',', ':'))
print('payments', len(pay), 'flagged', sum(q[3] for q in pay), 'total', round(sum(q[2] for q in pay), 2))
