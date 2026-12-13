"""Validated presets, timed overlays and locally generated sound effects."""
from __future__ import annotations

import math
import json
import os
import struct
import subprocess
import wave
import sys
from pathlib import Path

from .core import PipelineError, concat_segments, duration_of, escape_subtitle_path, run_command, require_subtitles

FILTERS = {
    "none": "", "warm": "colorbalance=rs=.06:bs=-.04",
    "cool": "colorbalance=rs=-.04:bs=.06", "mono": "hue=s=0",
    "vivid": "eq=saturation=1.25:contrast=1.06",
    "cinematic": "eq=saturation=.85:contrast=1.08:brightness=-.015",
    "natural": (
        "colorbalance=rs=-.008:rm=-.012:gm=.003:bm=.008:rh=-.018:bh=.016:pl=1,"
        "eq=contrast=1.035:brightness=.004:saturation=.94:gamma=1.07"
    ),
}
EFFECTS = {"zoom_in", "vignette", "fade"}
TRANSITIONS = {"cut", "fade", "wipeleft", "slideright", "circleopen", "dissolve"}
ICONS = {"check", "play", "bolt", "heart", "download", "code"}
SOUNDS = {"whoosh", "pop", "click", "ding"}


def number(value, name, low=0, high=1e9):
    try:
        value = float(value)
    except (ValueError, TypeError) as exc:
        raise PipelineError(f"{name} 必须是数字") from exc
    if not math.isfinite(value) or not low <= value <= high:
        raise PipelineError(f"{name} 必须在 {low}–{high} 之间")
    return value


def asset_path(value, base: Path) -> Path:
    path = Path(str(value))
    path = path if path.is_absolute() else base / path
    if not path.is_file():
        raise PipelineError(f"素材不存在：{path}")
    return path.resolve()


def settings(data: dict, base: Path) -> dict:
    """Auxiliary paths are plan-relative, independently of video input paths."""
    transition = data.get("transition", {})
    if not isinstance(transition, dict):
        raise PipelineError("transition 必须为对象")
    name = transition.get("name", "cut")
    if name not in TRANSITIONS:
        raise PipelineError("未知转场预设")
    transition = {"name": name, "duration": number(transition.get("duration", .35), "转场时长", .05, 2)}
    elements = data.get("elements", [])
    sounds = data.get("sound_effects", [])
    if not isinstance(elements, list) or not isinstance(sounds, list):
        raise PipelineError("elements / sound_effects 必须为列表")
    if any(not isinstance(x, dict) for x in elements + sounds):
        raise PipelineError("每个元素或音效必须为对象")
    portrait = data.get("broll_portrait")
    if portrait is not None:
        if not isinstance(portrait, dict):
            raise PipelineError("素材人物小窗 broll_portrait 须为对象")
        portrait = {
            "center_x": number(portrait.get("center_x", .5), "人物取景中心 x", 0, 1),
            "center_y": number(portrait.get("center_y", .33), "人物取景中心 y", 0, 1),
            "crop_size": number(portrait.get("crop_size", .5), "人物取景范围", .1, 1),
        }
    elements, sounds = [dict(x) for x in elements], [dict(x) for x in sounds]
    for item in elements:
        if item.get("style_file"):
            style_path = asset_path(item["style_file"], base)
            style = json.loads(style_path.read_text(encoding="utf-8-sig"))
            if not isinstance(style, dict):
                raise PipelineError("文字样式预设须为 JSON 对象")
            for key in ("font", "file"):
                if style.get(key) and key not in item:
                    style[key] = str(asset_path(style[key], style_path.parent))
            merged = style | item
            merged["style_file"] = str(style_path)
            item.update(merged)
        kind = item.get("type", "label")
        if kind not in {"label", "glow_text", "emphasis_text", "icon", "image", "checklist",
                        "overlay_video", "broll_image", "broll_video"}:
            raise PipelineError("未知包装元素类型")
        item["type"] = kind
        item["start"] = number(item.get("start", 0), "元素开始时间")
        item["end"] = number(item.get("end", 3), "元素结束时间", item["start"] + .01)
        item["x"] = number(item.get("x", .08), "元素 x", 0, 1)
        item["y"] = number(item.get("y", .20), "元素 y", 0, 1)
        item["size"] = number(item.get("size", .12 if kind == "icon" else .75), "元素 size", .02, 1)
        if kind == "icon" and item.get("name") not in ICONS:
            raise PipelineError("未知图标预设")
        if kind in {"label", "glow_text"} and not str(item.get("text", "")).strip():
            raise PipelineError("标签缺少 text")
        if kind == "emphasis_text":
            text = item.get("text")
            if not isinstance(text, str) or not text.strip() or len(text.strip().splitlines()) != 1:
                raise PipelineError("文字强调需要一行 text")
            item["text"] = text.strip()
            treatment = item.get("treatment")
            if treatment not in {"underline", "rail", "source_arrow", "pill", "badge"}:
                raise PipelineError("未知文字强调样式")
            item["font_scale"] = number(item.get("font_scale", .155 if treatment == "underline" else .0525),
                                        "文字强调字号比例", .01, .3)
            if item.get("entrance", "none") not in {"none", "reveal_right", "settle", "source_sweep", "soft_lift", "soft_wipe"}:
                raise PipelineError("未知文字强调入场")
            if item.get("entrance") == "source_sweep" and treatment != "source_arrow":
                raise PipelineError("蓝箭头入场需要素材来源样式")
            for option in ("full_width", "centered", "above_broll"):
                if not isinstance(item.get(option, False), bool):
                    raise PipelineError(f"文字强调 {option} 须为布尔值")
            if item.get("full_width") and treatment in {"pill", "badge"}:
                raise PipelineError("短签和圆标不支持 full_width")
            if "bottom" in item:
                item["bottom"] = number(item["bottom"], "文字强调下边缘位置", 0, 1)
        if kind in {"image", "overlay_video", "broll_image", "broll_video"}:
            item["file"] = str(asset_path(item.get("file", ""), base))
        if kind == "overlay_video" and "text" in item:
            raise PipelineError("透明动画素材使用原始文字")
        if kind in {"emphasis_text", "overlay_video"}:
            item["fade_out"] = number(item.get("fade_out", .24), "文字强调淡出秒数", 0, 3)
        if kind in {"broll_image", "broll_video"}:
            if portrait is not None:
                item["broll_portrait"] = portrait
            for key, label in (("fade_in", "素材淡入秒数"), ("fade_out", "素材淡出秒数")):
                if key in item:
                    item[key] = number(item[key], label, 0, 3)
            if "source_label" in item:
                source = item["source_label"]
                if not isinstance(source, dict) or not source.get("style_file"):
                    raise PipelineError("素材来源需要 style_file 和 text")
                label = settings({"elements": [{
                    "style_file": source["style_file"], "text": source.get("text"),
                    "start": item["start"], "end": item["end"],
                    "fade_out": item.get("fade_out", .24),
                }]}, base)["elements"][0]
                if label["type"] != "emphasis_text" or label["treatment"] != "source_arrow":
                    raise PipelineError("素材来源需要灰底蓝箭头样式")
                item["source_label"] = label
        if item.get("font"):
            item["font"] = str(asset_path(item["font"], base))
        if kind == "checklist":
            rows = item.get("rows", [])
            if not str(item.get("text", "")).strip() or not isinstance(rows, list) or not 1 <= len(rows) <= 6:
                raise PipelineError("核查清单需要标题和 1–6 项内容")
            previous = item["start"] - .01
            checked = []
            for row in rows:
                if not isinstance(row, dict) or not isinstance(row.get("text"), str) or not row["text"].strip():
                    raise PipelineError("清单项需要文字")
                at = number(row.get("start"), "清单项出现时间", previous + .001, item["end"] - .01)
                checked.append({"text": row["text"].strip(), "start": at})
                previous = at
            if checked[0]["start"] < item["start"]:
                raise PipelineError("清单项不能早于清单开始")
            item["rows"] = checked
    for item in sounds:
        if "file" in item:
            item["file"] = str(asset_path(item["file"], base))
        elif item.get("name") not in SOUNDS:
            raise PipelineError("未知音效预设")
        item["start"] = number(item.get("start", 0), "音效开始时间")
        item["volume"] = number(item.get("volume", .25), "音效音量", 0, 1)
    narration = data.get("narration", {})
    if not isinstance(narration, dict):
        raise PipelineError("narration 必须为对象")
    narration = dict(narration)
    for key in ("text_file", "audio", "subtitles"):
        if narration.get(key):
            narration[key] = str(asset_path(narration[key], base))
    if narration.get("fit", "extend_last") not in {"extend_last", "error"}:
        raise PipelineError("narration.fit 仅支持 extend_last/error")
    if sum(bool(narration.get(k)) for k in ("text", "text_file", "audio")) > 1:
        raise PipelineError("narration 的 text/text_file/audio 只能选一个")
    return {"transition": transition, "elements": elements, "sound_effects": sounds, "narration": narration}


