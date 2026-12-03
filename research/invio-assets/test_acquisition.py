"""Hồi quy cho lỗi tải có thể làm kết quả kiểm kê thành công giả."""
import contextlib
import hashlib
import io
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import acquire_public as acquire
import verify_public as verify


class AcquisitionRegression(unittest.TestCase):
    def test_html_error_at_mp4_url_is_rejected(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / 'error.mp4').write_bytes(b'<!doctype html><html>Temporarily unavailable</html>')
            old = {'file': 'error.mp4', 'contentType': 'text/html'}
            with patch.object(acquire, 'ROOT', root):
                record, _, error = acquire.fetch('https://invio.click/slideshow/bg/bui-sao.mp4', [], old)
            self.assertIsNone(record)
            self.assertIn('HTML', error['error'])

    def run_verifier(self, root, records, failures):
        (root / 'manifest.json').write_text(json.dumps({'downloadedAssets': records, 'failedAssets': failures}))
        with patch.object(verify, 'ROOT', root), patch.object(verify, 'PAGES', set()), contextlib.redirect_stdout(io.StringIO()):
            verify.main()

    def test_http_500_is_not_exempted_as_source_404(self):
        with tempfile.TemporaryDirectory() as directory:
            with self.assertRaises(SystemExit):
                self.run_verifier(Path(directory), [], [{'url': 'https://invio.click/music/bach-air.m4a', 'httpStatus': 500, 'error': 'HTTP Error 500'}])

    def test_only_confirmed_gate_404_may_be_exempted(self):
        with tempfile.TemporaryDirectory() as directory:
            self.run_verifier(Path(directory), [], [{'url': 'https://invio.click/templates/tinh-khoi/gate.webp', 'httpStatus': 404, 'error': 'HTTP Error 404'}])
        with tempfile.TemporaryDirectory() as directory:
            with self.assertRaises(SystemExit):
                self.run_verifier(Path(directory), [], [{'url': 'https://invio.click/tpl/tinh-khoi/demo/bia.webp', 'httpStatus': 404, 'error': 'HTTP Error 404'}])

    def test_verifier_rejects_html_mislabelled_as_video_page(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            data = b'<!doctype html><html>Unavailable</html>'
            (root / 'bad.mp4').write_bytes(data)
            record = {'url': 'https://invio.click/slideshow/bg/bui-sao.mp4', 'file': 'bad.mp4', 'kind': 'html', 'contentType': 'text/html', 'bytes': len(data), 'sha256': hashlib.sha256(data).hexdigest()}
            with self.assertRaises(SystemExit):
                self.run_verifier(root, [record], [])


if __name__ == '__main__':
    unittest.main()
