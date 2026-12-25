"""Hər xəbər səhifəsinə saytın içindən keçid və sayt xəritəsində yer (sahib, 2026-12-25: «mümkün hər bir detal indekslənirmi?»).

Canlı ölçü (2026-12-25): xeber/index.json-da 27 666 səhifə, bolme/idman isə 1 700 idman səhifəsindən 8-nə keçid verirdi, çünki
lentdən çıxmış səhifənin başlığı faylın ilk 4000 simvolunda axtarılırdı və <h1> #row sətrindən sonra, 4,5–7 KB-dadır. Sayt
xəritəsində də yalnız ən yeni 5 000 səhifə var idi. Sınaqlar istehsal yolu ilə gedir: write_public() lentlə, sonra lentsiz (xəbər
lentdən çıxıb, yeni işin keşi boşdur) çağırılır və yazılmış fayllar oxunur.
"""
import datetime
import pathlib
import re
import tempfile
import unittest
import xml.etree.ElementTree as ET
from unittest.mock import patch

import updater

NS = '{http://www.sitemaps.org/schemas/sitemap/0.9}loc'
NAMES = [('Report', 'report.az'), ('Trend', 'trend.az'), ('Axar.az', 'axar.az'), ('APA', 'apa.az'), ('Oxu.az', 'oxu.az'),
         ('Qafqazinfo', 'qafqazinfo.az'), ('Musavat', 'musavat.com'), ('Modern.az', 'modern.az'), ('Sputnik', 'sputnik.az'),
         ('Azertac', 'azertag.az'), ('Milli.az', 'milli.az'), ('Day.az', 'day.az')]


def story(i, hours, category='idman', alts=12):
    """Çox mənbəli xəbər: #row böyükdür, <h1> səhifənin 4000-ci simvolundan sonra düşür (istehsaldakı kimi)."""
    sid = f'{i:016x}'
    at = (datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(hours=hours)).isoformat()
    alt = [{'source': NAMES[k][0], 'sourceUrl': f'https://{NAMES[k][1]}/xeber/{sid}-{k}',
            'title': f'Komanda növbəti turda meydana çıxacaq, məşqçi heyəti hazırlığı davam etdirir {i}-{k}', 'lang': 'az'} for k in range(alts)]
    return {'id': sid, 'title': f'Milli komanda yoldaşlıq oyununa hazırlaşır {i}', 'category': category,
            'summary': 'Komanda paytaxtda məşqlərə başlayıb. Məşqçi heyəti oyunçuların hazırlığını yoxlayır və heyəti açıqlayacaq.',
            'source': 'Report', 'sourceUrl': f'https://report.az/idman/{sid}', 'publishedAt': at, 'lang': 'az', 'alts': alt}


class ArchiveEndToEndTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        root = self.root = pathlib.Path(self.tmp.name)
        self.feed = []
        paths = {'STORY_DIR': root / 'xeber', 'SECTIONS_DIR': root / 'bolme', 'SITEMAP_FILE': root / 'sitemap.xml',
                 'NEWS_SITEMAP_FILE': root / 'sitemap-news.xml', 'ROBOTS_FILE': root / 'robots.txt', 'CACHE_DIR': root / '.cache'}
        self.patches = [patch.object(updater, k, v) for k, v in paths.items()] + [
            patch.object(updater, 'read_feed', lambda *a, **k: list(self.feed)),
            patch.object(updater, 'write_feed', lambda *a, **k: None),
            patch.object(updater, 'write_digest', lambda *a, **k: []),
            patch.object(updater, 'write_subpages', lambda *a, **k: None),
            patch.object(updater, 'story_image_widths', lambda *a, **k: {}),
        ]
        for p in self.patches:
            p.start()

    def tearDown(self):
        for p in self.patches:
            p.stop()
        self.tmp.cleanup()

    def new_job(self):
        """Yeni iş: .cache boşdur (update.yml .cache-i saxlamır), lent artıq bu xəbərləri göstərmir."""
        for f in (self.root / '.cache').glob('*'):
            f.unlink()
        self.feed = []

    def test_story_out_of_the_feed_is_linked_from_its_section_the_day_archive_and_the_sitemap(self):
        rows = [story(i, hours=2 + i * 7) for i in range(1, 12)] + [story(100, hours=5, category='iqtisadiyyat')]
        self.feed = rows
        updater.write_public()
        page = (self.root / 'xeber' / rows[0]['id'] / 'index.html').read_text(encoding='utf-8')
        self.assertGreater(page.index('<h1>'), 4000, 'sınaq mənalıdır: <h1> faylın ilk 4000 simvolundan sonradır (canlıdakı kimi)')
        self.new_job()
        updater.write_public()
        section = (self.root / 'bolme' / 'idman' / 'index.html').read_text(encoding='utf-8')
        days = sorted(p.name for p in (self.root / 'xeber' / 'gun').iterdir() if p.is_dir())
        archive = ''.join((self.root / 'xeber' / 'gun' / d / 'index.html').read_text(encoding='utf-8') for d in days)
        locs = [e.text for e in ET.parse(self.root / 'sitemap.xml').getroot().iter(NS)]
        for a in rows:
            if a['category'] == 'idman':
                self.assertIn(f'href="../../xeber/{a["id"]}/">{updater._xml(a["title"])}</a>', section, 'lentdən çıxmış xəbər bölmədə qalır')
            self.assertIn(f'href="{updater.SITE}xeber/{a["id"]}/">{updater._xml(a["title"])}</a>', archive, 'hər səhifə günün arxivində')
            self.assertIn(f'{updater.SITE}xeber/{a["id"]}/', locs)
        self.assertIn('<a href="../../xeber/gun/">Xəbər arxivi</a>', section, 'bölmə səhifəsi arxivə keçid verir')
        self.assertIn(f'{updater.SITE}xeber/gun/', locs)
        for d in days:
            self.assertIn(f'{updater.SITE}xeber/gun/{d}/', locs)
        index = (self.root / 'xeber' / 'gun' / 'index.html').read_text(encoding='utf-8')
        for d in days:
            self.assertIn(f'href="{updater.SITE}xeber/gun/{d}/"', index)
        one = (self.root / 'xeber' / 'gun' / days[-1] / 'index.html').read_text(encoding='utf-8')
        self.assertIn(f'<link rel="canonical" href="{updater.SITE}xeber/gun/{days[-1]}/" />', one)
        self.assertNotIn('noindex', one)
        self.assertNotIn('<script src', one, 'arxiv JS-siz: tətbiq yüklənmir')
        self.assertIn(f'<h2><a href="{updater.SITE}bolme/idman/">', archive, 'bölmələr üzrə')
        self.assertIn(f'<h2><a href="{updater.SITE}bolme/iqtisadiyyat/">', archive)

    def days(self):
        return sorted(p.name for p in (self.root / 'xeber' / 'gun').iterdir() if p.is_dir())

    def test_story_removed_by_the_owner_leaves_its_day_page_the_section_and_the_sitemap(self):
        keep, drop = story(1, hours=3), story(2, hours=3.5)
        self.feed = [keep, drop]
        updater.write_public()
        day = self.root / 'xeber' / 'gun' / self.days()[0] / 'index.html'
        self.assertIn(drop['id'], day.read_text(encoding='utf-8'))
        self.new_job()
        with patch.object(updater, 'removed_ids', return_value={drop['id']}):   # sahib xəbəri çıxardı (content_policy qeydi)
            updater.write_public()
        page = day.read_text(encoding='utf-8')
        self.assertNotIn(drop['id'], page, 'çıxarılan xəbər günün səhifəsindən düşür')
        self.assertIn(keep['id'], page, 'həmin günün qalan xəbəri qalır')
        self.assertNotIn(drop['id'], (self.root / 'bolme' / 'idman' / 'index.html').read_text(encoding='utf-8'))
        self.assertNotIn(drop['id'], (self.root / 'sitemap.xml').read_text(encoding='utf-8'))
        self.assertIn('>1 xəbər<', (self.root / 'xeber' / 'gun' / 'index.html').read_text(encoding='utf-8'))

    def test_pages_older_than_thirty_days_leave_the_archive_and_the_empty_day_is_deleted(self):
        rows = [story(1, hours=3), story(2, hours=3 + 26)]
        self.feed = rows
        updater.write_public()
        self.assertTrue(self.days())
        self.new_job()
        later = updater.time.time() + 31 * 86400
        with patch.object(updater.time, 'time', return_value=later):   # 31 gün sonrakı dövrə (bütün write_public saatı)
            updater.write_public()
        self.assertEqual(self.days(), [], 'boş günün qovluğu silinir')
        self.assertNotIn(rows[0]['id'], (self.root / 'xeber' / 'gun' / 'index.html').read_text(encoding='utf-8'))
        self.assertNotIn(f'xeber/{rows[0]["id"]}/', (self.root / 'sitemap.xml').read_text(encoding='utf-8'))

    def test_a_failed_step_upstream_does_not_wipe_the_archive(self):
        self.feed = [story(1, hours=3), story(2, hours=30)]
        updater.write_public()
        before = self.days()
        pages = {d: (self.root / 'xeber' / 'gun' / d / 'index.html').read_text(encoding='utf-8') for d in before}
        for step in ('write_story_pages', '_story_titles'):
            self.new_job()
            with self.subTest(step=step), patch.object(updater, step, side_effect=RuntimeError('sınaq')):
                updater.write_public()
                self.assertEqual(self.days(), before, 'günlər silinmir')
                for d in before:
                    self.assertEqual((self.root / 'xeber' / 'gun' / d / 'index.html').read_text(encoding='utf-8'), pages[d])
                    self.assertIn(f'{updater.SITE}xeber/gun/{d}/', (self.root / 'sitemap.xml').read_text(encoding='utf-8'), 'xəritədə qalır')

    def test_unchanged_day_is_not_rewritten(self):
        self.feed = [story(1, hours=30)]
        updater.write_public()
        day = next(p for p in (self.root / 'xeber' / 'gun').iterdir() if p.is_dir()) / 'index.html'
        stamp = day.stat().st_mtime_ns
        self.new_job()
        updater.write_public()
        self.assertEqual(stamp, day.stat().st_mtime_ns)


