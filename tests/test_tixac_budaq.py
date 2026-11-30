"""Tıxac ölçüsünün tarixçəsi oxunmayanda silinmir (kod auditi 2026-11-29).

tixac.yml əvvəlki ölçünü «tixac» budağından oxuyur, tixac.cjs üstünə yeni nöqtəni əlavə edir və budaq məcburi (--force) göndərilir.
Əvvəl oxunmayan fayl «{}» sayılırdı: şəbəkə qısa kəsiləndə skript boşdan başlayırdı və tarix.json (30 saat), hafta.json (8 gün)
silinirdi — «dünən bu saatlarda» müqayisəsi və həftəlik xəbər bunlardandır. arxiv.yml eyni səhvi artıq bağlamışdı.

Burada iş axınının öz «Ölç» addımı yerli «origin» reposu ilə (şəbəkəsiz) işlədilir; node saxtadır (aldığı faylları yazır)."""
import json
import os
import pathlib
import re
import shutil
import subprocess
import tempfile
import textwrap
import unittest

ROOT = pathlib.Path(__file__).resolve().parent.parent
WF = (ROOT / ".github" / "workflows" / "tixac.yml").read_text(encoding="utf-8")


def step(name):
    found = re.search(rf"^      - name: {re.escape(name)}\n(?:(?!      - ).*\n)*?        run: \|\n((?:(?:          .*)?\n)+)", WF, re.M)
    assert found, name
    return textwrap.dedent(found.group(1))


def git(*args, cwd=None):
    run = subprocess.run(["git", *args], cwd=cwd, capture_output=True, text=True, timeout=60,
                         env={**os.environ, "GIT_TERMINAL_PROMPT": "0", "GIT_CONFIG_NOSYSTEM": "1"})
    if run.returncode:
        raise AssertionError(f"git {' '.join(args)}: {run.stderr}")
    return run.stdout.strip()


