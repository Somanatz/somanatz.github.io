// Draws the presenter's body off the main thread, so the page never pauses while he is being made.
import { makeBody } from './body.js';
import { packBody } from './pack.js';

const out = packBody(makeBody()); const move = [];
for (const k in out) for (const a in out[k]) move.push(out[k][a].buffer);
postMessage(out, move);
