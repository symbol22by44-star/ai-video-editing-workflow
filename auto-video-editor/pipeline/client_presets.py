"""Turn a reusable client brief into events on the finished speech timeline."""
from __future__ import annotations

import json
import re
from pathlib import Path

from .core import PipelineError, VIDEO_EXTENSIONS
from .enhancements import FILTERS, SOUNDS, asset_path, number
from .speech import normalize


def read_client_preset(path: Path) -> dict:
    data = json.loads(path.read_text(encoding="utf-8-sig"))
    if not isinstance(data, dict):
        raise PipelineError("客户预设须为 JSON 对象")
    if data.get("content_type", "opinion") not in ("opinion", "emotion"):
        raise PipelineError("content_type 须为 opinion 或 emotion")
    if any(key in data and not isinstance(data[key], str)
           for key in ("intro", "outro", "accent", "background")):
        raise PipelineError("标题、结尾和颜色须为文本")
    chapters = data.get("chapters", [])
    if not isinstance(chapters, list) or len(chapters) not in (0, 3):
        raise PipelineError("chapters 须留空或指定三个章节")
    if any(not isinstance(c, dict) or not str(c.get("title", "")).strip() for c in chapters):
        raise PipelineError("每个章节都需要 title")
    rules = data.get("rules", [])
    if not isinstance(rules, list) or any(not isinstance(rule, dict) for rule in rules):
        raise PipelineError("rules 须为对象列表")
    data["rules"] = rules
    data["chapters"] = chapters
    for rule in rules:
        if not isinstance(rule.get("match"), str) or not normalize(rule["match"]):
            raise PipelineError("每条包装规则都需要可搜索的 match 文本")
        if not any(rule.get(key) for key in ("label", "broll", "sound", "sound_file")):
            raise PipelineError("包装规则至少需要一个画面或音效")
        rule["seconds"] = number(rule.get("seconds", 2), "包装时长", .1, 12)
        rule["volume"] = number(rule.get("volume", .20), "提示音量", 0, 1)
        if "sound" in rule and rule["sound"] not in SOUNDS:
            raise PipelineError("未知提示音预设")
        for key in ("broll", "sound_file"):
            if rule.get(key):
                rule[key] = str(asset_path(rule[key], path.parent))
    if "filter" in data and (not isinstance(data["filter"], str) or data["filter"] not in FILTERS):
        raise PipelineError("未知客户滤镜预设")
    data["reframe_y"] = number(data.get("reframe_y", 0), "纵向构图偏移", -1, 1)
    if data.get("chapter_style", "top") not in ("top", "bottom_progress"):
        raise PipelineError("chapter_style 须为 top 或 bottom_progress")
    if data.get("logo_entrance", "none") not in ("none", "mg_slide"):
        raise PipelineError("logo_entrance 须为 none 或 mg_slide")
    if data.get("logo_layout") is not None:
        layout = data["logo_layout"]
        if not isinstance(layout, dict):
            raise PipelineError("logo_layout 须为对象")
        data["logo_layout"] = {
            key: number(layout.get(key, default), f"品牌标识 {key}", .02 if key == "size" else 0, 1)
            for key, default in (("x", .78), ("y", .15), ("size", .16))
        }
    for key in ("music", "font", "logo", "disclaimer"):
        if data.get(key):
            data[key] = str(asset_path(data[key], path.parent))
    return data


def read_chapter_copy(path: Path) -> list[dict]:
    """Load three titled sections or extract chapter openers from ordinary copy."""
    text = path.read_text(encoding="utf-8-sig").strip()
    headings = list(re.finditer(r"^##[ \t]+(.+)$", text, re.MULTILINE))
    if headings:
        if len(headings) != 3 or any(not heading.group(1).strip() for heading in headings):
            raise PipelineError("章节文案请使用三个 ## 标题")
        bodies = [
            text[heading.end():headings[index + 1].start() if index + 1 < len(headings) else len(text)]
            for index, heading in enumerate(headings)
        ]
        return [
            {"title": heading.group(1).strip(), "match": normalize(re.split(r"[。！？!?；;\r\n]", body.strip())[0])[:12]}
            for heading, body in zip(headings, bodies)
        ]

    lines = [line.strip() for line in re.split(r"[。！？；!?;\r\n]+", text) if normalize(line)]
    if len(lines) < 3:
        lines = [line.strip() for line in re.split(r"[。！？；，,!?;\r\n]+", text) if normalize(line)]
    if len(lines) < 3:
        raise PipelineError("章节文案至少需要三句，也可以写三个 ## 标题")
    character_counts = [len(normalize(line)) for line in lines]
    boundaries = [0]
    elapsed = 0
    for count in character_counts:
        elapsed += count
        boundaries.append(elapsed)
    second = min(range(1, len(lines) - 1), key=lambda index: abs(boundaries[index] - elapsed / 3))
    third = min(range(second + 1, len(lines)), key=lambda index: abs(boundaries[index] - elapsed * 2 / 3))
    chapters = []
    for index in (0, second, third):
        opener = lines[index]
        head = re.sub(r"^(?:首先|然后|接下来|最后|其次|那么)[，,、：:\s]*", "", opener)
        title = re.split(r"[，,、：:]", head, maxsplit=1)[0][:12].strip()
        chapters.append({"title": title or opener[:12], "match": normalize(opener)[:12]})
    return chapters


def preset_assets(preset: dict) -> list[str]:
    return [preset[key] for key in ("music", "font", "logo", "disclaimer") if preset.get(key)] + [
        rule[key] for rule in preset["rules"] for key in ("broll", "sound_file") if rule.get(key)
    ]


