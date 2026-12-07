"""Caption line breaks must not change the timed cue or underlying text."""
import unittest
from pathlib import Path
from unittest.mock import Mock

from pipeline.speech import read_captions, wrap_caption_text, write_captions, write_voice_ass


class CaptionWrapTest(unittest.TestCase):
    def test_prefers_chinese_punctuation_close_to_width(self):
        text = "我们先确认使用场景，然后比较两个方案。"
        result = wrap_caption_text(text, 10)

        self.assertEqual(result, "我们先确认使用场景，\n然后比较两个方案。")
        self.assertTrue(all(8 <= len(line) <= 10 for line in result.splitlines()))

    def test_keeps_english_and_numbers_intact(self):
        text = "请将这个值设为12.5%，再用 AI-video 模式播放。"
        result = wrap_caption_text(text, 10)

        self.assertEqual(result.replace("\n", ""), text)
        self.assertIn("12.5%，", result)
        self.assertIn("AI-video", result)
        self.assertIn("15.8万元", wrap_caption_text("售价从上一版提升至15.8万元。", 10))
        self.assertEqual(wrap_caption_text("Supercalifragilistic", 10), "Supercalifragilistic")
        self.assertEqual(wrap_caption_text(result, 10), result)

    def test_preserves_existing_explicit_breaks_and_spaces(self):
        text = "第一行\r\n第二行 文字\n"

        self.assertEqual(wrap_caption_text(text, 10), text)
        self.assertEqual(wrap_caption_text("", 10), "")
        self.assertEqual(wrap_caption_text("   ", 2), "   ")
        self.assertEqual(wrap_caption_text("太长了", 1), "太\n长\n了")

    def test_srt_and_ass_keep_the_same_timed_cue(self):
        captions = [{
            "start": 0.203,
            "end": 2.811,
            "text": wrap_caption_text("这里是这条视频的开场。随后进入正式内容。", 10),
        }]
        srt, ass = Mock(spec=Path), Mock(spec=Path)
        write_captions(srt, captions)
        write_voice_ass(ass, captions, 720, 1280)
        srt.read_text.return_value = srt.write_text.call_args.args[0]
        ass_text = ass.write_text.call_args.args[0]
        self.assertEqual(read_captions(srt), captions)
        self.assertEqual(ass_text.count("Dialogue:"), 1)
        self.assertIn(captions[0]["text"].replace("\n", r"\N"), ass_text)


if __name__ == "__main__":
    unittest.main()
