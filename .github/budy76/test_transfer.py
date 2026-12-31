import base64
import hashlib
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import fetch_input


class Transfer(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.target = Path(temp.name) / "input76.zip"
        self.base = self.target.with_name("baseline75-input.zip")
        self.raw = bytes(i % 251 for i in range(138479))
        self.parts = {f"BUDY76_INPUT_{i:02d}": base64.b64encode(
            self.raw[i*30000:(i+1)*30000]).decode() for i in range(5)}

    def test_internal_order_and_boundaries(self):
        self.base.write_bytes(b"fixture")
        digest = hashlib.sha256(self.raw).hexdigest()
        with patch.dict(os.environ, self.parts, clear=True), \
             patch.object(fetch_input, "PRIVATE_SHA", digest), \
             patch.object(fetch_input, "canonical_archive", return_value=b"validated") as combine:
            fetch_input.receive_internal(self.target)
            combine.assert_called_once_with(self.raw, b"fixture")
            self.assertFalse(any(k.startswith("BUDY76_INPUT_") for k in os.environ))
        self.assertEqual(self.target.read_bytes(), b"validated")

    def test_missing_corrupt_or_swapped_input(self):
        digest = hashlib.sha256(self.raw).hexdigest()
        for value in ["", "not-base64", self.parts["BUDY76_INPUT_02"]]:
            with patch.dict(os.environ, dict(self.parts, BUDY76_INPUT_01=value), clear=True), \
                 patch.object(fetch_input, "PRIVATE_SHA", digest):
                with self.assertRaises(ValueError):
                    fetch_input.receive_internal(self.target)
                self.assertFalse(self.target.exists())

    def test_no_token_in_arguments_or_inherited_environment(self):
        def simulate(args, **kw):
            self.assertNotIn("GH_TOKEN", os.environ)
            self.assertNotIn("fixture-key", str(args))
            self.assertIn(b"Bearer fixture-key", kw["input"])
            self.base.write_bytes(b"incorrect")
        with patch.dict(os.environ, {"GH_TOKEN":"fixture-key"}, clear=True), \
             patch("fetch_input.subprocess.run", side_effect=simulate):
            with self.assertRaises(ValueError):
                fetch_input.fetch_baseline(self.base)
        self.assertFalse(self.base.exists())

    def test_baseline_must_match_even_after_download(self):
        self.base.write_bytes(b"bad")
        with patch.dict(os.environ, self.parts, clear=True), \
             patch.object(fetch_input, "PRIVATE_SHA", hashlib.sha256(self.raw).hexdigest()):
            with self.assertRaises(ValueError):
                fetch_input.receive_internal(self.target)
        self.assertFalse(self.target.exists())
