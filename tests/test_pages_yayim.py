"""Saytın yayımı öz Actions işimizlə (pages.yml; sahib 2026-11-29: «Bəli, başla»).

GitHub Pages-in köhnə («legacy») rejimində saatda 10 qurulma həddi var, sayt isə saatda 26-dək qurulurdu. Öz işimizlə yayımda:
- kökdəki hər fayl və qovluq ya saytındır, ya da artefaktdan çıxarılır — üçüncü hal yoxdur (yeni ad bu testdə qərar tələb edir);
- nöqtə ilə başlayan .well-known/ artefakta düşür (rəsmi action onu susmaya görə atır);
- yalnız bir yayım gedir, növbədə sonuncu qalır, gedən yayım kəsilmir; açarlar minimal, action-lar SHA ilə bərkidilib;
- «Xəbərlər yeniləndi» commit-i GITHUB_TOKEN ilədir və «on: push» işini işə salmır: yayımı pipeline.sh özü çağırır, arxa planda."""
import fnmatch
import os
import pathlib
import re
import shutil
import subprocess
import tempfile
import textwrap
import unittest

ROOT = pathlib.Path(__file__).resolve().parent.parent
WF = (ROOT / ".github" / "workflows" / "pages.yml").read_text(encoding="utf-8")
SH = (ROOT / ".github" / "scripts" / "pipeline.sh").read_text(encoding="utf-8")
WATCHDOG = (ROOT / ".github" / "workflows" / "watchdog.yml").read_text(encoding="utf-8")

# Saytın kökü: oxucuya və axtarış sistemlərinə gedən hər şey. Yeni ad əlavə edəndə buraya (sayt) və ya iş faylının «rm» sətrinə yazın.
SITE_DIRS = {"assets", "bolme", "data", "haqqinda", "icmal", "idare", "idman", "ig", "mexfilik", "rayon", "sertler", "x", "xeber", ".well-known"}
SITE_FILES = ("*.html", "*.xml", "*.txt", "*.webmanifest", "CNAME", "sw.js", ".nojekyll")
LOCAL_ONLY = {".git", ".github", ".cache", ".lkg", ".izle", "__pycache__", "node_modules", ".pytest_cache"}   # .github-ı artefakt addımı çıxarır, qalanı repoda yoxdur


def step(name):
    found = re.search(rf"^      - name: {re.escape(name)}\n(?:(?!      - ).*\n)*?        run: \|\n((?:(?:          .*)?\n)+)", WF, re.M)
    assert found, name
    return textwrap.dedent(found.group(1))


def removed_patterns():
    line = next(l for l in step("Saytın faylları").splitlines() if l.startswith("rm -rf -- "))
    return [p.removeprefix("./") for p in line.removeprefix("rm -rf -- ").split()]


