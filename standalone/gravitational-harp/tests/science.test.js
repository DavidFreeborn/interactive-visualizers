import test from 'node:test';
import assert from 'node:assert/strict';
import { AU, SUN_GM, KEPLER_YEAR, TAU, DEG, SPIRAL_LIMITS, eccentricAnomaly, ellipsePoint, elements, orbitPosition,
  ellipseCrossings, spiralCrossings, createCrossingIndex, crossingsBetween, nextStableCrossing, placePlanet, periodAt, radiusForPeriod } from '../../../docs/gravitational-harp/src/orbits.js';
import { midiFrequency, parseNote, noteLabel, linearDensity, stringLength, stringFrequency, tunedString } from '../../../docs/gravitational-harp/src/music.js';
import { pluckCoefficients } from '../../../docs/gravitational-harp/src/audio.js';

const star = { mass: 1, yearSeconds: 6, metresPerUnit: .25 };
const planet = { id: 'p', kind: 'circle', a: 1, e: .6, rotation: 0, phase: 0, direction: 1, drift: -.03 };
const line = (x1, y1, x2, y2) => ({ a: { x: x1, y: y1 }, b: { x: x2, y: y2 } });
const close = (actual, expected, epsilon = 1e-9) =>
  assert.ok(Math.abs(actual - expected) <= epsilon, String(actual) + ' differs from ' + expected);

test('reference mass, scale and the period–axis law', () => {
  close(AU, 149597870700);
  close(SUN_GM, 1.3271244e20);
  close(KEPLER_YEAR / 86400, 365.2569, .0001);
  close(periodAt(1, star), 6);
  close(periodAt(4, star), 48);
  close(periodAt(1, { ...star, mass: 4 }), 3);
  for (const t of [.04, 2, 30, 128]) close(periodAt(radiusForPeriod(t, star), star), t);
});

test('bounded Kepler solve around the full circle through the maximum supported eccentricity', () => {
  for (const e of [0, .15, .65, .88]) {
    for (const offset of [-27, 0, 30]) {
      for (let i = -360; i <= 360; i++) {
        const expected = i * Math.PI / 361;
        const E = eccentricAnomaly(expected + offset * TAU, e);
        close(E - e * Math.sin(E), expected, 7e-14);
      }
    }
  }
});

test('ellipse has the star at its focus and conserves angular momentum and specific energy', () => {
  for (const direction of [-1, 1]) {
    const el = elements({ ...planet, direction, kind: 'ellipse', rotation: 42 }, star);
    const gm = (TAU / star.yearSeconds) ** 2;
    const radius = p => Math.hypot(p.x, p.y);
    close(radius(orbitPosition(el, 0)), .4);
    close(radius(orbitPosition(el, 3)), 1.6);
    close(orbitPosition(el, 6).y, orbitPosition(el, 0).y);
    const h = 1e-5;
    for (const time of [.1, .4, 1, 2.4, 4.7, 5.9]) {
      const p = orbitPosition(el, time);
      const p1 = orbitPosition(el, time - h);
      const p2 = orbitPosition(el, time + h);
      const vx = (p2.x - p1.x) / (2 * h);
      const vy = (p2.y - p1.y) / (2 * h);
      close(p.x * vy - p.y * vx, direction * Math.sqrt(gm * (1 - el.e ** 2)), 2e-8);
      close((vx * vx + vy * vy) / 2 - gm / radius(p), -gm / 2, 2e-8);
    }
  }
});

test('analytic intersections distinguish crossings of finite strings, tangencies and fixed anchors', () => {
  const el = elements(planet, star);
  const two = ellipseCrossings(el, line(-2, 0, 2, 0)).sort((a, b) => a.start - b.start);
  assert.deepEqual(two, [{ start: 0, u: .75 }, { start: 3, u: .25 }]);
  assert.deepEqual(ellipseCrossings(el, line(0, 0, 2, 0)), [{ start: 0, u: .5 }]);
  for (const miss of [line(-2, 1, 2, 1), line(1, 0, 2, 0), line(1.1, 0, 2, 0), line(-.6, 0, .6, 0)]) {
    assert.deepEqual(ellipseCrossings(el, miss), []);
  }
  assert.equal(ellipseCrossings(el, line(-2, .9999999, 2, .9999999)).length, 2);
});

