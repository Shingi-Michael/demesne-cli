#!/usr/bin/env python3
"""Isolated Linux installer regression tests: python3 scripts/test-install.py.

No network, Bun, desktop session or installed app is required. All process IDs
belong to fixtures, and HOME, XDG paths and release assets are temporary.
"""
import hashlib
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tarfile
import tempfile
import threading
import unittest
import zipfile

SCRIPT = Path(__file__).resolve().parents[1] / "install.sh"
PYTHON = sys.executable


@unittest.skipUnless(sys.platform.startswith("linux"), "Linux installer fixtures")
class InstallerTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="demesne-installer-test-")
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.home = self.root / "home"
        self.home.mkdir()
        self.tools = self.root / "tools"
        self.tools.mkdir()
        self.assets = self.root / "assets"
        self.assets.mkdir()
        # Regex metacharacters must stay literal in desktop process lookup.
        self.app = self.home / "app.[test]+"
        self.data = self.home / ".demesne"
        self.data.mkdir()
        (self.data / "sessions.fixture").write_text("keep me")
        self.env = {k: v for k, v in os.environ.items()
                    if not k.startswith("DEMESNE_") and k not in ("USER", "BASH_ENV", "ENV", "GH_TOKEN", "GITHUB_TOKEN")}
        self.env.update(HOME=str(self.home), XDG_DATA_HOME=str(self.home / "share"),
                        DEMESNE_HOME=str(self.app), DEMESNE_RELEASE_URL="https://fixture.invalid",
                        FIXTURE_ASSETS=str(self.assets), FIXTURE_ROOT=str(self.root),
                        PATH=str(self.tools) + os.pathsep + os.environ["PATH"])
        self.tool("uname", '#!/bin/sh\ncase "$1" in -s) echo Linux;; -m) echo x86_64;; esac\n')
        self.tool("pgrep", '#!/bin/sh\nprintf "%s\\n" "$@" >"$FIXTURE_ROOT/pgrep.args"\nexit 1\n')
        # Do not refresh the real host's desktop caches.
        for name in ("update-desktop-database", "gtk-update-icon-cache"):
            self.tool(name, "#!/bin/sh\nexit 0\n")
        self.tool("curl", f'#!{PYTHON}\n' + '''import os, pathlib, shutil, sys, urllib.request
args = sys.argv[1:]
if "-o" in args:
    out = args[args.index("-o") + 1]
    name = args[-1].rsplit("/", 1)[-1]
    if args[-1].startswith("https://api.github.com/"):
        # The GitHub API, as for a private repository: the login must come in a header file.
        headers = [args[i + 1] for i, a in enumerate(args) if a == "-H"]
        files = [pathlib.Path(h[1:]).read_text() for h in headers if h.startswith("@")]
        if "Authorization: Bearer fixture-token\\n" not in files or any("fixture-token" in a for a in args):
            print("401", end="")
            sys.exit(22)
        assets = sorted(p.name for p in pathlib.Path(os.environ["FIXTURE_ASSETS"]).iterdir())
        if "/releases/assets/" in args[-1]:
            name = assets[int(name)]
        else:
            import json
            pathlib.Path(out).write_text(json.dumps({"url": "https://api.github.com/repos/x/y/releases/1", "name": "v1",
                "author": {"url": "https://api.github.com/users/bot"},
                "assets": [{"url": f"https://api.github.com/repos/x/y/releases/assets/{i}", "id": i, "name": n,
                            "uploader": {"url": "https://api.github.com/users/bot"}} for i, n in enumerate(assets)]}, indent=2))
            print("200", end="")
            sys.exit(0)
    with open(pathlib.Path(os.environ["FIXTURE_ROOT"], "downloads"), "a") as log:
        log.write(name + "\\n")
    mode = os.environ.get("CHECKSUM_FAILURE", "") if name.endswith(".sha256") else os.environ.get("ASSET_FAILURE", "")
    if not (pathlib.Path(os.environ["FIXTURE_ASSETS"]) / name).exists():
        mode = "404"
    if mode:
        print("curl: HTTP 404" if mode == "404" else "curl: network unavailable", file=sys.stderr)
        print("404" if mode == "404" else "000", end="")
        sys.exit(22 if mode == "404" else 7)
    shutil.copyfile(pathlib.Path(os.environ["FIXTURE_ASSETS"]) / name, out)
    print("200", end="")
else:
    try:
        with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(args[-1], timeout=1) as r:
            sys.exit(0 if r.status == 200 else 22)
    except Exception:
        sys.exit(7)
''')
        self.bundle()

    def tool(self, name, content):
        path = self.tools / name
        path.write_text(content)
        path.chmod(0o755)

    def bundle(self, mode="healthy", legacy=False):
        bundle = self.root / "demesne"
        shutil.rmtree(bundle, ignore_errors=True)
        bundle.mkdir()
        for name in (("demesne-desktop", "resources/backend/demesne-desktop-host") if legacy
                     else ("demesne", "resources/backend/demesne-host")):
            path = bundle / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text("#!/bin/sh\nexit 0\n")
            path.chmod(0o755)
        daemon = bundle / "resources/backend/demesned"
        daemon.write_text(f'#!{PYTHON}\nMODE = {mode!r}\n' + '''import http.server, os, pathlib, sys, time
pathlib.Path(os.environ["FIXTURE_ROOT"], "child.pid").write_text(str(os.getpid()))
if MODE == "exit":
    print("fixture startup failed", flush=True)
    sys.exit(1)
if MODE == "silent":
    time.sleep(60)
else:
    class Handler(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            self.send_response(200 if MODE == "healthy" and self.path == "/healthz" else 503)
            self.end_headers()
        def log_message(self, *args): pass
    server = http.server.HTTPServer(("127.0.0.1", 0), Handler)
    print(f"demesned fixture listening on http://127.0.0.1:{server.server_port}/", flush=True)
    server.serve_forever()
''')
        daemon.chmod(0o755)
        (bundle / "icon.png").write_bytes(b"fixture icon")
        self.archive = self.assets / ("demesne-desktop-linux-x64.tar.gz" if legacy else "demesne-linux-x64.tar.gz")
        with tarfile.open(self.archive, "w:gz") as tar:
            tar.add(bundle, arcname="demesne")
        self.checksum = Path(str(self.archive) + ".sha256")
        self.checksum.write_text(hashlib.sha256(self.archive.read_bytes()).hexdigest() + "  " + self.archive.name + "\n")

    def run_installer(self, *args, piped=False):
        result = subprocess.run(["sh", "-s", "--", *args] if piped else ["sh", str(SCRIPT), *args],
                                input=SCRIPT.read_text() if piped else None,
                                env=self.env, text=True, capture_output=True, timeout=35)
        return result

    def assert_ok(self, result):
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)

    def running_upgrade(self, mode):
        self.assert_ok(self.run_installer())
        self.bundle(mode)
        old = subprocess.Popen([PYTHON, "-c", "import time; time.sleep(60)"],
                               stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        def stop_old():
            if old.poll() is None:
                old.kill()
            old.wait(timeout=5)
        self.addCleanup(stop_old)
        self.addCleanup(lambda: self.stop_fixture_child())
        (self.data / "daemon.pid").write_text(str(old.pid))
        # Reap the old process as soon as the installer stops it, as a service
        # manager would. Otherwise kill -0 sees a zombie until the test waits.
        threading.Thread(target=old.wait, daemon=True).start()
        return old

    def stop_fixture_child(self):
        path = self.root / "child.pid"
        if path.exists():
            try:
                os.kill(int(path.read_text()), 9)
            except ProcessLookupError:
                pass

    def test_file_and_piped_help(self):
        for piped in (False, True):
            result = self.run_installer("--help", piped=piped)
            self.assert_ok(result)
            self.assertIn("--insecure-skip-checksum", result.stdout)
            self.assertIn("--version", result.stdout)
        self.assertFalse(self.app.exists())

    def test_install_upgrade_uninstall_without_user(self):
        self.assert_ok(self.run_installer(piped=True))
        self.assertTrue((self.app / "demesne").is_file())
        self.assertTrue((self.home / ".local/bin/demesne").is_symlink())
        desktop = self.home / "share/applications/demesne.desktop"
        self.assertIn(str(self.app / "demesne"), desktop.read_text())
        result = self.run_installer("--no-restart")
        self.assert_ok(result)
        self.assertNotIn("unbound", result.stderr)
        lookup = (self.root / "pgrep.args").read_text().splitlines()
        self.assertEqual(lookup[:3], ["-u", str(os.getuid()), "-f"])
        pattern = lookup[3]
        self.assertTrue(re.search(pattern, str(self.app / "demesne")))
        self.assertTrue(re.search(pattern, str(self.app / "demesne-desktop")))
        self.assertFalse(re.search(pattern, str(self.app / "demesne-host")))
        self.assertFalse(re.search(pattern, str(self.app / "demesne-desktop-host")))
        self.assertFalse(re.search(pattern, "editor " + str(self.app / "demesne")))
        self.assert_ok(self.run_installer("--uninstall"))
        self.assert_ok(self.run_installer("--uninstall"))
        self.assertFalse(self.app.exists())
        self.assertFalse(desktop.exists())
        self.assertEqual((self.data / "sessions.fixture").read_text(), "keep me")

    def test_private_repository_downloads_with_login(self):
        self.tool("gh", '#!/bin/sh\n[ "$1 $2" = "auth token" ] && echo fixture-token\n')
        del self.env["DEMESNE_RELEASE_URL"]
        self.assert_ok(self.run_installer())
        self.assertTrue((self.app / "demesne").is_file())
        downloads = (self.root / "downloads").read_text().splitlines()
        self.assertEqual(downloads, ["demesne-linux-x64.tar.gz", "demesne-linux-x64.tar.gz.sha256"])
        self.tool("gh", "#!/bin/sh\nexit 1\n")
        self.env["GH_TOKEN"] = "fixture-token"
        self.assert_ok(self.run_installer("--version", "v1"))

    def test_private_repository_without_login_says_so(self):
        self.tool("gh", "#!/bin/sh\nexit 1\n")
        self.tool("git", "#!/bin/sh\nexit 1\n")
        self.env["DEMESNE_RELEASE_URL"] = ""
        for name in os.listdir(self.assets):
            os.remove(self.assets / name)
        result = self.run_installer()
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("gh auth login", result.stdout + result.stderr)

    def test_checksum_failure_preserves_install(self):
        self.assert_ok(self.run_installer())
        sentinel = self.app / "existing-install"
        sentinel.write_text("old app")
        for failure in ("404", "network"):
            with self.subTest(failure=failure):
                self.env["CHECKSUM_FAILURE"] = failure
                result = self.run_installer()
                self.assertNotEqual(result.returncode, 0)
                self.assertIn("refusing unverified install", result.stderr)
                self.assertIn("404" if failure == "404" else "network unavailable", result.stderr)
                self.assertTrue(sentinel.exists())

    def test_checksum_mismatch(self):
        self.checksum.write_text("0" * 64 + "  " + self.archive.name + "\n")
        result = self.run_installer()
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("checksum mismatch", result.stderr)
        self.assertFalse(self.app.exists())

    def test_explicit_insecure_override(self):
        self.env["CHECKSUM_FAILURE"] = "404"
        result = self.run_installer("--insecure-skip-checksum")
        self.assert_ok(result)
        self.assertIn("WARNING", result.stdout)

    def test_legacy_release_and_launcher_migration(self):
        # Only the old release asset exists; a pinned install still works and
        # exposes the new public command without modifying the old app.asar.
        self.archive.unlink()
        self.checksum.unlink()
        self.bundle(legacy=True)
        bin_dir = self.home / ".local/bin"
        bin_dir.mkdir(parents=True)
        old_link = bin_dir / "demesne-desktop"
        old_link.symlink_to(self.app / "demesne-desktop")
        result = self.run_installer("--version", "v0.2.1-test", "--no-restart")
        self.assert_ok(result)
        self.assertIn("updated", result.stdout)
        self.assertFalse(old_link.is_symlink())
        self.assertTrue((bin_dir / "demesne").is_file())
        self.assertTrue((self.app / "resources/backend/demesne-host").is_file())
        self.assertTrue((self.app / "resources/backend/demesne-desktop-host").is_file())
        self.assert_ok(self.run_installer("--uninstall"))
        self.assertFalse((bin_dir / "demesne").is_symlink())

    def test_existing_legacy_install_upgrades_to_new_bundle(self):
        self.app.mkdir()
        (self.app / "demesne-desktop").write_text("old app")
        bin_dir = self.home / ".local/bin"
        bin_dir.mkdir(parents=True)
        old_link = bin_dir / "demesne-desktop"
        old_link.symlink_to(self.app / "demesne-desktop")
        result = self.run_installer("--no-restart")
        self.assert_ok(result)
        self.assertIn("updated", result.stdout)
        self.assertTrue((bin_dir / "demesne").is_file())
        self.assertFalse(old_link.is_symlink())
        self.assertTrue((self.app / "resources/backend/demesne-desktop-host").is_file())

    def test_unrelated_legacy_launcher_is_preserved(self):
        bin_dir = self.home / ".local/bin"
        bin_dir.mkdir(parents=True)
        unrelated = bin_dir / "demesne-desktop"
        target = self.root / "another-app"
        target.write_text("not ours")
        unrelated.symlink_to(target)
        self.assert_ok(self.run_installer())
        self.assertEqual(unrelated.resolve(), target)
        self.assert_ok(self.run_installer("--uninstall"))
        self.assertEqual(unrelated.resolve(), target)

    def test_legacy_dangling_launcher_is_removed_on_uninstall(self):
        bin_dir = self.home / ".local/bin"
        bin_dir.mkdir(parents=True)
        old_link = bin_dir / "demesne-desktop"
        old_link.symlink_to(self.app / "demesne-desktop")
        self.assert_ok(self.run_installer("--uninstall"))
        self.assertFalse(old_link.is_symlink())

    def test_checksum_failure_does_not_fall_back_to_legacy(self):
        self.bundle(legacy=True)
        (self.root / "downloads").write_text("")
        self.env["CHECKSUM_FAILURE"] = "404"
        result = self.run_installer()
        self.assertNotEqual(result.returncode, 0)
        self.assertNotIn("demesne-desktop-linux-x64.tar.gz", (self.root / "downloads").read_text())
        self.assertFalse(self.app.exists())

    def test_asset_network_error_never_falls_back(self):
        self.bundle(legacy=True)
        self.env["ASSET_FAILURE"] = "network"
        result = self.run_installer()
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("refusing fallback", result.stderr)
        self.assertNotIn("demesne-desktop-linux-x64.tar.gz", (self.root / "downloads").read_text())
        self.assertFalse(self.app.exists())

    def test_new_launcher_collision_is_preserved(self):
        bin_dir = self.home / ".local/bin"
        bin_dir.mkdir(parents=True)
        launcher = bin_dir / "demesne"
        for symlink in (False, True):
            with self.subTest(symlink=symlink):
                if symlink:
                    target = self.root / "unrelated-command"
                    target.write_text("keep me")
                    launcher.symlink_to(target)
                else:
                    launcher.write_text("keep me")
                result = self.run_installer()
                self.assertNotEqual(result.returncode, 0)
                self.assertIn("not this installation's launcher", result.stderr)
                self.assertEqual(launcher.read_text(), "keep me")
                self.assertFalse(self.app.exists())
                self.assert_ok(self.run_installer("--uninstall"))
                self.assertEqual(launcher.read_text(), "keep me")
                launcher.unlink()

    def test_checksum_mismatch_does_not_fall_back_to_legacy(self):
        self.assert_ok(self.run_installer())
        sentinel = self.app / "existing-install"
        sentinel.write_text("old app")
        self.checksum.write_text("0" * 64 + "  " + self.archive.name)
        self.bundle(legacy=True)
        (self.root / "downloads").write_text("")
        result = self.run_installer()
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("checksum mismatch", result.stderr)
        self.assertNotIn("demesne-desktop-linux-x64.tar.gz", (self.root / "downloads").read_text())
        self.assertTrue(sentinel.exists())

    def test_daemon_ready_on_nondefault_port(self):
        self.running_upgrade("healthy")
        result = self.run_installer()
        self.assert_ok(result)
        self.assertIn("restarted daemon", result.stdout)
        self.assertEqual((self.data / "daemon.pid").read_text().strip(),
                         (self.root / "child.pid").read_text())

    def test_no_restart_keeps_old_daemon(self):
        old = self.running_upgrade("exit")
        result = self.run_installer("--no-restart")
        self.assert_ok(result)
        self.assertIsNone(old.poll())
        self.assertFalse((self.root / "child.pid").exists())
        self.assertEqual((self.data / "daemon.pid").read_text(), str(old.pid))

    def test_daemon_exits_early(self):
        self.running_upgrade("exit")
        result = self.run_installer()
        self.assertNotEqual(result.returncode, 0)
        self.assertNotIn("restarted daemon", result.stdout)
        self.assertIn("fixture startup failed", result.stderr)
        self.assertFalse((self.data / "daemon.pid").exists())

    def test_daemon_never_healthy(self):
        self.running_upgrade("unhealthy")
        result = self.run_installer()
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("failed to become healthy", result.stderr)
        self.assertNotIn("restarted daemon", result.stdout)
        self.assertFalse((self.data / "daemon.pid").exists())

    def fake_bun(self, name, version):
        # Logs who ran it; `bun run` builds the fixture bundle where the
        # installer expects the unpacked Linux app.
        return f'''#!/bin/sh
echo "{name} $*" >>"$FIXTURE_ROOT/bun.log"
case "$1" in
  --version) echo {version} ;;
  run) mkdir -p apps/desktop/release apps/desktop/build
       cp -R "$FIXTURE_ROOT/demesne" apps/desktop/release/linux-unpacked
       cp "$FIXTURE_ROOT/demesne/icon.png" apps/desktop/build/icon.png ;;
esac
'''

    def source_fixture(self, local_bun):
        self.tool("node", "#!/bin/sh\nexit 0\n")
        # A clone of a checkout that pins Bun 1.4.5.
        self.tool("git", '#!/bin/sh\nfor dest; do :; done\nmkdir -p "$dest"\n'
                  'printf \'{\\n  "name": "demesne",\\n  "packageManager": "bun@1.4.5"\\n}\\n\' >"$dest/package.json"\n')
        if local_bun:
            self.tool("bun", self.fake_bun("local", local_bun))
        sums = []
        for target in ("linux-x64", "linux-x64-baseline"):
            archive = self.assets / f"bun-{target}.zip"
            with zipfile.ZipFile(archive, "w") as z:
                z.writestr(zipfile.ZipInfo(f"bun-{target}/bun"), self.fake_bun("fetched", "1.4.5"))
            sums.append(f"{hashlib.sha256(archive.read_bytes()).hexdigest()}  {archive.name}")
        (self.assets / "SHASUMS256.txt").write_text("\n".join(sums) + "\n")

    def bun_runs(self):
        log = self.root / "bun.log"
        lines = log.read_text().splitlines() if log.exists() else []
        return [line for line in lines if not line.endswith(" --version")]

    def test_source_build_fetches_the_bun_the_checkout_pins(self):
        self.source_fixture(local_bun="1.4.0")
        result = self.run_installer("--source")
        self.assert_ok(result)
        self.assertIn("fetching Bun 1.4.5", result.stdout)
        self.assertTrue((self.app / "resources/backend/demesned").is_file())
        self.assertEqual(self.bun_runs(), ["fetched install --frozen-lockfile", "fetched run build:desktop -- --dir"])
        downloads = (self.root / "downloads").read_text().splitlines()
        self.assertEqual(len(downloads), 2)
        self.assertRegex(downloads[0], r"^bun-linux-x64(-baseline)?\.zip$")
        self.assertEqual(downloads[1], "SHASUMS256.txt")

    def test_source_build_uses_an_installed_bun_of_the_pinned_version(self):
        self.source_fixture(local_bun="1.4.5")
        result = self.run_installer("--source")
        self.assert_ok(result)
        self.assertNotIn("fetching Bun", result.stdout)
        self.assertEqual(self.bun_runs(), ["local install --frozen-lockfile", "local run build:desktop -- --dir"])
        self.assertFalse((self.root / "downloads").exists())

    def test_source_build_refuses_a_bun_that_fails_its_checksum(self):
        self.source_fixture(local_bun="1.4.0")
        (self.assets / "SHASUMS256.txt").write_text(
            "".join(f"{'0' * 64}  bun-{target}.zip\n" for target in ("linux-x64", "linux-x64-baseline")))
        result = self.run_installer("--source")
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("checksum mismatch for Bun 1.4.5", result.stderr)
        self.assertFalse(self.app.exists())
        self.assertEqual(self.bun_runs(), [])

    def test_stale_log_is_not_readiness(self):
        self.running_upgrade("silent")
        (self.data / "daemon.log").write_text("demesned old listening on http://127.0.0.1:1/\n")
        result = self.run_installer()
        self.assertNotEqual(result.returncode, 0)
        self.assertNotIn("restarted daemon", result.stdout)
        self.assertFalse((self.data / "daemon.pid").exists())


if __name__ == "__main__":
    unittest.main(verbosity=2)
