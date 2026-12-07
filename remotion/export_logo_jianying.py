"""Export the logo reveal as native Jianying image and text tracks."""
from __future__ import annotations

import argparse
from bisect import bisect_right
import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageEnhance, ImageOps
import pyJianYingDraft as draft

from pipeline.jianying import _finish_draft

PROJECT = Path(__file__).resolve().parent
MOTION = json.loads((PROJECT / "maige-logo-motion.json").read_text(encoding="utf-8"))
WIDTH, HEIGHT, FPS = 1080, 1440, 60
REFERENCE_FPS = MOTION["referenceFps"]
REFERENCE_HEIGHT = MOTION["referenceHeight"]
UNIT = HEIGHT / REFERENCE_HEIGHT
VARIANTS = (
    ("麦哥蓝", "#0066DF"), ("暖金", "#C39153"),
    ("暖棕", "#78533F"), ("玫粉", "#E95398"),
)
TRAILS = (
    ((8, 17), (9, 12, 14, 16), (24, 36, 108, 179), (9, 12, 14, 16, 17), (11, 111, 83, 12, 0),
     (8, 10, 13, 16, 17), (0, .25, .35, .15, 0)),
    ((18, 30), (19, 24, 28, 30), (477, 410, 372, 366), (19, 23, 28, 30), (3, 29, 10, 0),
     (18, 22, 25, 30), (0, .27, .32, 0)),
    ((38, 51), (39, 42, 46, 50), (115, 118, 176, 234), (39, 44, 47, 50, 51), (3, 52, 39, 3, 0),
     (38, 42, 47, 51), (0, .28, .30, 0)),
)


def lin(t, times, values):
    index = bisect_right(times, t)
    if index == 0:
        return values[0]
    if index == len(times):
        return values[-1]
    left, right = times[index - 1], times[index]
    return values[index - 1] + (values[index] - values[index - 1]) * (t - left) / (right - left)


def smooth(t, values):
    t = max(0, min(t, len(values) - 1))
    index = min(int(t), len(values) - 2)
    a, b = values[index:index + 2]
    delta = b - a

    def tangent(left, right):
        return 2 * left * right / (left + right) if left * right > 0 else 0

    left = tangent(a - values[index - 1] if index else delta, delta)
    right = tangent(delta, values[index + 2] - b if index + 2 < len(values) else delta)
    u = t - index
    return a + u * (left + u * (3 * delta - 2 * left - right + u * (left + right - 2 * delta)))


def time_us(tick):
    return round(tick * 1_000_000 / REFERENCE_FPS)


def height_position(y):
    return 1 - 2 * y / REFERENCE_HEIGHT


def sample_frames(first, last):
    return (frame * REFERENCE_FPS / FPS
            for frame in range(round(first * FPS / REFERENCE_FPS), round(last * FPS / REFERENCE_FPS) + 1))


