"""Bake the browser's mono sample bank from the CC0 sources in the README.

Usage: python scripts/build-pluck-bank.py HARP_SAMPLE_DIRECTORY COMB_DIRECTORY
Requires NumPy, SciPy and FFmpeg. The comb files are named by Freesound ID.
"""
import argparse
import json
import subprocess
from pathlib import Path

import numpy as np
from scipy.ndimage import uniform_filter1d


RATE = 44100
ATTACK_THRESHOLD = .008
HARP = [
    (35, 'B1_f1'), (41, 'F2_f1'), (45, 'A2_mf1'), (52, 'E3_mf1'), (55, 'G3_mf1'),
    (59, 'B3_mf1'), (62, 'D4_mf1'), (65, 'F4_mf1'), (72, 'C5_f1'),
    (76, 'E5_mf1'), (79, 'G5_mf1'), (83, 'B5_mf1'), (86, 'D6_mf1'),
    (89, 'F6_mf1'), (93, 'A6_mf1'),
]
COMB = [(74, 347414), (81, 347412), (84, 347418), (86, 347417),
        (93, 347416), (95, 347415)]


def read(path):
    raw = subprocess.check_output([
        'ffmpeg', '-v', 'error', '-i', str(path), '-ac', '1', '-ar', str(RATE),
        '-f', 'f32le', '-',
    ])
    return np.frombuffer(raw, dtype='<f4').astype(float)


def pitch(audio, midi):
    """Resolve the fundamental near the labelled pitch in the decay."""
    expected = 440 * 2 ** ((midi - 69) / 12)
    section = audio[int(.027 * RATE):int(1.22 * RATE)]
    size = 1 << (len(section) * 8).bit_length()
    spectrum = np.abs(np.fft.rfft(section * np.hanning(len(section)), n=size))
    lo = int(expected * .94 * size / RATE)
    hi = int(expected * 1.06 * size / RATE) + 1
    i = lo + np.argmax(spectrum[lo:hi])
    left, peak, right = np.log(spectrum[i - 1:i + 2])
    interpolation = .5 * (left - right) / (left - 2 * peak + right)
    frequency = (i + interpolation) * RATE / size
    if not .945 < frequency / expected < 1.055:
        raise ValueError(f'Cannot resolve the fundamental for MIDI {midi}: {frequency:.2f} Hz')
    return frequency


def make_clip(path, midi, limit, soften_attack):
    audio = read(path)
    audio -= np.mean(audio)
    power = uniform_filter1d(audio ** 2, size=96)
    audible = np.flatnonzero(power > power.max() * .00012)
    offset = max(0, audible[0] - int(.0016 * RATE))
    end = min(len(audio), offset + round(limit * RATE))
    audio = audio[offset:end]
    frequency = pitch(audio, midi)
    if soften_attack:
        # Soften the mechanical click while retaining the tine's ringing decay.
        region = min(len(audio), int(.07 * RATE))
        audio[:region] *= 1 - .46 * np.exp(-np.arange(region) / (.012 * RATE))
    rms = np.sqrt(np.mean(audio[int(.016 * RATE):int(.23 * RATE)] ** 2))
    audio *= min(.79 / max(np.abs(audio)), .208 / rms)
    fade_in = int((.003 if soften_attack else .002) * RATE)
    fade_out = min(len(audio) // 4, int(.20 * RATE))
    audio[:fade_in] *= np.sin(np.linspace(0, np.pi / 2, fade_in)) ** 2
    audio[-fade_out:] *= np.cos(np.linspace(0, np.pi / 2, fade_out)) ** 2
    return audio, frequency


def build(harp_directory, comb_directory):
    source = Path(__file__).resolve().parents[3] / 'docs' / 'gravitational-harp'
    samples = []
    cursor = 0
    metadata = {}
    for kind, anchors, directory in [('harp', HARP, harp_directory), ('music box', COMB, comb_directory)]:
        metadata[kind] = []
        extension = 'flac' if kind == 'harp' else 'ogg'
        for midi, name in anchors:
            clip, frequency = make_clip(directory / f'{name}.{extension}', midi,
                                        3.15 if kind == 'harp' else 1.55, kind == 'music box')
            metadata[kind].append([midi, round(frequency, 6), cursor, len(clip)])
            print(f'{kind:9} {midi:3} {frequency:9.3f} Hz {len(clip) / RATE:5.2f} s  {name}')
            silence = np.zeros(int(.042 * RATE))
            samples.extend((clip, silence))
            cursor += len(clip) + len(silence)
    raw = np.concatenate(samples).astype('<f4').tobytes()
    bank = source / 'assets' / 'pluck-bank.mp3'
    subprocess.run([
        'ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', '-',
        '-c:a', 'libmp3lame', '-q:a', '4', str(bank),
    ], input=raw, check=True)
    attack_frame = np.flatnonzero(np.abs(read(bank)[:int(.10 * RATE)]) > ATTACK_THRESHOLD)[0]
    rows = ['// Each anchor is [MIDI note, measured Hz, start frame, length in frames].',
            f'export const BANK_RATE = {RATE};', f'export const BANK_ATTACK_THRESHOLD = {ATTACK_THRESHOLD};',
            f'export const BANK_ATTACK_FRAME = {attack_frame};', 'export const PLUCK_BANK = {']
    for kind, anchors in metadata.items():
        rows.append(f'  {json.dumps(kind)}: [')
        rows.extend(f'    {json.dumps(anchor)},' for anchor in anchors)
        rows.append('  ],')
    rows.extend(['};', ''])
    (source / 'src' / 'pluck-bank.js').write_text('\n'.join(rows), encoding='utf-8')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('harp', type=Path)
    parser.add_argument('comb', type=Path)
    args = parser.parse_args()
    build(args.harp, args.comb)
