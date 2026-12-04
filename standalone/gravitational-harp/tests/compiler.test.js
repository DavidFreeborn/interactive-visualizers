import test from 'node:test';
import assert from 'node:assert/strict';
import { compileScore, maximumMatching, scoreCrossings, verifyScore, eventPart } from '../../../docs/gravitational-harp/src/compiler.js';
import { PRESETS, presetScore, emptyScore, changeGrid } from '../../../docs/gravitational-harp/src/presets.js';
import { readProject, projectForScore, orbitStudy } from '../../../docs/gravitational-harp/src/project.js';
import { makeAcousticString, midiFrequency, stringFrequency, loopSeconds, loopTicks, tickSeconds, tunedString } from '../../../docs/gravitational-harp/src/music.js';
import { crossingsBetween, elements, orbitPosition } from '../../../docs/gravitational-harp/src/orbits.js';

function brute(graph, mask = (1 << graph.length) - 1) {
  if (!mask) return 0;
  const i = 31 - Math.clz32(mask & -mask);
  const rest = mask ^ (1 << i);
  return Math.max(brute(graph, rest), ...graph[i].filter(j => rest & (1 << j)).map(j => 1 + brute(graph, rest ^ (1 << j))));
}

test('the pairing solver agrees with exhaustive search on every six-vertex graph', () => {
  const n = 6;
  const choices = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) choices.push([i, j]);
  for (let bits = 0; bits < 2 ** choices.length; bits++) {
    const graph = Array.from({ length: n }, () => []);
    choices.forEach(([i, j], k) => {
      if (bits & (1 << k)) { graph[i].push(j); graph[j].push(i); }
    });
    const mate = maximumMatching(graph);
    assert.equal(mate.filter(i => i !== -1).length / 2, brute(graph));
    assert.ok(mate.every((j, i) => j === -1 || mate[j] === i && graph[i].includes(j)));
  }
});

for (const preset of PRESETS) {
  test(preset.title + ' compiles into a pitched, complete loop with no extra notes', () => {
    const score = presetScore(preset);
    const plan = compileScore(score);
    assert.ok(plan.maxTimeError < 1e-10);
    const expected = score.parts.flatMap(part => part.notes.map(n => String(n.step) + '/' + n.midi + '/' + part.id)).sort();
    const actual = plan.events.map(event =>
      Math.round(event.time / tickSeconds(score)) + '/' + event.string.midi + '/' + eventPart(event)).sort();
    assert.deepEqual(actual, expected);
    for (const s of plan.scene.strings) assert.ok(Math.abs(stringFrequency(s, plan.scene.star) - midiFrequency(s.midi)) < 1e-8);
    const loop = loopSeconds(score);
    const later = scoreCrossings(plan, loop * 5, loop * 6);
    assert.equal(later.length, expected.length);
    later.forEach((hit, index) => assert.equal(hit.time, plan.events[index].time + loop * 5));
    assert.ok(verifyScore(plan.scene, score));
    const saved = readProject(JSON.stringify(projectForScore(score, plan)));
    assert.ok(verifyScore(saved.scene, saved.builtScore));
  });
}

test('an exact unison canon shares strings across phase-shifted planets', () => {
  const score = presetScore(PRESETS.find(p => p.id === 'frere-jacques'));
  const auto = compileScore(score);
  const single = compileScore({ ...score, layout: 'single' });
  assert.equal(auto.scene.planets.length, 3);
  assert.equal(auto.scene.strings.length, 16);
  assert.ok(auto.scene.strings.length * 2 < single.scene.strings.length);
  assert.equal(new Set(auto.scene.planets.map(p => p.a)).size, 1);
  assert.equal(new Set(auto.scene.planets.map(p => p.phase)).size, 3);
});

test('Christmas melodies preserve the bell motif, a triplet and a pickup', () => {
  const score = id => presetScore(PRESETS.find(p => p.id === id));
  const attacks = id => score(id).parts[0].notes.map(n => [n.step, n.midi]);
  assert.deepEqual(attacks('shchedryk').slice(0, 4), [[0, 72], [2, 71], [3, 72], [4, 69]]);
  assert.deepEqual(attacks('sugar-plum-fairy').slice(0, 4), [[2, 91], [3, 88], [4, 91], [6, 90]]);
  assert.deepEqual(attacks('waltz-of-the-flowers').filter(([step, midi]) => step >= 27 && step < 30 && midi > 81),
    [[27, 85], [28, 86], [29, 85]]);
  const ships = score('i-saw-three-ships');
  assert.deepEqual(ships.parts[0].notes.at(-1), { step: loopTicks(ships) - 1, midi: 62 });
});

