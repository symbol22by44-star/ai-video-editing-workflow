"""Export portable, editable Jianying drafts with optional pyJianYingDraft."""
from __future__ import annotations

import json
import math
import shutil
import time
import uuid
from pathlib import Path

from .core import CAPTION_BACKGROUND_OPACITY, ClipSegment, PipelineError, duration_of, fill_frame_filter, has_audio, run_command


def _new_draft(destination: Path, width: int, height: int, fps: int):
    try:
        import pyJianYingDraft as draft
    except ImportError as exc:
        raise PipelineError("剪映草稿需要 pip install -e '.[draft]'。") from exc
    destination = destination.resolve()
    if destination.exists():
        raise PipelineError(f"草稿目录已存在，请选择新目录：{destination}")
    destination.parent.mkdir(parents=True, exist_ok=True)
    script = draft.DraftFolder(str(destination.parent)).create_draft(destination.name, width, height, fps)
    assets = destination / "assets"
    assets.mkdir()
    return draft, destination, script, assets


def export_draft(segments: list[ClipSegment], destination: Path, *, width: int,
                 height: int, fps: int, heading: str = "", music: Path | None = None,
                 music_volume: float = .12, mute_source: bool = False,
                 captions: list[dict] | None = None, reframe_y: float = 0) -> Path:
    """Export native clips with an optional subtitle track timed to the output."""
    draft, destination, script, assets = _new_draft(destination, width, height, fps)
    script.append_tracks([
        draft.TrackSpec(draft.TrackType.video, "动作视频"),
        draft.TrackSpec(draft.TrackType.audio, "运动BGM"),
        draft.TrackSpec(draft.TrackType.text, "动作标题"),
        draft.TrackSpec(draft.TrackType.text, "系列名称"),
    ])
    cursor = 0
    for index, seg in enumerate(segments, 1):
        print(f"[草稿素材] {index}/{len(segments)} {seg.title}")
        asset = assets / f"action_{index:02d}.mp4"
        # Re-encode using full decode, so problematic source indexes cannot change shots.
        # Keep source speed at 1x and text separate for native timeline editing.
        # Round the media up one frame so a fractional cut fits the native source range.
        asset_duration = (math.floor(seg.source_duration * fps) + 1) / fps
        run_command([
            "ffmpeg", "-y", "-v", "error", "-i", seg.source, "-vf",
            f"trim=start={seg.start}:end={seg.end},setpts=PTS-STARTPTS,fps={fps},"
            f"{fill_frame_filter(width, height, reframe_y)},"
            "tpad=stop_mode=clone:stop=-1",
            "-af", f"atrim=start={seg.start}:end={seg.end},asetpts=PTS-STARTPTS,apad",
            "-t", f"{asset_duration:.9f}",
            "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p",
            "-c:a", "aac", "-movflags", "+faststart", str(asset)])
        material = draft.VideoMaterial(str(asset))
        total = seg.duration_us
        cycle = round(seg.source_duration / seg.speed * 1_000_000)
        used = 0
        while used < total:
            duration = min(cycle, total - used)
            source_duration = round(duration * seg.speed)
            video = draft.VideoSegment(material, draft.Timerange(cursor + used, duration),
                source_timerange=draft.Timerange(0, source_duration),
                volume=0 if mute_source else 1)
            script.add_segment(video, "动作视频")
            used += duration
        timerange = draft.Timerange(cursor, total)
        if seg.title:
            script.add_segment(draft.TextSegment(seg.title, timerange,
                style=draft.TextStyle(size=7, bold=True, align=1),
                border=draft.TextBorder(width=20),
                clip_settings=draft.ClipSettings(transform_y=.76)), "动作标题")
            if heading:
                script.add_segment(draft.TextSegment(
                    f"{heading}  |  {index:02d}/{len(segments):02d}", timerange,
                    style=draft.TextStyle(size=4, color=(1, .91, .20), align=1),
                    border=draft.TextBorder(width=15),
                    clip_settings=draft.ClipSettings(transform_y=.875)), "系列名称")
        cursor += total
    if music:
        bgm = assets / ("bgm" + music.suffix.lower())
        shutil.copy2(music, bgm)
        material = draft.AudioMaterial(str(bgm))
        music_length = round(duration_of(bgm) * 1_000_000)
        position = 0
        while position < cursor:
            length = min(music_length, cursor - position)
            script.add_segment(draft.AudioSegment(material,
                draft.Timerange(position, length), volume=music_volume / 2), "运动BGM")
            position += length
    has_captions = _add_caption_track(draft, script, captions, cursor)
    script.save()
    return _finish_draft(destination, cursor, has_captions=has_captions)


