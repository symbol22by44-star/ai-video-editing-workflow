"""Render an AI-authored note score as an independent music stem using a local DLS bank."""

import argparse
import json
import struct
import sys
import wave
from dataclasses import dataclass
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / '.deps'))
import numpy as np

RATE = 48_000


def chunks(data, start, end):
    while start + 8 <= end:
        name, length = struct.unpack_from('<4sI', data, start)
        left, right = start + 8, start + 8 + length
        if right > end:
            raise ValueError('DLS 数据块不完整')
        yield name, left, right
        start = right + (length & 1)


@dataclass(frozen=True)
class Zone:
    low: int
    high: int
    unity: int
    cents: int
    wave_index: int
    loop: tuple[int, int] | None


class InstrumentBank:
    def __init__(self, source):
        self.data = source.read_bytes()
        if self.data[:4] != b'RIFF' or self.data[8:12] != b'DLS ':
            raise ValueError('本地音源需要 RIFF DLS 音色库')
        lists = {self.data[a:a + 4]: (a + 4, b) for tag, a, b in chunks(self.data, 12, len(self.data)) if tag == b'LIST'}
        pool, pool_end = lists[b'wvpl']
        table = next(a for tag, a, b in chunks(self.data, 12, len(self.data)) if tag == b'ptbl')
        table_size, count = struct.unpack_from('<II', self.data, table)
        offsets = struct.unpack_from(f'<{count}I', self.data, table + table_size)
        self.waves = {a - pool - 8: (a + 4, b) for tag, a, b in chunks(self.data, pool, pool_end) if tag == b'LIST'}
        self.offsets = offsets
        self.samples = {}
        self.programs = {}
        for tag, a, b in chunks(self.data, *lists[b'lins']):
            if tag != b'LIST' or self.data[a:a + 4] != b'ins ':
                continue
            parts = list(chunks(self.data, a + 4, b))
            header = next(start for code, start, _ in parts if code == b'insh')
            _, bank, program = struct.unpack_from('<III', self.data, header)
            if bank != 0:
                continue
            reg_start, reg_end = next((start + 4, end) for code, start, end in parts
                                      if code == b'LIST' and self.data[start:start + 4] == b'lrgn')
            regions = []
            for _, left, right in chunks(self.data, reg_start, reg_end):
                section = {key: offset for key, offset, _ in chunks(self.data, left + 4, right)}
                low, high = struct.unpack_from('<HH', self.data, section[b'rgnh'])
                wave_index, = struct.unpack_from('<I', self.data, section[b'wlnk'] + 8)
                wsmp = section.get(b'wsmp')
                loop = None
                unity, cents = 60, 0
                if wsmp is not None:
                    size, unity, cents, _, _, loops = struct.unpack_from('<IHhiII', self.data, wsmp)
                    if loops:
                        _, _, point, length = struct.unpack_from('<4I', self.data, wsmp + size)
                        if length > 0:
                            loop = point, length
                regions.append(Zone(low, high, unity, cents, wave_index, loop))
            self.programs[program] = regions

    def wave(self, index):
        if index not in self.samples:
            start, end = self.waves[self.offsets[index]]
            info = {key: (a, b) for key, a, b in chunks(self.data, start, end)}
            coding, channels, rate, _, _, bits = struct.unpack_from('<HHIIHH', self.data, info[b'fmt '][0])
            if coding != 1 or bits not in (8, 16):
                raise ValueError(f'DLS 音频编码不受支持 {coding}／{bits}')
            a, b = info[b'data']
            values = np.frombuffer(self.data[a:b], dtype='<i2' if bits == 16 else 'u1').astype(np.float32)
            if bits == 8:
                values -= 128
            values = values.reshape(-1, channels).mean(axis=1)
            values /= max(1, float(np.max(np.abs(values))))
            self.samples[index] = rate, values
        return self.samples[index]

    def render_note(self, program, number, length, attack, release, decay):
        zone = next(item for item in self.programs[program] if item.low <= number <= item.high)
        original_rate, values = self.wave(zone.wave_index)
        position = np.arange(length, dtype=np.float64) * (original_rate / RATE) * 2 ** ((number - zone.unity + zone.cents / 100) / 12)
        if zone.loop:
            a, span = zone.loop
            if a + span <= len(values):
                where = position >= a + span
                position[where] = a + (position[where] - a) % span
        sample = np.interp(position, np.arange(len(values)), values, right=0).astype(np.float32)
        time = np.arange(length, dtype=np.float32) / RATE
        fade_in = np.minimum(1, time / attack)
        fade_out = np.minimum(1, (length / RATE - time) / release)
        return sample * np.sin(fade_in * np.pi / 2) * np.sin(fade_out * np.pi / 2) * np.exp(-time / decay)


def render_score(score, sound_bank):
    duration = float(score['duration'])
    if not 0 < duration <= 600:
        raise ValueError('总时长必须在 0–600 秒内')
    result = np.zeros((round(duration * RATE), 2), dtype=np.float32)
    bank = InstrumentBank(sound_bank)
    parts = score['parts']
    for item in score['notes']:
        part = parts[item['part']]
        start, length = float(item['start']), float(item['duration'])
        pitch, gain = int(item['note']), float(item['velocity'])
        if start < 0 or length <= 0 or start + length > duration + .00001 or not 0 <= pitch <= 127 or not 0 <= gain <= 1:
            raise ValueError(f'音符越界 {item}')
        first, last = round(start * RATE), round((start + length) * RATE)
        sample = bank.render_note(part['program'], pitch, last - first, part['attack'], part['release'], part['decay'])
        radians = (part['pan'] + 1) * np.pi / 4
        sample *= gain * part['gain']
        result[first:last, 0] += sample * np.cos(radians)
        result[first:last, 1] += sample * np.sin(radians)
    # Short reflections come from this score's own notes, leaving space around the narration.
    dry = result.copy()
    for offset, amount, swap in ((.046, .13, True), (.079, .094, False), (.127, .062, True), (.173, .036, False)):
        delay = round(offset * RATE)
        result[delay:] += amount * dry[:-delay, ::-1 if swap else 1]
    peak = float(np.max(np.abs(result)))
    if peak >= .93:
        result *= .90 / peak
    return result


def write_wave(file, audio):
    with wave.open(str(file), 'wb') as handle:
        handle.setparams((2, 2, RATE, 0, 'NONE', 'not compressed'))
        handle.writeframes((np.clip(audio, -1, 1) * 32767).astype('<i2').tobytes())


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--input', type=Path, required=True)
    parser.add_argument('--out', type=Path, required=True)
    parser.add_argument('--sound-bank', type=Path, default=Path('C:/Windows/System32/drivers/gm.dls'))
    args = parser.parse_args()
    config = json.loads(args.input.read_text(encoding='utf-8-sig'))
    args.out.parent.mkdir(parents=True, exist_ok=True)
    write_wave(args.out, render_score(config, args.sound_bank))
