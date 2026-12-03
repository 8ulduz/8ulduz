"""GitHub API büdcəsi (2026-12-03 auditi, docs/proses-xeritesi.md boşluq 2).

Bütün iş axınları reponun bir GITHUB_TOKEN həddini bölüşür. Ölçü (2026-12-03, nəzarətçinin jurnalı): hədd saatda 5000, adi sərf
~1000–1100, partlayışda 5 dəqiqədə ~340. Hədd bitəndə bütün dispatch-lar səssiz düşürdü, nəzarətçi issue da aça bilmirdi. İndi:
- xəbər işi (pipeline.sh budce_watch) dəqiqədə bir həddi ölçür; pay azaldıqca əvvəl hesabatlar (sinif 3), sonra X, arxiv, tıxac
  (sinif 2), sonra video, son dəqiqə, profillər (sinif 1) dayanır; xəbər lenti, nəzarətçi və sayt yayımı (sinif 0) heç vaxt;
- nəzarətçi pay 20%-dən az olanda «[sağlamlıq] GitHub API həddi» issue-su açır, 40%-i keçəndə bağlayır;
- dil hesabatı jurnalları hədd və büdcə ilə çəkir.
Testlər jq tələb etmir: saxta gh hazır cavab verir."""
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
DIL = (ROOT / ".github" / "workflows" / "dil-hesabat.yml").read_text(encoding="utf-8")


def function(name):
    found = re.search(rf"^{name}\(\) \{{[^\n]*\n.*?^\}}\n", SH, re.M | re.S)
    assert found, name
    return found.group(0)


def setting(name):
    return int(re.search(rf"^{name}=(\d+)$", SH, re.M).group(1))


def step(name, text):
    found = re.search(rf"^      - name: {re.escape(name)}\n((?:(?!      - ).*\n)*?)        run: \|\n((?:(?:          .*)?\n)+)", text, re.M)
    assert found, name
    return found.group(1), textwrap.dedent(found.group(2))


FUNCS = "".join(function(n) for n in ("api_seviyye", "api_dayanan", "api_icaze"))


