from editing_services import kimi
from editing_timeline import caption_lines, normalized


MEDIA_ROLES = {
    "broll_case", "broll_context", "broll_atmosphere",
    "bgm", "sfx_ambient", "sfx_emotion", "sfx_motion", "chart",
}


def analyze(cues, assets, content_type, use_kimi, title, duration):
    if not use_kimi or not cues:
        return {}
    return kimi(
        "你是短视频剪辑师。为口播生成剪辑计划。cues 的 id 已经对应粗剪后时间码，只引用这些 id。"
        "只改明显的字幕错字，不改原话事实。提炼三个连贯的简短章节，第一章从第一条字幕开始。"
        "仅从给定的素材库挑选，不编造素材、新闻或数据。案例优先选客户提供的实拍素材。"
        "给出少量有用的文字强调、B-roll、真实数据图和音效。观点型可按情绪用分段 BGM，情绪型不添加 BGM。"
        "一条 cue 可匹配一个画面和少量合适的音效，避免密集堆叠。"
        '格式 {"corrections":{"字幕id":"修正文字"},'
        '"chapters":[{"cue":1,"title":"短标题"}],'
        '"placements":[{"cue":1,"asset":"素材id","seconds":2}],'
        '"highlights":[{"cue":1,"text":"字幕里的词组"}]}。',
        {
            "title": title, "duration": duration, "content_type": content_type, "cues": cues,
            "assets": [
                {key: item[key] for key in ("id", "role", "tags", "label")}
                for item in assets.values()
            ],
        },
    )


def chapter_plan(cues, suggestions, title):
    if not cues:
        return [{"start": 0, "title": caption_lines(title)[0] if title else "正文"}]
    by_id = {cue["id"]: cue for cue in cues}
    chapters = []
    previous = -1
    for item in suggestions[:3]:
        cue = by_id.get(item.get("cue")) if isinstance(item, dict) and isinstance(item.get("cue"), int) else None
        label = str(item.get("title", "")).strip() if cue else ""
        if label and cue["start"] > previous:
            chapters.append({"start": cue["start"], "title": caption_lines(label)[0]})
            previous = cue["start"]
    count = min(3, len(cues))
    if len(chapters) != count:
        chapters = []
        for index in range(count):
            cue = cues[index * len(cues) // count]
            if chapters and cue["start"] <= chapters[-1]["start"]:
                continue
            chapters.append({"start": cue["start"], "title": caption_lines(cue["text"])[0]})
    chapters[0]["start"] = 0
    return chapters


def local_placements(cues, assets, chapters, duration, content_type):
    matches = []
    asset_order = ("broll_case", "chart", "broll_context", "broll_atmosphere",
                   "sfx_ambient", "sfx_emotion", "sfx_motion")
    for cue in cues:
        plain = normalized(cue["text"])
        for role in asset_order:
            item = next((item for item in assets.values() if item["role"] == role and any(
                normalized(tag) and normalized(tag) in plain for tag in item["tags"]
            )), None)
            if item:
                matches.append({"cue": cue["id"], "asset": item["id"]})
    if content_type == "opinion":
        music = [item for item in assets.values() if item["role"] == "bgm"]
        if music:
            for index, chapter in enumerate(chapters):
                next_start = chapters[index + 1]["start"] if index + 1 < len(chapters) else duration
                nearest = next((cue for cue in cues if cue["start"] >= chapter["start"]), None)
                following = " ".join(cue["text"] for cue in cues if chapter["start"] <= cue["start"] < next_start)
                match = next((item for item in music if any(tag and tag in following for tag in item["tags"])), music[0])
                matches.append({
                    "cue": nearest["id"] if nearest else None, "asset": match["id"],
                    "start": chapter["start"], "seconds": next_start - chapter["start"],
                })
    return matches


def make_placements(cues, assets, chapters, duration, content_type, suggestions):
    by_id = {cue["id"]: cue for cue in cues}
    local = local_placements(cues, assets, chapters, duration, content_type)
    events = []
    for item in list(suggestions) + local:
        if not isinstance(item, dict) or not isinstance(item.get("asset"), str):
            continue
        asset = assets.get(item["asset"])
        if not asset or (asset["role"] == "bgm" and content_type != "opinion"):
            continue
        cue = by_id.get(item.get("cue")) if isinstance(item.get("cue"), int) else None
        if cue:
            start = cue["start"]
        elif item in local and "start" in item:
            start = item["start"]
        else:
            continue
        if item in local and "start" in item:
            start = item["start"]
        role = asset["role"]
        group = "visual" if role.startswith("broll") or role == "chart" else role
        proposed = item.get("seconds")
        if not isinstance(proposed, (float, int)) or not 0.2 <= proposed <= 3600:
            proposed = 3.0 if group == "visual" else 1.3
            if role == "bgm":
                proposed = next((c["start"] - start for c in chapters if c["start"] > start), duration - start)
        end = min(duration, start + proposed)
        if end - start < 0.15 or any(
            other["group"] == group and start < other["end"] and end > other["start"] for other in events
        ):
            continue
        events.append({"asset": asset["id"], "group": group, "start": start, "end": round(end, 4)})
    return sorted(events, key=lambda event: event["start"])


def make_highlights(cues, suggestions):
    lookup = {cue["id"]: cue for cue in cues}
    result = []
    for item in suggestions:
        if not isinstance(item, dict) or not isinstance(item.get("cue"), int):
            continue
        cue = lookup.get(item["cue"])
        label = item.get("text")
        if cue and isinstance(label, str) and 2 <= len(label) <= 18 and label in cue["text"]:
            result.append({"start": cue["start"], "end": min(cue["end"], cue["start"] + 2.5), "text": label})
    return result
