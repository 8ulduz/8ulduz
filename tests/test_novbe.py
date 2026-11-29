"""Növbə dəyişməsi: eyni vaxtda yalnız bir iş lenti yazır (qırmızı xətt 1; kod auditi 2026-11-29).

2026-11-29 00:03 (UTC), iş 46200722702: növbəti işi (46204529834) 00:03:24-də başlatdı. O iş 00:04:17-də artıq lenti yazırdı, amma
köhnə iş onu 00:04, 00:05 və 00:06 dövrələrində «görmədi» və 00:06:37-də ikincisini (46204795096) başlatdı; ikinci iş də başlanğıcda
birincini görmədi. İkisi 45 dəqiqə paralel işlədi: hər lentə iki qat sorğu, live budağına iki yazan, main-ə iki qat yazı (iki qat
Pages yayımı). 2026-11-15 – 11-29 arası 420 növbə dəyişməsində 10 dəfə, cəmi 8 saat. Səbəb: hər iki yoxlama GitHub-ın serverdəki
«status=in_progress» süzgəcinə güvənirdi; o siyahı təzə başlamış işi üç dövrə ardıcıl göstərmədi.

Burada pipeline.sh-ın öz funksiyaları işlədilir; gh saxtadır, cavabı real jq ilə süzür (gh-nin --jq-u kimi):
- siyahı süzgəcsiz istənir, budaq və status skriptdə seçilir (saxta gh «--status» görəndə köhnəlmiş, boş siyahı verir);
- köhnə iş yalnız yeni işin dövrə addımı gedəndə çıxır («işləyir» statusu bəs deyil), başladılmış iş gözlənilir, ikincisi başladılmır;
- iki iş yenə paralel qalsa köhnəsi yerini verir, yenisi heç vaxt bu yolla çıxmır."""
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
SH = (ROOT / ".github" / "scripts" / "pipeline.sh").read_text(encoding="utf-8")
WORKFLOW = (ROOT / ".github" / "workflows" / "update.yml").read_text(encoding="utf-8")
ME = 500


def function(name):
    found = re.search(rf"^{name}\(\) \{{[^\n]*\n.*?^\}}\n", SH, re.M | re.S)
    assert found, name
    return found.group(0)


def setting(name):
    return re.search(rf'^{name}="\$\{{{name}:-([^}}]*)\}}"', SH, re.M).group(1)


def iso(ago):
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(time.time() - ago))


def run_row(ident, ago, status="in_progress", branch="main"):
    return {"databaseId": ident, "status": status, "createdAt": iso(ago), "headBranch": branch}


def feed_step(ago, status="in_progress"):
    """İşin addımları GitHub-dakı kimi: dövrə addımı (pipeline.sh) `ago` saniyə əvvəl başlayıb."""
    steps = [{"name": "Set up job", "status": "completed", "startedAt": iso(ago + 20)},
             {"name": setting("FEED_STEP"), "status": status, "startedAt": iso(ago)}]
    return {"jobs": [{"steps": steps}]}


FAKE_GH = r'''
gh_t() {   # saxta gh: $FAKE/runs.json (iş siyahısı), $FAKE/jobs-<id>.json (işin addımları); $FAKE/down varsa şəbəkə xətası
  local expr="" id="" a prev=""
  echo "$*" >> "$FAKE/calls"
  [ -e "$FAKE/down" ] && { echo "gh: context deadline exceeded" >&2; return 1; }
  for a in "$@"; do
    [ "$prev" = "--jq" ] && expr="$a"
    [ "$prev" = "view" ] && id="$a"
    prev="$a"
  done
  case "$1 $2" in
    "run list")
      # GitHub-ın serverdəki status süzgəci təzə işi göstərmir (2026-11-29): süzgəclə soruşan heç nə görmür
      case " $* " in *" --status "*) echo '[]' | jq -r "$expr"; return 0 ;; esac
      jq -r "$expr" "$FAKE/runs.json" ;;
    "run view")
      [ -f "$FAKE/jobs-$id.json" ] || { echo "gh: HTTP 404" >&2; return 1; }
      jq -r "$expr" "$FAKE/jobs-$id.json" ;;
    "workflow run") echo dispatch >> "$FAKE/dispatched" ;;
    *) echo "gh: gözlənilməz əmr: $*" >&2; return 1 ;;
  esac
}
'''

