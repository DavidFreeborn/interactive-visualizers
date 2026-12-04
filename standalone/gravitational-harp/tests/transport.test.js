import test from 'node:test';
import assert from 'node:assert/strict';
import { Transport } from '../../../docs/gravitational-harp/src/transport.js';
import { compileScore } from '../../../docs/gravitational-harp/src/compiler.js';
import { makeAcousticString } from '../../../docs/gravitational-harp/src/music.js';
import { emptyScore, PRESETS, presetScore } from '../../../docs/gravitational-harp/src/presets.js';

function recorder() {
  const calls = [];
  const context = { currentTime: 0 };
  return { calls, context, open: async () => context, makeBus: () => ({}), closeBus() {},
    note: (voice, time) => calls.push({ voice, time }) };
}

test('Next pluck reaches a stable crossing 90 seconds into a free orbit', async () => {
  const audio = recorder();
  const transport = new Transport(audio, () => {});
  const star = { mass: 1, yearSeconds: 120, metresPerUnit: .2 };
  const planet = { kind: 'circle', a: 1, direction: 1, phase: 90 };
  const string = makeAcousticString({ sound: 'harp', a: { x: .4, y: 0 }, b: { x: 2, y: 0 } }, star, 69);
  transport.setSystem({ star, planets: [planet], strings: [string] }, null, null);
  const hits = await transport.step();
  assert.equal(hits.length, 1);
  assert.ok(Math.abs(transport.visibleTime - 90) < 1e-9);
  assert.equal(audio.calls.length, 1);
  assert.ok(Math.abs(audio.calls[0].voice.frequency - 440) < 1e-9);
});

test('wrapping the score ruler preserves orbital time through rate changes, pausing and stepping', async () => {
  const score = presetScore(PRESETS.find(p => p.id === 'first-light'));
  const plan = compileScore(score);
  assert.ok(plan.planetCycles.size > 0);
  const audio = recorder();
  const transport = new Transport(audio, () => {});
  transport.setSystem(plan.scene, score, plan, plan.duration - .02);
  try {
    await transport.play();
    audio.context.currentTime = transport.anchorClock + .12;
    assert.ok(Math.abs(transport.visibleTime - .10) < 1e-10);
    const position = transport.renderTime;
    assert.ok(position > plan.duration);
    transport.setRate(2);
    assert.equal(transport.renderTime, position);
    transport.pause();
    const [next] = await transport.step();
    assert.ok(next.time > position);
    assert.equal(transport.renderTime, next.time);
    assert.ok(transport.visibleTime < next.time);
    await transport.play();
    transport.setLoop(false);
    assert.equal(transport.endTime, 2 * plan.duration);
    audio.context.currentTime = transport.anchorClock + plan.duration;
    assert.equal(transport.visibleTime, plan.duration);
    assert.equal(transport.renderTime, 2 * plan.duration);
  } finally {
    transport.pause();
  }
});

test('a large chord preserves every pitch with conservative aggregate gain', async () => {
  const score = emptyScore();
  score.parts[0].notes = Array.from({ length: 30 }, (_, n) => ({ step: 0, midi: 46 + n }));
  const plan = compileScore(score);
  const audio = recorder();
  const transport = new Transport(audio, () => {});
  transport.setSystem(plan.scene, score, plan);
  await transport.step();
  assert.equal(audio.calls.length, 30);
  assert.equal(new Set(audio.calls.map(call => call.voice.frequency)).size, 30);
  assert.equal(new Set(audio.calls.map(call => call.time)).size, 1);
  assert.ok(audio.calls.reduce((strength, call) => strength + call.voice.strength, 0) <= 4);
});
