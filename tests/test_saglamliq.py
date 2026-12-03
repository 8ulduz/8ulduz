"""Nəzarətçinin sağlamlıq yoxlamaları (2026-12-03 auditi, docs/proses-xeritesi.md boşluq 1 və 9).

- «GitHub vəziyyəti»: 2026-12-02 16:26–19:12 Actions insidentində işlər növbədə qaldı, keş yazılmadı, video növbəsinin görünüşü köhnəldi —
  heç kim xəbər tutmadı. İndi githubstatus.com oxunur: Actions normal deyilsə «[sağlamlıq] GitHub Actions insidenti» issue-su açılır,
  qayıdanda özü bağlanır; insident vaxtı növbədəki xəbər işi ilişmiş sayılmır.
- «Telegram botunu başlat»: bot (izle.yml) yalnız cron-a bağlı idi, cron isə 7 gündə 18 dəfə işləmişdi. İndi nəzarətçi onu başladır."""
import json
import os
import pathlib
import re
import shutil
import subprocess
import tempfile
import textwrap
import time
import unittest

ROOT = pathlib.Path(__file__).resolve().parent.parent
WD = (ROOT / ".github" / "workflows" / "watchdog.yml").read_text(encoding="utf-8")


def step(name):
    found = re.search(rf"^      - name: {re.escape(name)}\n((?:(?!      - ).*\n)*?)        run: \|\n((?:(?:          .*)?\n)+)", WD, re.M)
    assert found, name
    return found.group(1), textwrap.dedent(found.group(2))


def ago(seconds):
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(time.time() - seconds))


FAKE = r'''
gh() {
  local expr="" a prev=""
  echo "$*" >> "$FAKE/calls"
  [ -e "$FAKE/down" ] && return 1
  for a in "$@"; do [ "$prev" = "--jq" ] && expr="$a"; prev="$a"; done
  case "$1 $2" in
    "run list") jq -r "$expr" "$FAKE/runs.json" ;;
    "issue list") jq -r "$expr" "$FAKE/issues.json" ;;
    "issue create") echo "create $4" >> "$FAKE/issues" ;;
    "issue close") echo "close $3 $5" >> "$FAKE/issues" ;;
    "workflow run") echo "$*" >> "$FAKE/dispatched" ;;
    *) echo "gh: gözlənilməz əmr: $*" >&2; return 1 ;;
  esac
}
curl() { [ -e "$FAKE/status.json" ] && cat "$FAKE/status.json" || return 22; }
'''


def summary(actions="operational", incidents=()):
    return {"components": [{"name": "Git Operations", "status": "operational"}, {"name": "Actions", "status": actions},
                           {"name": "Pages", "status": "operational"}], "incidents": list(incidents)}