class ArtifactTest(unittest.TestCase):
    def test_every_root_entry_is_either_site_or_removed(self):
        removed = removed_patterns()
        for name in sorted(os.listdir(ROOT)):
            if name in LOCAL_ONLY:
                continue
            site = name in SITE_DIRS if (ROOT / name).is_dir() else any(fnmatch.fnmatch(name, p) for p in SITE_FILES)
            gone = any(fnmatch.fnmatch(name, p) for p in removed)
            self.assertNotEqual(site, gone, f"«{name}»: ya saytın faylıdır (test siyahısı), ya da artefaktdan çıxarılır (pages.yml) — indi {'hər ikisi' if site else 'heç biri'}")
        for must in ("index.html", "404.html", "CNAME", "sw.js", "feed.xml", "robots.txt", "sitemap.xml", "manifest.webmanifest", ".nojekyll"):
            self.assertTrue((ROOT / must).exists(), must)
            self.assertFalse(any(fnmatch.fnmatch(must, p) for p in removed), must)
        for gone in ("tests", "docs", "android", "ios", "updater.py", "content_policy.py", "oz_x.json", "AGENTS.md", ".claude", ".cursor"):
            self.assertTrue(any(fnmatch.fnmatch(gone, p) for p in removed), f"«{gone}» sayta getmir")

    @unittest.skipUnless(shutil.which("bash") and shutil.which("tar"), "bash və tar lazımdır")
    def test_the_archive_keeps_the_site_and_the_well_known_folder_and_drops_the_rest(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = pathlib.Path(tmp)
            keep = ["index.html", "404.html", "CNAME", ".nojekyll", "sw.js", "feed.xml", ".well-known/assetlinks.json", ".well-known/security.txt",
                    "assets/app.min.js", "data/news.json", "xeber/0123456789abcdef/index.html", "x/0123456789abcdef.html", "bolme/gundem/index.html"]
            drop = ["updater.py", "oz_x.py", "oz_x.json", "README.md", "AGENTS.md", "CLAUDE.md", ".gitignore", "tests/test_x.py", "docs/a.md", "android/a.kt",
                    "ios/a.swift", ".claude/x.json", ".cursor/rules/8ulduz-video.mdc", ".github/workflows/update.yml", ".git/HEAD"]
            for name in keep + drop:
                (root / name).parent.mkdir(parents=True, exist_ok=True)
                (root / name).write_text("x", encoding="utf-8")
            run = subprocess.run(["bash", "-e", "-c", step("Saytın faylları")], cwd=root, capture_output=True, text=True, timeout=60)
            self.assertEqual(run.returncode, 0, run.stderr)
            # rəsmi artefakt addımının arxivi (actions/upload-pages-artifact v5, include-hidden-files: true): .git və .github həmişə çıxır
            self.assertIn("include-hidden-files: true", WF, "susmaya görə nöqtə ilə başlayan .well-known/ artefakta düşmür")
            tar = subprocess.run(["tar", "--dereference", "--hard-dereference", "--directory", str(root), "-cf", str(root.parent / (root.name + ".tar")),
                                  "--exclude=.git", "--exclude=.github", "."], capture_output=True, text=True, timeout=60)
            self.assertEqual(tar.returncode, 0, tar.stderr)
            names = subprocess.run(["tar", "-tf", str(root.parent / (root.name + ".tar"))], capture_output=True, text=True).stdout.split()
            os.unlink(root.parent / (root.name + ".tar"))
            got = {n.removeprefix("./") for n in names if not n.endswith("/")}
        self.assertEqual(got, set(keep))


class WorkflowTest(unittest.TestCase):
    def test_actions_are_pinned_and_the_token_is_minimal(self):
        uses = re.findall(r"uses: (\S+)", WF)
        self.assertEqual(sorted(u.split("@")[0] for u in uses), ["actions/checkout", "actions/deploy-pages", "actions/deploy-pages", "actions/upload-pages-artifact"])
        for u in uses:
            self.assertRegex(u, r"@[0-9a-f]{40}$", u)
        self.assertRegex(WF, r"(?m)^permissions:\n  contents: read\n  pages: write\n  id-token: write\n\n")
        self.assertEqual(len(re.findall(r"(?m)^\s*permissions:", WF)), 1, "iş səviyyəsində əlavə icazə yoxdur")
        self.assertIn("persist-credentials: false", WF)

    def test_only_one_deploy_runs_and_only_the_latest_waits(self):
        self.assertRegex(WF, r"(?m)^concurrency:\n  group: pages\n  cancel-in-progress: false\n")
        self.assertIn("ref: main", WF, "növbədə gözləmiş iş köhnə commit-i yox, main-in son vəziyyətini yayımlayır")
        self.assertLess(int(re.search(r"timeout-minutes: (\d+)", WF).group(1)), 10, "Pages yerləşdirməsi 10 dəqiqədə vaxtı bitir")
        self.assertIn("if: github.ref == 'refs/heads/main'", WF)

    def test_it_runs_on_merges_and_on_the_news_job_dispatch(self):
        self.assertRegex(WF, r"(?m)^on:\n  push:\n    branches: \[main\]\n  workflow_dispatch:\n")
        publish = SH[SH.index("\npublish_main() {"):SH.index("\n}\n", SH.index("\npublish_main() {"))]
        call = 'gh_t workflow run pages.yml --ref "$BRANCH"'
        self.assertIn(call, publish, "GITHUB_TOKEN ilə push «on: push» işini işə salmır: yayımı xəbər işi çağırır")
        line = next(l for l in publish.splitlines() if call in l)
        self.assertTrue(line.strip().startswith("(") and line.rstrip().endswith(") &"), "arxa planda: xəbər dövrəsi və main yazısı gözləmir")
        self.assertLess(publish.index('push -q origin "HEAD:$BRANCH"'), publish.index(call), "yalnız uğurlu push-dan sonra")
        loop = SH[SH.index("\nwhile :; do\n  began=$SECONDS"):]
        self.assertNotIn("pages.yml", loop, "sürətli dövrəyə iş əlavə olunmur (qırmızı xətt 1)")
        self.assertNotIn("live", WF.split("\non:\n")[1], "dəqiqəlik lent (live budağı) bu işə aid deyil")

    def test_legacy_mode_deploys_nothing_and_the_rollback_is_written_down(self):
        script = step("Pages rejimi")
        self.assertIn('if [ "$tip" != legacy ] && [ -z "$SINAQ" ]; then echo "yayimla=1"', script)
        self.assertIn("if: steps.rejim.outputs.yayimla", WF)
        self.assertIn("gh api -X PUT repos/8ulduz/8ulduz/pages -f build_type=legacy -f 'source[branch]=main' -f 'source[path]=/'", WF)
        doc = (ROOT / "docs" / "qirmizi-xetler.md").read_text(encoding="utf-8")
        self.assertIn("build_type=legacy", doc, "geri qaytarma əmri sənəddədir")
        self.assertIn("pages.yml", doc)

    def test_a_deploy_that_fails_is_tried_once_more(self):
        """2026-11-29 08:01 UTC, keçiddən sonrakı üçüncü yayım: deploy-pages arxivi yükləmədən 0,4 s sonra siyahıda tapmadı
        («Found 0 artifact(s)»), yayım düşdü və sayt 10 dəqiqə əvvəlki yayımda qaldı. Arxiv siyahıda görünənədək gözlənilir,
        yayım yenə də düşsə bir dəfə də cəhd olunur; ikinci cəhd də düşsə iş qırmızıdır."""
        deploys = re.findall(r"(?m)^      - name: (Yayımla[^\n]*)\n((?:(?!      - ).*\n)*)", WF)
        self.assertEqual([name for name, _ in deploys], ["Yayımla", "Yayımla (təkrar)"])
        first, again = deploys[0][1], deploys[1][1]
        self.assertIn("continue-on-error: true", first)
        self.assertNotIn("continue-on-error", again, "ikinci cəhd də düşsə iş qırmızıdır")
        cond = "if: steps.rejim.outputs.yayimla && steps.yayimla.outcome == 'failure'"
        self.assertIn(cond, again)
        self.assertEqual(WF.count(cond), 2, "gözləmə və təkrar cəhd; köhnə rejimdə heç biri işləmir")
        self.assertEqual(len(set(re.findall(r"actions/deploy-pages@(\S+)", WF))), 1, "hər iki cəhd eyni bərkidilmiş action-dır")
        self.assertIn("steps.yayimla.outputs.page_url || steps.tekrar.outputs.page_url", WF)
        wait = step("Arxiv siyahıdadır")
        self.assertIn("actions/runs/$GITHUB_RUN_ID/artifacts?name=github-pages", wait)
        self.assertIn("|| break", wait, "siyahı oxunmasa gözləmirik: yayım gecikmir")
        self.assertLess(WF.index("upload-pages-artifact@"), WF.index("- name: Arxiv siyahıdadır"))
        self.assertLess(WF.index("- name: Arxiv siyahıdadır"), WF.index("- name: Yayımla\n"))

    @unittest.skipUnless(shutil.which("bash"), "bash lazımdır")
    def test_the_wait_for_the_archive_never_fails_and_stops_as_soon_as_it_is_listed(self):
        with tempfile.TemporaryDirectory() as tmp:
            fake = pathlib.Path(tmp) / "gh"
            fake.write_text('#!/bin/sh\nn=$(cat "$SAY" 2>/dev/null || echo 0); n=$((n + 1)); echo "$n" > "$SAY"\n'
                            'case "$NECE" in xeta) exit 1 ;; gec) [ "$n" -ge 3 ] && echo 1 || echo 0 ;; *) echo 1 ;; esac\n', encoding="utf-8")
            fake.chmod(0o755)
            sleep = pathlib.Path(tmp) / "sleep"
            sleep.write_text("#!/bin/sh\nexit 0\n", encoding="utf-8")
            sleep.chmod(0o755)
            for how, calls in (("derhal", 1), ("gec", 3), ("xeta", 1)):
                count = pathlib.Path(tmp) / ("say-" + how)
                env = {**os.environ, "PATH": tmp + os.pathsep + os.environ["PATH"], "NECE": how, "SAY": str(count),
                       "GITHUB_REPOSITORY": "8ulduz/8ulduz", "GITHUB_RUN_ID": "1"}
                run = subprocess.run(["bash", "-e", "-c", step("Arxiv siyahıdadır")], env=env, capture_output=True, text=True, timeout=60)
                self.assertEqual(run.returncode, 0, how + ": " + run.stderr)
                self.assertEqual(int(count.read_text()), calls, how)

    def test_the_watchdog_asks_the_right_side_for_a_new_deploy(self):
        self.assertIn('gh workflow run pages.yml --ref main', WATCHDOG)
        self.assertIn('gh api -X POST "repos/$GH_REPO/pages/builds"', WATCHDOG, "köhnə rejimdə əvvəlki kimi")
        self.assertEqual(WATCHDOG.count("rebuild"), 3, "bir tərif, iki çağırış: ilişmiş yayım və köhnəlmiş sayt")


if __name__ == "__main__":
    unittest.main()