@unittest.skipUnless(shutil.which("bash") and shutil.which("git"), "bash və git lazımdır")
class MeasureStepTest(unittest.TestCase):
    FILES = {"tixac.json": {"at": "2026-11-28T10:00:00Z"}, "tarix.json": {"snaps": [1, 2, 3]}, "hafta.json": {"days": ["2026-11-27"]}}

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.tmp = pathlib.Path(tmp.name)
        self.bin, self.rt = self.tmp / "bin", self.tmp / "rt"
        for d in (self.bin, self.rt):
            d.mkdir()
        # saxta node: aldığı üç faylın məzmununu bir sətirdə yazır
        (self.bin / "node").write_text('#!/bin/sh\nshift 2\ncat "$@" > "$RUNNER_TEMP/node-gordu"\n', encoding="utf-8")
        (self.bin / "node").chmod(0o755)
        self.origin = self.tmp / "origin.git"
        git("init", "-q", "--bare", str(self.origin))
        seed = self.tmp / "seed"
        git("init", "-q", str(seed))
        (seed / "kod.txt").write_text("kod\n", encoding="utf-8")
        git("add", "-A", cwd=seed)
        git("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "-m", "main", cwd=seed)
        git("push", "-q", str(self.origin), "HEAD:refs/heads/main", cwd=seed)
        self.seed = seed

    def branch(self):
        """«tixac» budağı: üç fayl (iş axınının yazdığı kimi, tarixçəsiz)."""
        out = self.tmp / "out"
        out.mkdir()
        git("init", "-q", str(out))
        for name, doc in self.FILES.items():
            (out / name).write_text(json.dumps(doc), encoding="utf-8")
        git("add", "-A", cwd=out)
        git("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "-m", "ölçü", cwd=out)
        git("push", "-q", "--force", str(self.origin), "HEAD:refs/heads/tixac", cwd=out)

    def run_step(self):
        ws = self.tmp / "ws"
        git("clone", "-q", "--depth", "1", "--branch", "main", "file://" + str(self.origin), str(ws))
        env = {"PATH": f"{self.bin}{os.pathsep}{os.environ['PATH']}", "HOME": str(self.tmp), "RUNNER_TEMP": str(self.rt),
               "GIT_TERMINAL_PROMPT": "0", "GIT_CONFIG_NOSYSTEM": "1"}
        return ws, env

    def seen(self):
        path = self.rt / "node-gordu"
        return path.read_text(encoding="utf-8") if path.exists() else None

    def test_the_previous_measurement_comes_from_the_branch(self):
        self.branch()
        ws, env = self.run_step()
        run = subprocess.run(["bash", "-e", "-c", step("Ölç")], cwd=ws, env=env, capture_output=True, text=True, timeout=120)
        self.assertEqual(run.returncode, 0, run.stdout + run.stderr)
        self.assertEqual(self.seen(), "".join(json.dumps(d) for d in self.FILES.values()), "tixac, tarix, hafta — budaqdakı nüsxələr")

    def test_a_missing_branch_is_the_only_empty_start(self):
        ws, env = self.run_step()
        run = subprocess.run(["bash", "-e", "-c", step("Ölç")], cwd=ws, env=env, capture_output=True, text=True, timeout=120)
        self.assertEqual(run.returncode, 0, run.stdout + run.stderr)
        self.assertEqual(self.seen(), "{}\n{}\n{}\n", "budaq hələ yoxdur: ilk ölçü boşdan başlayır")

    def test_a_branch_that_cannot_be_read_skips_the_measurement(self):
        self.branch()
        ws, env = self.run_step()
        git("remote", "set-url", "origin", "file://" + str(self.tmp / "yoxdur.git"), cwd=ws)   # şəbəkə xətası: repo cavab vermir
        run = subprocess.run(["bash", "-e", "-c", step("Ölç")], cwd=ws, env=env, capture_output=True, text=True, timeout=120)
        self.assertEqual(run.returncode, 1, run.stdout + run.stderr)
        self.assertIn("::error::tixac budağı oxunmadı", run.stdout)
        self.assertIsNone(self.seen(), "ölçü skripti işə düşmür: out/ yaranmır, növbəti addım budağa heç nə göndərmir")
        self.assertIn('[ -f out/tixac.json ] || {', step("«tixac» budağına yaz"))

    def test_no_unread_file_is_ever_replaced_by_an_empty_one_from_the_network(self):
        body = step("Ölç")
        self.assertNotIn("raw.githubusercontent.com", body, "5 dəqiqə köhnə və ya yarımçıq nüsxə ilə başlanmır")
        self.assertNotIn("${{", body, "addımın skriptində ifadə yoxdur (inyeksiya yolu və testdə işlədilə bilməsi)")


class SecretScopeTest(unittest.TestCase):
    def test_the_trial_branch_job_cannot_write_to_the_repository(self):
        """Kod auditi 2026-11-29: feat/tixac-** budağının push-u da «contents: write» açarı ilə işləyirdi. Sınaq ayrı işdir:
        iş axınının ümumi icazəsi (oxu) ilə, açar git ayarında saxlanmadan; yazı icazəsi yalnız main-də ölçən işdədir."""
        self.assertRegex(WF, r"(?m)^permissions:\n  contents: read\n")
        trial, measure = WF[WF.index("\n  yoxla:\n"):WF.index("\n  olc:\n")], WF[WF.index("\n  olc:\n"):]
        self.assertIn("if: github.event_name == 'push'\n", trial)
        self.assertNotIn("contents: write", trial)
        self.assertIn("persist-credentials: false", trial)
        self.assertNotIn("git push", trial)
        self.assertIn("if: github.event_name != 'push' && github.ref == 'refs/heads/main'\n    runs-on", measure, "ölçən iş yalnız main-də")
        self.assertIn("permissions:\n      contents: write", measure)
        self.assertNotIn("--yoxla", measure)

    def test_the_install_step_never_sees_the_api_key(self):
        wf = (ROOT / ".github" / "workflows" / "oz-xeber.yml").read_text(encoding="utf-8")
        install = wf[wf.index("- name: Claude SDK"):wf.index("- name: Nümunələr")]
        self.assertIn("pip install", install)
        self.assertNotIn("ANTHROPIC_API_KEY: ${{", install, "açar paket quraşdırılan addımın mühitində deyil")
        self.assertIn("HAS_KEY: ${{ secrets.ANTHROPIC_API_KEY != '' }}", install)
        self.assertIn("ANTHROPIC_API_KEY: ${{ secrets.ANTHROPIC_API_KEY }}", wf[wf.index("- name: Nümunələr"):], "açar yalnız onu işlədən addımdadır")


if __name__ == "__main__":
    unittest.main()
