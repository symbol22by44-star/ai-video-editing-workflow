import contextlib
import io
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from pipeline.cli import main
from pipeline.speech import read_captions


class CliValidationTest(unittest.TestCase):
    def test_invalid_resolution_fails_before_loading_media(self):
        with contextlib.redirect_stderr(io.StringIO()):
            self.assertEqual(main(['--width', '721']), 2)

    def test_source_cannot_be_overwritten(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source = root / 'sample.mp4'
            source.write_bytes(b'original-video')
            plan = root / 'plan.json'
            plan.write_text(json.dumps({'clips':[{'file':'sample.mp4','start':0,'end':1}]}))
            with patch('pipeline.core.duration_of', return_value=5), contextlib.redirect_stderr(io.StringIO()):
                result = main(['--input', str(root), '--plan', str(plan), '--output', str(source),
                               '--work', str(root / 'work')])
            self.assertEqual(result, 2)
            self.assertEqual(source.read_bytes(), b'original-video')

    def test_transcribes_assembled_timeline_and_exports_matching_draft_captions(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source = root / "raw.mp4"
            source.touch()
            plan = root / "plan.json"
            plan.write_text(json.dumps({"clips": [
                {"file": source.name, "start": 0, "end": 1},
                {"file": source.name, "start": 2, "end": 3},
            ]}), encoding="utf-8")
            output = root / "final.mp4"
            draft_path = root / "draft"

            def transcribe(video, target, *, model_name, device, caption_width):
                self.assertEqual(video.name, "assembled.mp4")
                self.assertEqual(device, "cpu")
                self.assertEqual(caption_width, 10)
                target.write_text("1\n00:00:01,100 --> 00:00:01,800\n剪完以后字幕还会保持对齐\n",
                                  encoding="utf-8")

            with (
                patch("pipeline.cli.require_tools"),
                patch("pipeline.core.duration_of", side_effect=lambda path: 4 if path == source else 2),
                patch("pipeline.cli.render_segment") as render,
                patch("pipeline.enhancements.assemble", return_value=2) as assemble,
                patch("pipeline.cli.transcribe_to_srt", side_effect=transcribe) as asr,
                patch("pipeline.enhancements.mix_narration"),
                patch("pipeline.jianying.export_draft", return_value=draft_path) as draft,
            ):
                result = main(["--input", str(root), "--plan", str(plan), "--output", str(output),
                               "--work", str(root / "work"), "--transcribe", "--caption-width", "10",
                               "--draft", str(draft_path)])
            self.assertEqual(result, 0)
            self.assertEqual(render.call_count, 2)
            self.assertEqual(asr.call_count, 1)
            self.assertEqual(assemble.call_args.args[1], asr.call_args.args[0])
            captions = read_captions(output.with_suffix(".srt"))
            self.assertEqual((captions[0]["start"], captions[0]["end"]), (1.1, 1.8))
            self.assertIn("\n", captions[0]["text"])
            self.assertEqual(draft.call_args.kwargs["captions"], captions)
