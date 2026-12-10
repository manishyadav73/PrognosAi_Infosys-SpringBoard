import unittest
import numpy as np
import json
from baseline import features, window, engines

class FeaturesTest(unittest.TestCase):
    def test_engine_ids_json_serializable(self):
        rows = np.zeros((2,26))
        rows[:,0] = [1,2]
        ids = [engine for engine,_ in engines(rows)]
        self.assertEqual(json.dumps(ids), '[1, 2]')
    def test_shape(self):
        self.assertEqual(features(np.ones((30,21))).shape,(84,))
    def test_constant(self):
        f=features(np.ones((30,21)))
        np.testing.assert_array_equal(f[:42],np.ones(42))
        np.testing.assert_array_equal(f[42:],np.zeros(42))
    def test_invalid(self):
        for a in [np.ones((29,21)),np.ones((30,24)),np.full((30,21),np.nan)]:
            with self.assertRaises(ValueError): features(a)
    def test_padding(self):
        a=window(np.ones((2,21)))
        self.assertEqual(a.shape,(30,21))
        np.testing.assert_array_equal(a,np.ones((30,21)))

if __name__=="__main__":
    unittest.main()