class ArchiveLimitsTest(unittest.TestCase):
    def test_section_page_stays_small_and_the_archive_keeps_every_page(self):
        now = 1798200000
        stories = {f'{i:016x}': [now - i * 60, 4, 'gundem', updater.STORY_VER] for i in range(1, 4001)}
        titles = {sid: (f'Gündəm xəbərinin uzun başlığı, bir neçə sözlə {sid}', 'Report') for sid in stories}
        page = updater.section_page('gundem', 'Gündəm', 'x', [], stories=stories, titles=titles)
        linked = re.findall(r'href="\.\./\.\./xeber/([0-9a-f]{16})/"', page)
        self.assertEqual(len(linked), updater.SECTION_STORY_MAX, 'bölmədə ən çox SECTION_STORY_MAX köhnə səhifə')
        self.assertEqual(linked, sorted(stories, key=lambda s: -stories[s][0])[:updater.SECTION_STORY_MAX], 'ən yeniləri')
        self.assertLess(len(page.encode('utf-8')), 60000, 'QIRMIZI XƏTT 3: bölmə səhifəsi yüngül qalır')
        days = updater.story_archive_days(stories, titles)
        self.assertEqual(sum(len(r) for r in days.values()), 4000, 'arxivdə hamısı')

    def test_sitemap_lists_every_story_page(self):
        stories = {f'{i:016x}': [1798200000 - i * 60, 4, 'gundem', updater.STORY_VER] for i in range(1, 9001)}
        with tempfile.TemporaryDirectory() as tmp, patch.object(updater, 'SITEMAP_FILE', pathlib.Path(tmp) / 'sitemap.xml'):
            updater.write_sitemap(stories, (), (), {'2026-12-25': 1798200000})
            locs = [e.text for e in ET.parse(pathlib.Path(tmp) / 'sitemap.xml').getroot().iter(NS)]
        self.assertEqual(sum('/xeber/' in u and '/gun/' not in u for u in locs), 9000, '5 000 həddi yoxdur')
        self.assertLessEqual(len(locs), 50000, 'bir xəritədə ən çox 50 000 ünvan')

    def test_sitemap_never_exceeds_fifty_thousand_urls_and_keeps_own_pages(self):
        stories = {f'{i:016x}': [1798200000 - i * 60, 4, 'gundem', updater.STORY_VER] for i in range(1, 49901)}
        own = [{'id': f'{0xf000000000000000 + i:016x}', 'sourceUrl': f'{updater.SITE}xeber/{0xf000000000000000 + i:016x}/',
                'publishedAt': '2026-12-25T08:00:00+00:00'} for i in range(900)]
        with tempfile.TemporaryDirectory() as tmp, patch.object(updater, 'SITEMAP_FILE', pathlib.Path(tmp) / 'sitemap.xml'), \
                patch.object(updater, 'STORY_SITEMAP_MAX', 49900):
            updater.write_sitemap(stories, (), own, {'2026-12-25': 1798200000})
            locs = [e.text for e in ET.parse(pathlib.Path(tmp) / 'sitemap.xml').getroot().iter(NS)]
        self.assertLessEqual(len(locs), 50000)
        self.assertTrue(all(a['sourceUrl'] in locs for a in own), 'öz səhifələr qalır')
        self.assertIn(f'{updater.SITE}xeber/{1:016x}/', locs, 'ən yeni xəbər səhifəsi qalır')

    def test_title_is_read_from_a_page_whose_h1_is_far_down(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(updater, 'STORY_DIR', pathlib.Path(tmp) / 'xeber'), \
                patch.object(updater, 'CACHE_DIR', pathlib.Path(tmp) / '.cache'):
            a = story(7, hours=1)
            d = pathlib.Path(tmp) / 'xeber' / a['id']
            d.mkdir(parents=True)
            d.joinpath('index.html').write_text(updater.story_page(a, {}), encoding='utf-8')
            self.assertEqual(updater._story_titles({a['id']: [1, 13, 'idman', updater.STORY_VER]}, [])[a['id']][0], a['title'])
            own = pathlib.Path(tmp) / 'xeber' / ('e' * 16)
            own.mkdir()
            own.joinpath('index.html').write_text('<html><head><title>Öz xəbər | 8ULDUZ</title></head><body>' + 'x' * 6000 +
                                                  '<h1>Öz xəbərin &quot;başlığı&quot;</h1></body></html>', encoding='utf-8')
            self.assertEqual(updater._story_page_title('e' * 16), 'Öz xəbərin "başlığı"', 'başqa şablon: <h1> bütün fayldan')


if __name__ == '__main__':
    unittest.main()