test('the Christmas round uses four planets on one ring and shares its strings', () => {
  const score = presetScore(PRESETS.find(p => p.id === 'christmas-is-coming'));
  const plan = compileScore(score);
  const single = compileScore({ ...score, layout: 'single' });
  assert.equal(plan.scene.planets.length, 4);
  assert.equal(new Set(plan.scene.planets.map(planet => planet.a)).size, 1);
  assert.equal(new Set(plan.scene.planets.map(planet => planet.phase)).size, 4);
  assert.equal(plan.scene.strings.length * 4, single.scene.strings.length);
});

test('one Shchedryk string supplies fourteen plucks on three different radii', () => {
  const score = presetScore(PRESETS.find(p => p.id === 'shchedryk'));
  const plan = compileScore(score);
  assert.equal(plan.rings, 4);
  assert.equal(plan.scene.planets.length, 4);
  assert.equal(plan.scene.strings.length, 26);
  assert.ok([...plan.sharedStrings].some(id => {
    const plucks = plan.events.filter(event => event.string.id === id);
    return plucks.length === 14 && plucks[0].string.midi === 72 && new Set(plucks.map(event => event.planet.a)).size === 3;
  }));
});

test('Handel’s choral excerpt retains all four parts at the opening and final D-major chords', () => {
  const score = presetScore(PRESETS.find(p => p.id === 'hallelujah-chorus'));
  const plan = compileScore(score);
  assert.deepEqual(score.parts.map(part => part.name), ['Soprano', 'Alto', 'Tenor', 'Bass']);
  const chordAt = step => score.parts.map(part => part.notes.find(note => note.step === step)?.midi);
  assert.deepEqual(chordAt(0), [74, 69, 66, 50]);
  assert.deepEqual(chordAt(112), [74, 66, 57, 50]);
  assert.equal(plan.events.length, 142);
  assert.equal(plan.rings, 5);
  assert.equal(plan.sharedStrings.size, 23);
});

test('slow four-voice scores with long physical periods still save and reopen', () => {
  const score = { ...emptyScore(), bpm: 30, meter: '5/4', division: 1, bars: 16 };
  score.parts = [60, 64, 67, 72].map((midi, index) => ({ ...score.parts[0], id: 'long-' + index,
    notes: [{ midi, step: 0 }] }));
  for (const layout of ['auto', 'layers']) {
    const arranged = { ...score, layout };
    const plan = compileScore(arranged);
    assert.equal(plan.rings, 4);
    assert.equal(plan.scene.planets.length, 10);
    const loaded = readProject(JSON.stringify(projectForScore(arranged, plan)));
    assert.equal(loaded.scene.planets.length, 10);
    assert.ok(verifyScore(loaded.scene, loaded.builtScore));
  }
});

test('co-orbital planets exchange places continuously and identify the actual plucker on later laps', () => {
  const score = { ...emptyScore(), bpm: 60, meter: '4/4', division: 1, bars: 1 };
  const part = score.parts[0];
  part.notes = [{ step: 0, midi: 69 }, { step: 2, midi: 69 }];
  const star = { mass: 1, yearSeconds: 6, metresPerUnit: .2 };
  const string = makeAcousticString({ id: 'ray', partId: part.id, sound: part.sound,
    a: { x: .50, y: 0 }, b: { x: 1.50, y: 0 } }, star, 69);
  for (const direction of [1, -1]) {
    const planets = [0, 120, 240].map((phase, i) => ({ id: 'p' + i, kind: 'circle', a: 1, phase, direction }));
    const scene = { star, planets, strings: [string] };
    const plan = verifyScore(scene, score);
    assert.ok(plan);
    assert.equal(plan.planetCycles.get('p0').length, 3);
    const plucks = scoreCrossings(plan, 0, 24);
    const exact = crossingsBetween(plan.crossingIndex, 0, 24);
    assert.equal(plucks.length, 12);
    assert.deepEqual(plucks.map(hit => hit.planet.id), exact.map(hit => hit.planet.id));
    for (const { time, planet, u } of plucks) {
      const point = orbitPosition(elements(planet, star), time);
      assert.ok(Math.hypot(point.x - (.50 + u), point.y) < 1e-11);
    }
    assert.equal(verifyScore({ ...scene, planets: [...planets.slice(0, 2), { ...planets[2], phase: 240.01 }] }, score), null);
    assert.equal(verifyScore({ ...scene, strings: [{ ...string, sound: 'felt' }] }, score), null);
    assert.equal(verifyScore({ ...scene, strings: [{ ...string, a: { x: 1, y: -.5 }, b: { x: 1, y: .5 } }] }, score), null);
  }
});

