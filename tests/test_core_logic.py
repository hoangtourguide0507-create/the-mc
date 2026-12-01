#!/usr/bin/env python3
"""
Unit test suite verifying the core game formulas and TypeScript module integrity
for MC Life · English Stage 3D (mc-life-3d/).
"""

import math
import os
import re
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


CHA_TABLE = [60, 90, 200, 260, 380, 460, 600, 700, 900]
MAX_LV = 10
REP_WEIGHT = 0.25


def cha_need(lv: int) -> float:
    """Charisma cần để lên cấp kế tiếp (thang nghề 10 cấp)."""
    if lv >= MAX_LV:
        return float("inf")
    return CHA_TABLE[max(1, lv) - 1]


def next_rep(avg: float, n: int, show_avg: float):
    """Danh tiếng: show đầu đặt thẳng, các show sau trung bình trượt 25%."""
    new = show_avg if n <= 0 else avg * (1 - REP_WEIGHT) + show_avg * REP_WEIGHT
    return math.floor(new * 100 + 0.5) / 100, n + 1  # giống Math.round của JS


class TestGameFormulas(unittest.TestCase):
    def test_charisma_level_thresholds(self):
        self.assertEqual(cha_need(1), 60)
        self.assertEqual(cha_need(2), 90)
        self.assertEqual(cha_need(9), 900)
        self.assertEqual(cha_need(10), float("inf"))
        # Tổng Charisma để đạt Ngôi sao MC (Lv.10)
        self.assertEqual(sum(CHA_TABLE), 3650)

    def test_career_table_matches_source(self):
        with open(os.path.join(ROOT, "src/core/career.ts"), "r", encoding="utf-8") as f:
            src = f.read()
        m = re.search(r"CHA_TABLE = \[([^\]]+)\]", src)
        self.assertIsNotNone(m)
        self.assertEqual([int(x) for x in m.group(1).split(",")], CHA_TABLE)
        self.assertIn("MAX_LV = 10", src)
        self.assertIn("REP_WEIGHT = 0.25", src)

    def test_reputation(self):
        self.assertEqual(next_rep(0, 0, 2.5), (2.5, 1))
        self.assertEqual(next_rep(2.5, 1, 1.0), (2.13, 2))
        avg, n = 0.0, 0
        for _ in range(12):
            avg, n = next_rep(avg, n, 3.0)
        self.assertEqual(avg, 3.0)

    def test_show_unlocks(self):
        with open(os.path.join(ROOT, "src/data/content.ts"), "r", encoding="utf-8") as f:
            content_ts = f.read()
        expected = {"backstage": (1, None), "wedding": (3, None), "beach": (5, "1.6"), "gala": (7, "2.0"), "interview": (9, "2.4")}
        start = content_ts.index("const rawScenes")
        for sid, (lv, rep) in expected.items():
            i = content_ts.index(f"id: '{sid}'", start)
            j = content_ts.index("turns:", i)
            block = content_ts[i:j]
            self.assertIn(f"reqLv: {lv},", block, sid)
            if rep:
                self.assertIn(f"minRep: {rep},", block, sid)
            else:
                self.assertNotIn("minRep", block, sid)

    def test_source_files_exist_and_complete(self):
        required_files = [
            "package.json",
            "tsconfig.json",
            "vite.config.ts",
            "index.html",
            "src/types/game.ts",
            "src/data/content.ts",
            "src/core/clock.ts",
            "src/core/evaluator.ts",
            "src/core/store.ts",
            "src/app.ts",
            "src/engine/Engine.ts",
            "src/scenes/StageBackdrop.ts",
            "src/ui/screens/home.ts",
            "src/ui/screens/lesson.ts",
            "src/audio/audioSystem.ts",
            "src/core/career.ts",
        ]
        for rel in required_files:
            full = os.path.join(ROOT, rel)
            self.assertTrue(os.path.isfile(full), f"Missing file: {rel}")

        # Verify all 7 scenes and 8 NPCs are defined in content.ts
        with open(os.path.join(ROOT, "src/data/content.ts"), "r", encoding="utf-8") as f:
            content_ts = f.read()
        for npc_id in ["leo", "alex", "couple", "victoria", "sam", "tom", "ivy", "david"]:
            self.assertIn(f"{npc_id}:", content_ts)
        for scene_id in ["coffee", "market", "backstage", "wedding", "beach", "gala", "interview"]:
            self.assertIn(f"{scene_id}:", content_ts)


if __name__ == "__main__":
    unittest.main()
