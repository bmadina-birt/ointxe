import hashlib
import json
import unittest
from dataclasses import replace
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
from uuid import UUID

from .importers.lineup import Reading, propose

try:
    import cv2
    import numpy as np
except ImportError:
    cv2 = None


A, B = str(UUID(int=1)), str(UUID(int=2))
SAMPLE = b"fixture"
MATCH = {
    "season": "2025/26",
    "team": "a",
    "id": "this",
    "shirts": ["07", "8"],
    "known": {},
    "hash": hashlib.sha256(SAMPLE).hexdigest(),
    "revision": 1,
    "side": "home",
}
CELL = Reading(2, "7", 0.96, "07", ("árbol nube, X", "X ARBOL", ""))


def reference(person=A, key="arbol nube x", n="7", **fields):
    return {
        "season": "2025/26",
        "team": "a",
        "person": person,
        "key": key,
        "games": [["one", n, "digital", False], ["two", n, "digital", False]],
    } | fields


OTHER = reference(B, "prado estrella z", "8")
REFS = [reference(), OTHER]


class MatchTests(unittest.TestCase):
    def test_preserves_shirt_and_joins_spellings_by_uuid(self):
        refs = [OTHER, reference(key="nube x"), reference()]
        picks = propose(MATCH, refs, [CELL])
        self.assertEqual(len(picks), 1)
        self.assertEqual(picks[0]["person"], A)
        self.assertEqual(picks[0]["number"], "07")
        self.assertEqual(picks[0]["history"], 2)

    def test_two_independent_games_required(self):
        for other in (
            ["this", "7", "digital", False],
            ["one", "7", "digital", False],
            ["two", "7", "hand", False],
            ["two", "7", "digital", True],
            ["two", "7", "digital", None],
        ):
            r = reference(games=[["one", "7", "digital", False], other])
            self.assertFalse(propose(MATCH, [r, OTHER], [CELL]))
        for data in ({"paused": True}, {"team": "other"}, {"season": "2024/25"}):
            self.assertFalse(propose(MATCH, [OTHER, reference(**data)], [CELL]))

    def test_rejects_reuse_or_ambiguous_names(self):
        for competitor in (reference(B, "prado estrella z"), reference(B, n="8")):
            self.assertFalse(propose(MATCH, [reference(), competitor], [CELL]))
        self.assertFalse(propose(MATCH, REFS, [replace(CELL, texts=("PRADO",) * 3)]))
        self.assertFalse(
            propose(MATCH, REFS, [replace(CELL, texts=("ARBOL", "", "X"))])
        )
        self.assertFalse(propose(MATCH, REFS, [replace(CELL, texts=("X",) * 3)]))

    def test_duplicate_rows_people_and_numbers(self):
        self.assertFalse(propose(MATCH, REFS, [CELL, replace(CELL, row=3)]))
        self.assertFalse(
            propose(MATCH, REFS, [CELL, replace(CELL, number="8", second_number="8")])
        )
        self.assertFalse(propose(MATCH | {"shirts": ["7", "07"]}, REFS, [CELL]))
        other = replace(CELL, row=3, number="9", second_number="9")
        self.assertFalse(
            propose(
                MATCH | {"shirts": ["7", "9"]}, [*REFS, reference(n="9")], [CELL, other]
            )
        )

    def test_both_digit_readers_or_independent_check(self):
        for cell in (replace(CELL, second_number="1"), replace(CELL, strength=0.70)):
            self.assertFalse(propose(MATCH, REFS, [cell]))
            self.assertFalse(propose(MATCH, REFS, [cell], ["7", None]))
            self.assertEqual(propose(MATCH, REFS, [cell], [None, "7"])[0]["person"], A)
        for shirt in ("0", "00", "007"):
            self.assertFalse(
                propose(
                    MATCH | {"shirts": [shirt]},
                    [reference(n=shirt), OTHER],
                    [replace(CELL, number=shirt, second_number=shirt)],
                )
            )