test('the party set preserves swing and Trepak’s octave change', () => {
  const score = id => presetScore(PRESETS.find(p => p.id === id));
  const swing = score('jingle-bells-swing');
  const phrase = swing.parts[0].notes.filter(note => note.step >= 69 && note.step <= 72);
  assert.deepEqual(phrase.map(note => note.step), [69, 71, 72]);
  assert.deepEqual(swing.parts[1].notes.slice(0, 4).map(note => note.step), [0, 3, 6, 9]);
  assert.deepEqual(swing.parts[2].notes.filter(note => note.step < 12).map(note => note.step), [3, 3, 9, 9]);
  const trepak = score('trepak').parts[0].notes;
  assert.equal(trepak[0].midi, 79);
  assert.deepEqual(trepak.find(note => note.step === 64), { step: 64, midi: 91 });
});

test('party covers preserve the carol melodies and use repeating funk and disco parts', () => {
  const score = id => presetScore(PRESETS.find(p => p.id === id));
  for (const [original, cover] of [
    ['deck-the-halls', 'deck-the-halls-disco'],
    ['joy-to-the-world', 'joy-to-the-world-gospel-funk'],
    ['god-rest-you-merry', 'god-rest-you-merry-funk'],
  ]) {
    const lead = score(original);
    const groove = score(cover);
    assert.equal(groove.bars, lead.bars);
    assert.deepEqual(groove.parts[0].notes, lead.parts[0].notes.map(({ step, midi }) => ({ step: step * 2, midi })));
    const plan = compileScore(groove);
    assert.ok(plan.rings >= 3);
    assert.ok(plan.scene.strings.length * 2 < plan.events.length);
  }
  const electro = score('carol-of-the-bells-funk');
  const plan = compileScore(electro);
  assert.deepEqual(electro.parts[0].notes.slice(0, 5).map(({ step, midi }) => [step, midi]),
    [[0, 72], [4, 71], [6, 72], [8, 69], [12, 72]]);
  assert.equal(plan.rings, 3);
  assert.ok(plan.scene.strings.some(string => string.midi === 72 && plan.events.filter(event => event.string === string).length >= 8));
});

test('the two new marches keep their fanfare and swung chorus pitches', () => {
  const lead = id => presetScore(PRESETS.find(p => p.id === id)).parts[0].notes.map(({ step, midi }) => [step, midi]);
  assert.deepEqual(lead('nutcracker-march-funk').slice(0, 6),
    [[0, 74], [6, 74], [8, 74], [10, 74], [12, 76], [18, 76]]);
  assert.deepEqual(lead('wooden-soldiers-boogie').slice(0, 5),
    [[0, 67], [2, 72], [3, 64], [6, 69], [9, 67]]);
});

test('the modern Christmas arrangements keep their hooks and play on distinct orbits', () => {
  for (const [id, notes, licence] of [
    ['chiron-beta-prime', [[0, 69], [2, 71], [4, 73], [7, 69]], 'CC BY-NC 3.0'],
    ['the-magic-season', [[0, 76], [5, 78], [8, 76], [10, 74]], 'CC BY 4.0'],
    ['snow-globe-people', [[0, 73], [0, 77], [0, 80], [8, 70]], 'CC BY 4.0'],
  ]) {
    const preset = PRESETS.find(piece => piece.id === id);
    const score = presetScore(preset);
    assert.equal(preset.collection, 'party');
    assert.ok(preset.source.startsWith('https://'));
    assert.equal(preset.licence.label, licence);
    assert.deepEqual(score.parts[0].notes.slice(0, 4).map(({ step, midi }) => [step, midi]), notes);
    const plan = compileScore(score);
    assert.ok(plan.rings > 1);
    assert.ok(plan.events.length > plan.scene.strings.length * 2);
  }
});

test('a regular repeating score needs one carrier and one string per distinct tone', () => {
  const score = emptyScore();
  score.parts[0].notes = Array.from({ length: loopTicks(score) }, (_, step) =>
    [{ step, midi: 69 }, { step, midi: 81 }]).flat();
  const plan = compileScore(score);
  assert.equal(plan.scene.planets.length, 1);
  assert.equal(plan.scene.strings.length, 2);
  assert.equal(plan.events.length, 64);
  assert.equal(plan.events.filter(event => event.time === 0).length, 2);
});

