"""Compare the two local QA artifacts when available on a packaging machine."""

import hashlib
from pathlib import Path
import unittest
import zipfile


desktop = Path(__file__).resolve().parents[1] / 'desktop'
baseline = desktop / 'SIXARO-Setup-Isolated-QA-x64.exe'
optimized = desktop / 'SIXARO-Setup-Optimized-QA-x64.exe'


@unittest.skipUnless(baseline.is_file() and optimized.is_file(), 'Requires QA installers')
class OptimizedInstaller(unittest.TestCase):
    def test_payload_changes(self):
        removed = {
            'runtime/cv2/load_config_py2.py',
            'runtime/onnxruntime/capi/convert_npz_to_onnx_adapter.py',
            'runtime/onnxruntime/capi/onnxruntime.dll',
        }
        worker = 'frontend/authority.mjs'
        with zipfile.ZipFile(baseline) as old, zipfile.ZipFile(optimized) as new:
            names = new.namelist()
            self.assertEqual(len(names), len({n.casefold() for n in names}))
            self.assertEqual(set(old.namelist()) - set(names), removed)
            self.assertFalse(set(names) - set(old.namelist()))
            self.assertLess(new.getinfo(worker).file_size, old.getinfo(worker).file_size)
            self.assertLess(optimized.stat().st_size, baseline.stat().st_size)
            for name in names:
                # The C# compiler emits new binaries, and the worker is minified.
                with new.open(name) as stream:
                    digest = hashlib.file_digest(stream, 'sha256').digest()
                if name not in {'SIXARO.exe', 'Uninstall.exe', worker}:
                    with old.open(name) as stream:
                        self.assertEqual(digest, hashlib.file_digest(stream, 'sha256').digest(), name)
