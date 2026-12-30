// His feet. Each one is planted on a spot on the floor and stays there while his body passes over it; then it is lifted
// and swings ahead to where he is going to be. So he never skates, whatever his speed, and turning round and stopping
// are steps as well. All in metres: x along the page, z towards you.

import { clamp, lerp, ease } from './rig.js';

const { sin, cos, PI, abs, max, min, sqrt, sign, hypot } = Math;
const ANKLE = [0.096, 0.100, -0.018];                 // where the ankle rests, for his left side (body.js)
const HIP = [0.080, 0.800], LEG = 0.6975;             // top of the leg, and how far it can stretch
// from a to b in the time left, carrying on at the speed it already has and arriving at rest; never overshoots
const glide = (s, a, b, push) => { const d = b - a, m = push * d > 0 ? sign(d) * min(abs(push), abs(d) * 2.6) : 0; return a + d * s * s * (3 - 2 * s) + m * s * (1 - s) * (1 - s); };

export function createSteps() {
  const spot = (s, x, yaw) => { const out = s * 0.106, on = s > 0 ? -0.006 : -0.030; return { x: x + cos(yaw) * out + sin(yaw) * on, z: -sin(yaw) * out + cos(yaw) * on, yaw: yaw + s * 0.16 }; };
  const feet = [1, -1].map((s) => ({ s, ...spot(s, 0, 0), lift: 0, heel: 0, air: null, vx: 0, vz: 0 })); let phase = 0, on = false, dir = 1, how = 0;

  // a foot in the air that is wanted somewhere else sets off again from where it is, at the speed it has
  const aim = (f, secs, high = 0.012) => { f.air = { x: f.x, z: f.z, yaw: f.yaw, heel: f.heel, lift: f.lift, vx: f.vx, vz: f.vz, t: 0, secs, high }; };
  // a small step to t, however far along it is
  const small = (f, dt, t) => {
    f.air.t += dt; const s = clamp(f.air.t / f.air.secs), k = ease(s); f.x = glide(s, f.air.x, t.x, (f.air.vx ?? 0) * f.air.secs); f.z = glide(s, f.air.z, t.z, (f.air.vz ?? 0) * f.air.secs); f.yaw = lerp(f.air.yaw, t.yaw, k); f.lift = (f.air.lift ?? 0) * (1 - ease(s)) + f.air.high * sin(PI * s); f.heel = lerp(f.air.heel, 0, ease(s * 1.3)) + 0.22 * sin(PI * s) * (1 - s);
    if (s >= 1) { f.air = null; f.lift = 0; f.heel = 0; }
  };

  return {
    feet, get phase() { return phase; }, get moving() { return how; },
    // put both feet under him at once, for when he is somewhere new
    land(x, yaw = 0) { for (const f of feet) Object.assign(f, spot(f.s, x, yaw), { lift: 0, heel: 0, air: null }); on = false; },
    // x: where he is, v: how fast (+ to the viewer's right), yaw: which way his body faces, to: which way it wants to face,
    // wants: the speed he is asked for. As soon as that is nothing, his last steps go to where he is about to stop.
    update(dt, { x, v, yaw, to = 0, wants = v }) {
      const speed = abs(v); const go = abs(wants) > 0.05 && speed > 0.10; const stop = x + v * 0.24; how += ((go ? clamp(speed / 0.6) : 0) - how) * (1 - Math.exp(-dt * 9));
      const ahead = min(0.232, 0.105 + 0.085 * speed), behind = min(0.315, 0.125 + 0.115 * speed), down = lerp(0.64, 0.52, clamp((speed - 0.3) / 1.7)); const beat = clamp((ahead + behind) / (down * max(speed, 0.22)), 0.46, 1.25);
      const were = feet.map((f) => [f.x, f.z]); if (go !== on) for (const f of feet) if (f.air) aim(f, 0.24, 0.02);
      if (go && !on) { dir = sign(v); phase = dir > 0 ? down : down - 0.5; }        // off with the foot on that side
      if (go) { dir = sign(v); phase = (phase + dt / beat) % 1; if (phase < 0) phase += 1; }
      on = go;

      if (go) {
        for (const f of feet) {
          let p = (phase + (f.s > 0 ? 0 : 0.5)) % 1; const far = (x - f.x) * dir;
          if (!f.air && p < down && p > 0.25 && far > behind * 1.12 && !feet.some((o) => o !== f && o.air)) { phase = (phase + down - p) % 1; p = down; }      // left behind by a burst of speed: lift it now
          if (f.air?.t !== undefined) {                                       // still finishing a small step from standing still
            if (p >= down) f.air = null; else { small(f, dt, { x: x + v * max(0, f.air.secs - f.air.t) + dir * ahead * 0.5, z: -f.s * dir * 0.058, yaw: dir * 1.46 + f.s * 0.06 }); continue; }
          }
          if (p >= down) {
            f.air ??= { x: f.x, z: f.z, yaw: f.yaw, heel: f.heel, lift: f.lift, vx: f.vx, vz: f.vz }; const s = (p - down) / (1 - down), secs = (1 - down) * beat; const tx = x + v * (1 - s) * (1 - down) * beat + dir * ahead, tz = -f.s * dir * 0.058;
            f.x = glide(s, f.air.x, tx, f.air.vx * secs); f.z = glide(s, f.air.z, tz, f.air.vz * secs); f.yaw = lerp(f.air.yaw, dir * 1.46 + f.s * 0.06, ease(s * 1.4)); f.lift = f.air.lift * (1 - ease(s * 2)) + (0.030 + 0.030 * clamp(speed)) * sin(PI * min(1, s * 1.05)) ** 1.2;
            f.heel = s < 0.30 ? lerp(f.air.heel, 0.62 + 0.30 * clamp(speed / 1.6), ease(s / 0.30)) : lerp(0.62 + 0.30 * clamp(speed / 1.6), -0.24, ease((s - 0.30) / 0.62));
          } else {
            f.air = null; f.lift = 0; const q = p / down; const off = clamp((q - 0.60) / 0.40);                      // heel down first, then flat, then up on the toes
            f.heel = q < 0.16 ? lerp(-0.24, 0, ease(q / 0.16)) : (0.42 + 0.16 * clamp(speed / 1.6)) * off ** 1.7;
          }
        }
      } else {
        // standing: a foot that is not where it belongs takes a small step, one after the other
        const miss = feet.map((f) => { const t = spot(f.s, stop, to); return hypot(f.x - t.x, f.z - t.z) + abs(f.yaw - t.yaw) * 0.16 + (abs(f.heel) > 0.05 ? 0.02 : 0); });
        const busy = feet.some((f) => f.air); if (!busy) { const i = miss[0] >= miss[1] ? 0 : 1; if (miss[i] > 0.034) feet[i].air = { x: feet[i].x, z: feet[i].z, yaw: feet[i].yaw, heel: feet[i].heel, t: 0, secs: clamp(0.17 + miss[i] * 0.35, 0.18, 0.30), high: clamp(miss[i] * 0.28, 0.014, 0.045) }; }
        for (const f of feet) {
          if (!f.air) { f.heel *= Math.exp(-dt * 14); f.lift = 0; continue; }
          small(f, dt, spot(f.s, stop, to));
        }
      }

      feet.forEach((f, i) => { f.vx = f.air ? (f.x - were[i][0]) / max(dt, 1e-4) : 0; f.vz = f.air ? (f.z - were[i][1]) / max(dt, 1e-4) : 0; });

      // ---- hand them to the rig, as seen from his body
      const c = cos(yaw), n = sin(yaw); const out = {}; let height = HIP[1];
      for (const f of feet) {
        const dx = f.x - x, dz = f.z, lx = c * dx - n * dz, lz = n * dx + c * dz; const up = f.lift + max(0, -f.heel) * 0.052;
        out[f.s > 0 ? 'L' : 'R'] = [f.s * lx - ANKLE[0], up, lz - ANKLE[2], f.s * (f.yaw - yaw), f.heel];
        const flat = hypot(lx - f.s * HIP[0], lz + (1 - cos(max(0, f.heel))) * 0.05), ankle = ANKLE[1] + up + sin(max(0, f.heel)) * 0.085; height = min(height, ankle + sqrt(max(0, LEG * LEG - flat * flat)));
      }
      // ---- and what walking does to the rest of him. a: the left leg's place in the step, 0 as its heel meets the floor
      const a = phase * 2 * PI, k = how, quick = clamp(speed / 1.4); const bob = -0.016 * k + (0.007 + 0.006 * quick) * k * -cos(2 * a - 0.75);
      return {
        L: out.L, R: out.R, k, reach: height - HIP[1],
        hips: [0.013 * k * cos(a - 1.75), bob, 0.004 * k], hipTurn: [-(0.09 + 0.07 * quick) * k * cos(a), 0.015 * k, -0.030 * k * cos(a - 1.35)],
        bend: [0.03 * k * cos(a), (0.030 + 0.040 * quick) * k, 0.012 * k * cos(a - 1.35)], chest: [(0.13 + 0.10 * quick) * k * cos(a - 0.15), 0.012 * k, 0.016 * k * cos(a - 1.35)],
        swing: (0.095 + 0.085 * quick) * k * cos(a - 0.22), fold: (0.004 + 0.036 * quick ** 2) * k,
      };
    },
  };
}
