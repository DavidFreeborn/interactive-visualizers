import { TAU, DEG, mod, createCrossingIndex, crossingsBetween, repeatCrossings,
  radiusForPeriod, segmentGeometry } from './orbits.js';
import { loopTicks, tickSeconds, midiFrequency, makeAcousticString, stringFrequency } from './music.js';

const gcd = (a, b) => b === 0 ? a : gcd(b, a % b);
const lcm = (a, b) => a * b / gcd(a, b);
const noteKey = (step, midi) => step * 128 + midi;

function primitivePeriod(notes, ticks) {
  const occupied = new Set(notes.map(note => noteKey(note.step, note.midi)));
  const xi = ticks / gcd(ticks, notes.length);
  for (let span = xi; span < ticks; span += xi) {
    if (ticks % span === 0 && notes.every(note => occupied.has(noteKey((note.step + span) % ticks, note.midi)))) return span;
  }
  return ticks;
}

// Edmonds' augmenting-path algorithm. Contract a blossom when an edge joins
// two outer vertices in the same alternating forest, then lift the path.
export function maximumMatching(graph) {
  const size = graph.length;
  const mate = new Int32Array(size).fill(-1);
  const parent = new Int32Array(size);
  const base = new Int32Array(size);
  const queued = new Uint8Array(size);
  const marked = new Uint8Array(size);
  const ancestors = new Uint8Array(size);

  function meet(a, b) {
    ancestors.fill(0);
    for (;;) {
      a = base[a];
      ancestors[a] = 1;
      if (mate[a] === -1) break;
      a = parent[mate[a]];
    }
    for (;;) {
      b = base[b];
      if (ancestors[b]) return b;
      b = parent[mate[b]];
    }
  }

  function markPath(v, origin, child) {
    while (base[v] !== origin) {
      marked[base[v]] = marked[base[mate[v]]] = 1;
      parent[v] = child;
      child = mate[v];
      v = parent[child];
    }
  }

  for (let root = 0; root < size; root++) {
    if (mate[root] !== -1) continue;
    parent.fill(-1);
    queued.fill(0);
    for (let i = 0; i < size; i++) base[i] = i;
    const queue = [root];
    queued[root] = 1;
    let tip = -1;
    for (let i = 0; i < queue.length && tip === -1; i++) {
      const v = queue[i];
      for (const w of graph[v]) {
        if (base[v] === base[w] || mate[v] === w) continue;
        if (w === root || (mate[w] !== -1 && parent[mate[w]] !== -1)) {
          const origin = meet(v, w);
          marked.fill(0);
          markPath(v, origin, w);
          markPath(w, origin, v);
          for (let j = 0; j < size; j++) {
            if (!marked[base[j]]) continue;
            base[j] = origin;
            if (!queued[j]) { queued[j] = 1; queue.push(j); }
          }
        } else if (parent[w] === -1) {
          parent[w] = v;
          if (mate[w] === -1) { tip = w; break; }
          queued[mate[w]] = 1;
          queue.push(mate[w]);
        }
      }
    }
    while (tip !== -1) {
      const p = parent[tip];
      const next = mate[p];
      mate[tip] = p;
      mate[p] = tip;
      tip = next;
    }
  }
  return mate;
}

function partitions(items) {
  const result = [];
  function place(index, groups) {
    if (index === items.length) {
      result.push(groups.map(group => [...group]));
      return;
    }
    for (const group of groups.slice()) {
      group.push(items[index]);
      place(index + 1, groups);
      group.pop();
    }
    groups.push([items[index]]);
    place(index + 1, groups);
    groups.pop();
  }
  place(0, []);
  return result;
}

function groupByPeriod(groups) {
  const periods = new Map();
  for (const tracks of groups) {
    const span = tracks.reduce((acc, t) => lcm(acc, t.period), 1);
    periods.set(span, [...periods.get(span) ?? [], ...tracks]);
  }
  return [...periods].sort(([a], [b]) => a - b);
}

function canonShifts(tracks) {
  if (tracks.length < 2) return null;
  const [lead] = tracks;
  const span = lead.period;
  const base = lead.notes.filter(note => note.step < span);
  const used = new Set([0]);
  const shifts = [0];
  for (const track of tracks.slice(1)) {
    if (track.period !== span || track.sound !== lead.sound || track.notes.length !== lead.notes.length) return null;
    const target = track.notes.filter(note => note.step < span);
    const keys = new Set(target.map(note => noteKey(note.step, note.midi)));
    const shift = target.filter(note => note.midi === base[0].midi)
      .map(note => mod(note.step - base[0].step, span))
      .find(offset => !used.has(offset) && base.every(note => keys.has(noteKey((note.step + offset) % span, note.midi))));
    if (shift === undefined) return null;
    shifts.push(shift);
    used.add(shift);
  }
  return shifts;
}