def matched_time(captions: list[dict], match: str) -> float | None:
    key = normalize(match)
    if not key:
        return None
    tail, times, last_end = "", [], None
    for cue in captions:
        if last_end is not None and cue["start"] - last_end > .7:
            tail, times = "", []
        line = normalize(cue["text"])
        candidate = tail + line
        times.extend([cue["start"]] * len(line))
        hit = candidate.find(key)
        if hit >= 0:
            return times[hit]
        keep = len(key) - 1
        tail, times = (candidate[-keep:], times[-keep:]) if keep else ("", [])
        last_end = cue["end"]
    return None


def chapter_timeline(preset: dict, captions: list[dict], total: float) -> list[dict]:
    targets = [total / 3, total * 2 / 3]
    sources = ["start", "estimated", "estimated"]
    defaults = ["开篇", "要点", "总结"]
    definitions = preset["chapters"]
    if definitions:
        labels = [str(item["title"]).strip() for item in definitions]
        hits = []
        for item in definitions[1:]:
            phrase = str(item.get("match", ""))
            hit = matched_time(captions, phrase)
            if hit is None and len(phrase) > 8:
                hit = matched_time(captions, phrase[:8])
            hits.append(hit)
        guard = min(.7, total / 4)
        first, second = hits
        first_valid = first is not None and guard <= first <= total - 2 * guard
        second_valid = second is not None and 2 * guard <= second <= total - guard
        if first_valid and second_valid and second - first >= guard:
            targets = [first, second]
            sources[1:] = ["subtitle", "subtitle"]
        elif first_valid:
            targets = [first, max(targets[1], first + guard)]
            sources[1] = "subtitle"
        elif second_valid:
            targets = [min(targets[0], second - guard), second]
            sources[2] = "subtitle"
    else:
        anchors = [cue for cue in captions if 0 < cue["start"] < total]
        candidates = [min(anchors, key=lambda cue: abs(cue["start"] - value)) for value in targets] if anchors else []
        if len(candidates) == 2 and .18 < candidates[0]["start"] < candidates[1]["start"] < total - .18:
            targets = [cue["start"] for cue in candidates]
            sources[1:] = ["subtitle", "subtitle"]
        points = [0, *targets]
        labels = []
        for point, fallback in zip(points, defaults):
            cue = next((cue for cue in captions if cue["end"] > point), None)
            title = str(cue["text"]).replace("\n", "").strip(" ，。！？,.!?")[:7] if cue else ""
            labels.append(title or fallback)
    return [
        {"start": start, "end": end, "title": label, "time_source": source}
        for start, end, label, source in zip([0, *targets], [*targets, total], labels, sources)
    ]


def packaging_plan(preset: dict, captions: list[dict], total: float) -> dict:
    chapters = chapter_timeline(preset, captions, total)
    if total < .15:
        return {"chapters": chapters, "elements": [], "sound_effects": [], "unmatched": []}
    accent = preset.get("accent", "#FACC62")
    background = preset.get("background", "#102223E8")
    font = {"font": preset["font"]} if preset.get("font") else {}
    brolls, labels, sounds, unmatched = [], [], [], []
    for rule in preset["rules"]:
        start = matched_time(captions, rule["match"])
        if start is None or start >= total - .06:
            unmatched.append(rule["match"])
            continue
        end = min(total, start + rule["seconds"])
        if rule.get("broll") and not any(start < item["end"] and end > item["start"] for item in brolls):
            is_video = Path(rule["broll"]).suffix.lower() in VIDEO_EXTENSIONS
            brolls.append({"type": "broll_video" if is_video else "broll_image",
                           "file": rule["broll"], "start": start, "end": end})
        if rule.get("label") and not any(start < item["end"] and end > item["start"] for item in labels):
            labels.append({"type": "label", "text": str(rule["label"]), "start": start, "end": end,
                           "x": .07, "y": .66, "size": .86, "color": accent,
                           "background": background, **font})
        if rule.get("sound") or rule.get("sound_file"):
            asset = {"file": rule["sound_file"]} if rule.get("sound_file") else {"name": rule["sound"]}
            sounds.append({**asset, "start": start, "volume": rule["volume"]})
    elements = brolls + [
        {"type": "chapters", "titles": [c["title"] for c in chapters], "active": index,
         "start": chapter["start"], "end": chapter["end"], "x": .055, "y": .045,
         "size": .89, "color": accent, "background": background, **font}
        for index, chapter in enumerate(chapters)
    ] + labels
    if preset.get("chapter_style") == "bottom_progress":
        elements = brolls + [{"type": "bottom_progress", "chapters": chapters, "start": 0, "end": total,
                              "color": accent, **font}] + labels
    if preset.get("logo"):
        elements.append({"type": "image", "file": preset["logo"], "start": 0, "end": total,
                         "fade": preset.get("chapter_style") != "bottom_progress",
                         "entrance": preset.get("logo_entrance", "none"),
                         **(preset.get("logo_layout") or {"x": .78, "y": .15, "size": .16})})
    if preset.get("disclaimer"):
        elements.append({"type": "image", "file": preset["disclaimer"], "start": 0, "end": total,
                         "fade": False, "x": .012, "y": .002, "size": .865})
    for key, start, end in (("intro", 0, min(2, total / 3)),
                            ("outro", total - min(2, total / 3), total)):
        if preset.get(key):
            elements.append({"type": "label", "text": str(preset[key]), "start": start, "end": end,
                             "x": .055, "y": .16, "size": .89, "color": "#FFFFFF",
                             "background": background, **font})
    return {"chapters": chapters, "elements": elements, "sound_effects": sounds, "unmatched": unmatched}