def export_composed_draft(picture: Path, stems: dict[str, Path], captions: list[dict],
                          destination: Path, *, width: int, height: int, fps: int,
                          total: float, source_volume: float = 1, finalize: bool = True) -> Path:
    """Bake visual composition; keep timed narration, captions and mix stems editable."""
    draft, destination, script, assets = _new_draft(destination, width, height, fps)
    script.append_tracks([draft.TrackSpec(draft.TrackType.video, "合成画面")])
    video = assets / "picture.mp4"
    shutil.copy2(picture, video)
    picture_material = draft.VideoMaterial(str(video))
    cursor = min(round(total * 1e6), picture_material.duration)
    script.add_segment(draft.VideoSegment(picture_material,
                       draft.Timerange(0, cursor), volume=source_volume), "合成画面")
    for i, (name, file) in enumerate(stems.items()):
        script.append_tracks([draft.TrackSpec(draft.TrackType.audio, name)])
        audio = assets / f"audio-{i}.wav"
        # Frame-rounded video can exceed raw speech by a few milliseconds.
        run_command(["ffmpeg", "-y", "-v", "error", "-i", str(file), "-af", "apad",
                     "-t", f"{cursor/1e6:.6f}", "-ar", "48000", "-ac", "2", str(audio)])
        audio_material = draft.AudioMaterial(str(audio))
        # The WAV duration is counted in whole audio samples.
        script.add_segment(draft.AudioSegment(audio_material,
                           draft.Timerange(0, min(cursor, audio_material.duration))), name)
    _add_caption_track(draft, script, captions, cursor)
    script.save()
    if not finalize:
        # Director adds native layers before assigning the final project ID and metadata.
        return destination
    _finish_draft(destination, cursor, notes="画面已合成，详见「效果说明.txt」。也可使用导入按钮或 --install-draft。")
    (destination / "效果说明.txt").write_text(
        "转场、滤镜、图标、标签、片段标题和特效已合成在画面轨道中。\n"
        "配音、口播字幕、配乐、提示音效可分别编辑。\n"
        "配乐已做语音避让；修改配音后需重新生成音乐避让效果。\n"
        "MP4 最终混音有限幅保护；剪映导出时请检查总音量。\n"
        "此类草稿已验证结构与素材，尚需在使用者的剪映版本中打开验收。\n", encoding="utf-8")
    return destination


def _add_caption_track(draft, script, captions: list[dict] | None, timeline_end: int) -> bool:
    track = None
    for item in captions or ():
        start = max(0, round(item["start"] * 1_000_000))
        end = min(timeline_end, round(item["end"] * 1_000_000))
        if end <= start:
            continue
        if track is None:
            track = script.append_track(draft.TrackSpec(draft.TrackType.text, "口播字幕"))
        script.add_segment(draft.TextSegment(item["text"], draft.Timerange(start, end - start),
            style=draft.TextStyle(size=4.2, bold=True, align=1, auto_wrapping=True, max_line_width=.88),
            background=draft.TextBackground(color="#000000", alpha=CAPTION_BACKGROUND_OPACITY),
            clip_settings=draft.ClipSettings(transform_y=-.85)), track)
    return track is not None


def _mark_audio_streams(content: dict, destination: Path) -> None:
    """剪映 11.x 的视频素材靠 has_audio 决定是否出声，旧版导出会漏掉这个字段。"""
    for material in content.get("materials", {}).get("videos", []):
        if material.get("has_audio") is not None:
            continue
        raw = material.get("path") or ""
        candidate = Path(raw) if raw else None
        if candidate is not None and not candidate.is_absolute():
            candidate = destination / candidate
        material["has_audio"] = has_audio(candidate) if candidate is not None and candidate.is_file() else True


def _finish_draft(destination: Path, cursor: int, *, has_captions: bool = False,
                  notes: str = "包内保存截取的动作素材，速度可在剪映里设置，文字可单独编辑。") -> Path:
    assets = destination / "assets"
    content_path = destination / "draft_content.json"
    content = json.loads(content_path.read_text(encoding="utf-8"))
    identity = str(uuid.uuid4()).upper()
    content.update(id=identity, name=destination.name)
    _mark_audio_streams(content, destination)
    content_path.write_text(json.dumps(content, ensure_ascii=False), encoding="utf-8")
    meta_path = destination / "draft_meta_info.json"
    meta = json.loads(meta_path.read_text(encoding="utf-8"))
    stamp = time.time_ns() // 1000
    meta.update(draft_id=identity, draft_name=destination.name,
        draft_fold_path=destination.as_posix(), draft_root_path=destination.parent.as_posix(),
        draft_json_file=content_path.as_posix(), tm_duration=cursor,
        tm_draft_create=stamp, tm_draft_modified=stamp,
        draft_timeline_materials_size=sum(p.stat().st_size for p in assets.iterdir()))
    meta_path.write_text(json.dumps(meta, ensure_ascii=False), encoding="utf-8")
    shutil.copy2(Path(__file__).with_name("draft_install.py"), destination / "install_draft.py")
    (destination / "导入草稿.py").write_text(
        "from install_draft import main\n\nif __name__ == '__main__':\n    main()\n", encoding="utf-8")
    (destination / "双击导入.cmd").write_text(
        '@echo off\r\ncd /d "%~dp0"\r\npython install_draft.py\r\npause\r\n', encoding="ascii")
    tracks = "、".join(t.get("name") or t["type"] for t in content["tracks"] if t["segments"])
    if not tracks:
        tracks = "视频、口播字幕" if has_captions else "视频"
    (destination / "使用说明.txt").write_text(
        f"剪映可编辑草稿\n有效轨道为{tracks}。\n"
        "1. 安装 Python 3.11+，退出剪映专业版。\n"
        "2. 解压整个文件夹，双击 双击导入.cmd。\n"
        "   自定义草稿位置：python 导入草稿.py --root \"你的草稿根目录\"\n"
        "3. 打开剪映，在本地草稿中找到本项目。不要使用媒体导入。\n"
        "导入脚本会复制素材、重定位路径、备份草稿索引，并避免覆盖同名项目。\n"
        f"{notes}\n"
        "新版本剪映可能迁移工程格式，不保证所有版本均兼容。\n",
        encoding="utf-8")
    return destination
