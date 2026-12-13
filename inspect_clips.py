"""素材预检：在自动剪辑之前判断每条片子是什么。

输出时长、分辨率、帧率、音轨、音量、静音占比，并抽样跑一次语音识别，
判断这条素材能不能当口播剪，还是只能当 B-roll。

用法：
    python inspect_clips.py --input "D:\\桌面\\素材"
    python inspect_clips.py --input "某条.mp4" --json 清单.json
"""
from __future__ import annotations

import argparse
import json
import math
import os
import re
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent / "auto-video-editor"))
from pipeline.core import (ASR_OUTPUT, ASR_RATE, VIDEO_EXTENSIONS, PipelineError, load_whisper_model,
                           probe as probe_media, require_tools, transcribe_pcm)

VIDEO_EXT = VIDEO_EXTENSIONS | {".mts"}


def probe(path: Path) -> dict:
    try:
        data = probe_media(path)
    except PipelineError:
        return {}
    video = next((s for s in data.get("streams", []) if s.get("codec_type") == "video"), None)
    audio = next((s for s in data.get("streams", []) if s.get("codec_type") == "audio"), None)
    fmt = data.get("format", {})
    info = {
        "duration": float(fmt.get("duration") or 0),
        "size_mb": round(int(fmt.get("size") or 0) / 1048576, 1),
        "video": None,
        "audio": None,
    }
    if video:
        fps_raw = video.get("r_frame_rate", "0/1")
        try:
            num, den = fps_raw.split("/")
            fps = round(float(num) / float(den), 2) if float(den) else 0
        except (ValueError, ZeroDivisionError):
            fps = 0
        info["video"] = {
            "width": video.get("width"),
            "height": video.get("height"),
            "fps": fps,
            "codec": video.get("codec_name"),
        }
    if audio:
        info["audio"] = {
            "channels": audio.get("channels"),
            "rate": audio.get("sample_rate"),
            "codec": audio.get("codec_name"),
        }
    return info


def scan_audio(path: Path, duration: float, sample: float) -> tuple[dict, bytes]:
    """Measure the first audio stream once. Only the short ASR sample goes to stdout."""
    cmd = ["ffmpeg", "-nostdin", "-hide_banner", "-nostats", "-i", str(path),
           "-map", "0:a:0", "-af", "silencedetect=noise=-35dB:d=0.6,volumedetect",
           "-f", "null", "-"]
    if sample:
        cmd.extend(["-map", "0:a:0", "-t", str(sample), *ASR_OUTPUT])
    proc = subprocess.run(cmd, capture_output=True,
                          creationflags=subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0)
    out = proc.stderr.decode("utf-8", errors="replace")
    if proc.returncode:
        raise PipelineError(f"音轨分析失败：{path.name}\n{out[-500:]}")
    def volume(key):
        match = re.search(key + r"_volume:\s*(-?[\d.]+) dB", out)
        return float(match.group(1)) if match else None
    silent = sum(float(x) for x in re.findall(r"silence_duration:\s*([\d.]+)", out))
    return {"mean_db": volume("mean"), "peak_db": volume("max"),
            "silence_ratio": round(silent / duration, 3) if duration else None}, proc.stdout


def classify(chars: int, seconds: float, audio: dict | None) -> str:
    if not audio:
        return "无音轨"
    per_sec = chars / seconds if seconds else 0
    if per_sec >= 2.0:
        return "口播"
    if chars == 0:
        return "B-roll"
    return "待确认"


def main() -> int:
    parser = argparse.ArgumentParser(description="素材预检")
    parser.add_argument("--input", required=True, help="视频文件或目录")
    parser.add_argument("--model", "--whisper-model", default=os.environ.get("AUTO_EDITOR_WHISPER_MODEL")
                        or str(Path(__file__).with_name(".tools") / "whisper-small"))
    parser.add_argument("--sample", type=float, default=20.0, help="抽样识别的秒数")
    parser.add_argument("--json", help="把清单写到这个 JSON")
    parser.add_argument("--no-asr", action="store_true", help="只做技术检测，不跑语音识别")
    args = parser.parse_args()
    if not args.no_asr and (not math.isfinite(args.sample) or args.sample <= 0):
        parser.error("--sample 必须是正数")
    try:
        require_tools()
    except PipelineError as exc:
        parser.error(str(exc))

    root = Path(args.input).expanduser()
    if root.is_file():
        files = [root]
    elif root.is_dir():
        files = sorted(p for p in root.iterdir() if p.suffix.lower() in VIDEO_EXT and p.is_file())
    else:
        print(f"找不到：{root}")
        return 2
    if not files:
        print(f"{root} 里没有视频文件")
        return 2

    report = Path(args.json).expanduser().resolve() if args.json else None
    if report and report.exists() and any(report.samefile(path) for path in files):
        parser.error("预检清单不能覆盖原片")
    rows = []
    model = None
    for path in files:
        info = probe(path)
        if not info.get("video"):
            print(f"[跳过] {path.name} 不是可识别的视频")
            continue
        metrics = {"mean_db": None, "peak_db": None, "silence_ratio": None}
        chars, sample, kind = 0, "", "无音轨"
        if info.get("audio"):
            kind = "待确认"
            try:
                metrics, pcm = scan_audio(path, info["duration"], 0 if args.no_asr else args.sample)
                if pcm and not args.no_asr:
                    if model is None:
                        model = load_whisper_model(args.model)
                    text = "".join(c["text"] for c in transcribe_pcm(pcm, model))
                    chars, sample = len(text), text[:40]
                    kind = classify(chars, len(pcm) / (ASR_RATE * 2), info["audio"])
            except (PipelineError, OSError, RuntimeError, ValueError) as exc:
                print(f"[待确认] {exc}", file=sys.stderr)
        v = info["video"]
        rows.append({
            "file": str(path),
            "name": path.name,
            "kind": kind,
            "duration": round(info["duration"], 2),
            "size_mb": info["size_mb"],
            "width": v["width"], "height": v["height"], "fps": v["fps"],
            "channels": (info.get("audio") or {}).get("channels"),
            **metrics,
            "chars_sampled": chars,
            "sample": sample,
        })

    if not rows:
        print("没有可识别的视频，未写入预检清单", file=sys.stderr)
        return 2
    head = f"{'判定':<8}{'时长':>9}{'分辨率':>12}{'静音占比':>9}{'抽样字数':>9}  文件"
    print(head)
    print("-" * 96)
    for r in rows:
        dur = f"{int(r['duration'] // 60)}:{r['duration'] % 60:04.1f}"
        res = f"{r['width']}x{r['height']}"
        sr = "-" if r["silence_ratio"] is None else f"{r['silence_ratio'] * 100:.0f}%"
        print(f"{r['kind']:<8}{dur:>9}{res:>12}{sr:>9}{r['chars_sampled']:>9}  {r['name']}")

    if any(r["kind"] == "口播" for r in rows):
        print("\n→ 有口播素材，可走粗剪：run-editor.ps1 --input <目录> --transcribe ...")
    if any(r["kind"] == "B-roll" for r in rows):
        print("→ 有 B-roll，按素材介入规范入轨，不要当口播剪。")

    if report:
        report.parent.mkdir(parents=True, exist_ok=True)
        report.write_text(json.dumps(rows, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"\n清单已写入 {report}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