test('rotated eccentric ellipse hits analytic positions in both directions', () => {
  for (const direction of [1, -1]) {
    const el = elements({ ...planet, kind: 'ellipse', e: .83, rotation: 137, phase: 73, direction }, star);
    const p = ellipsePoint(el, .74);
    const q = ellipsePoint(el, 3.03);
    const dx = q.x - p.x;
    const dy = q.y - p.y;
    const string = line(p.x - .15 * dx, p.y - .15 * dy, q.x + .19 * dx, q.y + .19 * dy);
    const hits = ellipseCrossings(el, string);
    assert.equal(hits.length, 2);
    for (const { start, u } of hits) {
      const pt = orbitPosition(el, start);
      close(pt.x, string.a.x + (string.b.x - string.a.x) * u);
      close(pt.y, string.a.y + (string.b.y - string.a.y) * u);
    }
  }
});

test('crossing windows use a half-open convention and preserve seam attacks', () => {
  const index = createCrossingIndex({ star, planets: [planet], strings: [line(-2, 0, 2, 0)] });
  assert.deepEqual(crossingsBetween(index, 0, 6).map(x => x.time), [0, 3]);
  assert.deepEqual(crossingsBetween(index, 3, 9).map(x => x.time), [3, 6]);
  assert.deepEqual(crossingsBetween(index, 6, 6.001).map(x => x.time), [6]);
  assert.deepEqual(crossingsBetween(index, 6.001, 9).map(x => x.time), []);
});

test('driven spiral crosses a diameter at exact logarithmic times with no duplicate edges', () => {
  for (const drift of [-.03, .042]) {
    for (const direction of [-1, 1]) {
      const el = elements({ ...planet, kind: 'spiral', drift, direction }, star);
      const string = line(-8, 0, 8, 0);
      const hits = spiralCrossings(el, string, 0, 6);
      const expected = [];
      for (let k = 0; ; k++) {
        const t = -Math.log1p(-1.5 * drift * k * Math.PI / Math.abs(el.omega)) / (1.5 * drift);
        if (!(t < 6)) break;
        expected.push(t);
      }
      assert.equal(hits.length, expected.length);
      hits.forEach((hit, index) => close(hit.time, expected[index], 1e-9));
      const firstNonzero = expected[1];
      const combined = [...spiralCrossings(el, string, 0, firstNonzero), ...spiralCrossings(el, string, firstNonzero, 6)];
      assert.equal(combined.length, expected.length);
      close(Math.hypot(...Object.values(orbitPosition(el, el.expiry + 9))), SPIRAL_LIMITS[drift > 0 ? 1 : 0], 1e-10);
      assert.deepEqual(spiralCrossings(el, string, el.expiry, el.expiry + 2), []);
    }
  }
});

test('driven spiral satisfies the prescribed central gravity plus radial and tangential accelerations', () => {
  for (const drift of [-.023, .021]) {
    for (const direction of [-1, 1]) {
      const el = elements({ ...planet, kind: 'spiral', drift, direction }, star);
      for (const t of [2, 4, 8, 16]) {
        const h = .0001;
        const [minus, point, plus] = [orbitPosition(el, t - h), orbitPosition(el, t), orbitPosition(el, t + h)];
        const r = Math.hypot(point.x, point.y);
        const ax = (plus.x - point.x * 2 + minus.x) / h ** 2;
        const ay = (plus.y - point.y * 2 + minus.y) / h ** 2;
        const radial = (point.x * ax + point.y * ay) / r;
        const tangent = (point.x * ay - point.y * ax) / r;
        const gm = (TAU / star.yearSeconds) ** 2;
        const omega = direction * Math.sqrt(gm / r ** 3);
        close(radial, -gm / r ** 2 + drift ** 2 * r, 2e-6);
        close(tangent, drift * r * omega / 2, 2e-6);
      }
    }
  }
});

test('drag placement reconstructs coordinates at the current time for all orbit types', () => {
  const target = { x: .77, y: -.47 };
  for (const [kind, e] of [['circle', .57], ['ellipse', .57], ['ellipse', 0], ['spiral', .57]]) {
    const initial = { ...planet, kind, e, rotation: 64, drift: .023, direction: -1 };
    const at = 1.47;
    const replacement = placePlanet(initial, star, target, at);
    const actual = orbitPosition(elements({ ...initial, ...replacement }, star), at);
    close(actual.x, target.x);
    close(actual.y, target.y);
  }
});

