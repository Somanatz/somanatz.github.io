import { test } from 'node:test';
import assert from 'node:assert/strict';

import { greetingFor, partOfDay } from '../js/lib/greeting.js';
import { ROLES, roleFromSearch, searchForRole } from '../js/lib/roles.js';
import { overlapHours, clockIn, monthIn } from '../js/lib/clock.js';
import { forward } from '../js/lib/network.js';

const at = (h, m = 0) => new Date(2026, 11, 30, h, m);

test('part of day changes at 5, 12, 17 and 21', () => {
  assert.equal(partOfDay(at(4, 59)), 'night');
  assert.equal(partOfDay(at(5)), 'morning');
  assert.equal(partOfDay(at(11, 59)), 'morning');
  assert.equal(partOfDay(at(12)), 'afternoon');
  assert.equal(partOfDay(at(16, 59)), 'afternoon');
  assert.equal(partOfDay(at(17)), 'evening');
  assert.equal(partOfDay(at(20, 59)), 'evening');
  assert.equal(partOfDay(at(21)), 'night');
  assert.equal(partOfDay(at(0)), 'night');
});

test('greeting is English, matches the hour, and never says good night as a hello', () => {
  assert.equal(greetingFor(at(8)).title, 'Good morning');
  assert.equal(greetingFor(at(14)).title, 'Good afternoon');
  assert.equal(greetingFor(at(18)).title, 'Good evening');
  assert.doesNotMatch(greetingFor(at(23)).title, /good night/i);
  for (let h = 0; h < 24; h++) {
    const g = greetingFor(at(h));
    assert.match(g.title + g.lines.join(''), /^[\x20-\x7e\u2019]+$/, `hour ${h} stays in English`);
    assert.ok(g.lines.some((l) => l.includes('Somanath')), 'introduces him by name');
    assert.ok(g.sun >= 0 && g.sun <= 1);
  }
});

test('a reload gets a shorter hello than a first visit', () => {
  const first = greetingFor(at(18), { returning: false });
  const again = greetingFor(at(18), { returning: true });
  assert.ok(again.lines.length < first.lines.length);
  assert.notDeepEqual(first.lines, again.lines);
});

test('a role link is reflected in the greeting', () => {
  const role = roleFromSearch('?for=data-engineer');
  assert.ok(greetingFor(at(9), { role }).lines.some((l) => /data engineer/i.test(l)));
});

test('all six target roles exist, each with a pitch and at least three proofs', () => {
  assert.deepEqual(
    ROLES.map((r) => r.slug),
    ['data-analyst', 'data-engineer', 'ai-data-auditor', 'ai-developer', 'ai-tester', 'cyber-security'],
  );
  for (const r of ROLES) {
    assert.ok(r.pitch.length > 20, r.slug);
    assert.ok(r.proof.length >= 3, r.slug);
    for (const p of r.proof) assert.match(p.href, /^#[a-z-]+$/, `${r.slug}: ${p.text}`);
  }
});

test('role links tolerate case and stray characters, and ignore unknown roles', () => {
  assert.equal(roleFromSearch('?for=Data-Engineer').slug, 'data-engineer');
  assert.equal(roleFromSearch('?for=data%20engineer').slug, 'data-engineer');
  assert.equal(roleFromSearch('?utm=x&for=cyber-security').slug, 'cyber-security');
  assert.equal(roleFromSearch('?for=astronaut'), null);
  assert.equal(roleFromSearch('?for='), null);
  assert.equal(roleFromSearch(''), null);
  assert.equal(roleFromSearch('?for=%E0%A4%A'), null); // malformed escape must not throw
});

test('role search string round-trips and keeps other parameters', () => {
  const role = roleFromSearch('?for=ai-tester');
  assert.equal(searchForRole('', role), '?for=ai-tester');
  assert.equal(searchForRole('?utm=x', role), '?utm=x&for=ai-tester');
  assert.equal(searchForRole('?for=ai-tester&utm=x', null), '?utm=x');
  assert.equal(searchForRole('?for=ai-tester', null), '');
});

test('working-hours overlap with Bengaluru (UTC+5:30, 9 to 6)', () => {
  assert.equal(overlapHours(330), 9); // same time zone
  assert.equal(overlapHours(0), 3.5); // London winter: 9:00-12:30
  assert.equal(overlapHours(480), 6.5); // Singapore: 11:30-18:00
  assert.equal(overlapHours(-480), 0); // San Francisco
  assert.equal(overlapHours(-300), 0); // New York
});

test('clock formats the time in Bengaluru whatever the visitor zone', () => {
  assert.equal(clockIn(new Date('2026-12-30T04:27:00Z')), '09:57');
  assert.equal(clockIn(new Date('2026-12-30T18:30:00Z')), '00:00');
});

test('network forward pass: scaling, relu and sigmoid', () => {
  const model = {
    mean: [1, 1],
    scale: [2, 2],
    layers: [
      { w: [[1, -1], [0, 1]], b: [0, 0], act: 'relu' },
      { w: [[1], [1]], b: [0], act: 'sigmoid' },
    ],
  };
  // x = [3,1] -> scaled [1,0] -> hidden [1, relu(-1)=0] -> sigmoid(1)
  const { p, activations } = forward(model, [3, 1]);
  assert.ok(Math.abs(p - 1 / (1 + Math.exp(-1))) < 1e-9);
  assert.deepEqual(activations[0].map((v) => +v.toFixed(6)), [1, 0]);
});

test('the copyright line turns over to the new month and year by itself', () => {
  assert.equal(monthIn(new Date('2026-12-30T12:00:00Z')), 'December 2026');
  assert.equal(monthIn(new Date('2026-12-31T18:29:00Z')), 'December 2026');     // one minute to midnight in Bengaluru
  assert.equal(monthIn(new Date('2026-12-31T18:30:00Z')), 'January 2027');
});
