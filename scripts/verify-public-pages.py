"""Check the public pages that Jekyll will hand to the web host."""

import json
from pathlib import Path
import subprocess
import tempfile
import unittest


class PublicPagesTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        root = Path(__file__).resolve().parents[1]
        scratch = root / ".qa"
        scratch.mkdir(exist_ok=True)
        output = cls.enterClassContext(tempfile.TemporaryDirectory(dir=scratch))
        cls.site = Path(output)
        subprocess.run(["jekyll", "build", "--destination", output], cwd=root, check=True)

    def test_each_public_route_has_its_own_page(self):
        for route, title in {
            "privacy": "Slowly privacy policy",
            "terms": "Slowly terms of use",
            "support": "Slowly support",
            "delete-account": "Delete your Slowly account",
            "join": "Join on Slowly",
        }.items():
            with self.subTest(route=route):
                page = self.site / route / "index.html"
                self.assertTrue(page.is_file(), f"/{route} is missing from the build")
                self.assertIn(f"<title>{title}</title>", page.read_text(encoding="utf-8"))

    def test_association_file_keeps_only_the_placeholder_and_invite_path(self):
        aasa = self.site / ".well-known" / "apple-app-site-association"
        self.assertTrue(aasa.is_file(), "Apple association file is missing from the build")
        details = json.loads(aasa.read_text(encoding="utf-8"))["applinks"]["details"]
        self.assertEqual(len(details), 1)
        self.assertEqual(details[0]["appIDs"], ["REPLACE_WITH_TEAM_ID.com.slowly.app"])
        self.assertEqual([part["/"] for part in details[0]["components"]], ["/join/*"])


if __name__ == "__main__":
    unittest.main()
