import { parseNote, stepsPerBar } from './music.js';
import { CHRISTMAS_PRESETS } from './christmas.js';
import { PARTY_PRESETS } from './party.js';

function part(id, name, sound, volume, bars, size) {
  return { id, name, sound, volume, muted: false, notes: bars.flatMap((bar, index) =>
    bar.flatMap(([step, ...pitches]) => pitches.map(pitch => ({ step: index * size + step, midi: parseNote(pitch) })))) };
}

const firstLightMelody = [
  [[0, 'D5'], [2, 'F5'], [3, 'A5'], [4, 'E5']],
  [[0, 'C5'], [2, 'E5'], [5, 'G5']],
  [[0, 'G5'], [2, 'E5'], [4, 'D5']],
  [[0, 'B4'], [2, 'D5'], [3, 'G5']],
  [[0, 'A5'], [2, 'D6'], [4, 'C6']],
  [[0, 'B5'], [2, 'A5'], [4, 'E5']],
  [[0, 'G5'], [2, 'E5'], [3, 'D5'], [4, 'C5']],
  [[0, 'B4'], [2, 'G4'], [4, 'A4'], [5, 'C5']],
];
const firstLightBass = [
  [[0, 'D3'], [2, 'A3'], [4, 'F4']],
  [[0, 'A2'], [2, 'E3'], [4, 'G3']],
  [[0, 'C3'], [2, 'G3'], [4, 'E4']],
  [[0, 'G2'], [2, 'D3'], [4, 'B3']],
];

const jacques = [
  [[0, 'C5'], [2, 'D5'], [4, 'E5'], [6, 'C5']],
  [[0, 'C5'], [2, 'D5'], [4, 'E5'], [6, 'C5']],
  [[0, 'E5'], [2, 'F5'], [4, 'G5']],
  [[0, 'E5'], [2, 'F5'], [4, 'G5']],
  [[0, 'G5'], [1, 'A5'], [2, 'G5'], [3, 'F5'], [4, 'E5'], [6, 'C5']],
  [[0, 'G5'], [1, 'A5'], [2, 'G5'], [3, 'F5'], [4, 'E5'], [6, 'C5']],
  [[0, 'C5'], [2, 'G4'], [4, 'C5']],
  [[0, 'C5'], [2, 'G4'], [4, 'C5']],
];
const rotate = (bars, delay) => [...bars.slice(-delay), ...bars.slice(0, -delay)];

const pachelbelBass = [
  [[0, 'D3'], [4, 'A2']], [[0, 'B2'], [4, 'F♯3']],
  [[0, 'G3'], [4, 'D3']], [[0, 'G2'], [4, 'A2']],
];
const pachelbelTreble = [
  [[0, 'F♯5'], [4, 'E5']], [[0, 'D5'], [4, 'C♯5']],
  [[0, 'B4'], [4, 'A4']], [[0, 'B4'], [4, 'C♯5']],
  [[0, 'D5'], [2, 'F♯5'], [4, 'E5'], [6, 'A5']],
  [[0, 'F♯5'], [2, 'D6'], [4, 'C♯6'], [6, 'F♯5']],
  [[0, 'G5'], [2, 'B5'], [4, 'A5'], [6, 'F♯5']],
  [[0, 'G5'], [2, 'D5'], [4, 'E5'], [6, 'C♯5']],
];

const odePhrase = [
  [[0, 'E5'], [2, 'E5'], [4, 'F5'], [6, 'G5']],
  [[0, 'G5'], [2, 'F5'], [4, 'E5'], [6, 'D5']],
  [[0, 'C5'], [2, 'C5'], [4, 'D5'], [6, 'E5']],
];
const odeHarmony = [
  [[0, 'C3'], [4, 'G3']], [[0, 'E3'], [4, 'G3']],
  [[0, 'A3'], [4, 'F3']], [[0, 'G3'], [4, 'B3']],
  [[0, 'C3'], [4, 'G3']], [[0, 'E3'], [4, 'G3']],
  [[0, 'A3'], [4, 'F3']], [[0, 'G3'], [4, 'C3']],
];

const sakura = [
  [[0, 'A4'], [2, 'A4'], [4, 'B4']], [[0, 'A4'], [2, 'A4'], [4, 'B4']],
  [[0, 'A4'], [2, 'B4'], [4, 'C5'], [6, 'B4']], [[0, 'A4'], [3, 'B4'], [4, 'A4'], [6, 'F4']],
  [[0, 'E4'], [2, 'C4'], [4, 'E4'], [6, 'F4']], [[0, 'E4'], [2, 'E4'], [4, 'C4'], [6, 'B3']],
  [[0, 'A4'], [2, 'A4'], [4, 'B4']], [[0, 'A4'], [2, 'F4'], [4, 'E4']],
];

