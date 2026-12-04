import { clamp } from './orbits.js';

export const VOICINGS = Object.freeze({
  harp: { attack: .004, decay: 1.48, bright: .108, exponent: .35, cutoff: 10, edge: .30, gain: .93 },
  'music box': { attack: .0024, decay: 1.78, bright: .129, exponent: .58, cutoff: 18, edge: .41, gain: .84 },
  felt: { attack: .007, decay: .96, bright: .059, exponent: .14, cutoff: 5, edge: .13, gain: 1 },
});

export function pluckCoefficients(position, count, type, bright = false) {
  const profile = VOICINGS[type];
  const x = clamp(position, .045, .955);
  const harmonics = new Float32Array(count + 1);
  // Triangular initial displacement of a string fixed at both ends.
  // A radiation weight and the body/attack split shape the sound at the listener.
  let total = 0;
  for (let harmonic = 1; harmonic <= count; harmonic++) {
    const modes = Math.sin(Math.PI * harmonic * x) / (Math.sin(Math.PI * x) * harmonic ** 2);
    const radiation = harmonic ** (profile.exponent + (bright ? .71 : 0));
    const response = Math.exp(-(harmonic - 1) / profile.cutoff) * (bright && harmonic === 1 ? .11 : 1);
    const value = modes * radiation * response;
    harmonics[harmonic] = value;
    total += Math.abs(value);
  }
  const normal = Math.max(bright ? .52 : 1.05, total);
  for (let i = 1; i <= count; i++) harmonics[i] /= normal;
  return harmonics;
}

function roomImpulse(context) {
  const seconds = 1.17;
  const buffer = context.createBuffer(2, Math.ceil(context.sampleRate * seconds), context.sampleRate);
  let seed = 82421;
  const rng = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2147483648 - 1;
  };
  const lowpass = 1 - Math.exp(-2 * Math.PI * 3500 / context.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const output = buffer.getChannelData(ch);
    let filtered = 0;
    for (let i = 0; i < output.length; i++) {
      const time = i / context.sampleRate;
      filtered += lowpass * (rng() - filtered);
      const blend = clamp((time - .014) / .034, 0, 1);
      output[i] = .029 * Math.sqrt(48000 / context.sampleRate) * filtered * Math.exp(-5.8 * time) * blend;
    }
    for (const [seconds, amplitude] of [[.027, .13], [.045, .10], [.064, .085], [.088, .049]]) {
      output[Math.round((seconds + ch * .006) * context.sampleRate)] += amplitude;
    }
  }
  return buffer;
}

export class HarpAudio {
  constructor() {
    this.context = null;
    this.waves = new Map();
    this.level = .74;
    this.muted = false;
    this.active = 0;
  }

  async open() {
    if (!this.context) {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) throw new Error('This browser does not support Web Audio.');
      const context = new Context({ latencyHint: 'interactive' });
      this.context = context;
      this.input = context.createGain();
      this.master = context.createGain();
      this.master.gain.value = this.muted ? 0 : this.level ** 1.35;
      this.reverb = context.createConvolver();
      this.reverb.normalize = false;
      this.reverb.buffer = roomImpulse(context);
      const wet = context.createGain();
      wet.gain.value = .30;
      const limiter = context.createDynamicsCompressor();
      limiter.threshold.value = -9;
      limiter.knee.value = 12;
      limiter.ratio.value = 9;
      limiter.attack.value = .004;
      limiter.release.value = .19;
      this.input.connect(this.master);
      this.input.connect(this.reverb).connect(wet).connect(this.master);
      this.master.connect(limiter).connect(context.destination);
    }
    if (this.context.state !== 'running') {
      let timeout;
      try {
        await Promise.race([
          this.context.resume(),
          new Promise((_, reject) => {
            timeout = setTimeout(() => reject(new Error('Audio output did not start. Check your audio device and try Play again.')), 2600);
          }),
        ]);
      } finally {
        clearTimeout(timeout);
      }
    }
    return this.context;
  }

  volume(level, muted = this.muted) {
    this.level = level;
    this.muted = muted;
    if (this.context) {
      this.master.gain.setTargetAtTime(muted ? 0 : level ** 1.35, this.context.currentTime, .014);
    }
  }

  makeBus() {
    const bus = this.context.createGain();
    bus.connect(this.input);
    return bus;
  }

  closeBus(bus) {
    if (!bus) return;
    const time = this.context.currentTime;
    bus.gain.cancelScheduledValues(time);
    bus.gain.setTargetAtTime(0, time, .005);
    // Let any short fade complete before disconnecting the scheduled notes.
    setTimeout(() => bus.disconnect(), 38);
  }

  waveform(position, harmonics, sound, bright) {
    const x = Math.round(clamp(Math.min(position, 1 - position), .045, .5) * 40) / 40;
    const key = [x, harmonics, sound, bright].join('/');
    if (this.waves.has(key)) return this.waves.get(key);
    const real = pluckCoefficients(x, harmonics, sound, bright);
    const wave = this.context.createPeriodicWave(real, new Float32Array(real.length), { disableNormalization: true });
    this.waves.set(key, wave);
    return wave;
  }

  note({ frequency, position = .32, sound = 'harp', strength = .8, pan = 0 }, when, bus = this.input) {
    const context = this.context;
    const nyquist = context.sampleRate / 2;
    if (frequency < 18 || frequency >= nyquist * .88) return false;
    const harmonics = clamp(Math.floor(nyquist * .90 / frequency), 1, 24);
    const time = Math.max(context.currentTime + .001, when);
    const profile = VOICINGS[sound];
    const loudness = clamp(strength, 1e-6, 1) * profile.gain * .235;
    const register = clamp((440 / frequency) ** .16, .65, 1.42);
    const off = clamp(profile.decay * register, .28, 2.65);
    const panNode = context.createStereoPanner ? context.createStereoPanner() : context.createGain();
    if (panNode.pan) panNode.pan.value = clamp(pan, -.78, .78);
    panNode.connect(bus);
    let voices = 0;

    const modalVoice = (bright, end, amount) => {
      const oscillator = context.createOscillator();
      const envelope = context.createGain();
      const wave = this.waveform(position, harmonics, sound, bright);
      oscillator.setPeriodicWave(wave);
      oscillator.frequency.setValueAtTime(frequency, time);
      oscillator.connect(envelope).connect(panNode);
      const gain = envelope.gain;
      gain.setValueAtTime(.000001, time);
      gain.linearRampToValueAtTime(amount, time + profile.attack);
      if (!bright) {
        gain.exponentialRampToValueAtTime(amount * .37, time + off * .24);
      }
      gain.exponentialRampToValueAtTime(.000008, time + end);
      oscillator.start(time);
      oscillator.stop(time + end + .004);
      voices++;
      this.active++;
      oscillator.onended = () => {
        oscillator.disconnect();
        envelope.disconnect();
        this.active--;
        if (--voices === 0) panNode.disconnect();
      };
    };

    modalVoice(false, off, loudness * (1 - .28 * profile.edge));
    // In an unusually dense cluster keep all fundamentals and lighten only the transient layer.
    if (this.active < 180 && harmonics > 1) {
      modalVoice(true, profile.bright * register, loudness * profile.edge);
    }
    return true;
  }

  async preview(args) {
    const context = await this.open();
    this.note(args, context.currentTime + .015);
  }
}
