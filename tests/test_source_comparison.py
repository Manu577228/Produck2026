import unittest
from app.evidence_ai import Comparison, compare_checked


class ComparisonTests(unittest.TestCase):
    def test_remap_and_exclusions(self):
        claims = [
            dict(url="https://a.org", source_id="a", quote="Value is ten"),
            dict(url="https://b.org", source_id="b", quote="Value is five"),
        ]
        pair = Comparison(left=1, right=3, relation="conflict")
        def check():
            return compare_checked(claims, {1: 0, 3: 1}, [pair])
        self.assertEqual(check(), [dict(left=1, right=2, relation="conflict")])
        self.assertEqual(compare_checked(claims, {1: 0}, [pair]), [])
        claims[1]["url"] = "https://www.a.org/report"
        self.assertEqual(check(), [])
        claims[1].update(url="https://b.org", quote="Value is ten")
        self.assertEqual(check(), [])
