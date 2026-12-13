"""把 ASR 生成的 SRT 做一遍人工校对：错字替换 + 断词合并 + 时间轴补偿。

用法：
    python 校对字幕.py 复现.srt 修正.srt --shift-after 15.19 --shift 0.24
"""
from __future__ import annotations

import argparse
import re
from pathlib import Path

from editing_timeline import srt_time

# 识别错字（左：ASR 原样，右：正确写法）。只收确定无疑的。
FIXES = [
    ("手法", "守法"),
    ("移动楼", "一栋楼"),
    ("韩国成", "韩国城"),
    ("韩义", "韩裔"),
    ("分水里", "分水岭"),
    ("私刑调死", "私刑吊死"),
    ("反匪棒", "反诽谤"),
    ("专丁", "专盯"),
    ("成果人", "陈果仁"),
    ("逃牌", "逃跑"),
    ("比恋一年全", "比练一年拳"),
    ("洛杉矶骚扰", "洛杉矶骚乱"),
    ("警察去撤走了", "警察撤走了"),
    ("做进了好几位", "坐进了好几位"),
    ("指手法", "只守法"),
    ("指守法", "只守法"),
]

# 被字幕宽度切碎的相邻两条，合并成一句（1 起算的序号，指原始 SRT）
MERGE = [
    (19, 20), (24, 25), (29, 30), (32, 33), (36, 37), (40, 41), (43, 44),
    (52, 53), (56, 57), (62, 63), (71, 72), (73, 74), (78, 79), (81, 82),
    (87, 88), (104, 105), (119, 120), (125, 126), (129, 130),
]


def parse(path: Path) -> list[dict]:
    blocks = re.split(r"\n\s*\n", path.read_text(encoding="utf-8").strip())
    cues = []
    for block in blocks:
        lines = [ln for ln in block.splitlines() if ln.strip()]
        if len(lines) < 3:
            continue
        m = re.match(r"(\d+):(\d+):(\d+),(\d+)\s*-->\s*(\d+):(\d+):(\d+),(\d+)", lines[1])
        if not m:
            continue
        g = [int(x) for x in m.groups()]
        start = g[0] * 3600 + g[1] * 60 + g[2] + g[3] / 1000
        end = g[4] * 3600 + g[5] * 60 + g[6] + g[7] / 1000
        cues.append({"start": start, "end": end, "text": "".join(lines[2:])})
    return cues


def fix_text(text: str) -> str:
    for wrong, right in FIXES:
        text = text.replace(wrong, right)
    return text


def stamp(seconds: float) -> str:
    return srt_time(max(0, seconds))


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("source")
    ap.add_argument("target")
    ap.add_argument("--shift-after", type=float, default=0.0,
                    help="从该秒之后的时间点整体后移，用于补偿粗剪切掉的静音")
    ap.add_argument("--shift", type=float, default=0.0)
    args = ap.parse_args()

    cues = parse(Path(args.source))
    # 先合并断词，再统一替换错字
    merged = []
    skip = {b for _, b in MERGE}
    for i, cue in enumerate(cues, start=1):
        if i in skip and merged:
            merged[-1]["end"] = cue["end"]
            merged[-1]["text"] += cue["text"]
            continue
        merged.append(dict(cue))

    for cue in merged:
        cue["text"] = fix_text(cue["text"]).strip()

    out = []
    for cue in merged:
        start, end = cue["start"], cue["end"]
        if args.shift_after and start >= args.shift_after:
            start += args.shift
            end += args.shift
        out.append(f"{len(out) + 1}\n{stamp(start)} --> {stamp(end)}\n{cue['text']}\n")

    Path(args.target).write_text("\n".join(out), encoding="utf-8")
    print(f"输入 {len(cues)} 条 → 输出 {len(merged)} 条 → {args.target}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
