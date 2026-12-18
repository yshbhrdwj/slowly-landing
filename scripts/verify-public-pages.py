"""Build and preview the public pages with the same Jekyll sources as Pages."""

from contextlib import contextmanager
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import unittest
from urllib.parse import unquote, urljoin, urlsplit


@contextmanager
def preview(root, site):
    command = [
        "jekyll", "serve", "--host", "127.0.0.1", "--port", "0",
        "--destination", str(site), "--skip-initial-build", "--no-watch",
    ]
    with subprocess.Popen(
        command, cwd=root, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
    ) as server:
        try:
            address = None
            for line in server.stdout:
                if "Server address:" in line:
                    address = line.split("Server address:", 1)[1].strip().rstrip("/")
                if "Server running" in line:
                    break
            if address is None:
                raise RuntimeError("Jekyll preview did not report its address")
            yield address
        finally:
            if server.poll() is None:
                server.terminate()


class PageMarkup(HTMLParser):
    def __init__(self, content):
        super().__init__()
        self.ids = set()
        self.links = []
        self.has_todo = False
        self.feed(content)

    def handle_starttag(self, tag, attrs):
        attributes = dict(attrs)
        if attributes.get("id"):
            self.ids.add(attributes["id"])
        if tag == "a" and attributes.get("href"):
            self.links.append(attributes["href"])
        if "todo" in (attributes.get("class") or "").split():
            self.has_todo = True


def internal_link_errors(site):
    origin = "https://slowly.health"
    pages = {
        page: PageMarkup(page.read_text(encoding="utf-8"))
        for page in sorted(site.rglob("*.html"))
    }
    errors = []
    for page, markup in pages.items():
        relative = page.relative_to(site).as_posix()
        current_url = origin + "/" + relative
        if page.name == "index.html":
            current_url = current_url.removesuffix("index.html")
        for href in markup.links:
            url = urlsplit(urljoin(current_url, href))
            if url.scheme not in {"http", "https"} or url.hostname != "slowly.health":
                continue
            route = unquote(url.path).lstrip("/")
            target = site / route
            if not target.is_file():
                target = (target / "index.html") if not route or route.endswith("/") else site / (route + ".html")
            if not target.is_file() or (
                target in pages and url.fragment and unquote(url.fragment) not in pages[target].ids
            ):
                errors.append(f"{relative}: {href} does not resolve")
    return errors


AASA = ".well-known/apple-app-site-association"
ASSET_LINKS = ".well-known/assetlinks.json"
DRAFT_MARKERS = ("REPLACE_WITH_", "[YOUR", "[LAWYER")


def release_errors(site):
    errors = [
        f"{relative}: missing from build"
        for relative in (AASA, ASSET_LINKS)
        if not (site / relative).is_file()
    ]
    for page in sorted(site.rglob("*")):
        relative = page.relative_to(site).as_posix()
        if not page.is_file():
            continue
        try:
            content = page.read_text(encoding="utf-8")
        except UnicodeDecodeError:
            continue
        for marker in DRAFT_MARKERS:
            if marker in content:
                errors.append(f"{relative}: draft marker {marker}")
        if page.suffix == ".html" and PageMarkup(content).has_todo:
            errors.append(f"{relative}: draft todo class")

        if relative == AASA:
            try:
                [detail] = json.loads(content)["applinks"]["details"]
                [app_id] = detail["appIDs"]
                if not re.fullmatch(r"[A-Z0-9]{10}\.com\.slowly\.app", app_id):
                    raise ValueError
                if [part["/"] for part in detail["components"]] != ["/join/*"]:
                    raise ValueError
                # The signed bundle identifier is allowed in its association field.
                content = content.replace(json.dumps(app_id), '""', 1)
            except (KeyError, TypeError, ValueError):
                errors.append(f"{relative}: invalid Apple Team ID or invite association")
        if relative == ASSET_LINKS:
            try:
                [statement] = json.loads(content)
                target = statement["target"]
                if target["namespace"] != "android_app" or target["package_name"] != "com.slowly.app":
                    raise ValueError
                [fingerprint] = target["sha256_cert_fingerprints"]
                if not re.fullmatch(r"[0-9A-F]{2}(?::[0-9A-F]{2}){31}", fingerprint):
                    raise ValueError
                if statement["relation"] != ["delegate_permission/common.handle_all_urls"]:
                    raise ValueError
                content = content.replace('"com.slowly.app"', '""', 1)
            except (KeyError, TypeError, ValueError):
                errors.append(f"{relative}: invalid Play signing fingerprint or Android association")
        if "slowly.app" in content.lower():
            errors.append(f"{relative}: forbidden contact domain slowly.app")
    return errors


