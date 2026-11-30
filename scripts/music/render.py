"""Render a LilyPond MIDI file to a stereo MP3 using procedural instruments."""
import argparse
from collections import defaultdict, deque
from pathlib import Path
import subprocess

import mido
import numpy as np

RATE = 32000
TAU = 2 * np.pi


def notes_from_midi(path, time_scale):
    time = 0.0
    programs = defaultdict(int)
    active = defaultdict(deque)
    notes = []
    for message in mido.MidiFile(path):
        time += message.time * time_scale
        if message.type == "program_change":
            programs[message.channel] = message.program
        elif message.type == "note_on" and message.velocity:
            active[message.channel, message.note].append((time, message.velocity, programs[message.channel]))
        elif message.type in ("note_off", "note_on"):
            queue = active[message.channel, message.note]
            if queue:
                start, velocity, program = queue.popleft()
                if time > start:
                    notes.append((start, time - start, message.note, velocity, program, message.channel))
    for queue in active.values():
        if queue:
            raise ValueError(f"Missing MIDI note-off events: {path}")
    return notes


def tone(duration, pitch, velocity, program, channel):
    frequency = 440 * 2 ** ((pitch - 69) / 12)
    organ = program == 19
    string = program in (40, 41, 42, 43, 48, 49)
    release = .19 if organ or string else .34
    t = np.arange(round((duration + release) * RATE), dtype=np.float64) / RATE
    phase = TAU * frequency * t
    wave = np.zeros_like(t)
    if organ:
        partials = [(0.5, .16), (1, 1), (2, .38), (3, .17), (4, .11), (6, .055), (8, .035)]
        for harmonic, weight in partials:
            if frequency * harmonic < RATE * .46:
                wave += weight * np.sin(phase * harmonic + harmonic * .2)
        envelope = -np.expm1(-t / .019)
        gain = .23
    elif string:
        vibrato = .004 * frequency * (1 - np.cos(TAU * (4.6 + .26 * channel) * t)) / (4.6 + .26 * channel)
        phase += vibrato * np.minimum(1, t / .19)
        for harmonic in range(1, 12):
            if frequency * harmonic < RATE * .46:
                weight = .87 / harmonic ** 1.2
                wave += weight * np.sin(phase * harmonic + .91 * harmonic)
                wave += .24 * weight * np.sin(phase * harmonic * 1.0029 + 1.14)
        envelope = -np.expm1(-t / .033) * (.87 + .13 * np.exp(-t / .17))
        gain = .20
    else:
        strength = velocity / 127
        for harmonic in range(1, 10):
            ratio = harmonic * np.sqrt(1 + .00029 * (harmonic * harmonic - 1))
            if frequency * ratio >= RATE * .46:
                break
            weight = (1 / harmonic ** (1.5 - .37 * strength))
            decay = .78 / (1 + frequency / 1300) / harmonic ** .6
            ring = .3 * np.exp(-t / (decay * 2.9)) + .7 * np.exp(-t / decay)
            wave += weight * ring * (np.sin(phase * ratio + .18 * harmonic)
                + .26 * np.sin(phase * ratio * 1.00165 + .62 * harmonic))
        hammer = np.sin(phase * 8.7) * np.exp(-t / .009) if frequency < RATE / 22 else 0
        wave += .05 * strength * hammer
        envelope = -np.expm1(-t / .004)
        gain = .35
    tail = np.clip((t - duration) / release, 0, 1)
    damping = np.cos(tail * (np.pi / 2)) ** 2
    amplitude = gain * (velocity / 127) ** (1.2 if organ or string else 1.55)
    return np.asarray(wave * envelope * damping * amplitude, dtype=np.float32)


def render(midi, output, time_scale, bitrate='128k'):
    notes = notes_from_midi(midi, time_scale)
    if not notes:
        raise ValueError(f"No MIDI notes: {midi}")
    frames = round((max(start + duration for start, duration, *_ in notes) + .85) * RATE)
    mix = np.zeros((frames, 2), dtype=np.float32)
    for start, duration, pitch, velocity, program, channel in notes:
        samples = tone(duration, pitch, velocity, program, channel)
        offset = round(start * RATE)
        pan = float(np.clip((pitch - 63) / 115, -.35, .35))
        if program in (40, 41, 42, 43):
            pan = [-.52, .39, -.16, .55][channel % 4]
        angle = (pan + 1) * np.pi / 4
        mix[offset:offset + samples.size, 0] += samples * np.cos(angle)
        mix[offset:offset + samples.size, 1] += samples * np.sin(angle)
    original = mix.copy()
    for delay, gain, flip in [(0.028, .065, True), (.049, .047, False), (.081, .032, True), (.121, .019, False)]:
        shift = round(delay * RATE)
        mix[shift:] += gain * original[:-shift, ::-1] if flip else gain * original[:-shift]
    mix *= .89 / max(float(np.abs(mix).max()), .001)
    subprocess.run([
        "ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
        "-f", "f32le", "-ar", str(RATE), "-ac", "2", "-i", "pipe:0",
        "-map_metadata", "-1", "-c:a", "libmp3lame", "-b:a", bitrate, str(output),
    ], input=mix.astype("<f4", copy=False).tobytes(), check=True)
    print(f"{output.name}: {len(notes)} notes, {frames / RATE:.1f} seconds")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("midi", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--time-scale", type=float, default=1.0)
    parser.add_argument("--bitrate", choices=("80k", "96k", "128k"), default="128k")
    arguments = parser.parse_args()
    if not .25 <= arguments.time_scale <= 4:
        parser.error("time scale must be between 0.25 and 4")
    render(arguments.midi, arguments.output, arguments.time_scale, arguments.bitrate)
