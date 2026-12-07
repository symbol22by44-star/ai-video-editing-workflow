import unittest
from pathlib import Path
from unittest.mock import patch

from pipeline.client_presets import matched_time, packaging_plan, read_chapter_copy


class ClientPresetTest(unittest.TestCase):
    def test_chapter_copy_takes_titles_and_anchors_from_separate_sections(self):
        copy = "## 开场\n先看问题。\n## 团队核查\n核实公司资料。随后核实项目。\n## 行动提示\n最后看合同。"
        with patch.object(Path, "read_text", return_value=copy):
            self.assertEqual(read_chapter_copy(Path("chapter.txt")), [
                {"title": "开场", "match": "先看问题"},
                {"title": "团队核查", "match": "核实公司资料"},
                {"title": "行动提示", "match": "最后看合同"},
            ])

    def test_chapter_copy_extracts_three_openers_from_plain_copy(self):
        copy = "先看这家公司的主体。接下来核对实际施工团队。最后确认登记和合同。"
        with patch.object(Path, "read_text", return_value=copy):
            self.assertEqual([chapter["title"] for chapter in read_chapter_copy(Path("chapter.txt"))],
                             ["先看这家公司的主体", "核对实际施工团队", "确认登记和合同"])

    def test_brief_uses_final_timed_cues_and_matches_across_adjacent_lines(self):
        captions = [
            {"start": 0, "end": 1, "text": "今天讲三件事"},
            {"start": 2, "end": 2.7, "text": "先看时间"},
            {"start": 2.8, "end": 3.8, "text": "成本。"},
            {"start": 6.5, "end": 7.5, "text": "最后是行动建议"},
        ]
        preset = {
            "chapters": [{"title": "开篇"}, {"title": "成本", "match": "时间成本"},
                         {"title": "建议", "match": "行动建议"}],
            "rules": [{"match": "时间成本", "label": "成本", "sound": "ding", "seconds": 1.8, "volume": .2},
                      {"match": "周末营业", "label": "周末", "seconds": 2}],
        }
        result = packaging_plan(preset, captions, 9)
        self.assertEqual([chapter["start"] for chapter in result["chapters"]], [0, 2, 6.5])
        self.assertEqual([chapter["time_source"] for chapter in result["chapters"]], ["start", "subtitle", "subtitle"])
        self.assertEqual(result["elements"][-1]["start"], 2)
        self.assertEqual(result["sound_effects"], [{"name": "ding", "start": 2, "volume": .2}])
        self.assertEqual(result["unmatched"], ["周末营业"])
        self.assertIsNone(matched_time(captions, "成本最后"))

    def test_keeps_the_matched_anchor_when_only_one_section_can_be_found(self):
        captions = [{"start": 7, "end": 8, "text": "这段可以匹配"}]
        preset = {"chapters": [{"title": "开篇"}, {"title": "第二段", "match": "可以匹配"},
                               {"title": "结束", "match": "找不到"}], "rules": []}
        chapters = packaging_plan(preset, captions, 10)["chapters"]
        self.assertEqual(chapters[1]["start"], 7)
        self.assertEqual(chapters[1]["time_source"], "subtitle")
        self.assertGreater(chapters[2]["start"], 7)
        self.assertEqual(chapters[2]["time_source"], "estimated")
