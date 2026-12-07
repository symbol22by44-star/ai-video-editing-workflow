"""Continuous neural narration and captions from provider word timestamps."""
from __future__ import annotations

import asyncio
import json
import re
from pathlib import Path
from xml.sax.saxutils import escape

from .core import CAPTION_BACKGROUND_OPACITY, PipelineError, _srt_time, duration_of, subtitle_font

VOICES = {
    "mature": "zh-CN-YunjianNeural",
    "warm": "zh-CN-YunxiNeural",
    "steady": "zh-CN-YunyangNeural",
    "female": "zh-CN-XiaoxiaoNeural",
}


_CAPTION_TOKEN = re.compile(
    r"[+−-]?\d+(?:[.,:/-]\d+)*"
    r"(?:[%％℃°]|[A-Za-z]+|万亿元|亿元|万元|万|亿|公里|厘米|毫米|公斤|小时|分钟|毫秒|元|米|秒|倍)?"
    r"|[A-Za-z][A-Za-z0-9]*(?:[.'’/_-][A-Za-z0-9]+)*"
    r"|[^\S\r\n]+|."
)
_OPENING_PUNCTUATION = "（(［[「『【《〈“‘"
_CLOSING_PUNCTUATION = "，。！？；：、）)］]」』】》〉”’…,.!?;:%％"
_NATURAL_BREAK = "，。！？；：、…,.!?;:"


def wrap_caption_text(text: str, width: int) -> str:
    """Add line breaks without changing other text or existing line endings.

    Prefer punctuation or spaces within two characters of the line width.
    A long English or numeric token can exceed the width to stay readable.
    """
    if not isinstance(width, int) or isinstance(width, bool) or width < 1:
        raise ValueError("字幕每行宽度须为正整数")

    def wrap_line(match):
        line = match.group()
        if len(line) <= width:
            return line
        tokens = _CAPTION_TOKEN.findall(line)
        lines = []
        start = 0
        while start < len(tokens):
            stop = preferred = start
            length = 0
            last_character = ""
            for end in range(start + 1, len(tokens) + 1):
                token = tokens[end - 1]
                length += len(token)
                if not token.isspace():
                    last_character = token[-1]
                if length > width and stop > start:
                    break
                if end == len(tokens):
                    stop = preferred = end
                    break
                next_token = tokens[end]
                if (
                    not last_character
                    or last_character in _OPENING_PUNCTUATION
                    or next_token.isspace()
                    or next_token[0] in _CLOSING_PUNCTUATION
                ):
                    continue
                stop = end
                if length >= width:
                    break
                if length >= width - 2 and (token.isspace() or last_character in _NATURAL_BREAK):
                    preferred = end
            if preferred > start:
                stop = preferred
            lines.append("".join(tokens[start:stop]))
            start = stop
        return "\n".join(lines)

    return re.sub(r"[^\r\n]+", wrap_line, text)


def timed_caption_lines(words, width: int) -> list[dict]:
    """Break recognized speech into single lines using Whisper word timings."""
    text = "".join(word.word for word in words).translate(str.maketrans("\r\n", "  "))
    times = []
    for word in words:
        if not word.word:
            continue
        step = (word.end - word.start) / len(word.word)
        times.extend(
            (word.start + index * step, word.start + (index + 1) * step)
            for index in range(len(word.word))
        )
    result = []
    offset = 0
    for line in wrap_caption_text(text, width).split("\n"):
        end = offset + len(line)
        if line.strip():
            first = offset + len(line) - len(line.lstrip())
            last = offset + len(line.rstrip()) - 1
            result.append({"start": times[first][0], "end": times[last][1], "text": line.strip()})
        offset = end
    return result


def normalize(text: str) -> str:
    return "".join(c.lower() for c in text if c.isalnum())


def captions_from_words(text: str, words: list[dict]) -> list[dict]:
    """Keep punctuation while grouping complete words into readable captions."""
    if not words or normalize(text) != normalize("".join(w["text"] for w in words)):
        raise PipelineError("配音字词时间与口播不匹配，停止生成字幕；请重试或提供人工校准字幕")
    positions = [i for i, c in enumerate(text) if c.isalnum()]
    result, cursor, group, previous_end = [], 0, None, 0.0
    for i, word in enumerate(words):
        count = len(normalize(word["text"]))
        if not count:
            continue
        start, end = word["offset"] / 1e7, (word["offset"] + word["duration"]) / 1e7
        if start < previous_end - .002 or end <= start:
            raise PipelineError("配音字词时间无效或重叠")
        previous_end = end
        left = positions[cursor] if cursor else 0
        cursor += count
        right = positions[cursor] if cursor < len(positions) else len(text)
        fragment = text[left:right]
        if group is None:
            group = {"start": start, "end": end, "text": ""}
        group["text"] += fragment
        group["end"] = end
        if len(normalize(group["text"])) >= 22 or re.search(r"[。！？；.!?;]", fragment) or i == len(words) - 1:
            result.append(group)
            group = None
    if group:
        result.append(group)
    # Avoid flashing a tiny leftover phrase for less than a second.
    merged = []
    for item in result:
        if merged and item["end"] - item["start"] < 1 and len(normalize(item["text"])) < 7 and not re.search(r"[。！？.!?]$", merged[-1]["text"].strip()):
            merged[-1]["text"] += item["text"]
            merged[-1]["end"] = item["end"]
        else:
            merged.append(item)
    result = merged
    for i, item in enumerate(result):
        next_start = result[i + 1]["start"] if i + 1 < len(result) else item["end"] + .18
        item["end"] = min(item["end"] + .18, next_start)
        item["text"] = item["text"].strip()
    return result