test('sparse chords, meter, rests, accidental pitches and muted parts compile consistently', () => {
  const score = { ...emptyScore(), bpm: 79, meter: '6/8', division: 3, bars: 3 };
  score.parts[0].notes = [{ step: 1, midi: 70 }, { step: 1, midi: 75 }, { step: 5, midi: 58 }, { step: 16, midi: 70 }];
  score.parts.push({ id: 'bass', sound: 'harp', name: 'Bass', muted: true, volume: .8, notes: [{ step: 0, midi: 37 }] });
  const plan = compileScore(score);
  const recorded = plan.events.map(event => [Math.round(event.time / tickSeconds(score)), event.string.midi]);
  assert.deepEqual(recorded, [[1, 70], [1, 75], [5, 58], [16, 70]]);
  assert.ok(plan.events[0].time > 0);
});

test('compiler survives deterministic random scores, including dense and long cycles', () => {
  let seed = 8751948;
  const rng = max => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor(seed / 4294967296 * max);
  };
  for (let k = 0; k < 64; k++) {
    const score = { ...emptyScore(), bpm: 30 + rng(211), meter: ['2/4', '3/4', '4/4', '5/4', '6/8'][rng(5)],
      bars: 1 + rng(16), division: [1, 2, 3, 4, 6][rng(5)] };
    score.parts = Array.from({ length: 1 + rng(4) }, (_, i) => {
      const range = rng(2) ? 7 : 59;
      const pitches = new Map();
      for (let j = 0, count = 1 + rng(118); j < count; j++) {
        const step = rng(loopTicks(score));
        const midi = 33 + rng(range);
        pitches.set(step * 128 + midi, { step, midi });
      }
      return { id: 'p' + i, name: 'Voice ' + i, notes: [...pitches.values()], sound: 'harp', volume: .7, muted: false };
    });
    const plan = compileScore(score);
    assert.equal(plan.events.length, score.parts.reduce((count, part) => count + part.notes.length, 0));
    readProject(JSON.stringify(projectForScore(score, plan)));
  }
});

test('project rejects invalid and unverified edits; preserves a manual orbit study', () => {
  const project = projectForScore(presetScore());
  const verify = value => readProject(JSON.stringify(value));
  assert.throws(() => readProject('{'), /JSON/);
  assert.throws(() => verify({ ...project, version: 2 }), /version/);
  assert.throws(() => verify({ ...project, scene: { ...project.scene, planets: [...project.scene.planets, project.scene.planets[0]] } }), /duplicate/);
  const divergent = structuredClone(project);
  divergent.scene.planets[0].phase += .1;
  assert.throws(() => verify(divergent), /verified/);
  const offTune = structuredClone(project);
  offTune.scene.strings[0].tension *= 1.0003;
  assert.throws(() => verify(offTune), /verified/);
  const missingPart = structuredClone(project);
  delete missingPart.scene.strings[0].partId;
  assert.throws(() => verify(missingPart), /verified score geometry/);
  const mutedVoice = structuredClone(project);
  mutedVoice.scene.voices[0].muted = true;
  assert.throws(() => verify(mutedVoice), /verified score voices/);
  const legacy = structuredClone(project);
  delete legacy.scene.voices;
  assert.deepEqual(verify(legacy).scene.voices, project.scene.voices);
  const manual = { ...project, scene: orbitStudy(), builtScore: null };
  assert.equal(verify(manual).scene.planets[2].kind, 'spiral');
});

test('changing grid remaps beats and reports notes outside the new grid', () => {
  const score = emptyScore();
  score.parts[0].notes = [{ step: 1, midi: 60 }, { step: 8, midi: 62 }, { step: 30, midi: 61 }];
  const changed = changeGrid(score, { division: 4, bars: 2 });
  assert.deepEqual(changed.score.parts[0].notes, [{ step: 2, midi: 60 }, { step: 16, midi: 62 }]);
  assert.equal(changed.removed, 1);
});

test('locked strings at both acoustic extremes remain portable', () => {
  const project = projectForScore(presetScore());
  for (const example of [
    { geometry: { a: { x: 0, y: 1 }, b: { x: .003, y: 1 } }, material: 'nylon', diameter: .08, scale: .001, midi: 33 },
    { geometry: { a: { x: 10, y: 10 }, b: { x: -10, y: -10 } }, material: 'steel', diameter: 4, scale: 6, midi: 93 },
  ]) {
    const star = { ...project.scene.star, metresPerUnit: example.scale };
    const string = tunedString({ ...example.geometry, material: example.material, diameter: example.diameter,
      id: 'edge-string', sound: 'harp', tuningLocked: true }, star, example.midi);
    const input = { ...project, scene: { star, planets: [], strings: [string], voices: [] }, builtScore: null };
    const loaded = readProject(JSON.stringify(input));
    assert.equal(loaded.scene.strings[0].tension, string.tension);
    assert.ok(Math.abs(stringFrequency(loaded.scene.strings[0], star) - midiFrequency(example.midi)) < 1e-8);
  }
});