FUNCTIONS = ("update_runs", "another_run_in_charge", "newer_runs", "newer_run_started", "newer_run_pending")


@unittest.skipUnless(shutil.which("bash") and shutil.which("jq") or os.environ.get("GITHUB_ACTIONS"), "bash və jq lazımdır (CI-da həmişə işləyir)")
class HandoffTest(unittest.TestCase):
    def setUp(self):
        self.dir = pathlib.Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.dir, ignore_errors=True)

    def world(self, runs, jobs=None, down=False):
        for old in self.dir.glob("*"):
            old.unlink()
        (self.dir / "runs.json").write_text(json.dumps(runs), encoding="utf-8")
        for ident, doc in (jobs or {}).items():
            (self.dir / f"jobs-{ident}.json").write_text(json.dumps(doc), encoding="utf-8")
        if down:
            (self.dir / "down").touch()

    def sh(self, body):
        """Skript parçası pipeline.sh-ın öz ayarları və funksiyaları ilə; çıxış kodu və çap."""
        head = "set -uo pipefail\n" + "".join(f'{n}="{setting(n)}"\n' for n in ("HANDOFF_AFTER", "HANDOFF_SETTLE", "PENDING_WAIT", "YIELD_AFTER", "FEED_STEP"))
        head += f'BRANCH=main\nRUN_ID={ME}\nRUNS=""\nFAKE="$FAKE_DIR"\nSTATE="$FAKE_DIR"\n' + FAKE_GH + "".join(function(n) for n in FUNCTIONS)
        env = dict(os.environ, FAKE_DIR=str(self.dir))
        run = subprocess.run(["bash", "-c", head + textwrap.dedent(body)], env=env, capture_output=True, text=True, timeout=60)
        for broken in ("syntax error", "command not found", "unbound variable"):
            self.assertNotIn(broken, run.stderr, run.stderr)
        return run.returncode, run.stdout.strip()

    def yes(self, body, why):
        self.assertEqual(self.sh(body)[0], 0, why)

    def no(self, body, why):
        self.assertEqual(self.sh(body)[0], 1, why)

    def calls(self):
        path = self.dir / "calls"
        return path.read_text(encoding="utf-8").splitlines() if path.exists() else []

    # ---------------------------------------------------------------- başlanğıc: başqa iş lenti yeniləyirsə bu iş çıxır
    def test_a_starting_run_sees_a_fresh_run_that_the_server_side_status_filter_hides(self):
        self.world([run_row(ME, 15), run_row(400, 200)])
        self.yes("another_run_in_charge", "3 dəqiqə əvvəl başlamış iş lenti yeniləyir: cron və ya ikinci dispatch çıxmalıdır")
        self.assertTrue(all("--status" not in c for c in self.calls()), "status süzgəci serverdə işlədilmir: " + repr(self.calls()))

    def test_a_starting_run_takes_over_only_from_a_run_that_is_due_for_handoff(self):
        due = int(setting("HANDOFF_AFTER")) - 180
        self.world([run_row(ME, 15), run_row(400, due + 30)])
        self.no("another_run_in_charge", "köhnə işin növbəni vermə vaxtıdır: yeni iş işə başlayır")
        self.world([run_row(ME, 15), run_row(400, due - 30)])
        self.yes("another_run_in_charge", "köhnə işin hələ vaxtı var")
        self.world([run_row(ME, 15), run_row(400, 200, status="completed"), run_row(401, 100, status="queued"), run_row(402, 100, branch="yan-budaq")])
        self.no("another_run_in_charge", "bitmiş, növbədəki və başqa budaqdakı iş lenti yeniləmir")
        self.world([run_row(ME, 15), run_row(400, 200)], down=True)
        self.no("another_run_in_charge", "siyahı alınmasa iş çıxmır: axın dayanmamalıdır")

    # ---------------------------------------------------------------- növbə: köhnə iş nə vaxt çıxır, nə vaxt yenisini başladır
    def handoff(self):
        """Əsas döngünün növbə sətirləri (HANDOFF_AFTER keçəndən sonra hər dövrə)."""
        loop = SH[SH.index("\nwhile :; do\n  began=$SECONDS"):]
        start = loop.index('  if [ "$ran" -ge "$HANDOFF_AFTER" ]; then\n')
        block = loop[start:loop.index("\n  wait_next_cycle", start)]
        return 'PUBLISH_PID=""\nlast_handoff=-9999\nSTART=0\nBRANCH=main\nMAX_RUN=999999\nran=$HANDOFF_AFTER\n' + block + "\necho davam\n"

    def test_the_old_run_leaves_only_when_the_new_run_is_feeding(self):
        settle = int(setting("HANDOFF_SETTLE"))
        self.world([run_row(ME, 2900), run_row(600, 60)], {600: feed_step(settle - 40)})
        code, out = self.sh(self.handoff())
        self.assertEqual((code, out), (0, "davam"), "yeni iş hələ ilk dövrəsindədir: köhnə iş lenti yazmağa davam edir")
        self.assertFalse((self.dir / "dispatched").exists(), "başladılmış iş gözlənilir, ikincisi başladılmır")
        self.world([run_row(ME, 2900), run_row(600, 120)], {600: feed_step(settle + 5)})
        code, out = self.sh(self.handoff())
        self.assertEqual(code, 0)
        self.assertIn("Növbəti iş işləyir, bu iş bitir", out)
        self.assertNotIn("davam", out)

    def test_a_run_still_setting_up_or_about_to_quit_is_not_a_reason_to_leave(self):
        self.world([run_row(ME, 2900), run_row(600, 200)], {600: {"jobs": [{"steps": [{"name": "Set up job", "status": "in_progress", "startedAt": iso(190)}]}]}})
        self.assertEqual(self.sh(self.handoff())[1], "davam", "yeni iş hələ kodu endirir: dövrə addımı başlamayıb")
        self.world([run_row(ME, 2900), run_row(600, 200)], {600: feed_step(150, status="completed")})
        self.assertEqual(self.sh(self.handoff())[1], "davam", "yeni işin dövrə addımı bitib (iş çıxır): lenti yazan yoxdur")
        self.world([run_row(ME, 2900), run_row(600, 200)])
        self.assertEqual(self.sh(self.handoff())[1], "davam", "yeni işin addımları oxunmadı: köhnə iş çıxmır")
        self.world([run_row(ME, 2900), run_row(300, 3000)], {300: feed_step(2990)})
        self.assertEqual(self.sh(self.handoff())[1], "davam", "özündən köhnə iş «növbəti» deyil")

    def test_the_old_run_dispatches_once_and_again_only_when_the_new_run_never_shows_up(self):
        self.world([run_row(ME, 2900)])
        self.assertEqual(self.sh(self.handoff())[1], "davam")
        self.assertEqual((self.dir / "dispatched").read_text().count("dispatch"), 1, "növbəti iş başladılır")
        self.world([run_row(ME, 2900), run_row(600, 30, status="queued")])
        self.sh(self.handoff())
        self.assertFalse((self.dir / "dispatched").exists(), "növbədəki təzə iş gözlənilir")
        stale = int(setting("PENDING_WAIT")) + 30
        self.world([run_row(ME, 2900), run_row(600, stale, status="queued")])
        self.sh(self.handoff())
        self.assertTrue((self.dir / "dispatched").exists(), "iş 5 dəqiqə növbədən çıxmırsa yenisi başladılır")
        self.world([run_row(ME, 2900), run_row(600, 30, status="completed")])
        self.sh(self.handoff())
        self.assertTrue((self.dir / "dispatched").exists(), "başladılan iş dərhal bitibsə yenisi başladılır")
        self.world([run_row(ME, 2900)], down=True)
        self.assertEqual(self.sh(self.handoff())[1].splitlines()[-1], "davam", "GitHub cavab vermirsə iş lenti yazmağa davam edir")

    def test_the_night_of_2026_11_29_ends_with_one_run(self):
        """00:04–00:06 dövrələri: yeni iş (A) artıq lenti yazır, serverin status süzgəci onu göstərmir. Köhnə iş ikincisini başlatmır."""
        settle = int(setting("HANDOFF_SETTLE"))
        self.world([run_row(ME, 2880), run_row(600, 55)], {600: feed_step(41)})   # 00:04:19 — A-nın dövrə addımı 41 saniyədir gedir
        self.assertEqual(self.sh(self.handoff())[1], "davam")
        self.assertFalse((self.dir / "dispatched").exists(), "00:04: ikinci iş başladılmır")
        self.world([run_row(ME, 2940), run_row(600, 113)], {600: feed_step(max(99, settle))})   # 00:05:17
        self.assertIn("bu iş bitir", self.sh(self.handoff())[1])
        self.assertFalse((self.dir / "dispatched").exists(), "00:05: köhnə iş çıxır, ikinci iş heç vaxt başlamır")
        self.assertTrue(all("--status" not in c for c in self.calls()))

    # ---------------------------------------------------------------- iki iş paralel qalıbsa köhnəsi yerini verir
    def watch(self):
        """yield_watch-ın bir yoxlaması (gözləmə yoxdur)."""
        body = function("yield_watch")
        self.assertIn('while sleep "$YIELD_EVERY"; do', body)
        return body.replace('while sleep "$YIELD_EVERY"; do', "for _ in 1; do") + '\nyield_watch\n[ -e "$STATE/yerini-ver" ]\n'

    def test_a_parallel_older_run_yields_and_the_newer_one_never_does(self):
        after = int(setting("YIELD_AFTER"))
        self.world([run_row(ME, 900), run_row(600, after + 80)], {600: feed_step(after + 20)})
        self.yes(self.watch(), "yeni işin dövrəsi 4 dəqiqədir gedir: köhnə iş yerini verir (yeni kodla başladılan iş də belə qalib gəlir)")
        self.world([run_row(ME, 900), run_row(600, after + 80)], {600: feed_step(after - 60)})
        self.no(self.watch(), "yeni iş hələ təzədir: cron işi də 20 saniyə «işləyir» görünür, ona yer verilmir")
        self.world([run_row(ME, 900), run_row(300, 2000)], {300: feed_step(1990)})
        self.no(self.watch(), "özündən köhnə işə yer verilmir: ikisi birdən çıxa bilməz")
        self.world([run_row(ME, 900), run_row(600, after + 80)], {600: feed_step(after + 20)}, down=True)
        self.no(self.watch(), "siyahı alınmasa iş çıxmır")

    def test_the_main_loop_obeys_the_watch_before_the_handoff_window(self):
        loop = SH[SH.index("\nwhile :; do\n  began=$SECONDS"):]
        gate = loop.index('if [ -e "$STATE/yerini-ver" ]; then')
        self.assertLess(loop.index("push_live"), gate, "dövrə yazılandan sonra")
        self.assertLess(gate, loop.index('if [ "$ran" -ge "$HANDOFF_AFTER" ]; then'), "növbə vaxtını gözləmədən")
        block = loop[gate:loop.index("\n  fi\n", gate)]
        self.assertIn('wait "$PUBLISH_PID"', block, "gedən main yazısı yarımçıq qalmır")
        self.assertIn("exit 0", block)
        start = SH[SH.index("# --------------------------------------------------------------------- başlanğıc"):]
        self.assertIn("yield_watch &\nYIELD_PID=$!", start, "nəzarət arxa plandadır: xəbər dövrəsi sorğunu gözləmir")
        self.assertIn('[ -n "$YIELD_PID" ] && kill "$YIELD_PID"', function("cleanup"))
        self.assertGreater(int(setting("YIELD_AFTER")), 120, "cron işi və açılan iş ilə qarışmasın")

    def test_the_step_name_and_the_rollout_use_the_same_unfiltered_view(self):
        self.assertIn(f"- name: {setting('FEED_STEP')}\n", WORKFLOW, "pipeline.sh-ın tanıdığı addım adı update.yml-dakı addımdır")
        for name in ("another_run_in_charge", "newer_run_started", "newer_run_pending", "update_runs", "yield_watch"):
            self.assertNotIn("--status", function(name))
        rollout = (ROOT / ".github" / "scripts" / "finish_rollout.py").read_text(encoding="utf-8")
        self.assertNotIn("status=in_progress", rollout, "yeni kodun işi köhnə işi serverin köhnəlmiş süzgəci ilə axtarmır")
        self.assertIn('row.get("status") in ("queued", "in_progress")', rollout, "seçim skriptdədir")


if __name__ == "__main__":
    unittest.main()