def segment_filters(seg, width, height, fps):
    filters = [FILTERS[seg.filter]] if FILTERS[seg.filter] else []
    if "zoom_in" in seg.effects:
        # One output frame per input frame; start centered, grow to 1.08x.
        frames = max(1, round(seg.duration * fps))
        filters.append(f"zoompan=z='1+0.08*min(on/{frames},1)':x='iw/2-iw/zoom/2':"
                       f"y='ih/2-ih/zoom/2':d=1:s={width}x{height}:fps={fps}")
    if "vignette" in seg.effects:
        filters.append("vignette=PI/5")
    if "fade" in seg.effects:
        d = min(.25, seg.duration / 4)
        filters.extend([f"fade=t=in:st=0:d={d}", f"fade=t=out:st={seg.duration-d}:d={d}"])
    return "".join("," + f for f in filters)


def assemble(files: list[Path], target: Path, transition: dict, fps: int, crf: int) -> float:
    if len(files) == 1 or transition["name"] == "cut":
        concat_segments(files, target)
        return duration_of(target)
    d = round(transition["duration"] * fps) / fps
    durations = [round(duration_of(p) * fps) / fps for p in files]
    if d <= 0 or any(2 * d >= length for length in durations):
        raise PipelineError("转场须至少一帧，且小于每个片段时长的一半")
    args = ["ffmpeg", "-y", "-v", "error"]
    for file in files:
        args.extend(["-i", str(file)])
    filters = []
    for i, length in enumerate(durations):
        filters.extend([f"[{i}:v]settb=1/{fps},setpts=PTS-STARTPTS[v{i}]",
                        f"[{i}:a]apad,atrim=duration={length},asetpts=PTS-STARTPTS[a{i}]"])
    total, v, a = durations[0], "v0", "a0"
    for i in range(1, len(files)):
        filters.append(f"[{v}][v{i}]xfade=transition={transition['name']}:duration={d}:offset={total-d}[vt{i}]")
        filters.append(f"[{a}][a{i}]acrossfade=d={d}:c1=tri:c2=tri[at{i}]")
        v, a, total = f"vt{i}", f"at{i}", total + durations[i] - d
    args.extend(["-filter_complex_threads", "1", "-filter_complex", ";".join(filters),
                 "-map", f"[{v}]", "-map", f"[{a}]", "-t", str(total), "-r", str(fps),
                 "-c:v", "libx264", "-crf", str(crf), "-pix_fmt", "yuv420p",
                 "-c:a", "aac", "-ar", "48000", "-ac", "2", "-movflags", "+faststart", str(target)])
    run_command(args)
    return total