test('string length, mass density, tension and 12-tone tuning obey their laws', () => {
  close(midiFrequency(69), 440);
  close(midiFrequency(81), 880);
  close(midiFrequency(60), 261.6255653, 1e-7);
  assert.equal(parseNote('B♭4'), 70);
  assert.equal(parseNote('C#5'), 73);
  assert.equal(parseNote('C♭5'), 71);
  assert.equal(noteLabel(70, true), 'B♭4');
  assert.ok(Number.isNaN(parseNote('Bb')));
  const string = tunedString({ ...line(-1, 0, 1, 0), diameter: .42, material: 'nylon' }, star, 69);
  close(stringLength(string, star), .5);
  close(linearDensity(.42, 'nylon'), 1150 * Math.PI * .00021 ** 2);
  close(stringFrequency(string, star), 440);
  close(stringFrequency({ ...string, b: { x: 3, y: 0 } }, star), 220);
  close(stringFrequency({ ...string, diameter: .84 }, star), 220);
  close(stringFrequency({ ...string, tension: 4 * string.tension }, star), 880);
  close(stringFrequency(tunedString({ ...string, material: 'steel' }, star), star), 440);
});

test('pluck position gives the expected harmonic nodes', () => {
  const middle = pluckCoefficients(.5, 24, 'harp');
  const quarter = pluckCoefficients(.25, 24, 'harp');
  for (let n = 2; n <= 24; n += 2) close(middle[n], 0);
  for (let n = 4; n <= 24; n += 4) close(quarter[n], 0);
  assert.ok(Math.abs(quarter[2]) > .1);
  assert.ok(middle[1] > 0);
  assert.ok(middle[3] < 0);
});

test('spiral crossings agree with an independent sampled reference on finite oblique segments', () => {
  let seed = 314782;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let k = 0; k < 48; k++) {
    const el = elements({ ...planet, kind: 'spiral', drift: (random() - .5) * .104,
      a: .45 + random() * 1.5, phase: random() * 360, direction: k % 2 ? 1 : -1 }, star);
    const string = line(...Array.from({ length: 4 }, () => (random() - .5) * 5));
    const { a, b } = string;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const normal = t => { const p = orbitPosition(el, t); return dx * (p.y - a.y) - dy * (p.x - a.x); };
    const found = [];
    const end = 7.4;
    const n = 4100;
    for (let i = 0, previous = normal(0); i < n; i++) {
      let lo = end * i / n;
      let hi = end * (i + 1) / n;
      const after = normal(hi);
      if (previous * after < 0) {
        for (let j = 0; j < 39; j++) {
          const t = (lo + hi) / 2;
          if (normal(t) * previous > 0) lo = t;
          else hi = t;
        }
        const time = (lo + hi) / 2;
        const p = orbitPosition(el, time);
        const u = ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy);
        if (u > 0 && u < 1) found.push(time);
      }
      previous = after;
    }
    const actual = spiralCrossings(el, string, 0, end);
    assert.equal(actual.length, found.length);
    for (let j = 0; j < found.length; j++) close(actual[j].time, found[j], 5e-10);
  }
});

test('a stationary inflection plucks once even though its first derivative vanishes', () => {
  const el = elements({ kind: 'spiral', phase: 259.6833563502878, a: .8303432865114883,
    drift: -.034504683867562565, direction: 1 }, { yearSeconds: 109.13892949, mass: .054322791006416085 });
  const string = line(.5840376887316013, .1154528817499969, -.6528682204137176, -1.456190771220164);
  const time = Math.log(Math.abs(el.omega * Math.SQRT2 / el.rate)) / (1.5 * el.rate);
  const hits = spiralCrossings(el, string, time - .5, time + .5);
  assert.equal(hits.length, 1);
  close(hits[0].time, time, 1e-9);
  assert.deepEqual(spiralCrossings(el, string, time - .5, time), []);
  close(spiralCrossings(el, string, time, time + .5)[0].time, time, 1e-9);
});

test('the next stable crossing can be found across a long silent interval', () => {
  const index = createCrossingIndex({ star: { ...star, yearSeconds: 120 },
    planets: [{ ...planet, phase: 90 }], strings: [line(.4, 0, 2, 0)] });
  close(nextStableCrossing(index, 0), 90);
  close(nextStableCrossing(index, 90 - 1e-8), 90);
  close(nextStableCrossing(index, 90 + 1e-8), 210);
  close(nextStableCrossing(index, 625), 690);
});