// Year-round MIDI excerpts use [step within bar, MIDI pitch] pairs.
function midiPart(id, name, volume, size, bars) {
  return { id, name, sound: 'harp', volume, muted: false,
    notes: bars.flatMap((bar, index) => bar.map(([step, midi]) => ({ step: index * size + step, midi }))) };
}

export const PRESETS = [
  { id: 'first-light', title: 'First Light', credit: 'Original miniature', bpm: 104, meter: '3/4', bars: 8, division: 2,
    description: 'A D Dorian melody over a four-bar ostinato.',
    parts: [
      part('lead', 'Melody', 'music box', .84, firstLightMelody, 6),
      part('bass', 'Ostinato', 'harp', .68, [...firstLightBass, ...firstLightBass], 6),
    ] },
  { id: 'frere-jacques', title: 'Frère Jacques', credit: 'Traditional French round', bpm: 112, meter: '4/4', bars: 8, division: 2,
    description: 'Three planets share the same strings, two bars apart.',
    parts: [
      part('lead', 'First voice', 'music box', .78, jacques, 8),
      part('second', 'Second voice', 'music box', .60, rotate(jacques, 2), 8),
      part('third', 'Third voice', 'music box', .48, rotate(jacques, 4), 8),
    ] },
  { id: 'canon-in-d', title: 'Canon in D', credit: 'Johann Pachelbel', bpm: 100, meter: '4/4', bars: 8, division: 2,
    description: 'Pachelbel’s ground bass under a short violin-inspired variation.',
    parts: [
      part('lead', 'Upper voice', 'harp', .86, pachelbelTreble, 8),
      part('bass', 'Ground bass', 'felt', .70, [...pachelbelBass, ...pachelbelBass], 8),
    ] },
  { id: 'sakura', title: 'Sakura Sakura', credit: 'Traditional Japanese melody', bpm: 88, meter: '4/4', bars: 8, division: 2,
    description: 'A koto-inspired setting of the opening strain with an adapted ending.',
    parts: [
      part('lead', 'Melody', 'harp', .91, sakura, 8),
      part('bass', 'Drone', 'felt', .55, Array.from({ length: 8 }, (_, i) =>
        i % 2 ? [[0, 'E3']] : [[0, 'A2'], [4, 'E3']]), 8),
    ] },
  { id: 'ode-to-joy', title: 'Ode to Joy', credit: 'Ludwig van Beethoven', bpm: 103, meter: '4/4', bars: 8, division: 2,
    description: 'The opening theme, transposed to C major and arranged for two parts.',
    parts: [
      part('lead', 'Melody', 'music box', .86, [
        ...odePhrase, [[0, 'E5'], [3, 'D5'], [4, 'D5']],
        ...odePhrase, [[0, 'D5'], [3, 'C5'], [4, 'C5']],
      ], 8),
      part('bass', 'Counterline', 'harp', .60, odeHarmony, 8),
    ] },
  { id: 'my-love', title: 'My Love', credit: 'Westlife', bpm: 75, meter: '4/4', bars: 9, division: 4,
    description: 'Chorus with a plucked bass line.',
    parts: [
      midiPart('melody', 'Melody', .86, 16, [
        [[4,60],[6,59],[8,57],[10,55],[11,55],[13,53],[15,55]],
        [[3,55],[4,60],[6,59],[8,57],[10,55],[11,55],[13,53],[15,52]],
        [[4,64],[6,67],[8,65],[10,64],[11,62],[15,60]],
        [[0,64],[2,62],[3,60],[6,64],[7,62],[12,57],[14,57]],
        [[4,60],[6,59],[8,57],[10,55],[11,55],[13,53],[15,55]],
        [[3,55],[4,60],[6,59],[8,57],[10,55],[11,67],[14,65],[15,64]],
        [[4,64],[6,67],[7,65],[10,64],[11,62],[15,60]],
        [[0,64],[2,62],[3,60],[6,64],[7,62]],
        [[4,59],[5,60],[6,60]]
      ]),
      midiPart('bass', 'Bass', .54, 16, [
        [[0,55],[8,41],[11,41],[12,41],[14,41]],
        [[0,48],[3,48],[4,48],[8,41],[11,41],[12,41],[14,41]],
        [[0,48],[3,48],[4,48],[8,41],[11,41],[12,41],[14,41]],
        [[0,48],[4,45],[8,42],[11,42],[12,42],[14,42]],
        [[0,43],[3,43],[4,43],[6,43],[8,41],[11,41],[12,41],[14,41]],
        [[0,48],[3,48],[4,48],[8,41],[11,41],[12,41],[14,41]],
        [[0,48],[3,48],[4,48],[8,41],[11,41],[12,41],[14,41]],
        [[0,48],[4,45],[8,50],[11,50],[12,50],[14,43]],
        [[3,43],[4,43],[8,48]]
      ])
    ] },
  { id: 'seasons-in-the-sun', title: 'Seasons in the Sun', credit: 'Westlife', bpm: 98, meter: '4/4', bars: 8, division: 4,
    description: 'Chorus with a plucked bass line.',
    parts: [
      midiPart('melody', 'Melody', .86, 16, [
        [[0,77],[4,77],[6,77],[8,77],[12,75],[14,74]],
        [[0,72],[2,70],[4,72],[6,74],[8,67],[12,72],[14,74]],
        [[0,75],[4,72],[6,70],[8,69],[12,69],[14,69]],
        [[0,69],[2,69],[4,67],[6,69],[8,70],[12,74],[14,74]],
        [[0,77],[4,77],[6,77],[8,77],[12,75],[14,74]],
        [[0,72],[2,70],[4,72],[6,74],[8,67],[12,72],[14,74]],
        [[0,75],[4,72],[6,70],[8,69],[12,69],[14,69]],
        [[0,69],[2,69],[4,67],[6,69],[8,70],[12,74],[14,74]]
      ]),
      midiPart('bass', 'Bass', .54, 16, [
        [[0,58],[2,58],[4,53],[6,55],[8,58],[10,58],[12,53],[14,55]],
        [[0,60],[2,60],[4,55],[6,58],[8,60],[10,60],[12,55],[14,58]],
        [[0,53],[2,53],[4,48],[6,50],[8,53],[10,53],[12,48],[14,50]],
        [[0,53],[2,53],[4,48],[6,53],[8,58],[10,58]],
        [[0,58],[2,58],[4,53],[6,55],[8,58],[10,58],[12,53],[14,55]],
        [[0,60],[2,60],[4,55],[6,58],[8,60],[10,60],[12,55],[14,58]],
        [[0,53],[2,53],[4,48],[6,50],[8,53],[10,53],[12,48],[14,50]],
        [[0,53],[2,53],[4,48],[6,53],[8,58],[10,58]]
      ])
    ] },
  { id: 'consider-yourself', title: 'Consider Yourself', credit: 'Oliver! · Lionel Bart', bpm: 120, meter: '6/8', bars: 16, division: 3,
    description: 'Opening vocal phrase over pizzicato bass.',
    parts: [
      midiPart('melody', 'Melody', .86, 6, [
        [[0,62],[3,62]],
        [[0,59],[1,60],[2,61],[3,62]],
        [[3,71]],
        [[0,67]],
        [[3,62]],
        [[0,59],[1,60],[2,61],[3,62]],
        [[3,62],[4,64],[5,62]],
        [[0,60],[2,59],[3,57]],
        [[3,62]],
        [[0,59],[1,60],[2,61],[3,62]],
        [[3,71]],
        [[0,67]],
        [[3,71]],
        [[0,69]],
        [[0,69]],
        [[0,67],[1,69],[2,67],[3,66],[5,64]]
      ]),
      midiPart('bass', 'Bass', .54, 6, [
        [[0,38],[3,38]],
        [[0,43],[3,38]],
        [[0,43],[3,38]],
        [[0,43],[3,42]],
        [[0,40],[3,38]],
        [[0,43],[3,38]],
        [[0,43],[3,44]],
        [[0,45],[3,43]],
        [[0,42],[3,38]],
        [[0,43],[3,38]],
        [[0,43],[3,38]],
        [[0,40],[3,47]],
        [[0,40],[3,41]],
        [[0,42],[3,38]],
        [[0,39],[3,39]],
        [[0,40],[3,45]]
      ])
    ] },
  { id: 'star-moon', title: '星月神话', credit: '金莎 · Jin Sha', bpm: 80, meter: '4/4', bars: 16, division: 4,
    description: 'Piano melody and accompaniment arranged for harp.',
    parts: [
      midiPart('melody', 'Melody', .86, 16, [
        [[0,78],[4,76],[6,74],[8,76],[12,74],[14,73]],
        [[0,74],[4,73],[6,71],[8,69]],
        [[0,71],[4,74],[8,73],[12,69]],
        [[0,66],[12,69],[12,74],[14,69],[14,76]],
        [[0,69],[0,78],[4,69],[4,76],[6,69],[6,74],[8,69],[8,76],[12,69],[12,74],[14,69],[14,73]],
        [[0,69],[0,74],[4,69],[4,73],[6,66],[6,71],[8,66],[8,69]],
        [[0,62],[0,71],[4,74],[4,78],[8,64],[8,73],[12,69],[12,76]],
        [[0,69],[0,74]],
        [[0,62],[0,71],[6,69],[6,74],[8,69],[8,73],[12,71],[12,74],[14,71],[14,76]],
        [[0,74],[0,78],[6,76],[6,81],[8,74],[8,78]],
        [[0,67],[0,71],[6,69],[6,74],[8,69],[8,73],[12,69],[12,74],[14,69],[14,76]],
        [[0,69],[0,74],[12,62],[12,74],[14,64],[14,76]],
        [[0,66],[0,78],[4,64],[4,76],[6,62],[6,74],[8,64],[8,76],[12,62],[12,74],[14,61],[14,73]],
        [[0,62],[0,74],[4,61],[4,73],[6,59],[6,71],[8,57],[8,69]],
        [[0,59],[0,71],[4,62],[4,74],[8,61],[8,73],[12,57],[12,69]],
        [[0,66],[12,62],[12,74],[14,64],[14,76]]
      ]),
      midiPart('accompaniment', 'Accompaniment', .54, 16, [
        [[0,50],[2,57],[3,62],[4,66],[6,62],[8,49],[10,57],[11,61],[12,64],[14,61]],
        [[0,47],[2,54],[3,59],[4,61],[6,62],[8,45],[10,54],[12,57],[12,62]],
        [[0,43],[2,50],[4,55],[6,59],[8,45],[10,52],[12,57],[14,61]],
        [[0,50],[2,57],[3,62],[4,64],[6,57],[8,66],[10,57],[12,62],[14,57]],
        [[0,50],[2,57],[3,62],[4,66],[6,62],[8,49],[10,57],[11,61],[12,64],[14,61]],
        [[0,47],[2,59],[3,61],[4,62],[6,59],[8,45],[10,54],[12,57],[12,62]],
        [[0,43],[2,50],[4,55],[6,59],[8,45],[10,52],[12,57],[14,61]],
        [[0,50],[2,57],[3,62],[4,64],[6,57],[8,66],[10,57],[12,62],[14,57]],
        [[0,43],[1,50],[2,55],[3,59],[4,62],[5,59],[6,55],[7,50],[8,45],[9,52],[10,57],[11,61],[12,64],[13,61],[14,57],[15,52]],
        [[0,50],[1,57],[2,62],[3,64],[4,66],[5,62],[6,64],[7,66],[8,50],[9,57],[10,62],[11,64],[12,66],[13,64],[14,62],[15,57]],
        [[0,43],[1,50],[2,55],[3,59],[4,62],[5,59],[6,55],[7,50],[8,45],[9,52],[10,57],[11,61],[12,64],[13,61],[14,57],[15,52]],
        [[0,50],[1,57],[2,62],[3,64],[4,66],[5,64],[6,62],[7,57],[8,50]],
        [[0,50],[2,57],[3,62],[4,66],[6,62],[8,49],[10,57],[11,61],[12,64],[14,61]],
        [[0,47],[2,54],[3,59],[4,62],[6,59],[8,45],[10,54],[12,57],[12,62]],
        [[0,43],[2,50],[4,55],[6,59],[8,45],[10,52],[12,57],[14,61]],
        [[0,50],[2,57],[3,62],[4,64],[6,57],[8,66],[10,57],[12,62],[14,57]]
      ])
    ] },
  ...CHRISTMAS_PRESETS,
  ...PARTY_PRESETS,
];