def extend_picture(source: Path, target: Path, total: float, fps: int, crf: int):
    run_command(["ffmpeg", "-y", "-v", "error", "-i", str(source),
                 "-vf", f"tpad=stop_mode=clone:stop_duration={total},fps={fps}",
                 "-af", "apad", "-t", str(total), "-c:v", "libx264", "-crf", str(crf),
                 "-pix_fmt", "yuv420p", "-c:a", "aac", str(target)])


def find_font(text: str, custom=None):
    candidates = [Path(custom)] if custom else [
        Path(os.environ.get("WINDIR", "C:/Windows")) / "Fonts/msyh.ttc",
        Path("/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc"),
        Path("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"),
    ]
    if not custom and sys.platform == "darwin":
        candidates = [Path("/System/Library/Fonts") / name for name in (
            "PingFang.ttc", "STHeiti Light.ttc", "STHeiti Medium.ttc",
            "Supplemental/Songti.ttc", "Supplemental/Arial Unicode.ttf")] + candidates
        # New macOS versions may store PingFang in system font assets.
        if not any(p.is_file() for p in candidates[:5]):
            candidates = list(Path("/System/Library/AssetsV2").glob("com_apple_MobileAsset_Font*/**/PingFang.ttc")) + candidates
    for path in candidates:
        if path.is_file():
            if any("\u3400" <= c <= "\u9fff" for c in text) and "DejaVu" in path.name:
                continue
            return str(path)
    if any("\u3400" <= c <= "\u9fff" for c in text):
        raise PipelineError("标签需要中文字体；Mac 请启用系统中文字体，Linux 安装 fonts-noto-cjk，或指定元素 font 文件")
    return None


