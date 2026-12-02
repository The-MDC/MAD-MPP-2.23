"""
Tests for the card-art generator's prompt rules. Standard library only: no GPU, no
torch, no model download. Run from the repo root:

    python -m unittest discover -s tools/card-art -p "test_*.py" -v
"""
from __future__ import annotations

import importlib
import re
import sys
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parent.parent
GAME_MATH = REPO / "verify" / "lib" / "gambit-game-math.ts"

sys.path.insert(0, str(HERE))
gc = importlib.import_module("generate_card")


def _ts_block(name: str) -> str:
    """The source text of `export const <name> ... ;` in gambit-game-math.ts."""
    text = GAME_MATH.read_text(encoding="utf-8")
    m = re.search(rf"export const {name}\b[^=]*=\s*([\[{{].*?[\]}}]);", text, re.S)
    if not m:
        raise AssertionError(f"{name} not found in {GAME_MATH}")
    return m.group(1)


class ArchetypeRule(unittest.TestCase):
    def test_role_prompts_pass(self):
        for p in (
            "a founder in a hoodie with a unicorn horn growing from their head",
            "a politician at a podium made of promises",
            "an influencer filming their own shadow",
        ):
            self.assertTrue(gc.is_archetype_only(p), p)

    def test_two_capitalised_words_are_refused(self):
        # "Wall Street" is refused too, by design: a false refusal costs one rewrite.
        for p in ("a portrait of Elon Musk", "Taylor Swift on stage", "a banker on Wall Street"):
            self.assertFalse(gc.is_archetype_only(p), p)

    def test_likeness_phrases_are_refused(self):
        for p in (
            "a tech founder who looks like a famous one",
            "a singer that resembles a pop star",
            "a man in the likeness of a president",
            "based on the real senator",
            "a real celebrity at a gala",
        ):
            self.assertFalse(gc.is_archetype_only(p), p)

    def test_build_prompt_refuses_a_named_person(self):
        with self.assertRaises(SystemExit):
            gc.build_prompt("Taylor Swift on stage", "drama-guild", "Rare")


class PromptBuilder(unittest.TestCase):
    def test_unknown_faction_or_rarity_exits(self):
        with self.assertRaises(SystemExit):
            gc.build_prompt("a founder", "not-a-faction", "Rare")
        with self.assertRaises(SystemExit):
            gc.build_prompt("a founder", "disruptors", "Ultra")

    def test_prompt_carries_faction_style_and_rarity_frame(self):
        out = gc.build_prompt("a founder in a hoodie", "disruptors", "Legendary")
        self.assertIn(gc.FACTIONS["disruptors"]["style"], out)
        self.assertIn(gc.RARITY_FRAME["Legendary"], out)
        self.assertIn("a founder in a hoodie", out)

    def test_importing_does_not_load_torch(self):
        # The prompt logic must stay importable with the standard library alone.
        self.assertNotIn("torch", sys.modules)
        self.assertNotIn("diffusers", sys.modules)


class CanonConsistency(unittest.TestCase):
    """The generator must not drift from the app's canon in gambit-game-math.ts."""

    def test_factions_match_faction_canonical_ids(self):
        ids = re.findall(r"'([a-z-]+)'\s*:", _ts_block("FACTION_CANONICAL_IDS"))
        self.assertEqual(len(ids), 8, ids)
        self.assertEqual(set(gc.FACTIONS), set(ids))

    def test_rarity_frames_follow_rarity_order(self):
        order = re.findall(r"'([^']+)'", _ts_block("RARITY_ORDER"))
        self.assertEqual(len(order), 7, order)
        self.assertEqual(list(gc.RARITY_FRAME), order)

    def test_default_output_stays_under_the_ignored_folder(self):
        src = (HERE / "generate_card.py").read_text(encoding="utf-8")
        self.assertIn('default=str(HERE / "output")', src)
        self.assertIn("output/", (HERE / ".gitignore").read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