def make_layer(assets: Path, name: str, image: Image.Image):
    canvas = Image.new("RGBA", (WIDTH, HEIGHT))
    canvas.paste(image, ((WIDTH - image.width) // 2, (HEIGHT - image.height) // 2))
    path = assets / f"{name}.png"
    canvas.save(path)
    return draft.VideoMaterial(str(path), material_name=name)


def circle(diameter, color):
    antialias = 4
    edge = diameter * antialias
    mask = Image.new("L", (edge, edge))
    ImageDraw.Draw(mask).ellipse((0, 0, edge - 1, edge - 1), fill=255)
    layer = Image.new("RGBA", (diameter, diameter), color)
    layer.putalpha(mask.resize(layer.size, Image.Resampling.LANCZOS))
    return layer


def add_animation(script, assets, variant_index, offset):
    label, accent = VARIANTS[variant_index]
    kp = draft.KeyframeProperty

    def image_segment(material, start, end, **settings):
        duration = time_us(end) - time_us(start)
        return draft.VideoSegment(material, draft.Timerange(offset + time_us(start), duration),
                                  volume=0, clip_settings=draft.ClipSettings(**settings))

    # Layer assets are centred on a full-size transparent canvas. This makes the
    # native position and scale values match the coordinates used in Remotion.
    dot_size = round(25 * UNIT)
    dot = make_layer(assets, f"{label}圆点", circle(dot_size, accent))
    dot_segment = image_segment(dot, 0, 49, transform_y=height_position(MOTION["dotY"][0]))
    for tick in sample_frames(0, 49):
        local_time = time_us(tick)
        dot_segment.add_keyframe(kp.position_y, local_time, height_position(smooth(tick, MOTION["dotY"])))
        dot_segment.add_keyframe(kp.scale_x, local_time, UNIT * lin(tick, MOTION["dotSizeFrames"], MOTION["dotWidth"]) / dot_size)
        dot_segment.add_keyframe(kp.scale_y, local_time, UNIT * lin(tick, MOTION["dotSizeFrames"], MOTION["dotHeight"]) / dot_size)
    for tick, opacity in ((0, 1), (47, 1), (49, 0)):
        dot_segment.add_keyframe(kp.alpha, time_us(tick), opacity)
    script.add_segment(dot_segment, "圆点")

    line_width, line_height = max(1, round(1.8 * UNIT)), round(100 * UNIT)
    line = Image.new("RGBA", (line_width, line_height), accent)
    fade_mask = Image.new("L", line.size)
    fade_mask.putdata([round(255 * min(1, 4 * min(y, line_height - 1 - y) / line_height))
                       for y in range(line_height) for _ in range(line_width)])
    line.putalpha(fade_mask)
    trail = make_layer(assets, f"{label}速度尾迹", line)
    for (start, end), y_time, y, length_time, lengths, alpha_time, alphas in TRAILS:
        segment = image_segment(trail, start, end, alpha=0)
        for tick in sample_frames(start, end):
            length = lin(tick, length_time, lengths)
            local_time = time_us(tick) - time_us(start)
            segment.add_keyframe(kp.position_y, local_time, height_position(lin(tick, y_time, y) + length / 2))
            segment.add_keyframe(kp.scale_x, local_time, 1)
            segment.add_keyframe(kp.scale_y, local_time, max(.001, length * UNIT / line_height))
            segment.add_keyframe(kp.alpha, local_time, lin(tick, alpha_time, alphas))
        script.add_segment(segment, "速度尾迹")

    diameter = round(100 * UNIT)
    with Image.open(PROJECT / "public" / f"maige-reveal-portrait-{variant_index + 1}.jpg") as source:
        picture = ImageOps.fit(source.convert("RGB"), (diameter, diameter), method=Image.Resampling.LANCZOS)
    picture = ImageEnhance.Contrast(ImageEnhance.Color(picture).enhance(.62)).enhance(1.06).convert("RGBA")
    picture.putalpha(circle(diameter, accent).getchannel("A"))
    portrait = make_layer(assets, f"{label}圆形头像", picture)
    segment = image_segment(portrait, 47, 120, transform_y=height_position(300), alpha=0, scale_x=.2, scale_y=.2)
    for tick, scale in zip((47, 48, 51, 55.5, 59), (.20, .43, .68, 1.015, 1)):
        segment.add_keyframe(kp.uniform_scale, time_us(tick) - time_us(47), scale)
    segment.add_keyframe(kp.alpha, 0, 0)
    segment.add_keyframe(kp.alpha, time_us(48) - time_us(47), 1)
    script.add_segment(segment, "头像")

    arc_size = round(109 * UNIT)
    arc = Image.new("RGBA", (arc_size, arc_size))
    ImageDraw.Draw(arc).arc((1, 1, arc_size - 2, arc_size - 2), 270, 450, fill=accent, width=2)
    ring = make_layer(assets, f"{label}头像弧线", arc)
    segment = image_segment(ring, 53, 66, transform_y=height_position(300), alpha=0)
    for tick, opacity in ((53, 0), (57, .40), (66, 0)):
        segment.add_keyframe(kp.alpha, time_us(tick) - time_us(53), opacity)
    segment.add_keyframe(kp.rotation, 0, -87)
    segment.add_keyframe(kp.rotation, time_us(66) - time_us(53), 46)
    script.add_segment(segment, "头像弧线")

    title = draft.TextSegment("希腊麦哥", draft.Timerange(offset + time_us(17), time_us(120) - time_us(17)),
                              style=draft.TextStyle(size=5.0, align=1, bold=True, color=(.08, .08, .08)),
                              clip_settings=draft.ClipSettings(transform_y=height_position(MOTION["titleY"][0])))
    for tick in sample_frames(17, 45):
        title.add_keyframe(kp.position_y, time_us(tick) - time_us(17), height_position(smooth(tick - 17, MOTION["titleY"])))
    script.add_segment(title, "品牌文字")


def export(destination: Path, variant_count: int):
    destination = destination.resolve()
    if destination.exists():
        raise FileExistsError(f"草稿目录已存在：{destination}")
    destination.parent.mkdir(parents=True, exist_ok=True)
    script = draft.DraftFolder(str(destination.parent)).create_draft(destination.name, WIDTH, HEIGHT, FPS)
    assets = destination / "assets"
    assets.mkdir()
    script.append_tracks([
        *(draft.TrackSpec(draft.TrackType.video, name) for name in ("白色背景", "速度尾迹", "圆点", "头像", "头像弧线")),
        draft.TrackSpec(draft.TrackType.text, "品牌文字"),
        draft.TrackSpec(draft.TrackType.text, "底部短句"),
    ])
    total = variant_count * time_us(120)
    bg = assets / "背景.png"
    Image.new("RGB", (WIDTH, HEIGHT), "#FAFAFA").save(bg)
    script.add_segment(draft.VideoSegment(draft.VideoMaterial(str(bg)), draft.Timerange(0, total), volume=0), "白色背景")
    for index in range(variant_count):
        add_animation(script, assets, index, index * time_us(120))
    script.add_segment(draft.TextSegment("专业看希腊", draft.Timerange(0, total),
                       style=draft.TextStyle(size=2, bold=True, align=1, color=(.08, .08, .08)),
                       clip_settings=draft.ClipSettings(transform_y=height_position(612))), "底部短句")
    script.save()
    _finish_draft(destination, total)
    (destination / "使用说明.txt").write_text(
        "希腊麦哥片头片尾 · 剪映专业版草稿\n"
        "圆点、速度尾迹、头像、头像弧线、品牌文字、底部短句和背景均独立分轨。\n"
        "圆点、速度尾迹和品牌文字按 60 帧采样写入剪映关键帧。替换头像时使用带透明边缘的圆形素材。\n"
        "保持整个目录完整，关闭剪映后双击 双击导入.cmd，再在剪映本地草稿中打开。\n",
        encoding="utf-8",
    )
    return destination


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--four-colors", action="store_true")
    options = parser.parse_args()
    print(export(options.output, 4 if options.four_colors else 1))