class PublicPagesTest(unittest.TestCase):
    release = False

    @classmethod
    def setUpClass(cls):
        cls.root = Path(__file__).resolve().parents[1]
        scratch = cls.root / ".qa"
        scratch.mkdir(exist_ok=True)
        cls.site = Path(cls.enterClassContext(tempfile.TemporaryDirectory(dir=scratch)))
        subprocess.run(["jekyll", "build", "--destination", str(cls.site)], cwd=cls.root, check=True)

    def test_public_routes_in_chromium(self):
        with preview(self.root, self.site) as address:
            subprocess.run(["node", "scripts/verify-public-pages.cjs", address], cwd=self.root, check=True)

    def test_landing_build_excludes_private_paths(self):
        for name in ("assets/brand", "docs", "scripts", "drafts", "waitlist"):
            with self.subTest(path=name):
                self.assertFalse((self.site / name).exists())


    def test_release_output_contains_only_final_content(self):
        if not self.release:
            self.skipTest("Run with --release to check the build for draft content")
        errors = release_errors(self.site)
        self.assertFalse(errors, "\n" + "\n".join(errors))

    def test_internal_links_resolve(self):
        self.assertEqual(internal_link_errors(self.site), [])

    def test_release_rules_reject_each_draft_marker_and_bad_team_id(self):
        fixtures = {
            "forbidden domain": (
                "index.html", '<a href="https://SLOWLY.APP/">External site</a>',
                "forbidden contact domain slowly.app",
            ),
            "replacement token": ("index.html", "REPLACE_WITH_EMAIL", "draft marker REPLACE_WITH_"),
            "todo class": ("index.html", "<span class='draft todo'>Draft</span>", "draft todo class"),
            "owner placeholder": ("index.html", "[YOUR LEGAL NAME]", "draft marker [YOUR"),
            "reviewer placeholder": ("index.html", "[LAWYER: confirm scope]", "draft marker [LAWYER"),
            "Apple Team ID": (
                AASA,
                '{"applinks":{"details":[{"appIDs":["BAD.com.slowly.app"],'
                '"components":[{"/":"/join/*"}]}]}}',
                "invalid Apple Team ID or invite association",
            ),
            "domain in CNAME": ("CNAME", "slowly.app", "forbidden contact domain slowly.app"),
        }
        for issue, (relative, content, expected) in fixtures.items():
            with self.subTest(issue=issue), tempfile.TemporaryDirectory() as directory:
                fixture = Path(directory)
                target = fixture / relative
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_text(content, encoding="utf-8")
                self.assertIn(f"{relative}: {expected}", release_errors(fixture))

    def test_release_rules_require_both_app_link_files(self):
        with tempfile.TemporaryDirectory() as directory:
            fixture = Path(directory)
            (fixture / "index.html").write_text(
                '<a href="mailto:support@slowly.health">Support</a>', encoding="utf-8",
            )
            known = fixture / ".well-known"
            known.mkdir()
            (known / "apple-app-site-association").write_text(
                '{"applinks":{"details":[{"appIDs":["ABCDEF1234.com.slowly.app"],'
                '"components":[{"/":"/join/*"}]}]}}', encoding="utf-8",
            )
            (known / "assetlinks.json").write_text(
                '[{"relation":["delegate_permission/common.handle_all_urls"],'
                '"target":{"namespace":"android_app","package_name":"com.slowly.app",'
                '"sha256_cert_fingerprints":["' + ":".join(["AB"] * 32) + '"]}}]',
                encoding="utf-8",
            )
            self.assertEqual(release_errors(fixture), [])

            for relative in (AASA, ASSET_LINKS):
                with self.subTest(missing=relative):
                    path = fixture / relative
                    content = path.read_bytes()
                    path.unlink()
                    errors = release_errors(fixture)
                    path.write_bytes(content)
                    self.assertEqual(errors, [f"{relative}: missing from build"])


if __name__ == "__main__":
    if "--release" in sys.argv:
        sys.argv.remove("--release")
        PublicPagesTest.release = True
    unittest.main()
