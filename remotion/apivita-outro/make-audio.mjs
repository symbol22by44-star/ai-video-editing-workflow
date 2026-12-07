import {mkdirSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const sampleRate = 48_000;
const tau = 2 * Math.PI;
const destination = join(dirname(fileURLToPath(import.meta.url)), 'public');
mkdirSync(destination, {recursive: true});

function envelope(t, duration, attack, release) {
  if (t < 0 || t >= duration) return 0;
  const inLevel = Math.min(1, t / attack);
  const outLevel = Math.min(1, (duration - t) / release);
  return Math.sin(inLevel * Math.PI / 2) * Math.sin(outLevel * Math.PI / 2);
}

function hz(key) {
  return 440 * 2 ** ((key - 69) / 12);
}

// Timbres decay from the upper partials down, so the notes stay soft after the initial strike.
const strings = [[1, .88, .255], [2.001, .29, .13], [3.004, .18, .088], [4.006, .07, .048], [7.01, .035, .026]];
const feltPiano = [[1, .95, .46], [2.002, .32, .24], [3.009, .22, .17], [4.022, .098, .098], [5.044, .035, .058]];
const tailBell = [[1, .90, .37], [2.007, .22, .23], [3.015, .084, .14], [4.12, .049, .08]];

function play(t, key, start, length, gain, partials, attack, release, pan) {
  const elapsed = t - start;
  const level = envelope(elapsed, length, attack, release);
  if (level === 0) return [0, 0];
  const f = hz(key);
  const sample = partials.reduce((sum, [ratio, amplitude, damping]) => (
    sum + amplitude * Math.sin(tau * ratio * f * elapsed) * Math.exp(-elapsed / damping)
  ), 0);
  const position = (pan + 1) * Math.PI / 4;
  return [sample * gain * level * Math.cos(position), sample * gain * level * Math.sin(position)];
}

function voices(...samples) {
  return samples.reduce(([left, right], [l, r]) => [left + l, right + r], [0, 0]);
}

function writeWave(file, duration, signal) {
  const samples = Math.round(duration * sampleRate);
  const bytes = samples * 4;
  const wave = Buffer.alloc(44 + bytes);
  wave.write('RIFF', 0);
  wave.writeUInt32LE(36 + bytes, 4);
  wave.write('WAVEfmt ', 8);
  wave.writeUInt32LE(16, 16);
  wave.writeUInt16LE(1, 20);
  wave.writeUInt16LE(2, 22);
  wave.writeUInt32LE(sampleRate, 24);
  wave.writeUInt32LE(sampleRate * 4, 28);
  wave.writeUInt16LE(4, 32);
  wave.writeUInt16LE(16, 34);
  wave.write('data', 36);
  wave.writeUInt32LE(bytes, 40);
  for (let index = 0; index < samples; index++) {
    const [left, right] = signal(index / sampleRate);
    wave.writeInt16LE(Math.round(32767 * Math.max(-1, Math.min(1, left))), 44 + index * 4);
    wave.writeInt16LE(Math.round(32767 * Math.max(-1, Math.min(1, right))), 46 + index * 4);
  }
  writeFileSync(join(destination, file), wave);
}

// A soft, wing-like flutter follows the bee from the left to the center.
writeWave('flight.wav', .8, (t) => {
  const movement = t - .034;
  const level = envelope(movement, .759, .15, .22);
  const phase = tau * (123 * movement + 38 * movement ** 2 - 27 * movement ** 3);
  const flutter = .76 + .24 * Math.sin(tau * 13 * movement);
  const air = .010 * Math.sin(tau * 1039 * t) * Math.sin(tau * 941 * t);
  const sample = (Math.sin(phase) * .115 + Math.sin(phase * 2) * .039 + air) * flutter * level;
  const pan = Math.min(1, t / .75);
  return [sample * (.89 - .17 * pan), sample * (.35 + .37 * pan)];
});

// A short pitch fall gives the line drawing one distinct, quiet landing sound.
writeWave('pop.wav', .36, (t) => {
  const attack = envelope(t, .36, .004, .07);
  const pitch = tau * (248 * t + 48 * (1 - Math.exp(-21 * t)));
  const sample = attack * (.24 * Math.sin(pitch) * Math.exp(-t / .032)
    + .039 * Math.sin(tau * 1450 * t) * Math.exp(-t / .016));
  return [sample, sample * .94];
});

writeWave('pluck.wav', 1, (t) => voices(
  play(t, 62, .048, .44, .195, strings, .009, .16, -.22),
  play(t, 67, .268, .45, .205, strings, .008, .15, .08),
  play(t, 71, .506, .49, .185, strings, .008, .13, .23),
));

writeWave('piano.wav', 1, (t) => voices(
  play(t, 55, .038, .947, .16, feltPiano, .015, .23, -.24),
  play(t, 62, .071, .915, .135, feltPiano, .013, .25, -.06),
  play(t, 67, .151, .827, .17, feltPiano, .014, .24, .11),
  play(t, 71, .379, .605, .14, feltPiano, .016, .24, .27),
));

writeWave('signature.wav', 1.3, (t) => voices(
  play(t, 74, .012, .94, .24, tailBell, .008, .31, -.12),
  play(t, 79, .143, 1.14, .225, tailBell, .012, .33, .12),
  play(t, 67, .145, 1.13, .078, feltPiano, .015, .44, 0),
));