function add(point, unit, amount) {
  return { x: point.x + unit.x * amount, y: point.y + unit.y * amount };
}

function reach(point, unit, outer) {
  const along = point.x * unit.x + point.y * unit.y;
  return -along + Math.sqrt(along ** 2 + outer ** 2 - point.x ** 2 - point.y ** 2);
}

function chord(p, q, ring, outer) {
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  const size = Math.hypot(dx, dy);
  const unit = { x: dx / size, y: dy / size };
  const backwards = { x: -unit.x, y: -unit.y };
  const extension = 0.085 * ring + 0.16 * size;
  return {
    a: add(p, backwards, Math.min(extension, 0.8 * reach(p, backwards, outer))),
    b: add(q, unit, Math.min(extension, 0.8 * reach(q, unit, outer))),
  };
}

function singleCrossing(p, ring, inner, outer, midi, step) {
  const theta = Math.atan2(p.y, p.x);
  const slant = 1.15 * (mod(midi * 0.618034 + step * 0.414214, 1) - 0.5);
  const unit = { x: Math.cos(theta + slant), y: Math.sin(theta + slant) };
  const inside = Math.min(0.34 * ring, 0.73 * (ring - inner));
  const outside = Math.min(0.31 * ring, 0.8 * reach(p, unit, outer));
  return { a: add(p, unit, -inside), b: add(p, unit, outside) };
}

function makeLayout(groups, tick, canon = null) {
  const maxSpan = groups.at(-1)[0];
  const minSpan = groups[0][0];
  const outerRadius = Math.max(1.48, 0.16 * (maxSpan / minSpan) ** (2 / 3));
  if (outerRadius > 5.3) return null;
  const star = { mass: 1, yearSeconds: maxSpan * tick / outerRadius ** 1.5, metresPerUnit: 0.24 };
  const radii = groups.map(([span]) => radiusForPeriod(span * tick, star));
  const planets = [];
  const raw = [];
  groups.forEach(([span, tracks], i) => {
    const ring = radii[i];
    const inner = i === 0 ? ring * 0.17 : radii[i - 1] + .18 * (ring - radii[i - 1]);
    const outer = i === radii.length - 1 ? ring * 1.25 : radii[i + 1] - .18 * (radii[i + 1] - ring);
    const phase = 68 + (radii.length - 1 - i) * 44;
    const direction = (radii.length - 1 - i) % 2 ? -1 : 1;
    const carrier = { id: 'planet-' + (i + 1), name: radii.length === 1 ? 'Carrier' : tracks.map(t => t.name).join(' / ').slice(0, 64),
      kind: 'circle', tintId: tracks[0].id, a: ring, e: 0.32, rotation: 0, phase, direction, drift: .012 };
    planets.push(canon ? { ...carrier, name: canon.tracks[0].name, voiceId: canon.tracks[0].id } : carrier);
    if (canon) {
      canon.tracks.slice(1).forEach((track, j) => {
        planets.push({ ...carrier, id: 'planet-' + (j + 2), name: track.name,
          phase: mod(phase - direction * 360 * canon.shifts[j + 1] / span, 360), voiceId: track.id });
      });
    }
    const position = step => {
      const angle = phase * DEG + direction * TAU * step / span;
      return { x: ring * Math.cos(angle), y: ring * Math.sin(angle) };
    };
    const maxGap = 2 * Math.acos(inner / ring) / TAU * span - 1e-9;

    for (const track of tracks) {
      const pitches = new Map();
      for (const { step, midi } of track.notes) {
        if (step >= span) continue;
        if (!pitches.has(midi)) pitches.set(midi, []);
        pitches.get(midi).push(step);
      }
      for (const [midi, steps] of pitches) {
        const gap = (a, b) => Math.min(Math.abs(a - b), span - Math.abs(a - b));
        const graph = steps.map((step, a) => steps.map((_, b) => b)
          .filter(b => a !== b && gap(step, steps[b]) <= maxGap)
          .sort((b, c) => gap(step, steps[b]) - gap(step, steps[c]) || b - c));
        const mate = maximumMatching(graph);
        for (let j = 0; j < steps.length; j++) {
          if (mate[j] !== -1 && mate[j] < j) continue;
          const p = position(steps[j]);
          const anchors = mate[j] === -1 ? singleCrossing(p, ring, inner, outer, midi, steps[j])
            : chord(p, position(steps[mate[j]]), ring, outer);
          raw.push({ ...anchors, id: 'string-' + (raw.length + 1), midi, partId: track.id, sound: track.sound });
        }
      }
    }
  });
  const largestSpan = Math.max(...raw.map(string => 2 * segmentGeometry(string).length * midiFrequency(string.midi)));
  star.metresPerUnit = Math.min(0.36 / radii.at(-1), 245 / largestSpan);
  const strings = raw.map(string => makeAcousticString(string, star, string.midi));
  const length = raw.reduce((acc, string) => acc + segmentGeometry(string).length, 0);
  return { scene: { star, planets, strings }, length, layout: canon ? 'canon' : planets.length > 1 ? 'layers' : 'single' };
}