@unittest.skipUnless(shutil.which("bash") and shutil.which("jq") or os.environ.get("GITHUB_ACTIONS"), "bash və jq lazımdır (CI-da həmişə işləyir)")
class HealthTest(unittest.TestCase):
    def setUp(self):
        self.dir = pathlib.Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.dir, ignore_errors=True)

    def world(self, status=None, issues=(), runs=(), *flags):
        for old in self.dir.glob("*"):
            old.unlink()
        if status is not None:
            (self.dir / "status.json").write_text(json.dumps(status), encoding="utf-8")
        (self.dir / "issues.json").write_text(json.dumps(list(issues)), encoding="utf-8")
        (self.dir / "runs.json").write_text(json.dumps(list(runs)), encoding="utf-8")
        (self.dir / "out").write_text("", encoding="utf-8")
        for flag in flags:
            (self.dir / flag).touch()

    def run_step(self, name):
        _, script = step(name)
        run = subprocess.run(["bash", "-c", 'FAKE="$D"\n' + FAKE + script], capture_output=True, text=True, timeout=60,
                             env=dict(os.environ, D=str(self.dir), GITHUB_OUTPUT=str(self.dir / "out")))
        for broken in ("syntax error", "command not found", "unbound variable", "gözlənilməz əmr"):
            self.assertNotIn(broken, run.stderr, run.stderr)
        self.assertEqual(run.returncode, 0, run.stderr)
        return run.stdout

    def lines(self, name):
        p = self.dir / name
        return p.read_text(encoding="utf-8").splitlines() if p.exists() else []

    # ---------------------------------------------------------------- GitHub vəziyyəti
    def test_an_actions_incident_opens_one_health_issue_and_relaxes_the_queue_rule(self):
        TITLE = "[sağlamlıq] GitHub Actions insidenti"
        self.world(summary("partial_outage"))
        out = self.run_step("GitHub vəziyyəti")
        self.assertIn("insident=1", self.lines("out"))
        self.assertEqual(self.lines("issues"), [f"create {TITLE}"])
        self.assertIn("::warning::GitHub Actions normal deyil (partial_outage)", out)
        inc = {"name": "Disruption with some GitHub services", "status": "investigating", "impact": "minor", "components": [{"name": "Actions"}]}
        self.world(summary("operational", [inc]), [{"number": 31, "title": TITLE}])
        out = self.run_step("GitHub vəziyyəti")
        self.assertIn("insident=1", self.lines("out"), "komponent normal görünür, amma Actions-a aid açıq insident var")
        self.assertEqual(self.lines("issues"), [], "açıq issue var: ikincisi açılmır")
        self.assertIn("Disruption with some GitHub services (minor, investigating)", out)
        named = {"name": "Incident with Actions", "status": "identified", "impact": "major", "components": []}
        self.world(summary("operational", [named]))
        self.run_step("GitHub vəziyyəti")
        self.assertIn("insident=1", self.lines("out"), "insidentin adında Actions")

    def test_other_incidents_and_a_healthy_actions_close_the_issue(self):
        TITLE = "[sağlamlıq] GitHub Actions insidenti"
        pages = {"name": "Incident with Pages", "status": "investigating", "impact": "minor", "components": [{"name": "Pages"}]}
        done = {"name": "Incident with Actions", "status": "resolved", "impact": "major", "components": [{"name": "Actions"}]}
        self.world(summary("operational", [pages, done]), [{"number": 31, "title": TITLE}, {"number": 32, "title": "Sayt yenilənmir"}])
        self.run_step("GitHub vəziyyəti")
        self.assertEqual(self.lines("out"), [], "Actions-a aid olmayan və həll olunmuş insident sayılmır")
        self.assertEqual(self.lines("issues"), ["close 31 GitHub Actions normala qayıtdı (komponent: operational)."])
        self.world(summary())
        self.run_step("GitHub vəziyyəti")
        self.assertEqual((self.lines("out"), self.lines("issues")), ([], []))

    def test_an_unreadable_status_page_changes_nothing(self):
        self.world(None)
        out = self.run_step("GitHub vəziyyəti")
        self.assertIn("githubstatus.com oxunmadı", out)
        self.assertEqual((self.lines("out"), self.lines("issues"), self.lines("calls")), ([], [], []))

    def test_the_status_check_runs_first_never_blocks_the_chain_and_uses_no_github_api(self):
        steps = re.findall(r"(?m)^      - name: (.+)$", WD)
        self.assertEqual(steps[0], "GitHub vəziyyəti")
        head, script = step("GitHub vəziyyəti")
        self.assertIn("id: github", head)
        self.assertIn("continue-on-error: true", head, "düşsə də zəncir davam edir")
        self.assertIn("https://www.githubstatus.com/api/v2/summary.json", script)
        self.assertNotIn("gh api", script, "status səhifəsi GitHub API-yə sayılmır")

    # ---------------------------------------------------------------- Telegram botu
    def test_the_watchdog_keeps_the_telegram_bot_running(self):
        go = ["workflow run izle.yml --ref main"]
        for runs, want, why in [
            ([], go, "heç iş yoxdur"),
            ([{"status": "completed", "createdAt": ago(4000)}], go, "son iş bitib"),
            ([{"status": "in_progress", "createdAt": ago(2400)}], [], "bot işləyir"),
            ([{"status": "queued", "createdAt": ago(120)}], [], "təzə növbə"),
            ([{"status": "queued", "createdAt": ago(1200)}], go, "20 dəqiqə növbədə — ilişib"),
        ]:
            self.world(summary(), (), runs)
            self.run_step("Telegram botunu başlat")
            self.assertEqual(self.lines("dispatched"), want, why)
        self.world(summary(), (), [], "down")
        self.run_step("Telegram botunu başlat")
        self.assertEqual(self.lines("dispatched"), [], "siyahı alınmasa heç nə (növbəti yoxlamada)")

    def test_the_bot_step_has_a_switch_and_follows_the_api_budget(self):
        head, _ = step("Telegram botunu başlat")
        self.assertIn("(vars.IZLE || '1') != '0'", head)
        self.assertIn("steps.budce.outputs.sinif2 != '0'", head, "API büdcəsi azdırsa (sinif 2) başladılmır")
        self.assertIn("!cancelled()", head)
        steps = re.findall(r"(?m)^      - name: (.+)$", WD)
        self.assertEqual(steps[-1], "Növbəti yoxlamanı başlat", "zəncirin son addımı yerində qalır")


if __name__ == "__main__":
    unittest.main()
