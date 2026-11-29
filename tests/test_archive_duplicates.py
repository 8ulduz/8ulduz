"""2026-11-07: eyni universitet təməlqoyması Təhsildə çoxsaylı kartla görünürdü."""
import copy
import datetime
import json
import pathlib
import tempfile
import unittest
from unittest.mock import patch

import updater


FIXTURE = pathlib.Path(__file__).parent / "fixtures" / "education-duplicates.json"


class ArchiveDuplicatesTest(unittest.TestCase):
    def test_candidate_index_matches_full_comparison_including_fuzzy_names(self):
        fixture = json.loads(FIXTURE.read_text(encoding="utf-8"))
        rows = [*fixture["archive"], *fixture["live"]]
        base = {"category": "gundem", "lang": "az", "publishedAt": "2026-11-07T07:00:00Z"}
        titles = ["Pərviz Abubəkirov işdən çıxarıldı", "Pərviz Əbubəkirov vəzifəsindən azad edilib",
                  "Bakıda avtobus qəzasında iki nəfər yaralanıb", "Göygöldə minik avtomobili qəzaya uğrayıb",
                  "Bakıda avtobus sürücüsü həbs olunub", "Bakıda avtobus sürücüsü qəza törədib və saxlanılıb",
                  "Şuşada məktəbin yeni binası açılıb", "Bakı Bakı Bakı Bakı", "Bakı Bakı Bakı Bakı"]
        rows += [dict(base, id=str(i), source=f"S{i}", sourceUrl=f"https://example.org/{i}", title=t) for i, t in enumerate(titles)]
        for ordered in (rows, list(reversed(rows))):
            actual = updater.group_duplicates(copy.deepcopy(ordered), same_source_exact=False)
            # Independent reference path: run the same matching rules against every existing cluster.
            with patch.object(updater, "_group_candidates", side_effect=lambda *args: set().union(*args[-1].values())):
                expected = updater.group_duplicates(copy.deepcopy(ordered), same_source_exact=False)
            self.assertEqual(actual, expected)

    def test_existing_archive_is_grouped_and_keeps_sources_across_refreshes(self):
        fixture = json.loads(FIXTURE.read_text(encoding="utf-8"))
        now = datetime.datetime(2026, 11, 7, 8, tzinfo=datetime.timezone.utc).timestamp()
        with tempfile.TemporaryDirectory() as tmp:
            root = pathlib.Path(tmp)
            path = root / "tehsil.json"
            # Fresh timestamps must not postpone the one-time migration for an hour.
            path.write_text(json.dumps({"at": now, "grouped": 1, "articles": fixture["archive"]}), encoding="utf-8")
            (root / "gundem.json").write_text(json.dumps({"at": now, "grouped": 1, "articles": []}), encoding="utf-8")
            with patch.object(updater, "ARCHIVE_DIR", root), \
                 patch.object(updater, "ARCHIVE_OG_FILE", root / "og.json"), \
                 patch.object(updater, "SECTIONS", [("gundem", "Gündəm", ""), ("tehsil", "Təhsil", "")]), \
                 patch.object(updater, "read_feed", return_value=copy.deepcopy(fixture["live"])) as feed, \
                 patch.object(updater, "feed_backlog", return_value=[]), \
                 patch.object(updater, "bulk_dated_sources", return_value=set()), \
                 patch.object(updater, "dead_links", return_value=set()), \
                 patch.object(updater, "update_share_index"):
                updater.update_archive(now)
                doc = json.loads(path.read_text(encoding="utf-8"))
                self.assertEqual(doc["grouped"], 2)
                self.assertEqual(len(doc["articles"]), 1)
                card = doc["articles"][0]
                sources = {x["source"] for x in [card, *card.get("alts", [])]}
                expected = {x["source"] for a in fixture["groupedArchive"] for x in [a, *a.get("alts", [])]}
                self.assertEqual(sources, expected)
                self.assertTrue(all(x.get("title") for x in card["alts"]))
                # A later ungrouped live copy of the primary must not erase archive alternatives.
                feed.return_value = [{k: v for k, v in card.items() if k != "alts"}]
                updater.update_archive(now + updater.ARCHIVE_EVERY_S + 1)
                again = json.loads(path.read_text(encoding="utf-8"))["articles"]
                self.assertEqual(len(again), 1)
                self.assertEqual({x["source"] for x in [again[0], *again[0].get("alts", [])]}, sources)
                # Already migrated archives keep the hourly write interval.
                with patch.object(updater, "group_duplicates", side_effect=AssertionError("hourly archive not due")):
                    updater.update_archive(now + updater.ARCHIVE_EVERY_S + 2)


class RetiredSectionFileTest(unittest.TestCase):
    def test_an_already_empty_alias_file_is_not_rewritten_every_hour(self):
        """Kod auditi 2026-11-29: köhnə bölmə faylı (arxiv/texnologiya.json → tehsil) boşaldıqdan sonra da hər saat yalnız yeni «at»
        ilə yazılırdı: main-ə hər saat boş dəyişiklik. Dolu fayl əvvəlki kimi bir dəfə köçürülüb boşaldılır."""
        self.assertEqual(updater.SECTION_ALIASES.get("texnologiya"), "tehsil")
        now = datetime.datetime(2026, 11, 7, 8, tzinfo=datetime.timezone.utc).timestamp()
        row = {"id": "a" * 16, "title": "Yeni telefon təqdim olunub", "source": "APA", "sourceUrl": "https://apa.az/texno/1", "category": "tehsil",
               "publishedAt": "2026-11-07T07:00:00+00:00", "lang": "az"}
        with tempfile.TemporaryDirectory() as tmp:
            root = pathlib.Path(tmp)
            alias = root / "texnologiya.json"
            with patch.object(updater, "ARCHIVE_DIR", root), patch.object(updater, "ARCHIVE_OG_FILE", root / "og.json"), \
                 patch.object(updater, "SECTIONS", [("tehsil", "Təhsil", "")]), \
                 patch.object(updater, "read_feed", return_value=[dict(row, id="b" * 16, sourceUrl="https://apa.az/gundem/2", category="gundem")]), \
                 patch.object(updater, "feed_backlog", return_value=[]), patch.object(updater, "bulk_dated_sources", return_value=set()), \
                 patch.object(updater, "dead_links", return_value=set()), patch.object(updater, "update_share_index"):
                alias.write_text(json.dumps({"at": now - 7200, "articles": [row]}), encoding="utf-8")
                updater.update_archive(now)
                self.assertEqual(json.loads(alias.read_text(encoding="utf-8")), {"at": now, "articles": []}, "dolu köhnə fayl köçürülüb boşalır")
                self.assertEqual([a["sourceUrl"] for a in json.loads((root / "tehsil.json").read_text(encoding="utf-8"))["articles"]], [row["sourceUrl"]])
                updater.update_archive(now + updater.ARCHIVE_EVERY_S + 1)
                self.assertEqual(json.loads(alias.read_text(encoding="utf-8"))["at"], now, "artıq boş olan fayl yenidən yazılmır")


if __name__ == "__main__":
    unittest.main()
