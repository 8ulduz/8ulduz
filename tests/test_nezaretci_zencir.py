"""Nəzarətçi (watchdog.yml) cədvəldən asılı deyil: zəncirdir, xəbər işi ilə bir-birini yoxlayır (qırmızı xətt 1; kod auditi 2026-11-29).

Ölçü, 2026-11-22 10:00 – 11-29 10:00 UTC: nəzarətçi 5 dəqiqədən bir işləməli idi (gündə 288), 7 gündə cəmi 43 dəfə işləyib —
orta ara 229, median 166, ən uzunu 610 dəqiqə. Səbəb: GitHub bu reponun cədvəlini gündə ~3 dəfə işə salır (20 iş), «workflow_run»
isə yalnız botun başlatmadığı yeniləmə işləri bitəndə yaranır (23 iş; zəncirin 215 işi bot dispatch-idir). Həmin 7 gündə xəbər
zənciri özü qırılmayıb (heç bir işin işləmədiyi boşluq 0), yəni nəzarətçi lazım olmayıb — amma lazım olsaydı (runner birdən
ölsə, son addım işləməsə) xəbər orta hesabla ~2, ən pis halda 10 saat köhnə qalardı.

Həll açarsızdır və kənar cədvəl tələb etmir:
- nəzarətçi hər yoxlamadan sonra NEXT_AFTER saniyə gözləyib növbətisini özü başladır; yoxlamalar düşsə də;
- növbədə artıq nəzarətçi varsa ikincisi başladılmır (zəncir təkdir);
- zəncir qırılsa xəbər işi onu arxa planda, WATCHDOG_EVERY saniyədən bir yoxlayıb yenidən başladır (sürətli dövrəyə sorğu
  əlavə olunmur); xəbər işi dayansa nəzarətçinin birinci addımı onu başladır;
- cədvəl və «workflow_run» ehtiyat qalır."""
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
WD = (ROOT / ".github" / "workflows" / "watchdog.yml").read_text(encoding="utf-8")
UPDATE = (ROOT / ".github" / "workflows" / "update.yml").read_text(encoding="utf-8")
CHAIN = "Növbəti yoxlamanı başlat"
ME = 500


def function(name):
    found = re.search(rf"^{name}\(\) \{{[^\n]*\n.*?^\}}\n", SH, re.M | re.S)
    assert found, name
    return found.group(0)


def setting(name):
    return re.search(rf'^{name}="\$\{{{name}:-([^}}]*)\}}"', SH, re.M).group(1)


def step(name, text=WD):
    found = re.search(rf"^      - name: {re.escape(name)}\n((?:(?!      - ).*\n)*?)        run: \|\n((?:(?:          .*)?\n)+)", text, re.M)
    assert found, name
    return found.group(1), textwrap.dedent(found.group(2))


def row(ident, status="in_progress", **extra):
    return {"databaseId": ident, "status": status, **extra}


FAKE_GH = r'''
gh() {   # saxta gh: $FAKE/runs.json (nəzarətçi işləri, real jq ilə süzülür); $FAKE/down — şəbəkə xətası; $FAKE/nodispatch — dispatch alınmır
  local expr="" a prev=""
  echo "$*" >> "$FAKE/calls"
  [ -e "$FAKE/down" ] && { echo "gh: context deadline exceeded" >&2; return 1; }
  for a in "$@"; do
    [ "$prev" = "--jq" ] && expr="$a"
    prev="$a"
  done
  case "$1 $2" in
    "run list") jq -r "$expr" "$FAKE/runs.json" ;;
    "api rate_limit") echo "900/1000" ;;
    "workflow run") [ -e "$FAKE/nodispatch" ] && return 1; echo "$*" >> "$FAKE/dispatched" ;;
    "run cancel") echo "$*" >> "$FAKE/cancelled" ;;
    *) echo "gh: gözlənilməz əmr: $*" >&2; return 1 ;;
  esac
}
gh_t() { gh "$@"; }
# $FAKE/after.json: gözləmədən sonra işlərin siyahısı (gözləyərkən başqa iş başladı)
sleep() { echo "$1" >> "$FAKE/slept"; [ -e "$FAKE/after.json" ] && mv "$FAKE/after.json" "$FAKE/runs.json"; return 0; }
timeout() { while [ "${1#-}" != "$1" ]; do shift 2; done; shift; "$@"; }   # «timeout -k 5 20 gh …»: gh funksiyadır
'''


def ago(seconds):
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(time.time() - seconds))