export const eventPart = event => event.planet.voiceId || event.string.partId;

const compareKey = (a, b) => a < b ? -1 : a > b ? 1 : 0;

export function verifyScore(scene, score, crossingIndex = createCrossingIndex(scene)) {
  const tick = tickSeconds(score);
  const ticks = loopTicks(score);
  const duration = ticks * tick;
  const tolerance = Math.min(1e-7, tick / 10000);
  const expected = score.parts.filter(p => !p.muted)
    .flatMap(p => p.notes.map(note => ({ ...note, partId: p.id })));
  const sort = (a, b) => a.step - b.step || a.midi - b.midi || compareKey(a.partId, b.partId);
  // Canonicalize the seam before comparison. Include a second loop so a layout
  // that gets the first set of attacks right with a wrong period cannot pass.
  if (crossingIndex.drifting.length || crossingIndex.orbits.some(({ el }) => {
    const cycles = duration / el.period;
    return Math.abs(cycles - Math.round(cycles)) > 1e-9 || cycles < .999999999;
  })) return null;
  const actual = crossingsBetween(crossingIndex, 0, 2 * duration - tolerance);
  const observed = [];
  let maxTimeError = 0;
  for (const event of actual) {
    const step = Math.round(event.time / tick);
    const error = Math.abs(event.time - step * tick);
    const frequency = stringFrequency(event.string, scene.star);
    const cents = 1200 * Math.log2(frequency / midiFrequency(event.string.midi));
    if (error > tolerance || Math.abs(cents) > 1e-7) return null;
    maxTimeError = Math.max(maxTimeError, error);
    observed.push({ step, midi: event.string.midi, partId: eventPart(event), event });
  }
  const doubled = [...expected, ...expected.map(note => ({ ...note, step: note.step + ticks }))].sort(sort);
  observed.sort(sort);
  if (observed.length !== doubled.length || observed.some((hit, i) => {
    const target = doubled[i];
    return hit.step !== target.step || hit.midi !== target.midi || hit.partId !== target.partId;
  })) return null;
  return {
    duration,
    maxTimeError,
    events: observed.filter(hit => hit.step < ticks).map(({ event, step }) => ({ ...event, time: step * tick })),
  };
}

export function compileScore(score) {
  const ticks = loopTicks(score);
  const tick = tickSeconds(score);
  const tracks = score.parts.filter(part => !part.muted && part.notes.length)
    .map(part => ({ ...part, period: primitivePeriod(part.notes, ticks) }));
  if (!tracks.length) throw new Error('Add at least one unmuted note to build orbits.');
  const candidates = [];
  const seen = new Set();
  const choices = score.layout === 'single' ? [tracks.length ? [tracks] : []]
    : score.layout === 'layers' ? [tracks.map(track => [track]), [tracks]]
    : partitions(tracks);
  for (const group of choices) {
    const periods = groupByPeriod(group);
    const signature = periods.map(([, parts]) => parts.map(t => t.id).sort().join(',')).join('|');
    if (seen.has(signature)) continue;
    seen.add(signature);
    const candidate = makeLayout(periods, tick);
    if (candidate) candidates.push(candidate);
  }
  const shifts = score.layout === 'auto' ? canonShifts(tracks) : null;
  if (shifts) candidates.push(makeLayout([[tracks[0].period, [tracks[0]]]], tick, { tracks, shifts }));
  const cost = ({ scene }) => scene.strings.length + scene.planets.length;
  candidates.sort((a, b) => {
    if (score.layout === 'layers' && a.scene.planets.length !== b.scene.planets.length) return b.scene.planets.length - a.scene.planets.length;
    return cost(a) - cost(b) || a.scene.planets.length - b.scene.planets.length || a.length - b.length;
  });
  for (const candidate of candidates) {
    const verification = verifyScore(candidate.scene, score);
    if (verification) {
      candidate.scene.voices = score.parts.map(({ id, name, volume, muted }) => ({ id, name, volume, muted }));
      return { ...candidate, ...verification };
    }
  }
  throw new Error('A verified layout could not be built for this score.');
}

export function scoreCrossings(plan, start, end) {
  const output = [];
  repeatCrossings(plan.events, plan.duration, start, end, output);
  return output;
}