export function presetScore(preset = PRESETS[0]) {
  const { id, title, bpm, meter, bars, division, parts } = preset;
  return { title, bpm, meter, bars, division, parts: structuredClone(parts), layout: 'auto', preset: id };
}

export function emptyScore() {
  return { title: 'Untitled score', bpm: 100, meter: '4/4', bars: 4, division: 2, layout: 'auto', preset: null,
    parts: [{ id: 'part-1', name: 'Melody', sound: 'harp', volume: .8, muted: false, notes: [] }] };
}

export function changeGrid(score, changes) {
  const updated = { ...score, ...changes };
  const oldBar = stepsPerBar(score);
  const newBar = stepsPerBar(updated);
  let removed = 0;
  updated.parts = score.parts.map(track => {
    const occupied = new Set();
    const notes = [];
    for (const { step, midi } of track.notes) {
      const bar = Math.floor(step / oldBar);
      const pos = Math.round((step % oldBar) * updated.division / score.division);
      const target = bar * newBar + pos;
      const key = target * 128 + midi;
      if (bar >= updated.bars || pos >= newBar || occupied.has(key)) { removed++; continue; }
      occupied.add(key);
      notes.push({ step: target, midi });
    }
    return { ...track, notes };
  });
  return { score: updated, removed };
}
