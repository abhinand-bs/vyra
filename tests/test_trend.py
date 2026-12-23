import unittest
from trend import forecast

class TrendTest(unittest.TestCase):
    def test_linear(self):
        d=forecast(dict(tail='PX-101',scenario='import',samples=[i/10 for i in range(21)],limit=3))
        self.assertEqual(d['crossing'],10)
        self.assertAlmostEqual(d['slope'],.1)
        self.assertEqual(d['residual'],0)
    def test_stable(self):
        d=forecast(dict(tail='PX-101',scenario='import',samples=[2]*15))
        self.assertIsNone(d['crossing'])
    def test_validation(self):
        for samples in [[0]*11,[float('nan')]*16,[True]*20,[60]*13]:
            with self.assertRaises(ValueError):
                forecast(dict(tail='PX-101',scenario='import',samples=samples))
    def test_reproducible(self):
        args=dict(tail='PX-105',scenario='wear')
        self.assertEqual(forecast(args),forecast(args))
