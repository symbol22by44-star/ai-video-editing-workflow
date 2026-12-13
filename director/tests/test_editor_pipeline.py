"""Offline pipeline checks. All fixtures and the relocated draft live in scratch folders."""
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from zipfile import ZIP_STORED, ZipFile

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "director"))
import jianying_delivery as delivery
import inspect_clips
from pipeline import cli, core, jianying


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


class PipelineTest(unittest.TestCase):
    def setUp(self):
        scratch = tempfile.TemporaryDirectory()
        self.addCleanup(scratch.cleanup)
        self.root = folder = Path(scratch.name)
        self.source = folder / "source.mp4"
        self.sound = folder / "sound.wav"
        self.plan = folder / "plan.json"
        self.srt = folder / "retimed.srt"
        self.srt.write_text("1\n00:00:00,100 --> 00:00:01,500\n字幕测试\n", encoding="utf-8")
        self.plan.write_text(json.dumps({"clips": [
            {"file": self.source.name, "start": i, "end": i + 1} for i in (0, 1)
        ]}), encoding="utf-8-sig")
        tools = ROOT / ".tools/ffmpeg-9.1-essentials_build/bin"
        self.enterContext(patch.dict(os.environ, PATH=str(tools) + os.pathsep + os.environ["PATH"]))
        self.ffmpeg("-f", "lavfi", "-i", "sine=d=1:r=48000", "-af", "adelay=1000", self.sound)
        self.ffmpeg("-f", "lavfi", "-i", "color=s=160x240:r=30:d=2", "-i", self.sound,
                    "-c:v", "libx264", "-c:a", "aac", self.source)

    def ffmpeg(self, *args):
        subprocess.run(["ffmpeg", "-nostdin", "-v", "error", *args], check=True)

    def test_probe_cache_refreshes_when_file_changes(self):
        with patch.object(core, "run_command", wraps=core.run_command) as command:
            core.probe(self.source)["streams"].clear()
            self.assertTrue(core.has_audio(self.source))
            self.assertEqual(command.call_count, 1)
            self.source.write_bytes(self.source.read_bytes() + b"\x00" * 8)
            self.assertEqual(core.duration_of(self.source), 2)
            self.assertEqual(command.call_count, 2)

    def test_batch_uses_one_model_and_one_audio_scan_per_voiced_file(self):
        shutil.copyfile(self.source, self.root / "second.mp4")
        self.ffmpeg("-i", self.source, "-an", "-c:v", "copy", self.root / "silent.mp4")
        result = self.root / "inspection.json"
        argv = ["inspect", "--input", str(self.root), "--sample", "0.5", "--json", str(result)]
        with (patch.object(sys, "argv", argv), patch("subprocess.run", wraps=subprocess.run) as run,
              patch.object(inspect_clips, "load_whisper_model") as model,
              patch.object(inspect_clips, "transcribe_pcm", return_value=[{"text": "测试口播"}]) as asr):
            self.assertEqual(inspect_clips.main(), 0)
            model.assert_called_once()
            programs = [c.args[0][0] for c in run.call_args_list]
            self.assertEqual((programs.count("ffprobe"), programs.count("ffmpeg")), (3, 2))
            self.assertEqual([len(c.args[0]) for c in asr.call_args_list], [16000, 16000])
            self.assertCountEqual([r["kind"] for r in read(result)], ["无音轨", "口播", "口播"])
            for row in read(result):
                if row["channels"]:
                    self.assertAlmostEqual(row["silence_ratio"], 0.5, delta=0.02)
                    self.assertLess(row["mean_db"], row["peak_db"])
            argv.append("--no-asr")
            self.assertEqual(inspect_clips.main(), 0)
            model.assert_called_once()
            self.assertEqual(asr.call_count, 2)
            self.assertCountEqual([r["kind"] for r in read(result)], ["无音轨", "待确认", "待确认"])

    def test_plan_only_and_native_draft_do_not_make_empty_job_folders(self):
        work = self.root / "work"
        draft = self.root / "native"
        output = self.root / "new" / "out.mp4"
        args = ["--input", str(self.root), "--output", str(output), "--plan", str(self.plan),
                "--work", str(work), "--width", "160", "--height", "240"]
        self.assertEqual(cli.main(args + ["--dry-run"]), 0)
        self.assertTrue(output.with_suffix(".manifest.json").is_file())
        self.assertFalse(work.exists())
        self.assertEqual(cli.main(args + ["--draft", str(draft), "--draft-only"]), 0)
        self.assertFalse(work.exists())
        self.assertFalse(output.exists())
        self.assertEqual(len(read(draft / "draft_content.json")["tracks"][0]["segments"]), 2)

    def test_cut_audio_tracks_speed_silence_and_fractional_endpoints(self):
        silent = self.root / "muted.mp4"
        self.ffmpeg("-i", self.source, "-an", "-c:v", "copy", silent)
        cuts = [core.ClipSegment(str(self.source), 1, 2, speed=2),
                core.ClipSegment(str(silent), 0, 0.333333),
                core.ClipSegment(str(self.source), 0, 1),
                core.ClipSegment(str(self.source), 1, 2, speed=0.5, output_duration=0.333333)]
        pcm = core.cut_pcm(cuts)
        self.assertEqual(len(pcm), 2 * round(2.166666 * core.ASR_RATE))
        def window(start, end):
            return pcm[round(start * core.ASR_RATE) * 2:round(end * core.ASR_RATE) * 2]
        self.assertTrue(any(window(0.05, 0.45)))
        self.assertFalse(any(window(0.5, 1.78)))
        self.assertTrue(any(window(1.85, 2.15)))

    def test_native_asr_draft_skips_preview_mix(self):
        draft = self.root / "asr"
        output = self.root / "out.mp4"
        cues = [{"start": 0.1, "end": 1.5, "text": "字幕测试"}]
        with (patch.object(cli, "render_segment", side_effect=AssertionError("duplicate video encode")),
              patch.object(core, "load_whisper_model"),
              patch.object(core, "transcribe_pcm", return_value=cues) as transcribe,
              patch("pipeline.enhancements.mix_narration", side_effect=AssertionError("unexpected mix"))):
            self.assertEqual(cli.main(["--input", str(self.root), "--plan", str(self.plan),
                                       "--work", str(self.root / "work"), "--output", str(output),
                                       "--draft", str(draft), "--draft-only", "--transcribe",
                                       "--width", "160", "--height", "240"]), 0)
            transcribe.assert_called_once()
            self.assertEqual(len(transcribe.call_args.args[0]), 2 * core.ASR_RATE * 2)
        self.assertFalse(output.exists())
        self.assertEqual(output.with_suffix(".srt").read_bytes(), self.srt.read_bytes())
        tracks = read(draft / "draft_content.json")["tracks"]
        self.assertEqual(sum(len(t["segments"]) for t in tracks if t["type"] == "text"), 1)

    def test_composed_draft_only_preserves_tracks_and_skips_master(self):
        folder = self.root / "draft"
        output = self.root / "final.mp4"
        with (patch.object(cli, "discover_videos", side_effect=AssertionError("unexpected scan")),
              patch.object(cli, "read_plan", wraps=cli.read_plan) as plan):
            code = cli.main(["--input", str(self.root), "--output", str(output),
                             "--work", str(self.root / "work"), "--plan", str(self.plan),
                             "--draft", str(folder), "--draft-only", "--width", "160", "--height", "240",
                             "--music", str(self.sound), "--narration-subtitle", str(self.srt), "--filter", "natural"])
            self.assertEqual(code, 0)
            plan.assert_called_once()
        for name in ("draft-preview.mp4", "master.wav", "narration.ass", "final.mp4"):
            self.assertFalse(list(self.root.rglob(name)))
        self.assertEqual(output.with_suffix(".srt").read_bytes(), self.srt.read_bytes())
        draft = read(folder / "draft_content.json")
        self.assertCountEqual([t["type"] for t in draft["tracks"]], ["video", "audio", "text"])
        self.assertTrue(draft["materials"]["videos"][0]["has_audio"])
        subprocess.run([sys.executable, "-B", str(folder / "导入草稿.py"), "--help"], check=True, capture_output=True)

    def test_director_packages_and_relocates_once(self):
        for name in ("time-mapping.json", "execution-plan.json", "sfx_selection.json"):
            (self.root / name).write_text("{}")
        payload = dict(timeline=dict(width=160, height=240, fps=30, duration_frames=60),
                       voice=str(self.sound), picture=str(self.source), plan=str(self.plan), derived=str(self.root),
                       subtitles=[dict(target_start_ms=100, target_end_ms=1500, text="字幕测试")],
                       emphasis=[], overlays=[])
        with (patch.object(jianying, "_finish_draft", side_effect=AssertionError("early finalize")),
              patch.object(delivery, "_finish_draft", wraps=delivery._finish_draft) as finish):
            archive = delivery.write_package(payload, self.root)
            finish.assert_called_once()
        with ZipFile(archive) as package:
            self.assertIsNone(package.testzip())
            self.assertEqual(package.getinfo("剪映草稿_V2.0/assets/picture.mp4").compress_type, ZIP_STORED)
            notes = package.read("剪映草稿_V2.0/使用说明.txt").decode("utf-8")
            self.assertNotIn("麦哥套装", notes)
            self.assertIn("口播｜锁轴", notes)
        qc = read(self.root / "jianying-qc.json")
        self.assertEqual((qc["tracks"], qc["duration_us"], qc["relocation"]), (3, 2000000, "passed"))
        self.assertFalse(list(self.root.glob("relocation-check-*")))