@unittest.skipUnless(cv2, "El lector aislado necesita OpenCV")
class BatchTests(unittest.TestCase):
    def test_control_is_blind_and_reserves_already_identified_players(self):
        from .lineup_batch import classify

        answers = propose(MATCH, REFS, [CELL])
        for extra, field in (
            ({"known": {"07": A}}, "aciertos"),
            ({"known": {"07": B}}, "errores"),
            ({"known": {"8": A}}, "ocupadas"),
            ({"reserved": [A]}, "ocupadas"),
        ):
            result = classify(MATCH | extra, answers)
            self.assertFalse(result["proposals"])
            self.assertEqual(result["control"][field], 1)

    def test_cache_has_no_raw_text_and_depends_on_references_and_input(self):
        from .lineup_batch import batch, key

        item = {"game": MATCH, "references": REFS}
        with (
            TemporaryDirectory() as d,
            patch(
                "agenda.lineup_batch.lineup_ocr.extract", return_value=[CELL]
            ) as read,
        ):
            root = Path(d)
            cache = root / "cache"
            (root / MATCH["hash"]).write_bytes(SAMPLE)
            for field in ("procesadas", "reutilizadas"):
                counts = batch([item], root, cache, root)
                self.assertEqual(counts[field], 1)
                self.assertEqual(counts["propuestas"], 1)
            read.assert_called_once()
            data = (cache / (key(item) + ".json")).read_text()
            self.assertNotIn("arbol", data.lower())
            self.assertNotIn("nube", data.lower())
            self.assertEqual(json.loads(data)["proposals"][0]["person"], A)
            for mod in (
                {"checked": [None, "7"]},
                {"game": MATCH | {"revision": 2}},
                {"game": MATCH | {"side": "away"}},
                {"references": [OTHER]},
            ):
                self.assertNotEqual(key(item), key(item | mod))

    def test_invalid_input_never_reaches_model(self):
        from .lineup_batch import batch

        with (
            TemporaryDirectory() as d,
            patch("agenda.lineup_batch.lineup_ocr.extract") as read,
        ):
            root = Path(d)
            (root / MATCH["hash"]).write_bytes(b"bad")
            items = [
                {"game": MATCH | {"hash": v}, "references": REFS}
                for v in ("../escape", MATCH["hash"])
            ]
            self.assertEqual(batch(items, root, root / "cache", root)["incidencias"], 2)
            read.assert_not_called()

    def test_select_names_only_on_eligible_rows_with_physical_index(self):
        from .importers import lineup_ocr as o

        cells = (np.zeros((2, 30, 200), "u1"), np.zeros((2, 24, 32), "u1"))
        p = np.zeros((2, 101))
        p[:, 7] = 0.99
        with (
            patch.object(o, "locate", return_value=cells),
            patch.object(o.digits, "infer", return_value=p[:, None]),
            patch.object(o.digits, "probabilities", return_value=p),
            patch.object(o, "latin") as latin,
        ):
            latin.side_effect = [[["1", 1], ["7", 1]], *[[["ARBOL", 1]]] * 3]
            readings = o.extract(SAMPLE, "home", ".")
            self.assertEqual([r.row for r in readings], [2])
            self.assertEqual(
                [len(c.args[0]) for c in latin.call_args_list], [2, 1, 1, 1]
            )

    def test_wrong_model_rejected_offline(self):
        from .importers import lineup_ocr as o

        with TemporaryDirectory() as d:
            f = Path(d) / "dict.txt"
            f.write_bytes(SAMPLE)
            with self.assertRaises(ValueError):
                o.checked_bytes(f, o.DICTIONARY)
        with self.assertRaises(ValueError):
            o.locate(b"", "other")

    def test_synthetic_forms_keep_both_sides_in_the_correct_block(self):
        from .importers import lineup_ocr as o

        for label, unit in (("wide", 11), ("school", 13), ("narrow", 17)):
            bounds, _, _, _, header, pitch, count = o.LAYOUTS[label]
            sheet = np.zeros((1280, 366), "f")
            border = 341 if label == "wide" else 350
            for k in bounds:
                x = round(border - unit * k)
                sheet[300:1150, x - 1 : x + 1] = 2.8
            for origin in (370, 786):
                for k in [-header, *range(count + 1)]:
                    y = round(origin + k * unit * pitch)
                    sheet[y - 1 : y + 1] = 2.6
            for home, origin in ((True, 370), (False, 786)):
                top = 180 if home else 557
                peaks = o.hlines(sheet, top, top + 490, 72, 336)
                fit = o.find(sheet, home, peaks)
                self.assertEqual(fit[1], label)
                self.assertLessEqual(abs(fit[2] - origin), 1)
                names, digits = o.gather(np.uint8(sheet * 80), fit, peaks)
                self.assertEqual(names.shape, (count, 30, 200))
                self.assertEqual(digits.shape, (count, 24, 32))