@unittest.skipUnless(shutil.which("bash"), "bash lazımdır")
class BudgetTest(unittest.TestCase):
    def setUp(self):
        self.dir = pathlib.Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.dir, ignore_errors=True)

    def sh(self, body, **env):
        run = subprocess.run(["bash", "-c", body], env=dict(os.environ, D=str(self.dir), **env), capture_output=True, text=True, timeout=60)
        for broken in ("syntax error", "command not found", "unbound variable"):
            self.assertNotIn(broken, run.stderr, run.stderr)
        return run

    def level(self, q, l, age=10):
        (self.dir / "api").write_text(f"{q} {l} {int(time.time()) + 1800} {int(time.time()) - age}\n", encoding="utf-8")
        body = f'STATE="$D"\nAPI_FAIZ_1={setting("API_FAIZ_1")}\nAPI_FAIZ_2={setting("API_FAIZ_2")}\nAPI_FAIZ_3={setting("API_FAIZ_3")}\n' + FUNCS + textwrap.dedent('''
            printf '%s' "$(api_seviyye)"
            for c in 0 1 2 3; do if api_icaze $c; then printf ' +'; else printf ' -'; fi; done
        ''')
        return self.sh(body).stdout

    def test_the_news_job_and_the_watchdog_never_stop_and_the_reports_stop_first(self):
        self.assertEqual((setting("API_FAIZ_1"), setting("API_FAIZ_2"), setting("API_FAIZ_3")), (10, 20, 40))
        self.assertEqual(self.level(4000, 5000), "0 + + + +", "80%: hamısı işləyir")
        self.assertEqual(self.level(1999, 5000), "3 + + + -", "40%-dən az: hesabatlar dayanır")
        self.assertEqual(self.level(999, 5000), "2 + + - -", "20%-dən az: X, arxiv, tıxac da")
        self.assertEqual(self.level(499, 5000), "1 + - - -", "10%-dən az: video, son dəqiqə, profillər də")
        self.assertEqual(self.level(0, 5000), "1 + - - -", "hədd bitib: xəbər lenti və nəzarətçi (sinif 0) yenə işləyir")
        self.assertEqual(self.level(500, 5000), "2 + + - -", "sərhəd: 10% sinif 1-ə icazədir")

    def test_a_missing_or_stale_measurement_stops_nothing(self):
        self.assertEqual(self.level(10, 5000, age=400), "0 + + + +", "5 dəqiqədən köhnə ölçü: heç nə dayanmır")
        body = 'STATE="$D/yox"\nAPI_FAIZ_1=10\nAPI_FAIZ_2=20\nAPI_FAIZ_3=40\n' + FUNCS + 'api_seviyye; api_icaze 3 && echo icaze\n'
        self.assertEqual(self.sh(body).stdout.split(), ["0", "icaze"], "ölçü yoxdur: icazə var")
        (self.dir / "api").write_text("xəta\n", encoding="utf-8")
        body = 'STATE="$D"\nAPI_FAIZ_1=10\nAPI_FAIZ_2=20\nAPI_FAIZ_3=40\n' + FUNCS + 'api_seviyye\n'
        self.assertEqual(self.sh(body).stdout.strip(), "0", "korlanmış fayl: icazə var")

    def watch(self, *answers):
        """budce_watch-ın len(answers) dövrəsi; hər dövrədə saxta rate_limit növbəti cavabı verir (boş — alınmadı)."""
        (self.dir / "rl").write_text("".join(a + "\n" for a in answers), encoding="utf-8")
        body = function("budce_watch")
        self.assertIn("while :; do", body)
        body = body.replace("while :; do", f"for _ in {' '.join(['1'] * len(answers))}; do")
        fake = textwrap.dedent('''
            gh_t() { echo "$*" >> "$D/calls"; local a; a="$(head -n 1 "$D/rl")"; sed -i '1d' "$D/rl"; [ -n "$a" ] && echo "$a"; }
            sleep() { :; }
        ''')
        head = f'STATE="$D"\nAPI_EVERY=60\nAPI_FAIZ_1=10\nAPI_FAIZ_2=20\nAPI_FAIZ_3=40\n'
        return self.sh(head + fake + FUNCS + body + "budce_watch\n")

    def test_the_watch_writes_the_measurement_and_logs_each_change_once(self):
        reset = int(time.time()) + 1800
        run = self.watch(f"4000 5000 {reset}", f"900 5000 {reset}", f"880 5000 {reset}", "", f"300 5000 {reset}", f"3000 5000 {reset}")
        out = run.stdout
        self.assertIn("GitHub API: qalan 4000/5000", out, "saatda bir ölçü sətri (ilk dövrədə)")
        warn = [l for l in out.splitlines() if l.startswith("::warning::GitHub API büdcəsi azdır")]
        self.assertEqual(len(warn), 2, f"hər dəyişmədə bir sətir, eyni səviyyədə təkrar yox: {out}")
        self.assertIn("qalan 900/5000 (18%)", warn[0])
        self.assertIn("X yazıçısı, arxiv, tıxac və hesabatlar dayandırılıb; xəbər lenti və nəzarətçi davam edir", warn[0])
        self.assertIn("video növbəsi, son dəqiqə, profillər", warn[1])
        self.assertIn("::notice::GitHub API büdcəsi bərpa olundu: qalan 3000/5000", out)
        self.assertEqual(self.sh('cut -d" " -f1-2 "$D/api"').stdout.strip(), "3000 5000", "son ölçü faylda")
        calls = (self.dir / "calls").read_text(encoding="utf-8").splitlines()
        self.assertTrue(calls and all(c.startswith("api rate_limit") for c in calls), "yalnız rate_limit: həddə sayılmayan sorğu")

    def test_each_loop_has_its_class_and_the_core_has_none(self):
        expect = {"video_loop": 1, "son_deqiqe_loop": 1, "xyazici_loop": 2, "arxiv_loop": 2, "tixac_loop": 2}
        for name, cls in expect.items():
            body = function(name)
            self.assertIn(f"api_icaze {cls}", body, name)
            self.assertEqual(len(re.findall(r"api_icaze \d", body)), body.count(f"api_icaze {cls}"), f"{name}: tək sinif")
        sd = function("son_deqiqe_loop")
        self.assertEqual(sd.count("if api_icaze 1 && gh_t workflow run son-deqiqe.yml"), 1, "yalnız yeni kart (namizəd) sinif 1-dir")
        self.assertIn('sil:*) if gh_t workflow run son-deqiqe.yml', sd, "silmə sinif 0: saytdan çıxan xəbərin kartı mütləq silinir")

    def son_deqiqe_dispatch(self, ids, level_q, dispatch_ok=True):
        """son_deqiqe_loop-un dispatch bloku (for id in $out): büdcə faylı, saxta gh_t və «unut» çağırışı (env … node … unut)."""
        body = function("son_deqiqe_loop")
        start = body.index("      for id in $out; do\n")
        block = textwrap.dedent(body[start:body.index("\n      done\n", start) + len("\n      done\n")])
        (self.dir / "api").write_text(f"{level_q} 5000 {int(time.time()) + 1800} {int(time.time())}\n", encoding="utf-8")
        fake = textwrap.dedent(f'''
            gh_t() {{ echo "$*" >> "$D/gh"; {'return 0' if dispatch_ok else 'return 1'}; }}
            env() {{ echo "$*" >> "$D/unut"; }}
        ''')
        head = f'STATE="$D"\nAPI_FAIZ_1=10\nAPI_FAIZ_2=20\nAPI_FAIZ_3=40\nBRANCH=main\nREPO_DIR=/repo\nmem=/mem.json\nout="{ids}"\n'
        run = self.sh(head + fake + FUNCS + block)
        read = lambda n: (self.dir / n).read_text(encoding="utf-8").splitlines() if (self.dir / n).exists() else []
        out = (read("gh"), read("unut"), run.stdout)
        for n in ("gh", "unut"):
            (self.dir / n).unlink(missing_ok=True)
        return out

    def test_a_card_of_a_removed_story_is_deleted_even_when_the_budget_is_low_and_retried_when_dispatch_fails(self):
        gh, unut, out = self.son_deqiqe_dispatch("sil:abc123 new456", level_q=100)   # 2%: səviyyə 1
        self.assertEqual(len(gh), 1, out)
        self.assertIn("-f sil=abc123", gh[0], "büdcə azdır, amma silmə gedir (sinif 0)")
        self.assertEqual(len(unut), 1)
        self.assertTrue(unut[0].endswith("unut /mem.json new456"), "yeni kart (sinif 1) gözləyir: yaddaşdan çıxır, sonra yenə")
        self.assertIn("GitHub API büdcəsi azdır", out)
        gh, unut, out = self.son_deqiqe_dispatch("sil:abc123", level_q=4000, dispatch_ok=False)
        self.assertEqual(len(gh), 1)
        self.assertTrue(unut and unut[0].endswith("unut /mem.json sil:abc123"), "dispatch alınmadı: «göndərilib» işarəsi götürülür, 20 s sonra yenə")
        self.assertIn("::warning::son-dəqiqə: silmə dispatch-i alınmadı (abc123) — növbəti yoxlamada yenə", out)
        pub = function("publish_main")
        self.assertIn('( sleep 90; api_icaze 1 && gh_t workflow run social.yml', pub, "profillər sinif 1")
        self.assertIn("gh_t workflow run pages.yml", pub)
        self.assertNotRegex(pub.split("gh_t workflow run pages.yml")[0].rsplit("\n", 1)[-1], r"api_icaze", "sayt yayımı sinif 0")
        for core in ("watchdog_watch", "yield_watch", "another_run_in_charge", "newer_run_started", "newer_run_pending"):
            self.assertNotIn("api_icaze", function(core), f"{core}: xəbər zənciri büdcəyə görə dayanmır")
        start = SH[SH.index("# --------------------------------------------------------------------- başlanğıc"):]
        self.assertIn("budce_watch &\nBUDCE_PID=$!", start, "ölçü arxa plandadır")
        self.assertIn('[ -n "$BUDCE_PID" ] && kill "$BUDCE_PID"', function("cleanup"))
        loop = SH[SH.index("\nwhile :; do\n  began=$SECONDS"):]
        self.assertNotRegex(loop, r"api_|rate_limit", "sürətli dövrəyə sorğu və iş əlavə olunmur (qırmızı xətt 1)")
        self.assertGreaterEqual(int(re.search(r'^API_EVERY="\$\{API_EVERY:-(\d+)\}"', SH, re.M).group(1)), 30)

    # ---------------------------------------------------------------- nəzarətçi: [sağlamlıq] issue və sinif qapıları
    def budget_step(self, answer, open_issue=""):
        head, script = step("GitHub API büdcəsi", WD)
        env = dict(re.findall(r"(?m)^          (API_\w+): (\d+)$", head))
        self.assertEqual((env["API_FAIZ_1"], env["API_FAIZ_2"]), (str(setting("API_FAIZ_1")), str(setting("API_FAIZ_2"))), "pipeline.sh ilə eyni cədvəl")
        (self.dir / "out").write_text("", encoding="utf-8")
        fake = textwrap.dedent(f'''
            gh() {{
              echo "$*" >> "$D/calls"
              case "$1 $2" in
                "api rate_limit") [ -n "{answer}" ] && echo "{answer}" || return 1 ;;
                "issue list") echo "{open_issue}" ;;
                "issue create") echo "create $4" >> "$D/issues" ;;
                "issue close") echo "close $3 $5" >> "$D/issues" ;;
                *) echo "gözlənilməz: $*" >&2; return 1 ;;
              esac
            }}
        ''')
        run = self.sh(fake + script, GITHUB_OUTPUT=str(self.dir / "out"), **env)
        self.assertEqual(run.returncode, 0, run.stderr)
        self.assertNotIn("gözlənilməz", run.stderr)
        outs = dict(l.split("=") for l in (self.dir / "out").read_text(encoding="utf-8").split())
        issues = (self.dir / "issues").read_text(encoding="utf-8").splitlines() if (self.dir / "issues").exists() else []
        calls = (self.dir / "calls").read_text(encoding="utf-8").splitlines()
        for f in ("issues", "calls"):
            (self.dir / f).unlink(missing_ok=True)
        return run.stdout, outs, issues, calls

    def test_the_watchdog_opens_a_health_issue_when_the_budget_is_low_and_closes_it_itself(self):
        reset = int(time.time()) + 1200
        out, outs, issues, _ = self.budget_step(f"700 5000 {reset}")
        self.assertEqual(outs, {"sinif1": "1", "sinif2": "0"})
        self.assertEqual(issues, ["create [sağlamlıq] GitHub API həddi"], "issue açılır")
        self.assertIn("::warning::GitHub API büdcəsi azdır: qalan 700/5000 (14%)", out)
        _, outs, issues, _ = self.budget_step(f"400 5000 {reset}", open_issue="12")
        self.assertEqual(outs, {"sinif1": "0", "sinif2": "0"})
        self.assertEqual(issues, [], "açıq issue varsa ikincisi açılmır")
        _, outs, issues, calls = self.budget_step(f"1500 5000 {reset}", open_issue="12")
        self.assertEqual((outs, issues), ({"sinif1": "1", "sinif2": "1"}, []), "20–40% arası: issue qalır, sorğu da yoxdur")
        self.assertFalse(any(c.startswith("issue") for c in calls))
        _, outs, issues, _ = self.budget_step(f"2500 5000 {reset}", open_issue="12")
        self.assertEqual(issues, ["close 12 Bərpa olundu: qalan 2500/5000 (50%)."], "bərpada özü bağlanır")

    def test_an_unmeasured_budget_stops_nothing(self):
        out, outs, issues, _ = self.budget_step("")
        self.assertEqual((outs, issues), ({"sinif1": "1", "sinif2": "1"}, []))

    def test_the_watchdog_dispatches_follow_the_classes_and_the_chain_does_not(self):
        steps = re.findall(r"(?m)^      - name: (.+)\n        (?:id: \w+\n        )?if: (.+)$", WD)
        conds = dict(steps)
        self.assertIn("steps.budce.outputs.sinif2 != '0'", conds["Zuğulba gözətçisini başlat (6 saatda bir)"])
        self.assertIn("steps.budce.outputs.sinif1 != '0'", conds["Paylaşım nəzarətçisini başlat (15 dəqiqədə bir)"])
        self.assertIn("steps.budce.outputs.sinif2 != '0'", conds["Telegram botunu başlat"], "Telegram botu sinif 2")
        self.assertNotIn("budce", conds["Növbəti yoxlamanı başlat"], "nəzarətçinin zənciri büdcədən asılı deyil")
        names = [n for n, _ in steps]
        self.assertLess(names.index("GitHub API büdcəsi"), names.index("Zuğulba gözətçisini başlat (6 saatda bir)"))

    # ---------------------------------------------------------------- dil hesabatının jurnalları
    def test_the_language_report_fetches_logs_within_a_limit_and_the_budget(self):
        head, script = step("Video işlərinin jurnalı", DIL)
        self.assertIn("DIL_JURNAL_MAX: ${{ vars.DIL_JURNAL_MAX || '200' }}", head)
        self.assertIn(f"API_FAIZ_3: {setting('API_FAIZ_3')}", head, "pipeline.sh ilə eyni sinif 3")
        self.assertIn(">= 180)", script, "yalnız video hazırlayan işlər (3 dəqiqədən uzun)")
        self.assertIn('head -n "$DIL_JURNAL_MAX" hamisi.txt > isler.txt', script, "hədd; boru ilə yox (pipefail)")
        self.assertNotIn("xargs -P 6", script)
        self.assertIn("xargs -P 3", script)
        fetch = script.index("xargs -P 3")
        self.assertLess(script.index("if ! budce; then"), fetch, "hər hissədən əvvəl büdcə")
        self.assertIn("::warning::GitHub API büdcəsi azdır", script)


if __name__ == "__main__":
    unittest.main()
