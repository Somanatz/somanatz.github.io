// Runs the AI Finance project's trained Keras network (5 > 64 > 32 > 1) in the browser.

const ACT = {
  relu: (v) => (v > 0 ? v : 0),
  sigmoid: (v) => 1 / (1 + Math.exp(-v)),
};

export function forward(model, features) {
  let a = features.map((v, i) => (v - model.mean[i]) / model.scale[i]);
  const activations = [];
  for (const { w, b, act } of model.layers) {
    const out = b.slice();
    for (let i = 0; i < a.length; i++) {
      if (a[i] === 0) continue;
      const row = w[i];
      for (let j = 0; j < out.length; j++) out[j] += a[i] * row[j];
    }
    a = out.map(ACT[act]);
    activations.push(a);
  }
  return { p: a[0], activations };
}
