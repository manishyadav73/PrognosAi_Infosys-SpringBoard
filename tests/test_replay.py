import unittest

import numpy as np

from baseline import replay


class LastReading:
    def predict(self, features):
        return features[:, 0]


class ReplayTest(unittest.TestCase):
    def test_observed_prefixes_and_short_history(self):
        for length in (7, 30, 33):
            with self.subTest(length=length):
                group = np.zeros((length, 26))
                group[:, 1] = np.arange(1, length + 1)
                group[:, 5] = group[:, 1]
                result = replay(LastReading(), group)
                start = min(length, 30) - 1
                self.assertEqual(result["first_prediction"], start)
                self.assertEqual(result["predictions"], group[start:, 1].tolist())
                self.assertEqual(result["readings"], group[:, 5:].tolist())
