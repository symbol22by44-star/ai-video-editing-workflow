import re
import unicodedata
from bisect import bisect_left, bisect_right
from difflib import SequenceMatcher


def srt_time(seconds):
    minutes, ms = divmod(round(seconds * 1000), 60000)
    hours, minutes = divmod(minutes, 60)
    seconds, ms = divmod(ms, 1000)
    return f"{hours:02}:{minutes:02}:{seconds:02},{ms:03}"


def read_srt(path):
    def seconds(value):
        hours, minutes, second, ms = map(int, re.split(r"[:,.]", value))
        return hours * 3600 + minutes * 60 + second + ms / 1000

    cues = []
    for block in re.split(r"\n\s*\n", path.read_text(encoding="utf-8-sig").strip()):
        lines = block.splitlines()
        for index, line in enumerate(lines):
            match = re.match(r"(\d+:\d+:\d+[,.]\d{3})\s*-->\s*(\d+:\d+:\d+[,.]\d{3})", line)
            if match:
                start, end = map(seconds, match.groups())
                content = clean_text(" ".join(lines[index + 1:]))
                if end > start and content:
                    cues.append({"start": start, "end": end, "text": content})
                break
    if not cues:
        raise ValueError(f"字幕文件没有有效的时间段：{path}")
    return sorted(cues, key=lambda cue: cue["start"])


def retime_srt_insertions(source_path, target_path, insertions):
    """Write a separate SRT, preserving cue text and mapping IDs across inserted gaps."""
    if source_path.resolve() == target_path.resolve():
        raise ValueError("节奏重排必须输出到独立的 SRT")
    gaps = {}
    for at_ms, length_ms in insertions:
        if type(at_ms) is not int or type(length_ms) is not int or at_ms < 0 or length_ms <= 0:
            raise ValueError("留白需要非负整数毫秒入点和正整数毫秒时长")
        gaps[at_ms] = gaps.get(at_ms, 0) + length_ms
    anchors = sorted(gaps)
    accumulated = [0]
    for anchor in anchors:
        accumulated.append(accumulated[-1] + gaps[anchor])

    def timestamp(value):
        hours, minutes, seconds, millis = map(int, re.split(r"[:,.]", value))
        return ((hours * 60 + minutes) * 60 + seconds) * 1000 + millis

    mapping, blocks = [], []
    source_ids = set()
    for block in re.split(r"\n\s*\n", source_path.read_text(encoding="utf-8-sig").strip()):
        original_id, timing, *lines = block.splitlines()
        original_id = int(original_id)
        start, end = map(timestamp, timing.split(" --> "))
        right_of_start = bisect_right(anchors, start)
        left_of_end = bisect_left(anchors, end)
        if right_of_start < left_of_end:
            raise ValueError(f"留白穿过字幕 {original_id}，请先确认语音切点")
        if original_id in source_ids or start >= end or not lines:
            raise ValueError(f"原字幕条目 {original_id} 无效或重复")
        source_ids.add(original_id)
        target_start = start + accumulated[right_of_start]
        target_end = end + accumulated[left_of_end]
        target_id = len(mapping) + 1
        content = "\n".join(lines)
        mapping.append({
            "source_cue_id": original_id, "target_cue_id": target_id,
            "source_start_ms": start, "source_end_ms": end,
            "target_start_ms": target_start, "target_end_ms": target_end, "text": content,
        })
        blocks.append(f"{target_id}\n{srt_time(target_start / 1000)} --> {srt_time(target_end / 1000)}\n{content}")
    target_path.write_text("\n\n".join(blocks) + "\n", encoding="utf-8")
    return mapping


def clean_text(value):
    return re.sub(r"\s+", " ", re.sub(r"<[^>]*>", "", value)).strip()


def normalized(value):
    return "".join(c.casefold() for c in value if unicodedata.category(c)[0] in "LN")


def repeated_ranges(cues):
    ranges = []
    for before, after in zip(cues, cues[1:]):
        phrase = normalized(before["text"])
        if len(phrase) >= 6 and phrase == normalized(after["text"]):
            if 0 <= after["start"] - before["end"] <= 1.5:
                ranges.append((before["start"], before["end"]))
    return ranges


def keep_ranges(duration, excluded, fps):
    last_frame = round(duration * fps)
    ranges = []
    cursor = 0
    for start, end in sorted(excluded):
        first = max(0, min(last_frame, round(start * fps)))
        last = min(last_frame, round(end * fps))
        if last <= cursor or last <= first:
            continue
        if first > cursor:
            ranges.append((cursor, first))
        cursor = last
    if cursor < last_frame:
        ranges.append((cursor, last_frame))
    return ranges


def remap_cues(cues, ranges, offset, fps):
    mapped = []
    for cue in cues:
        elapsed = offset
        overlaps = []
        for first, last in ranges:
            start, end = max(cue["start"], first / fps), min(cue["end"], last / fps)
            if end > start:
                overlaps.append((elapsed / fps + start - first / fps, end - start))
            elapsed += last - first
        if overlaps:
            total = sum(length for _, length in overlaps)
            if total >= min(0.16, (cue["end"] - cue["start"]) / 2):
                start = overlaps[0][0]
                mapped.append({"start": round(start, 4), "end": round(start + total, 4), "text": cue["text"]})
    return mapped


def caption_lines(text):
    tokens = re.findall(r"[A-Za-z0-9]+(?:[.'-][A-Za-z0-9]+)*|.", text)
    lines = []
    while tokens:
        limit, width, punctuation = 0, 0, 0
        for index, token in enumerate(tokens, 1):
            if width and width + len(token) > 10:
                break
            width += len(token)
            limit = index
            if token in "，。！？、；：,.!?;:" and width >= 5:
                punctuation = index
        if limit < len(tokens) and tokens[limit] in "，。！？、；：,.!?;:":
            limit += 1
        take = punctuation if limit < len(tokens) and punctuation >= 6 else limit
        lines.append("".join(tokens[:take]).strip())
        tokens = tokens[take:]
    return [line for line in lines if line]


def format_cues(cues, corrections):
    formatted = []
    for cue in cues:
        proposed = corrections.get(str(cue["id"]), "")
        original = normalized(cue["text"])
        text = cue["text"]
        if isinstance(proposed, str) and original:
            if SequenceMatcher(None, original, normalized(proposed)).ratio() >= 0.75:
                text = clean_text(proposed)
        lines = caption_lines(text)
        total = sum(map(len, lines))
        elapsed = 0
        length = cue["end"] - cue["start"]
        for line in lines:
            start = cue["start"] + length * elapsed / total
            elapsed += len(line)
            end = cue["start"] + length * elapsed / total
            formatted.append({"start": round(start, 4), "end": round(end, 4), "text": line})
    return formatted


def export_srt(cues):
    return "".join(
        f"{index}\n{srt_time(cue['start'])} --> {srt_time(cue['end'])}\n{cue['text']}\n\n"
        for index, cue in enumerate(cues, 1)
    )