def write_captions(path: Path, captions: list[dict]) -> None:
    path.write_text("\n\n".join(
        f"{i}\n{_srt_time(c['start'])} --> {_srt_time(c['end'])}\n{c['text']}"
        for i, c in enumerate(captions, 1)) + "\n", encoding="utf-8")


def write_voice_ass(path: Path, captions: list[dict], width: int, height: int) -> None:
    def clock(t):
        cs = round(t * 100)
        h, cs = divmod(cs, 360000)
        m, cs = divmod(cs, 6000)
        s, cs = divmod(cs, 100)
        return f"{h}:{m:02d}:{s:02d}.{cs:02d}"
    size = max(12, round(min(width * .043, height * .065)))
    # ASS alpha measures transparency, the inverse of the background's opacity.
    background = f"&H{round(255 * (1 - CAPTION_BACKGROUND_OPACITY)):02X}000000"
    box_padding = max(2, round(size * .16))
    lines = [
        f"[Script Info]\nScriptType: v4.00+\nPlayResX: {width}\nPlayResY: {height}\nWrapStyle: 0",
        "[V4+ Styles]",
        "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
        f"Style: Voice,{subtitle_font()},{size},&H00FFFFFF,&H00FFFFFF,{background},{background},-1,0,0,0,100,100,0,0,3,{box_padding},0,2,{round(width*.08)},{round(width*.08)},{round(height*.065)},1",
        "[Events]", "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
    ]
    for c in captions:
        safe = c["text"].replace("\\", "").replace("{", "").replace("}", "").replace("\n", r"\N")
        lines.append(f"Dialogue: 0,{clock(c['start'])},{clock(c['end'])},Voice,,0,0,0,,{safe}")
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def read_captions(path: Path) -> list[dict]:
    def seconds(value):
        h, m, s = value.replace(",", ".").split(":")
        return int(h) * 3600 + int(m) * 60 + float(s)
    result = []
    for block in re.split(r"\n\s*\n", path.read_text(encoding="utf-8-sig").strip()):
        lines = block.splitlines()
        if not lines:
            continue
        if len(lines) < 3 or " --> " not in lines[1]:
            raise PipelineError("全片字幕必须为标准 UTF-8 SRT")
        a, b = lines[1].split(" --> ")
        start, end = seconds(a), seconds(b)
        if start < 0 or end <= start or (result and start < result[-1]["end"]):
            raise PipelineError("字幕时间必须递增且不重叠")
        result.append({"start": start, "end": end, "text": "\n".join(lines[2:])})
    if not result:
        raise PipelineError("字幕文件为空")
    return result


async def _synthesize(text: str, target: Path, voice: str, rate: str, pitch: str) -> list[dict]:
    try:
        import edge_tts
        import edge_tts.communicate as communicate
        from edge_tts.constants import TRUSTED_CLIENT_TOKEN
    except ImportError as exc:
        raise PipelineError("连续配音需要 pip install '.[voice]'，或使用 --narration-audio") from exc
    # Endpoint migration in October 2026 (upstream edge-tts PR #491).
    # Process-local compatibility shim; no credentials or installed files changed.
    if "speech.platform.bing.com" in communicate.WSS_URL:
        communicate.WSS_URL = (
            "wss://api.msedgeservices.com/tts/cognitiveservices/websocket/v1"
            "?Ocp-Apim-Subscription-Key=" + TRUSTED_CLIENT_TOKEN)
    for attempt in range(2):
        words = []
        partial = target.with_suffix(".part")
        try:
            tts = edge_tts.Communicate(text, voice=voice, rate=rate, pitch=pitch,
                                       boundary="WordBoundary", receive_timeout=45)
            with partial.open("wb") as stream:
                async for item in tts.stream():
                    if item["type"] == "audio":
                        stream.write(item["data"])
                    elif item["type"] == "WordBoundary":
                        words.append(item)
            captions_from_words(text, words)
            if partial.stat().st_size == 0 or duration_of(partial) <= 0:
                raise PipelineError("服务未返回有效配音")
            partial.replace(target)
            return words
        except Exception as exc:
            partial.unlink(missing_ok=True)
            if attempt == 1:
                raise PipelineError(
                    f"连续神经配音失败：{exc}。请检查网络、稍后重试或提供录音；不会降级为机械系统声音。") from exc
            await asyncio.sleep(1)
    raise AssertionError("unreachable")


def synthesize(text: str, target: Path, *, voice: str = "mature", rate: str = "+4%",
               pitch: str = "+0Hz") -> tuple[Path, Path]:
    if not normalize(text):
        raise PipelineError("口播文本为空")
    # edge-tts itself chunks texts over its transport limit; forbid that here.
    if len(text.encode("utf-8")) > 3000 or len(escape(text).encode("utf-8")) > 4000:
        raise PipelineError("一段连续口播最多 3000 UTF-8 字节；长视频请人工划分章节配音")
    if not re.fullmatch(r"[+-]\d{1,2}%", rate) or not re.fullmatch(r"[+-]\d{1,2}Hz", pitch):
        raise PipelineError("语速/音高格式应为 +4% / +0Hz，范围不超过两位数")
    target.parent.mkdir(parents=True, exist_ok=True)
    words = asyncio.run(_synthesize(text, target, VOICES.get(voice, voice), rate, pitch))
    captions = captions_from_words(text, words)
    srt = target.with_suffix(".srt")
    write_captions(srt, captions)
    target.with_suffix(".words.json").write_text(json.dumps(words, ensure_ascii=False, indent=2), encoding="utf-8")
    return target, srt
