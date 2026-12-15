"""Python path parity with the TypeScript engine (engine spec S24): same omega, same soft bound, same goldens.

Run from master-maths/app/fastapi_microservice:  python3 -m unittest discover -s tests
"""
import importlib.util
import math
import pathlib
import unittest

_spec = importlib.util.spec_from_file_location("garch", pathlib.Path(__file__).resolve().parents[1] / "core" / "garch.py")
garch = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(garch)


class GarchParity(unittest.TestCase):
    def test_s15_calibration(self):
        self.assertEqual(garch.GARCH_OMEGA, 0.00085)
        self.assertLess(garch.GARCH_ALPHA + garch.GARCH_BETA, 1)
        self.assertAlmostEqual(garch.GARCH_OMEGA / (1 - garch.GARCH_ALPHA - garch.GARCH_BETA), 0.017, places=12)

    def test_sigma_tick_matches_typescript_goldens(self):
        # verify/lib/golden-values.test.ts, regenerated after the S15 recalibration
        self.assertAlmostEqual(garch.garch_sigma(0.09, 0), 0.10397422576641313, places=12)
        self.assertAlmostEqual(garch.garch_sigma(0.3, 0.02), 0.286130443179111, places=12)
        self.assertAlmostEqual(garch.garch_sigma(0.6, 0.5), 0.5806784909915743, places=12)

    def test_amplification_matches_typescript_goldens(self):
        self.assertAlmostEqual(garch.garch_amplification(0.09), 1.083090354888954, places=12)
        self.assertAlmostEqual(garch.garch_amplification(0.13), 1.1060308481766667, places=12)
        self.assertAlmostEqual(garch.garch_amplification(0.5), 1.3999980255849644, places=12)

    def test_no_hard_clamp_dead_zone(self):
        prev = -math.inf
        # The bound is strict to within float precision only for inputs up to ~25 widths outside the band (as in TS).
        x = -0.2
        while x <= 1.2:
            a = garch.garch_amplification(x)
            self.assertGreater(a, prev)
            self.assertGreater(a, 1 + 0.8 * 0.09)
            self.assertLess(a, 1 + 0.8 * 0.68)
            prev = a
            x += 0.001


if __name__ == "__main__":
    unittest.main()