def make_element(item: dict, path: Path, width: int, height: int | None = None):
    try:
        from PIL import Image, ImageColor, ImageDraw, ImageFont, ImageOps
    except ImportError as exc:
        raise PipelineError("图标/标签需要 pip install '.[visual]'（Windows 程序已包含）") from exc
    size = max(16, round(width * item["size"]))
    try:
        color = ImageColor.getcolor(item.get("color", "#ffffff"), "RGBA")
        background = ImageColor.getcolor(item.get("background", "#173447dd"), "RGBA")
    except ValueError as exc:
        raise PipelineError("元素颜色须为 CSS 颜色或 #RRGGBBAA") from exc
    kind = item["type"]
    if kind == "emphasis_text":
        text = item["text"]
        rail = item["treatment"] == "rail"
        source_arrow = item["treatment"] == "source_arrow"
        pill = item["treatment"] == "pill"
        badge = item["treatment"] == "badge"
        full_width = item.get("full_width", False)
        try:
            accent = ImageColor.getcolor(item.get("accent", "#0060e8" if rail else "#006edd"), "RGBA")
        except ValueError as exc:
            raise PipelineError("文字强调 accent 须为 CSS 颜色或 #RRGGBBAA") from exc
        font_path = find_font(text, item.get("font"))
        font_size = max(12, round(width * item["font_scale"]))
        while True:
            font = ImageFont.truetype(font_path, font_size) if font_path else ImageFont.load_default(font_size)
            left, top, right, bottom = font.getbbox(text)
            if right - left <= size * 2:
                mask = Image.new("L", (right - left, bottom - top))
                ImageDraw.Draw(mask).text((-left, -top), text, fill=255, font=font)
                ink_box = mask.getbbox()
                if not ink_box:
                    raise PipelineError("文字强调没有可渲染的字形")
                mask = mask.crop(ink_box)
                ink_width, ink_height = mask.size
                rail_width = max(1, round(ink_height * .343)) if rail else 0
                x = rail_width + round(ink_height * .657) if rail else 0
                y = round(ink_height * (.19 if full_width else .389)) if rail else 0
                box_width = x + ink_width + (round(ink_height * .935) if rail else 0)
                if source_arrow:
                    x = round(ink_height * .62)
                    plate_width = x + ink_width + round(ink_height * .31)
                    box_height = round(ink_height * 1.845)
                    box_width = plate_width + round(ink_height * .20) + round(box_height * .70)
                    y = (box_height - ink_height) // 2
                elif pill or badge:
                    x = round(ink_height * (.55 if pill else .63))
                    y = round(ink_height * .24)
                    box_width = x + ink_width + round(ink_height * .49)
                if box_width <= size:
                    break
            if font_size == 12:
                raise PipelineError("文字强调超出可用宽度；请缩短 text 或增大 size")
            font_size = max(12, font_size - max(1, font_size // 20))
        if full_width:
            box_width = width
            x = (width - ink_width) // 2
        if pill or badge:
            box_height = ink_height + 2 * y
        elif not source_arrow:
            box_height = y + ink_height + (round(ink_height * (.19 if full_width else .37)) if rail else 0)
        image = Image.new("RGBA", (box_width, box_height), background if rail else (0, 0, 0, 0))
        if source_arrow:
            draw = ImageDraw.Draw(image)
            mid, bottom = box_height // 2, box_height - 1
            tip = plate_width + round(ink_height * .80)
            draw.polygon([(0, 0), (plate_width, 0), (tip, mid),
                          (plate_width, bottom), (0, bottom)], fill=background)
            left = box_width - round(box_height * .70)
            slope = round(box_height * .42)
            inset = max(1, round(box_height * .02))
            draw.polygon([(left, inset), (left + slope, inset), (box_width - 1, mid),
                          (left + slope, bottom - inset), (left, bottom - inset),
                          (left + slope, mid)], fill=accent)
        elif rail:
            image.paste(accent, (0, 0, rail_width, box_height))
        elif pill:
            ImageDraw.Draw(image).rounded_rectangle((0, 0, box_width - 1, box_height - 1),
                radius=round(box_height * .17), fill=accent)
        elif badge:
            ImageDraw.Draw(image).ellipse((0, 0, box_height - 1, box_height - 1), fill=accent)
        else:
            line_bottom = ink_height - round(ink_height * .015)
            line_left = 0 if full_width else round(ink_height * .053)
            line_right = box_width if full_width else max(1, ink_width - round(ink_height * .028))
            image.paste(accent, (line_left, line_bottom - max(1, round(ink_height * .126)),
                                 line_right, line_bottom))
        glyphs = Image.new("RGBA", mask.size, color)
        glyphs.putalpha(mask if color[3] == 255 else mask.point(lambda pixel: pixel * color[3] // 255))
        image.alpha_composite(glyphs, (x, y))
    elif kind == "glow_text":
        from PIL import ImageFilter

        text = str(item["text"]).strip()
        ink = color
        glow_color = ImageColor.getcolor(item.get("glow", "#285FFF"), "RGBA")
        font_path = find_font(text, item.get("font"))
        font_size = max(12, round(min(width * .076, (height or width) * .075)))
        stroke = max(1, round(font_size * .022))
        padding = stroke * 6
        while True:
            font = ImageFont.truetype(font_path, font_size) if font_path else ImageFont.load_default(font_size)
            if font.getlength(text) <= size - 2 * padding or font_size <= 12:
                break
            font_size -= 1
        box = font.getbbox(text, stroke_width=stroke)
        canvas = (box[2] - box[0] + padding * 2, box[3] - box[1] + padding * 2)
        origin = (padding - box[0], padding - box[1])
        mask = Image.new("L", canvas)
        ImageDraw.Draw(mask).text(origin, text, fill=255, font=font, stroke_width=stroke)
        image = Image.new("RGBA", canvas, glow_color)
        image.putalpha(mask.filter(ImageFilter.GaussianBlur(stroke * 2.8)).point(lambda value: min(230, round(value * 1.7))))
        glyphs = Image.new("RGBA", canvas)
        ImageDraw.Draw(glyphs).text(origin, text, font=font, fill=ink,
                                    stroke_width=stroke, stroke_fill=(10, 19, 60, 245))
        image = Image.alpha_composite(image, glyphs)
    elif kind == "checklist":
        titles = [str(item["text"])] + [row["text"] for row in item["rows"]]
        fontpath = find_font("".join(titles), item.get("font"))
        unit = max(8, round(min(size * .037, (height or size) * .018)))
        title_font = ImageFont.truetype(fontpath, round(unit * 1.65)) if fontpath else ImageFont.load_default(unit + 2)
        row_font = ImageFont.truetype(fontpath, round(unit * 1.38)) if fontpath else ImageFont.load_default(unit)
        row_height = round(unit * 2.1)
        header = round(unit * 3.3)
        box_height = header + row_height * len(item["rows"]) + unit
        image = Image.new("RGBA", (size, box_height))
        draw = ImageDraw.Draw(image)
        draw.rounded_rectangle((0, 0, size - 1, box_height - 1), radius=unit, fill=background)
        draw.rounded_rectangle((unit, unit, unit * 1.22, unit * 2.68), radius=2, fill=color)
        draw.text((unit * 1.65, unit * 1.8), titles[0], font=title_font, fill="white", anchor="lm")
        draw.line((unit, header - unit * .28, size - unit, header - unit * .28), fill=(120, 159, 207, 120), width=1)
        for index, row in enumerate(item["rows"][:item["visible_rows"]]):
            cy = header + row_height * (index + .5)
            draw.ellipse((unit * 1.11, cy - unit * .25, unit * 1.61, cy + unit * .25), fill=color)
            draw.text((unit * 2, cy), row["text"], font=row_font, fill="#F5F9FF", anchor="lm")
    elif kind == "chapters":
        titles = item["titles"]
        vertical_scale = min(size, (height or size) * .62)
        padding = max(4, round(vertical_scale * .036))
        gap = max(4, round(size * .025))
        cell = (size - 2 * (padding + gap)) / 3
        font_path = find_font("".join(titles), item.get("font"))
        fontsize = max(9, round(vertical_scale * .041))
        font = ImageFont.truetype(font_path, fontsize) if font_path else ImageFont.load_default(size=fontsize)
        height = padding * 3 + fontsize + 4
        image = Image.new("RGBA", (size, height))
        draw = ImageDraw.Draw(image)
        draw.rounded_rectangle((0, 0, size - 1, height - 1), radius=padding, fill=background)
        for index, title in enumerate(titles):
            left = padding + index * (cell + gap)
            active = index == item["active"]
            fill = color if active else "#FFFFFF"
            if font.getlength(title) > cell:
                while title and font.getlength(title + "…") > cell:
                    title = title[:-1]
                title += "…"
            draw.text((left, padding), title, font=font, fill=fill, anchor="lt")
            track = color if index <= item["active"] else (255, 255, 255, 94)
            y = height - padding - 2
            draw.rounded_rectangle((left, y, left + cell, y + 3), radius=2, fill=track)
    elif kind == "image":
        with Image.open(item["file"]) as original:
            image = original.convert("RGBA")
            image.thumbnail((size, size))
    elif kind == "label":
        text = str(item["text"])
        fontpath = find_font(text, item.get("font"))
        fontsize = max(12, round(width * .043))
        font = ImageFont.truetype(fontpath, fontsize) if fontpath else ImageFont.load_default(size=fontsize)
        # Wrap labels to the explicitly requested maximum width.
        lines, current = [], ""
        for char in text:
            if char == "\n" or (current and font.getlength(current + char) > size - fontsize):
                lines.append(current)
                current = ""
            if char != "\n":
                current += char
        if current:
            lines.append(current)
        text = "\n".join(lines)
        bbox = ImageDraw.Draw(Image.new("RGBA", (1, 1))).multiline_textbbox((0, 0), text, font=font, spacing=6)
        w, h = bbox[2] - bbox[0] + fontsize, bbox[3] - bbox[1] + fontsize
        image = Image.new("RGBA", (w, h))
        draw = ImageDraw.Draw(image)
        draw.rounded_rectangle((0, 0, w - 1, h - 1), radius=fontsize // 2, fill=background)
        draw.multiline_text((fontsize / 2 - bbox[0], fontsize / 2 - bbox[1]), text, font=font, fill=color, spacing=6)
    else:
        image = Image.new("RGBA", (size, size))
        draw = ImageDraw.Draw(image)
        def points(coords):
            return [(round(x * size), round(y * size)) for x, y in coords]
        line = max(2, round(size * .07))
        name = item["name"]
        if name == "check":
            draw.line(points([(.18, .52), (.4, .74), (.84, .25)]), fill=color, width=line)
        elif name == "play":
            draw.polygon(points([(.24, .15), (.85, .5), (.24, .85)]), fill=color)
        elif name == "bolt":
            draw.polygon(points([(.55, .06), (.19, .56), (.47, .56), (.39, .94), (.83, .40), (.55, .40)]), fill=color)
        elif name == "download":
            draw.line(points([(.5, .14), (.5, .68)]), fill=color, width=line)
            draw.line(points([(.25, .46), (.5, .71), (.75, .46)]), fill=color, width=line)
            draw.line(points([(.17, .67), (.17, .87), (.83, .87), (.83, .67)]), fill=color, width=line)
        elif name == "code":
            for coords in ([ (.34, .23), (.1, .5), (.34, .77)], [(.66, .23), (.9, .5), (.66, .77)], [(.58, .16), (.42, .84)]):
                draw.line(points(coords), fill=color, width=line)
        else:
            draw.ellipse((size * .10, size * .16, size * .56, size * .63), fill=color)
            draw.ellipse((size * .44, size * .16, size * .90, size * .63), fill=color)
            draw.polygon(points([(.12, .48), (.5, .9), (.88, .48)]), fill=color)
    image.save(path)
    return image.size


def render_emphasis_entrance(still: Path, target: Path, entrance: str, duration: float, *,
                             full_width: bool = False) -> tuple[int, int]:
    from PIL import Image, ImageChops

    with Image.open(still) as source:
        image = source.convert("RGBA")
    width, height = image.size
    # Measurements at 25 fps from the supplied reference. Keep the centre fixed during the zoom.
    reveals = (0, .05, .23, .50, .77, .95, 1)
    scales = (1.32, 1.29, 1.26, 1.21, 1.15, 1.04, 1.015, 1, 1)
    opacities = (0, .15, .29, .42, .56, .87, 1, 1, 1)
    pad_x, pad_y = (math.ceil(width * .16), math.ceil(height * .16)) if entrance == "settle" else (0, 0)
    if entrance == "soft_lift":
        pad_y = round(height * .25)
    if full_width:
        pad_x = 0
    if entrance == "source_sweep":
        pad_x = round(height * 1.15)
        arrow_left = width - round(height * .70)
        # The grey tip extends into the chevron's horizontal range. Separate by colour.
        red, green, blue, alpha = image.split()
        blue_pixels = ImageChops.subtract(blue, red).point(lambda value: 255 if value > 32 else 0)
        arrow = image.crop((arrow_left, 0, width, height))
        arrow.putalpha(ImageChops.multiply(alpha, blue_pixels).crop((arrow_left, 0, width, height)))
        plate_color = image.getpixel((0, 0))
        plate = Image.new("RGBA", image.size, plate_color)
        plate_mask = ImageChops.subtract(alpha, blue_pixels).point(lambda value: 255 if value else 0)
        plate_opacity = plate_color[3]
        plate.putalpha(plate_mask.point(lambda value: plate_opacity if value else 0))
        lettering = Image.new("RGBA", image.size, "white")
        if plate_opacity < 255:
            # Solve the composite alpha for the original text alpha on the translucent plate.
            text_alpha = alpha.point(lambda value: max(0, round((value - plate_opacity) * 255 / (255 - plate_opacity))))
        else:
            shade = plate_color[1]
            text_alpha = green.point(lambda value: max(0, round((value - shade) * 255 / max(1, 255 - shade))))
        lettering.putalpha(ImageChops.multiply(text_alpha, plate_mask))
        source_positions = (0, .24, .43, .61, .75, .86, .95, 1)
    canvas = (width + 2 * pad_x, height + 2 * pad_y)
    entrance_duration = {"settle": .32, "reveal_right": .24, "source_sweep": .48,
                         "soft_lift": .41, "soft_wipe": .40}[entrance]
    frames = max(2, round(min(entrance_duration, duration * .8) * 50) + 1)
    raw_frames = bytearray()
    for frame in range(frames):
        result = Image.new("RGBA", canvas)
        if entrance in {"soft_lift", "soft_wipe"}:
            t = frame / (frames - 1)
            progress = t * t * (3 - 2 * t)
            if entrance == "soft_lift":
                layer = image.copy()
                layer.putalpha(layer.getchannel("A").point(lambda px: round(px * progress)))
                result.paste(layer, (0, pad_y + round(pad_y * (1 - progress))))
            elif edge := round(width * progress):
                result.paste(image.crop((0, 0, edge, height)), (0, 0))
        elif entrance == "reveal_right":
            position = frame / (frames - 1) * (len(reveals) - 1)
            index = min(int(position), len(reveals) - 2)
            fraction = reveals[index] + (reveals[index + 1] - reveals[index]) * (position - index)
            edge = round(width * fraction)
            if edge:
                result.paste(image.crop((0, 0, edge, height)), (0, 0))
        elif entrance == "source_sweep":
            progress = frame / (frames - 1)
            result.alpha_composite(plate, (pad_x, 0))
            if progress >= 5 / 12:
                position = (progress - 5 / 12) * 12 / 7 * (len(source_positions) - 1)
                index = min(int(position), len(source_positions) - 2)
                fraction = source_positions[index] + (source_positions[index + 1] - source_positions[index]) * (position - index)
                travel = pad_x + arrow_left + arrow.width
                result.alpha_composite(arrow, (round(-arrow.width + travel * fraction), 0))
            if progress >= .5:
                result.alpha_composite(lettering, (pad_x, 0))
            if frame == frames - 1:
                result.paste(image, (pad_x, 0))
        else:
            position = frame / (frames - 1) * (len(scales) - 1)
            index = min(int(position), len(scales) - 2)
            progress = position - index
            scale = scales[index] + (scales[index + 1] - scales[index]) * progress
            opacity = opacities[index] + (opacities[index + 1] - opacities[index]) * progress
            layer = image.resize((max(1, round(width * scale)), max(1, round(height * scale))), Image.Resampling.LANCZOS)
            layer.putalpha(layer.getchannel("A").point(lambda pixel: round(pixel * opacity)))
            result.paste(layer, ((canvas[0] - layer.width) // 2, (canvas[1] - layer.height) // 2))
        raw_frames.extend(result.tobytes())
    process = subprocess.run(
        ["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgba",
         "-s", f"{canvas[0]}x{canvas[1]}", "-r", "50", "-i", "-", "-an",
         "-c:v", "png", "-pix_fmt", "rgba", str(target)],
        input=raw_frames, capture_output=True,
    )
    if process.returncode:
        raise PipelineError(process.stderr.decode("utf-8", errors="replace").strip())
    return pad_x, pad_y


def broll_portrait_backdrop(width: int, height: int):
    """Draw a diagonal blue gradient for designed layouts behind a circular portrait."""
    from PIL import Image, ImageOps

    ramp = Image.linear_gradient("L")
    diagonal = Image.blend(ramp, ramp.transpose(Image.Transpose.ROTATE_90), .62)
    colors = ImageOps.colorize(diagonal, "#081425", "#28528A", "#152E54", midpoint=140)
    return colors.resize((width, height), Image.Resampling.BICUBIC)


def broll_portrait_filter(portrait: dict, width: int, height: int) -> tuple[int, int, str]:
    short_edge = min(width, height)
    crop = max(2, 2 * round(short_edge * portrait["crop_size"] / 2))
    crop_x = round(width * portrait["center_x"] - crop / 2)
    crop_y = round(height * portrait["center_y"] - crop / 2)
    crop_x = max(0, min(width - crop, crop_x))
    crop_y = max(0, min(height - crop, crop_y))
    diameter = max(2, 2 * round(short_edge * .315 / 2))
    stroke = max(1, round(diameter * .022))
    distance = "hypot(X-(W-1)/2,Y-(H-1)/2)"
    border = f"clip({distance}-W/2+{stroke}+.5,0,1)"
    opacity = f"255*clip(W/2+.5-{distance},0,1)"
    edge = f"lerp(p(X,Y),255,{border})"
    graph = (f"crop={crop}:{crop}:{crop_x}:{crop_y},scale={diameter}:{diameter},setsar=1,"
             f"format=gbrap,geq=r='{edge}':g='{edge}':b='{edge}':a='{opacity}'")
    return width - diameter - round(width * .04), round(height * .118), graph


def overlays(source: Path, target: Path, elements: list[dict], work: Path,
             width: int, height: int, total: float, crf: int):
    args = ["ffmpeg", "-y", "-v", "error", "-i", str(source)]
    filters, last = [], "0:v"
    timed_elements = []
    broll_types = {"broll_image", "broll_video"}
    # Cutaways cover the talking-head graphics unless an emphasis is placed above them.
    # Voice captions are composited afterwards.
    for item in sorted(elements, key=lambda element: (
        2 if element["type"] == "emphasis_text" and element.get("above_broll", False)
        else int(element["type"] in broll_types)
    )):
        if item["type"] == "checklist":
            times = sorted({item["start"], *(row["start"] for row in item["rows"]), item["end"]})
            for start, end in zip(times, times[1:]):
                timed_elements.append({**item, "start": start, "end": end, "fade": False,
                                       "visible_rows": sum(row["start"] <= start for row in item["rows"])})
        else:
            timed_elements.append(item)
    timed_elements.extend(item["source_label"] for item in elements
                          if item["type"] in broll_types and "source_label" in item)
    portrait_inputs = []
    next_portrait_input = len(timed_elements) + 1
    for i, item in enumerate(timed_elements, 1):
        if item["end"] > total + .04:
            raise PipelineError("元素结束时间超出最终时间线")
        start, end = item["start"], item["end"]
        duration = end - start
        emphasis = item["type"] in {"emphasis_text", "overlay_video"}
        broll = item["type"] in broll_types
        fade_out = min(item.get("fade_out", 0), duration / 3) if emphasis or broll else 0
        exit_filter = f",fade=t=out:st={end-fade_out:.6f}:d={fade_out:.6f}:alpha=1" if fade_out else ""
        if item["type"] == "bottom_progress":
            path = work / f"progress-{i}.png"
            bar_height, color = bottom_progress_labels(item, path, width, height)
            fraction = f"(t-{start})/{end-start}"
            args.extend(["-loop", "1", "-i", str(path)])
            filters.extend([
                f"[{last}]drawbox=x=0:y=ih-{bar_height}:w=iw:h={bar_height}:color=white:t=fill[pw{i}]",
                f"color=c=0x{color}:s={width}x{bar_height}[pb{i}]",
                f"[pw{i}][pb{i}]overlay=x='-w+W*clip({fraction},0,1)':y=H-h:eval=frame[pc{i}]",
                f"[pc{i}][{i}:v]overlay=x=0:y=H-h[o{i}]",
            ])
            last = f"o{i}"
            continue
        timed_layer = (f",tpad=stop_mode=clone:stop_duration={duration},"
                       f"trim=duration={duration},setpts=PTS-STARTPTS+{start}/TB")
        if item["type"] == "overlay_video":
            x, y = round(width * item["x"]), round(height * item["y"])
            args.extend(["-i", str(item["file"])])
            filters.append(f"[{i}:v]format=rgba,scale={max(1, round(width * item['size']))}:-1,"
                           f"setsar=1{timed_layer}{exit_filter}[el{i}]")
        elif broll:
            if item["type"] == "broll_image":
                args.extend(["-loop", "1"])
            args.extend(["-i", str(item["file"])])
            x = y = 0
            fade_in = min(item.get("fade_in", 0), duration / 3)
            entrance_filter = f",fade=t=in:st={start:.6f}:d={fade_in:.6f}:alpha=1" if fade_in else ""
            alpha_format = ",format=yuva420p" if fade_in or fade_out else ""
            broll_layer = (f"[{i}:v]scale={width}:{height}:force_original_aspect_ratio=increase,"
                           f"crop={width}:{height},setsar=1{timed_layer}")
            if "broll_portrait" in item:
                right_x, top_y, portrait_filter = broll_portrait_filter(item["broll_portrait"], width, height)
                portrait_inputs.extend(["-ss", str(start), "-t", str(duration), "-i", str(source)])
                filters.extend([
                    broll_layer + f"[cutaway{i}]",
                    f"[{next_portrait_input}:v]{portrait_filter},setpts=PTS-STARTPTS+{start}/TB[portrait{i}]",
                ])
                next_portrait_input += 1
                broll_layer = f"[cutaway{i}][portrait{i}]overlay=x={right_x}:y={top_y}"
            filters.append(broll_layer + f"{alpha_format}{entrance_filter}{exit_filter}[el{i}]")
        else:
            path = work / f"element-{i}.png"
            w, h = make_element(item, path, width, height)
            x, y = round(width * item["x"]), round(height * item["y"])
            full_width = item["type"] == "emphasis_text" and item.get("full_width", False)
            if full_width:
                x = 0
            elif item["type"] == "emphasis_text" and item.get("centered", False):
                x = (width - w) // 2
            if item["type"] == "emphasis_text" and "bottom" in item:
                y = round(height * item["bottom"]) - h
            if y < 0 or x + w > width or y + h > height:
                raise PipelineError("图标/标签超出画面；请减小 size 或调整 x/y")
            entrance = item.get("entrance")
            if item["type"] == "emphasis_text" and entrance in {
                "reveal_right", "settle", "source_sweep", "soft_lift", "soft_wipe",
            }:
                animation = path.with_suffix(".mov")
                pad_x, pad_y = render_emphasis_entrance(
                    path, animation, entrance, duration - fade_out, full_width=full_width,
                )
                args.extend(["-i", str(animation)])
                filters.append(f"[{i}:v]format=rgba{timed_layer}{exit_filter}[el{i}]")
                x, y = x - pad_x, y - pad_y
            else:
                args.extend(["-loop", "1", "-i", str(path)])
                image_filter = f"[{i}:v]format=rgba"
                if entrance == "mg_slide":
                    slide = min(.55, (end - start) * .8)
                    shift = width - x + 8
                    amount = f"clip((t-{start})/{slide},0,1)"
                    bounce = f"clip((t-{start}-{slide*.43})/{slide*.57},0,1)"
                    x = f"'{x}+{shift}*pow(1-{amount},3)-{width*.008}*sin(PI*{bounce})'"
                    image_filter += f",fade=t=in:st={start}:d={slide*.47}:alpha=1"
                elif item["type"] != "chapters" and item.get("fade", True):
                    fade = min(.15, duration / 3)
                    image_filter += f",fade=t=in:st={start}:d={fade}:alpha=1"
                    if not emphasis:
                        image_filter += f",fade=t=out:st={end-fade}:d={fade}:alpha=1"
                filters.append(image_filter + exit_filter + f"[el{i}]")
        filters.append(f"[{last}][el{i}]overlay=x={x}:y={y}:eof_action=pass:"
                       f"enable='gte(t,{start})*lt(t,{end})'[o{i}]")
        last = f"o{i}"
    args.extend(portrait_inputs)
    args.extend(["-filter_complex_threads", "1", "-filter_complex", ";".join(filters),
                 "-map", f"[{last}]", "-map", "0:a", "-t", str(total), "-c:v", "libx264", "-crf", str(crf),
                 "-pix_fmt", "yuv420p", "-c:a", "copy", str(target)])
    run_command(args)


def bottom_progress_labels(item: dict, path: Path, width: int, height: int):
    from PIL import Image, ImageColor, ImageDraw, ImageFont

    bar_height = max(16, 2 * round(height * .043 / 2))
    duration = item["end"] - item["start"]
    boundaries = [(chapter["start"] - item["start"]) / duration for chapter in item["chapters"]] + [1]
    image = Image.new("RGBA", (width, bar_height))
    draw = ImageDraw.Draw(image)
    titles = [chapter["title"] for chapter in item["chapters"]]
    font_path = find_font("".join(titles), item.get("font"))
    for index, (title, left, right) in enumerate(zip(titles, boundaries, boundaries[1:])):
        font_size = max(9, round(bar_height * .54))
        title_width = (right - left) * width * .92
        while True:
            font = ImageFont.truetype(font_path, font_size) if font_path else ImageFont.load_default(font_size)
            if font.getlength(title) <= title_width or font_size <= 9:
                break
            font_size -= 1
        if font.getlength(title) > title_width:
            while title and font.getlength(title + "…") > title_width:
                title = title[:-1]
            title = title + "…" if title else ""
        draw.text(((left + right) * width / 2, bar_height * .51), title, font=font, fill="black", anchor="mm")
        if index:
            x = round(left * width)
            draw.line((x, bar_height * .11, x, bar_height * .89), fill="black", width=max(1, round(width * .0025)))
    image.save(path)
    color = "".join(f"{channel:02X}" for channel in ImageColor.getrgb(item["color"])[:3])
    return bar_height, color


def generate_sound(name: str, target: Path):
    """Own synthesized signals, no external recordings or random samples."""
    seconds = {"whoosh": .45, "pop": .16, "click": .07, "ding": .8}[name]
    rate, phase = 48000, 0.0
    samples = []
    seed = 42
    for i in range(round(rate * seconds)):
        t = i / rate
        if name == "whoosh":
            seed = (1664525 * seed + 1013904223) & 0xffffffff
            noise = seed / 2**31 - 1
            value = noise * math.sin(math.pi * t / seconds) ** 2 * .3
        else:
            f = {"pop": 500 - 1800 * t, "click": 1800, "ding": 1046}[name]
            phase += 2 * math.pi * max(80, f) / rate
            value = (math.sin(phase) + .2 * math.sin(phase * 2)) * math.exp(-t * (8 if name == "ding" else 40)) * .5
        value *= min(1, t / .004)  # Avoid an initial hard edge.
        samples.append(struct.pack("<h", round(max(-1, min(1, value)) * 32767)))
    with wave.open(str(target), "wb") as stream:
        stream.setparams((1, 2, rate, 0, "NONE", "not compressed"))
        stream.writeframes(b"".join(samples))


def sound_track(items: list[dict], target: Path, work: Path, total: float):
    args = ["ffmpeg", "-y", "-v", "error"]
    filters, names = [], []
    for i, item in enumerate(items):
        if item["start"] >= total:
            raise PipelineError("音效开始时间超出最终时间线")
        file = Path(item["file"]) if "file" in item else work / f"sfx-{i}.wav"
        if "file" not in item:
            generate_sound(item["name"], file)
        args.extend(["-i", str(file)])
        filters.append(f"[{i}:a]aresample=48000,aformat=channel_layouts=stereo,volume={item['volume']},"
                       f"adelay={round(item['start']*1000)}:all=1,apad,atrim=duration={total}[s{i}]")
        names.append(f"[s{i}]")
    filters.append("".join(names) + f"amix=inputs={len(items)}:normalize=0,alimiter=limit=.9:latency=1[out]")
    args.extend(["-filter_complex_threads", "1", "-filter_complex", ";".join(filters),
                 "-map", "[out]", "-t", str(total), "-ar", "48000", "-c:a", "pcm_s16le", str(target)])
    run_command(args)


def mix_narration(picture: Path, target: Path | None, work: Path, total: float, *,
                  voice: Path | None, music: Path | None, music_volume: float,
                  sounds: list[dict], subtitles: Path | None, crf: int,
                  mute_source: bool = False) -> dict[str, Path]:
    stems = {}
    if voice:
        normalized = work / "voice.wav"
        run_command(["ffmpeg", "-y", "-v", "error", "-i", str(voice), "-af",
                     f"highpass=f=75,loudnorm=I=-16:TP=-1.8:LRA=8,apad,atrim=duration={total}",
                     "-ar", "48000", "-ac", "2", str(normalized)])
        stems["连续配音"] = normalized
    if music:
        bg = work / "music.wav"
        args = ["ffmpeg", "-y", "-v", "error", "-stream_loop", "-1", "-i", str(music)]
        bgfilter = f"atrim=duration={total},asetpts=PTS-STARTPTS,volume={music_volume},afade=t=in:d={min(.7,total/4)},afade=t=out:st={max(0,total-1.4)}:d={min(1.4,total)}"
        if voice:
            args.extend(["-i", str(stems["连续配音"]), "-filter_complex",
                         f"[0:a]{bgfilter}[bg];[bg][1:a]sidechaincompress=threshold=.018:ratio=6:attack=15:release=240[out]", "-map", "[out]"])
        else:
            args.extend(["-af", bgfilter])
        args.extend(["-t", str(total), "-ar", "48000", "-ac", "2", str(bg)])
        run_command(args)
        stems["背景音乐（配音避让）"] = bg
    if sounds:
        fx = work / "sound-effects.wav"
        sound_track(sounds, fx, work, total)
        stems["提示音效"] = fx
    if target is None:
        return stems
    args = ["ffmpeg", "-y", "-v", "error", "-i", str(picture)]
    source_volume = 0 if mute_source else .15 if voice else 1
    filters = [f"[0:a]volume={source_volume},apad,atrim=duration={total}[source]"]
    names = ["[source]"]
    for i, file in enumerate(stems.values(), 1):
        args.extend(["-i", str(file)])
        names.append(f"[{i}:a]")
    filters.append("".join(names) + f"amix=inputs={len(names)}:normalize=0,alimiter=limit=.95:latency=1[a]")
    # Mix audio independently: FFmpeg 8 can stall when an apad/amix graph and
    # subtitle video filter share the same demuxer in a single encode.
    master = work / "master.wav"
    args.extend(["-filter_complex_threads", "1", "-filter_complex", ";".join(filters),
                 "-map", "[a]", "-t", str(total), "-ar", "48000", "-ac", "2", str(master)])
    run_command(args)
    args = ["ffmpeg", "-y", "-v", "error", "-i", str(picture), "-i", str(master),
            "-filter_threads", "1", "-map", "0:v", "-map", "1:a"]
    if subtitles:
        require_subtitles()
        args.extend(["-vf", f"subtitles=filename='{escape_subtitle_path(subtitles)}'", "-c:v", "libx264", "-crf", str(crf)])
    else:
        args.extend(["-c:v", "copy"])
    args.extend(["-t", str(total), "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", str(target)])
    run_command(args)
    return stems
