import tempfile
import unittest
from pathlib import Path

from collector import METRIC, render_metrics


class CollectorTest(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.cpu_stat = Path(directory.name) / 'cpu.stat'

    def test_reports_only_the_hierarchical_usage_counter_in_seconds(self):
        self.cpu_stat.write_text('usage_usec 12345678\nuser_usec 10000000\nsystem_usec 2345678\n')
        self.assertTrue(render_metrics(self.cpu_stat).endswith(f'{METRIC} 12.345678\n'))

    def test_zero_is_a_valid_measurement(self):
        self.cpu_stat.write_text('usage_usec 0\n')
        self.assertTrue(render_metrics(self.cpu_stat).endswith(f'{METRIC} 0.000000\n'))

    def test_does_not_emit_a_sample_if_the_cgroup_is_missing(self):
        self.assertNotIn(f'\n{METRIC} ', render_metrics(self.cpu_stat))

    def test_does_not_emit_a_sample_from_an_unusable_file(self):
        for data in (b'user_usec 30\n', b'usage_usec -2\n', b'usage_usec 7\nusage_usec 9\n', b'\xff'):
            with self.subTest(data=data):
                self.cpu_stat.write_bytes(data)
                self.assertNotIn(f'\n{METRIC} ', render_metrics(self.cpu_stat))
