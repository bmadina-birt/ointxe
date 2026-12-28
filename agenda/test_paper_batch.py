import hashlib
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from .paper_batch import batch


class PaperBatchTests(unittest.TestCase):
    def setUp(self):
        work = TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.root = Path(work.name)
        digest = hashlib.sha256(b"example").hexdigest()
        self.file = self.root / digest
        self.file.write_bytes(b"example")
        self.game = {
            "id": "gisaski-1",
            "team": "gisaski-1-2-3",
            "season": "2025/26",
            "hash": digest,
            "side": "away",
            "score": [9, 6],
        }
        self.person = "ff000000-0000-4000-8000-000000000001"
        self.item = {
            "reviewed": True,
            "game": self.game,
            "marks": [["00", 2], ["0", 3], ["00", 6]],
            "checkpoints": [0, 3, 3, 6],
            "roster": [["00", self.person], ["0", None], ["8", None]],
        }

    def test_only_scorers_and_no_ocr_text(self):
        (row,) = batch([self.item | {"draft": "unused"}], self.root)
        self.assertEqual(row["players"], [["0", 1, None], ["00", 5, self.person]])
        self.assertEqual(row["pencil"], self.item["marks"])
        self.assertFalse(row["at_home"])
        self.assertNotIn("draft", row)
        self.assertNotIn("swapped_bands", row)

    def test_wrong_game_or_file(self):
        for change in (
            {"hash": "../otra"},
            {"side": "home"},
            {"season": "2026/27"},
            {"score": [9, 5]},
            {"id": "otro"},
            {"team": "equipo"},
        ):
            with self.subTest(change=change), self.assertRaises(ValueError):
                batch([self.item | {"game": self.game | change}], self.root)
        self.file.write_bytes(b"changed")
        with self.assertRaises(ValueError):
            batch([self.item], self.root)

    def test_bad_rows_block_whole_batch(self):
        for change in (
            {"reviewed": 1},
            {"checkpoints": [1]},
            {"checkpoints": [6, 3]},
            {"roster": [["0", None]]},
            {"roster": [["0", None], ["00", None], ["0", None]]},
            {"roster": [["0", None], ["00", "unknown"]]},
            {"roster": [["0", self.person], ["00", self.person]]},
            {"marks": [["0", 4], ["00", 6]]},
            {"reversedScore": [9, 6]},
        ):
            with (
                self.subTest(change=change),
                self.assertRaisesRegex(ValueError, "ficha 2"),
            ):
                batch(
                    [
                        self.item,
                        self.item | {"game": self.game | {"id": "gisaski-2"}} | change,
                    ],
                    self.root,
                )
        for items in ([], [self.item, self.item]):
            with self.assertRaises(ValueError):
                batch(items, self.root)

    def test_reversed_sheet_preserves_official_side_and_score(self):
        bands = [[[3100, 3600]] * 28, [[5100, 5600]] * 28]
        # Sustituir solo el lector de imagen. El tanteo y el original se comprueban.
        from unittest.mock import Mock

        reader = Mock()
        reader.extract.return_value = {"bands": bands, "draft": {"rows": []}}
        with patch.dict("sys.modules", {"agenda.importers.hand": reader}):
            (row,) = batch([self.item | {"reversedScore": [6, 9]}], self.root)
            reader.extract.assert_called_once_with(
                b"example", self.game | {"side": "home", "score": [6, 9]}
            )
            self.assertEqual(row["swapped_bands"], bands)
            self.assertEqual([row["at_home"], row["hs"], row["vs"]], [False, 9, 6])
            reader.extract.return_value = None
            with self.assertRaises(ValueError):
                batch([self.item | {"reversedScore": [6, 9]}], self.root)

    def test_aligned_sheet_keeps_side_and_checks_original(self):
        from unittest.mock import Mock

        bands = [[[3200, 3650]] * 28, [[5100, 5600]] * 28]
        reader = Mock()
        reader.reviewed_bands.return_value = bands
        with patch.dict("sys.modules", {"agenda.importers.hand": reader}):
            item = self.item | {"columns": [0, 8]}
            (row,) = batch([item], self.root)
            reader.reviewed_bands.assert_called_once_with(b"example", self.game, [0, 8])
            self.assertEqual(row["aligned_bands"], bands)
            self.assertNotIn("swapped_bands", row)
            self.assertFalse(row["at_home"])
            self.assertEqual(row["pencil"], self.item["marks"])
            with self.assertRaises(ValueError):
                batch([item | {"reversedScore": [6, 9]}], self.root)
            self.file.write_bytes(b"other")
            with self.assertRaises(ValueError):
                batch([item], self.root)
            reader.reviewed_bands.assert_called_once()
