import hashlib
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

try:
    import cv2
    import numpy as np
except ImportError:
    cv2 = None


@unittest.skipUnless(cv2, "El lector aislado necesita OpenCV")
class HandTests(unittest.TestCase):
    @staticmethod
    def cells(*pairs):
        # Salidas ideales independientes del modelo, para probar el recorrido.
        logits = np.full((len(pairs), 2, 23), -14, dtype="f")
        for i, pair in enumerate(pairs):
            for j, n in enumerate(pair):
                high = (
                    11
                    if n is None
                    else (12 if n == "-" else (10 if n < 10 else n // 10))
                )
                logits[i, j, high] = 14
                if high < 11:
                    logits[i, j, 13 + n % 10] = 14
        return logits

    def test_numeric_network_loads_once_and_detects_blank(self):
        from .importers import digits

        m = digits.model()
        self.assertIs(m, digits.model())
        a = np.zeros((4, 2, 24, 32), "u1")
        p = digits.infer(a)
        self.assertEqual(p.shape, (4, 2, 23))
        self.assertTrue(np.isfinite(p).all())
        self.assertIsNone(
            digits.proposal(a, np.array([[0, 250 + i * 21] for i in range(4)]), 11)
        )

    def test_reverse_and_continuation_of_free_throws(self):
        from .importers import digits

        logits = self.cells((2, 12), ("-", 4), (3, None), (5, 7), (7, 0))
        idx = np.array([[0, 300 + i * 20] for i in range(5)])
        with patch.object(digits, "infer", return_value=logits):
            draft = digits.proposal(logits, idx, 7)
        self.assertTrue(draft["reverse"])
        self.assertEqual(
            [r[2:4] for r in draft["rows"]], [["12", 2], ["4", 3], ["7", 5], ["0", 7]]
        )
        self.assertNotIn("marks", draft)

    def test_score_is_not_invented_for_a_gap_or_for_the_end(self):
        from .importers import digits

        logits = self.cells((7, 2), (4, 4), (1, 8))
        idx = np.array([[0, 220], [0, 255], [1, 225]])
        with patch.object(digits, "infer", return_value=logits):
            draft = digits.proposal(logits, idx, 10)
        values = [r[3] for r in draft["rows"]]
        self.assertTrue(set(values) <= {2, 4, 8, None})
        self.assertNotIn(10, values)

    def test_input_boundaries_and_orientation(self):
        from .importers.hand import page

        with self.assertRaises(ValueError):
            page(cv2.imencode(".png", np.zeros((20, 25), "u1"))[1].tobytes())
        tilted = cv2.imencode(".png", np.zeros((800, 1200), "u1"))[1].tobytes()
        self.assertEqual(page(tilted).shape, (1280, 853))

    def test_private_cache_and_proof(self):
        from .hand_batch import batch, key, shortlist

        digest = hashlib.sha256(b"example").hexdigest()
        game = {"hash": digest, "side": "away", "score": [9, 6]}
        row = {
            "draft": {
                "reverse": False,
                "rows": [[0, 240, "4", 2, 999, 999], [0, 277, None, 4, 12, 990]],
            }
        }
        view = (np.zeros((2, 2, 24, 32), "u1"), np.array([[0, 240], [0, 277]]))
        with (
            TemporaryDirectory() as work,
            patch(
                "agenda.hand_batch.hand.analyze", return_value=(row, view)
            ) as analyze,
        ):
            root = Path(work)
            (root / digest).write_bytes(b"example")
            out = root / "output"
            self.assertEqual(
                batch([game, game], root, out, "doubts")["reutilizadas"], 1
            )
            self.assertEqual(len(list(out.glob("*.png"))), 1)
            self.assertEqual(shortlist([game, game], out, 5), [game])
            (root / digest).unlink()
            self.assertEqual(batch([game], root, out)["reutilizadas"], 1)
            analyze.assert_called_once()
            for change in ({"score": [9, 5]}, {"side": "home"}, {"stamp": "new"}):
                self.assertNotEqual(key(game | change), key(game))
            (root / digest).write_bytes(b"other")
            result = batch(
                [game | {"side": "home"}, game | {"hash": "../otro"}, game], root, out
            )
            self.assertEqual((result["errores"], result["reutilizadas"]), (2, 1))

    def test_compact_includes_third_column_without_a_draft(self):
        from .hand_batch import batch

        digest = hashlib.sha256(b"example").hexdigest()
        item = {"hash": digest, "side": "away", "score": [10, 4]}
        page = np.full((1280, 900), 255, "u1")
        # Tercer bloque visitante y marca ajena en el lado local.
        page[575:600, 580:587] = 0
        page[415:440, 520:527] = 0
        ys = np.arange(224, 1120, 32)
        p = np.tile(310 + np.arange(11) * 20, (len(ys), 1))
        view = (page, np.zeros_like(page), 310, ys, p, 1)
        with (
            TemporaryDirectory() as work,
            patch(
                "agenda.hand_batch.hand.analyze", return_value=(None, view)
            ) as analyze,
            patch("agenda.importers.lineup_ocr.roster_grid", return_value=None),
        ):
            root = Path(work)
            (root / digest).write_bytes(b"example")
            stats = batch([item, item], root, root, "compact")
            self.assertEqual((stats["laminas"], stats["reutilizadas"]), (1, 1))
            analyze.assert_called_once_with(b"example", item, review="grid")
            out = cv2.imread(str(next(root.glob("*.png"))), 0)
            self.assertEqual(out.shape, (900, 218))
            self.assertLess(out[380:420, 116:172].min(), 100)
            self.assertEqual(out[233:280, 116:172].min(), 255)
            # Solo el modo ampliado muestra lo que sigue en los bloques 4 y 5.
            page[575:600, 680:687] = 0
            page[575:600, 780:787] = 0
            page[415:440, 720:727] = 0
            stats = batch([item, item], root, root, "extended")
            self.assertEqual((stats["laminas"], stats["reutilizadas"]), (1, 1))
            self.assertEqual(analyze.call_count, 2)
            out = cv2.imread(str(next(root.glob("*-extended.png"))), 0)
            self.assertEqual(out.shape, (900, 334))
            for start in (174, 232):
                self.assertLess(out[380:420, start : start + 56].min(), 100)
                self.assertEqual(out[233:280, start : start + 56].min(), 255)
            self.assertEqual(batch([item], root, root, "compact")["reutilizadas"], 1)

    def test_alternate_columns_require_real_photo_geometry(self):
        from .importers.hand import reviewed_bands

        page = np.zeros((1280, 1000), "u1")
        positions = np.tile(340 + np.arange(11) * 20, (28, 1))
        view = (page, None, None, None, positions, 1)
        with patch("agenda.importers.hand.analyze") as reader:
            reader.return_value = ({"bands": [1, 2]}, view)
            self.assertEqual(
                reviewed_bands(b"image", {}, [0, 8]),
                [[[3400, 3800]] * 28, [[5000, 5400]] * 28],
            )
            self.assertEqual(
                reviewed_bands(b"image", {}, [5, 10]),
                [[[4400, 4800]] * 28, [[5400, 5800]] * 28],
            )
            for cols in (
                [0],
                [3, 0],
                [0, 3],
                [8, 5],
                [2, 8],
                [-1, 8],
                [False, 5],
                [0, 18],
            ):
                with self.subTest(columns=cols), self.assertRaises(ValueError):
                    reviewed_bands(b"image", {}, cols)
            positions += 420
            with self.assertRaises(ValueError):
                reviewed_bands(b"image", {}, [5, 10])
            reader.return_value = ({"bands": []}, view)
            with self.assertRaises(ValueError):
                reviewed_bands(b"image", {}, [0, 5])