@unittest.skipUnless(shutil.which("bash") and shutil.which("jq") or os.environ.get("GITHUB_ACTIONS"), "bash və jq lazımdır (CI-da həmişə işləyir)")
class ChainTest(unittest.TestCase):
    def setUp(self):
        self.dir = pathlib.Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.dir, ignore_errors=True)

    def world(self, runs, *flags):
        for old in self.dir.glob("*"):
            old.unlink()
        (self.dir / "runs.json").write_text(json.dumps(runs), encoding="utf-8")
        for flag in flags:
            (self.dir / flag).touch()

    def sh(self, body, **env):
        run = subprocess.run(["bash", "-c", 'FAKE="$FAKE_DIR"\n' + FAKE_GH + body], env=dict(os.environ, FAKE_DIR=str(self.dir), **env),
                             capture_output=True, text=True, timeout=60)
        for broken in ("syntax error", "command not found", "unbound variable", "gözlənilməz əmr"):
            self.assertNotIn(broken, run.stderr, run.stderr)
        return run.returncode, run.stdout

    def lines(self, name):
        path = self.dir / name
        return path.read_text(encoding="utf-8").splitlines() if path.exists() else []

    # ---------------------------------------------------------------- nəzarətçinin son addımı: növbəti yoxlama
    def chain(self):
        head, script = step(CHAIN)
        wait = re.search(r"NEXT_AFTER: (\d+)", head).group(1)
        return self.sh(script, GITHUB_RUN_ID=str(ME), NEXT_AFTER=wait), wait

    def test_the_watchdog_waits_and_then_starts_the_next_check_itself(self):
        self.world([row(ME), row(400, "completed"), row(300, "completed")])
        (code, out), wait = self.chain()
        self.assertEqual(code, 0, out)
        self.assertEqual(self.lines("dispatched"), ["workflow run watchdog.yml --ref main"])
        self.assertEqual(self.lines("slept"), [wait], "əvvəl gözləyir, sonra bir dəfə başladır")
        self.assertTrue(all("--status" not in c for c in self.lines("calls")), "serverin status süzgəci təzə işi gizlədir: süzgəc skriptdədir")

    def test_a_second_chain_is_never_started(self):
        for waiting in ("queued", "pending", "waiting", "in_progress"):
            self.world([row(600, waiting), row(ME), row(400, "completed")])
            (code, out), _ = self.chain()
            self.assertEqual(code, 0, out)
            self.assertEqual(self.lines("dispatched"), [], f"növbədə nəzarətçi var ({waiting}): o davam etdirir")

    def test_a_failed_dispatch_is_retried_and_never_fails_the_job(self):
        self.world([row(ME)], "nodispatch")
        (code, out), _ = self.chain()
        self.assertEqual(code, 0, "son addım işi qırmızı etmir")
        self.assertEqual(sum("workflow run" in c for c in self.lines("calls")), 5, "beş cəhd")
        self.assertIn("::warning::", out)
        self.world([row(ME)], "down")
        (code, out), _ = self.chain()
        self.assertEqual(code, 0)
        self.assertEqual(sum("workflow run" in c for c in self.lines("calls")), 5, "siyahı alınmasa da növbəti iş başladılır (artıq olsa növbədə qalır)")

    def test_the_chain_step_runs_even_when_the_checks_fail_and_keeps_the_five_minute_pace(self):
        steps = re.findall(r"(?m)^      - name: (.+)$", WD)
        self.assertEqual(steps[-1], CHAIN, "son addımdır: əvvəl yoxlamalar")
        head, script = step(CHAIN)
        self.assertIn("if: ${{ !cancelled() }}", head, "yoxlama düşsə də zəncir davam edir; əl ilə ləğv olunan iş davam etdirmir")
        self.assertLess(script.index('sleep "$NEXT_AFTER"'), script.index("gh workflow run watchdog.yml"))
        wait = int(re.search(r"NEXT_AFTER: (\d+)", head).group(1))
        self.assertLessEqual(wait, 300, "yoxlama ən geci 5 dəqiqədən bir (ilişmiş iş 6 dəqiqədə tutulur)")
        self.assertGreaterEqual(wait, 240, "saatda ~200 API sorğusu: işin açarının saatlıq həddi 1000-dir")
        self.assertGreater(int(re.search(r"timeout-minutes: (\d+)", WD).group(1)) * 60, wait + 240, "yoxlamalara da vaxt qalır")
        self.assertRegex(WD, r"(?m)^concurrency:\n  group: news-watchdog\n  cancel-in-progress: false\n", "eyni anda bir nəzarətçi: zəncir təkdir")
        self.assertRegex(WD, r"(?m)^  actions: write$", "dispatch üçün icazə")

    def test_the_schedule_and_the_run_event_stay_as_a_fallback(self):
        on = WD.split("\non:\n")[1].split("\npermissions:")[0]
        for trigger in ("workflow_run:", "schedule:", "workflow_dispatch:"):
            self.assertIn(trigger, on)
        self.assertIn('cron: "2-59/5 * * * *"', on)

    # ---------------------------------------------------------------- xəbər işi: nəzarətçi zəncirinin sağ olduğunu yoxlayır
    def watch(self):
        """watchdog_watch-ın bir yoxlaması (gözləmə yoxdur)."""
        body = function("watchdog_watch")
        self.assertIn('while sleep "$WATCHDOG_EVERY"; do', body)
        return self.sh("set -uo pipefail\nBRANCH=main\n" + body.replace('while sleep "$WATCHDOG_EVERY"; do', "for _ in 1; do") + "\nwatchdog_watch\n")

    def test_the_news_job_restarts_a_broken_watchdog_chain(self):
        self.world([row(400, "completed"), row(300, "completed")])
        code, out = self.watch()
        self.assertEqual(self.lines("dispatched"), ["workflow run watchdog.yml --ref main"])
        self.assertIn("yenidən başladıldı", out)
        self.world([])
        self.watch()
        self.assertEqual(len(self.lines("dispatched")), 1, "heç bir nəzarətçi işi yoxdur")

    def test_the_news_job_leaves_a_living_chain_alone(self):
        for alive in ("in_progress", "queued", "pending"):
            self.world([row(600, alive), row(400, "completed")])
            self.watch()
            self.assertEqual(self.lines("dispatched"), [], alive)
        self.world([row(400, "completed")], "down")
        code, out = self.watch()
        self.assertEqual(self.lines("dispatched"), [], "siyahı alınmasa heç nə başladılmır (növbəti yoxlamada)")
        self.assertTrue(all("--status" not in c for c in self.lines("calls")))

    def test_the_check_is_in_the_background_and_not_in_the_fast_cycle(self):
        start = SH[SH.index("# --------------------------------------------------------------------- başlanğıc"):]
        self.assertIn("watchdog_watch &\nNEZARET_PID=$!", start, "arxa plandadır: xəbər dövrəsi sorğunu gözləmir")
        self.assertIn('[ -n "$NEZARET_PID" ] && kill "$NEZARET_PID"', function("cleanup"))
        loop = SH[SH.index("\nwhile :; do\n  began=$SECONDS"):]
        self.assertNotIn("watchdog", loop, "sürətli dövrəyə iş əlavə olunmur (qırmızı xətt 1)")
        self.assertLessEqual(int(setting("WATCHDOG_EVERY")), 300, "qırılmış zəncir ən geci 5 dəqiqəyə bərpa olunur")
        self.assertGreaterEqual(int(setting("WATCHDOG_EVERY")), 180, "saatda ən çoxu 20 sorğu")
        self.assertRegex(UPDATE, r"(?m)^  actions: write$", "xəbər işinin açarı nəzarətçini başlada bilir")

    # ---------------------------------------------------------------- növbədə ilişmiş iş (2026-12-03 auditi)
    # GitHub bəzən işi «queued»da saxlayır və heç başlatmır. Onu «işləyir» saysaq zəncir dayanır: xəbər işinin son addımı, nəzarətçi və
    # onun zənciri yeni iş başlatmır. 10 dəqiqədən çox növbədə qalan yeniləmə işi ləğv olunur, 15 dəqiqədən çox qalan nəzarətçi sayılmır.
    def test_a_watchdog_stuck_in_the_queue_does_not_hold_the_chain(self):
        for stuck in ("queued", "pending", "waiting"):
            self.world([row(600, stuck, createdAt=ago(20 * 60)), row(ME), row(400, "completed")])
            (code, out), _ = self.chain()
            self.assertEqual(self.lines("dispatched"), ["workflow run watchdog.yml --ref main"], f"20 dəqiqə {stuck}: zəncir davam edir")
            self.world([row(600, stuck, createdAt=ago(20 * 60)), row(400, "completed")])
            self.watch()
            self.assertEqual(self.lines("dispatched"), ["workflow run watchdog.yml --ref main"], f"xəbər işi də onu ölü sayır ({stuck})")
        self.world([row(600, "queued", createdAt=ago(5 * 60)), row(ME)])
        self.chain()
        self.assertEqual(self.lines("dispatched"), [], "5 dəqiqəlik növbə adidir: gedən nəzarətçini gözləyir")
        self.world([row(600, "in_progress", createdAt=ago(60 * 60)), row(400, "completed")])
        self.watch()
        self.assertEqual(self.lines("dispatched"), [], "işləyən nəzarətçi yaşından asılı olmayaraq canlıdır (vaxt həddini GitHub kəsir)")

    def alive_updates(self, **env):
        head, script = step("Yeniləmə zəncirini yoxla")
        self.assertEqual(script.count('active="$(alive_updates)"'), 2, "ilişmiş işlər ləğv olunandan sonra da eyni sayğac")
        self.assertNotIn('select(.status != "completed")] | length', script, "köhnə sayğac (növbədəki ölü işi də sayırdı) qalmayıb")
        # GitHub insidentində (nəzarətçinin «GitHub vəziyyəti» addımı) növbə 60 dəqiqəyə qədər adi sayılır, adi vaxt 10 dəqiqə.
        self.assertIn("QUEUED_MAX: ${{ steps.github.outputs.insident == '1' && '3600' || '600' }}", head)
        body = re.search(r'(?ms)^QUEUED_MAX="\$\{QUEUED_MAX:-600\}"[^\n]*\nalive_updates\(\) \{\n.*?^\}\n', script).group(0)
        return self.sh("set -uo pipefail\n" + body + 'echo "say=$(alive_updates)"\n', **env)

    def test_during_a_github_incident_a_queued_news_job_is_not_cancelled(self):
        self.world([row(700, "queued", createdAt=ago(25 * 60))])
        code, out = self.alive_updates(QUEUED_MAX="3600")
        self.assertIn("say=1", out, "insident: 25 dəqiqəlik növbə gözlənilir, ləğv edib təzəsini başlatmaq növbəni uzadardı")
        self.assertEqual(self.lines("cancelled"), [])
        self.world([row(700, "queued", createdAt=ago(70 * 60))])
        code, out = self.alive_updates(QUEUED_MAX="3600")
        self.assertEqual(self.lines("cancelled"), ["run cancel 700"], "60 dəqiqədən çox — insidentdə də ilişib")

    def test_the_watchdog_cancels_a_news_job_stuck_in_the_queue(self):
        self.world([row(700, "queued", createdAt=ago(25 * 60)), row(650, "queued", createdAt=ago(2 * 60)),
                    row(600, "in_progress", createdAt=ago(50 * 60)), row(400, "completed", createdAt=ago(90 * 60))])
        code, out = self.alive_updates()
        self.assertIn("say=2", out, "işləyən və təzə növbədəki iş sayılır, ilişmiş yox")
        self.assertEqual(self.lines("cancelled"), ["run cancel 700"])
        self.world([row(700, "queued", createdAt=ago(25 * 60))])
        code, out = self.alive_updates()
        self.assertIn("say=0", out, "yeganə iş ilişibsə: nəzarətçi yenisini başladır")
        self.world([row(700, "queued", createdAt=ago(25 * 60))], "down")
        code, out = self.alive_updates()
        self.assertIn("say=\n", out, "siyahı alınmasa say bilinmir (əvvəlki kimi)")
        self.assertEqual(self.lines("cancelled"), [])

    def next_job(self, runs, axin="failure", ran=3600, after=None, *flags):
        self.world(runs, *flags)
        if after is not None:
            (self.dir / "after.json").write_text(json.dumps(after), encoding="utf-8")
        head, script = step("Növbəti işi başlat", UPDATE)
        self.assertIn("if: ${{ !cancelled() }}", head)
        env = dict(re.findall(r"(?m)^          (QUEUED_MAX|EARLY): (\d+)$", head))
        return self.sh(script, GITHUB_RUN_ID=str(ME), AXIN=axin, JOB_START=str(int(time.time()) - ran), **env)

    def test_the_news_job_cancels_a_stuck_queued_job_and_starts_the_next_one(self):
        code, out = self.next_job([row(700, "queued", createdAt=ago(20 * 60), conclusion=""), row(ME, createdAt=ago(3600)),
                                   row(400, "completed", conclusion="success", createdAt=ago(7200))])
        self.assertEqual(code, 0, out)
        self.assertEqual(self.lines("cancelled"), ["run cancel 700"])
        self.assertEqual(self.lines("dispatched"), ["workflow run update.yml --ref main"])
        self.assertEqual(self.lines("slept"), [], "adi növbə dəyişməsi gözləmir")

    def test_the_news_job_leaves_a_fresh_or_running_job_alone(self):
        # gh bitməmiş işin nəticəsini boş sətir verir: sətir sürüşməməlidir
        for other in (row(700, "queued", createdAt=ago(2 * 60), conclusion=""), row(700, "in_progress", createdAt=ago(5000), conclusion=""),
                      row(700, "pending", createdAt=ago(60))):
            code, out = self.next_job([other, row(ME, createdAt=ago(3600))])
            self.assertEqual(code, 0, out)
            self.assertEqual(self.lines("dispatched"), [], other)
            self.assertEqual(self.lines("cancelled"), [], other)

    def test_an_early_failure_does_not_spin_the_chain(self):
        fails = [row(800 + i, "completed", conclusion="failure", createdAt=ago(300 * (i + 1))) for i in range(3)]
        old = [row(100, "completed", conclusion="failure", createdAt=ago(2 * 3600))]
        for axin in ("skipped", "failure"):
            code, out = self.next_job(fails + old + [row(ME, createdAt=ago(20))], axin=axin, ran=20)
            self.assertEqual(code, 0, out)
            self.assertEqual(self.lines("slept"), ["240"], "30 s × 2³: son saatda 3 uğursuz iş (2 saat əvvəlki sayılmır)")
            self.assertEqual(self.lines("dispatched"), ["workflow run update.yml --ref main"], "fasilədən sonra zəncir davam edir")
            self.assertIn("::warning::", out)
        code, out = self.next_job([row(ME, createdAt=ago(20))], axin="skipped", ran=20)
        self.assertEqual(self.lines("slept"), ["30"], "tək təsadüfi düşmə yalnız 30 s itirir")
        many = [row(800 + i, "completed", conclusion="failure", createdAt=ago(60 * (i + 1))) for i in range(9)]
        self.next_job(many + [row(ME, createdAt=ago(20))], axin="skipped", ran=20)
        self.assertEqual(self.lines("slept"), ["600"], "ən çoxu 10 dəqiqə")

    def test_a_job_started_during_the_pause_takes_over(self):
        code, out = self.next_job([row(ME, createdAt=ago(20))], axin="skipped", ran=20,
                                  after=[row(900, "queued", createdAt=ago(5)), row(ME, createdAt=ago(50))])
        self.assertEqual(code, 0, out)
        self.assertEqual(self.lines("slept"), ["30"])
        self.assertEqual(self.lines("dispatched"), [], "nəzarətçi və ya cron artıq iş başladıb")

    def test_a_long_job_and_a_successful_quick_exit_start_the_next_one_at_once(self):
        fails = [row(800 + i, "completed", conclusion="failure", createdAt=ago(300 * (i + 1))) for i in range(3)]
        self.next_job(fails + [row(ME, createdAt=ago(3600))], axin="failure", ran=3600)
        self.assertEqual(self.lines("slept"), [], "60 dəqiqə işləmiş iş (MAX_RUN) fasiləsiz növbəti işi başladır")
        self.assertEqual(self.lines("dispatched"), ["workflow run update.yml --ref main"])
        self.next_job([row(ME, createdAt=ago(20))], axin="success", ran=20)
        self.assertEqual(self.lines("slept"), [])

    def test_the_job_can_finish_its_dispatch_attempts_before_the_timeout(self):
        steps = re.findall(r"(?m)^      - (?:name: (.+)|uses: (\S+))", UPDATE)
        self.assertEqual(steps[0][0], "Başlanğıc vaxtı", "vaxt checkout-dan əvvəl yazılır: checkout düşsə də son addım bilir")
        self.assertIn("id: axin", UPDATE.split("- name: Hər 60 saniyədən bir yenilə")[1].split("\n      - ")[0])
        _, script = step("Növbəti işi başlat", UPDATE)
        tries = re.search(r"for i in \$\(seq 1 (\d+)\)", script)
        limit, pause = re.search(r"timeout -k 5 (\d+) gh workflow run", script), re.search(r"\n  sleep (\d+)\n", script)
        dispatch = int(tries.group(1)) * (int(limit.group(1)) + 5 + int(pause.group(1)))
        budget = int(re.search(r"timeout-minutes: (\d+)", UPDATE).group(1)) * 60
        self.assertGreater(budget, int(setting("MAX_RUN")) + dispatch + 60, "60 dəqiqəlik işin son addımı vaxt həddinə düşmür")


if __name__ == "__main__":
    unittest.main()
