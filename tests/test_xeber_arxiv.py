"""Hər xəbər səhifəsinə saytın içindən keçid və sayt xəritəsində yer (sahib, 2026-12-25: «mümkün hər bir detal indekslənirmi?»).

Canlı ölçü (2026-12-25): xeber/index.json-da 27 666 səhifə, bolme/idman isə 1 700 idman səhifəsindən 8-nə keçid verirdi, çünki
lentdən çıxmış səhifənin başlığı faylın ilk 4000 simvolunda axtarılırdı və <h1> #row sətrindən sonra, 4,5–7 KB-dadır. Sayt
xəritəsində də yalnız ən yeni 5 000 səhifə var idi. Sınaqlar istehsal yolu ilə gedir: write_public() lentlə, sonra lentsiz (xəbər
lentdən çıxıb, yeni işin keşi boşdur) çağırılır və yazılmış fayllar oxunur. Sayt xəritəsi axtarış robotu kimi oxunur: robots.txt →
sitemap.xml və xeber/sitemap.xml (siyahı) → günlük fayllar.
"""
import datetime
import json
import os
import pathlib
import re
import tempfile
import unittest
import xml.etree.ElementTree as ET
from unittest.mock import patch

import oz_derc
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

    def crawl_locs(self):
        """robots.txt-dəki hər xəritə, siyahıdırsa (sitemapindex) içindəki fayllar: robotun gördüyü bütün ünvanlar."""
        out, todo = [], [l.split(': ', 1)[1].strip() for l in (self.root / 'robots.txt').read_text(encoding='utf-8').splitlines()
                         if l.startswith('Sitemap: ')]
        while todo:
            rel = todo.pop(0)[len(updater.SITE):]
            path = self.root / rel
            if rel == 'sitemap-movzu.xml':
                continue   # başqa iş axınındadır (topics.cjs, publish_main)
            self.assertTrue(path.is_file(), f'robots.txt və ya siyahıdakı xəritə faylı var: {rel}')
            root = ET.parse(path).getroot()
            if root.tag.endswith('sitemapindex'):
                todo += [e.text for e in root.iter(NS)]
            else:
                out += [e.text for e in root.iter(NS)]
        return out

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
        locs = self.crawl_locs()
        self.assertNotIn(f'{updater.SITE}xeber/{rows[0]["id"]}/', [e.text for e in ET.parse(self.root / 'sitemap.xml').getroot().iter(NS)],
                         'xəbər səhifələri hər yayımda dəyişən sitemap.xml-də deyil, günlük fayllardadır')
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
        first = (self.root / 'xeber' / 'gun' / days[0] / 'index.html').read_text(encoding='utf-8')
        self.assertGreaterEqual(len(days), 3)
        self.assertIn(f'href="{updater.SITE}xeber/gun/{days[-2]}/">← ', one, 'ən yeni gün: ← əvvəlki gün')
        self.assertNotIn(' →</a>', one)
        self.assertIn(f'href="{updater.SITE}xeber/gun/{days[1]}/">', first.split(' →</a>')[0][-200:], 'ən köhnə gün: sonrakı gün →')
        self.assertNotIn('">← ', first)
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
        locs = self.crawl_locs()
        self.assertNotIn(f'{updater.SITE}xeber/{drop["id"]}/', locs, 'xəritədən düşür')
        self.assertIn(f'{updater.SITE}xeber/{keep["id"]}/', locs)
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
        self.assertFalse([l for l in self.crawl_locs() if '/xeber/' in l], 'xəritədə xəbər səhifəsi qalmır')
        self.assertEqual(sorted(p.name for p in (self.root / 'xeber').glob('sitemap-*.xml')), [], 'boş günün xəritə faylı silinir')

    def test_a_failed_step_upstream_does_not_wipe_the_archive(self):
        self.feed = [story(1, hours=3), story(2, hours=30)]
        updater.write_public()
        before, locs = self.days(), self.crawl_locs()
        pages = {d: (self.root / 'xeber' / 'gun' / d / 'index.html').read_text(encoding='utf-8') for d in before}
        for step in ('write_story_pages', '_story_titles'):
            self.new_job()
            with self.subTest(step=step), patch.object(updater, step, side_effect=RuntimeError('sınaq')):
                updater.write_public()
                self.assertEqual(self.days(), before, 'günlər silinmir')
                for d in before:
                    self.assertEqual((self.root / 'xeber' / 'gun' / d / 'index.html').read_text(encoding='utf-8'), pages[d])
                self.assertEqual(set(self.crawl_locs()), set(locs), 'xəritədə günlər və xəbər səhifələri qalır')

    def test_unreadable_titles_do_not_wipe_the_archive(self):
        self.feed = [story(1, hours=3), story(2, hours=30)]
        updater.write_public()
        before = {d: (self.root / 'xeber' / 'gun' / d / 'index.html').read_text(encoding='utf-8') for d in self.days()}
        self.new_job()
        with patch.object(updater, '_story_page_title', return_value=''):   # şablon dəyişib, başlıq oxunmur (xəta yoxdur)
            updater.write_public()
        self.assertEqual({d: (self.root / 'xeber' / 'gun' / d / 'index.html').read_text(encoding='utf-8') for d in self.days()}, before)

    def own_page(self, sid, title, hours, category):
        at = (datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(hours=hours)).replace(microsecond=0).isoformat()
        r = {'id': sid, 'title': title, 'publishedAt': at, 'sourceUrl': f'{updater.SITE}xeber/{sid}/',
             'summary': 'Səhər saatlarında hərəkət ləngiyib.', 'source': updater.OWN_SOURCE, 'category': category, 'lang': 'az'}
        (self.root / 'xeber' / sid).mkdir(parents=True)
        (self.root / 'xeber' / sid / 'index.html').write_text(oz_derc.page({'body': ['Səhər saatlarında hərəkət ləngiyib.']}, r),
                                                                encoding='utf-8')   # dərc hissəsinin yazdığı öz səhifə
        return r

    def section_of(self, sid):
        """Arxivdə xəbərin üstündəki bölmə başlığı (h2)."""
        for d in self.days():
            page = (self.root / 'xeber' / 'gun' / d / 'index.html').read_text(encoding='utf-8')
            at = page.find(f'href="{updater.SITE}xeber/{sid}/"')
            if at >= 0:
                return re.findall(r'<h2>(?:<a href="[^"]*/bolme/([a-z]+)/">[^<]*</a>|(Digər))</h2>', page[:at])[-1]
        return None

    def test_own_page_out_of_the_feed_is_in_the_archive_under_its_section(self):
        self.feed = [story(1, hours=3)]
        sid = 'e' * 16
        self.own_page(sid, 'Bakıda tıxac: Neftçilər prospekti', 50, 'gundem')
        updater.write_public()
        archive = ''.join((self.root / 'xeber' / 'gun' / d / 'index.html').read_text(encoding='utf-8') for d in self.days())
        self.assertIn(f'href="{updater.SITE}xeber/{sid}/">Bakıda tıxac: Neftçilər prospekti</a>', archive, 'öz səhifə də arxivdədir')
        self.assertIn(f'{updater.SITE}xeber/{sid}/', self.crawl_locs())
        self.assertEqual(self.section_of(sid), ('gundem', ''), 'lentdən çıxmış öz səhifə öz bölməsindədir (səhifənin bölmə keçidi)')

    def test_own_page_in_the_feed_is_under_its_feed_section_and_stays_there_after_leaving_the_feed(self):
        moved = 'c' * 16
        self.feed = [dict(self.own_page(moved, 'Bölməsi dəyişən xəbər', 2, 'heyat'), category='medeniyyet')]
        updater.write_public()
        self.assertEqual(self.section_of(moved), ('medeniyyet', ''), 'lentdəki sətir (bölməsi ilə) diskdəkindən üstündür')
        self.new_job()
        sid = 'd' * 16
        own = self.own_page(sid, 'Qarabağ çempionluq yolunda', 3, 'idman')
        self.feed = [story(1, hours=3, category='iqtisadiyyat'), own]
        updater.write_public()
        self.assertEqual(self.section_of(sid), ('idman', ''))
        day = self.root / 'xeber' / 'gun' / self.days()[0] / 'index.html'
        before = day.read_bytes()
        self.new_job()
        updater.write_public()
        self.assertEqual(self.section_of(sid), ('idman', ''), 'lentdən çıxandan sonra da')
        self.assertEqual(day.read_bytes(), before, 'gün yenidən yazılmır')

    def test_partly_unreadable_titles_keep_the_listed_pages_and_add_the_readable_new_ones(self):
        rows = [story(i, hours=2 + i) for i in range(1, 21)]
        self.feed = rows
        updater.write_public()
        listed = lambda: ''.join((self.root / 'xeber' / 'gun' / d / 'index.html').read_text(encoding='utf-8') for d in self.days())
        self.new_job()
        new, bad, drop = story(50, hours=1), story(51, hours=1.5), rows[4]
        self.feed = [new, bad]
        lost = {a['id'] for a in rows[:2]} | {bad['id']}   # ~10 %: şablon dəyişib, bu səhifələrin başlığı oxunmur
        real = updater._story_page_title
        updater.write_public()   # bad səhifəsi yazılsın (lentdə), sonra lentdən çıxsın
        self.new_job()
        self.feed = []
        with patch.object(updater, '_story_page_title', lambda sid: '' if sid in lost else real(sid)), \
                patch.object(updater, 'removed_ids', return_value={drop['id']}):
            updater.write_public()
        page = listed()
        for a in rows:
            if a is not drop:
                self.assertIn(f'xeber/{a["id"]}/">{updater._xml(a["title"])}</a>', page, 'arxivdəki səhifə başlığı oxunmasa da qalır')
        self.assertIn(f'xeber/{new["id"]}/', page, 'yeni səhifə düşür')
        self.assertIn(f'xeber/{bad["id"]}/', page, 'əvvəlki dövrədə yazılan başlıq qalır')
        self.assertNotIn(drop['id'], page, 'sahibin çıxardığı xəbər başlıqlar oxunmayanda da düşür')

    def test_titles_failing_completely_still_drop_a_removed_story(self):
        keep, drop = story(1, hours=3), story(2, hours=3.5)
        self.feed = [keep, drop]
        updater.write_public()
        self.new_job()
        with patch.object(updater, 'removed_ids', return_value={drop['id']}), \
                patch.object(updater, '_story_titles', side_effect=TypeError('sınaq')):
            updater.write_public()
        page = ''.join((self.root / 'xeber' / 'gun' / d / 'index.html').read_text(encoding='utf-8') for d in self.days())
        self.assertNotIn(drop['id'], page, 'silinmiş səhifəyə keçid qalmır')
        self.assertIn(f'xeber/{keep["id"]}/">{updater._xml(keep["title"])}</a>', page)

    def archive_lastmods(self):
        tree = ET.parse(self.root / 'sitemap.xml').getroot()
        return {u.find(NS).text: u.find(NS.replace('loc', 'lastmod')).text for u in tree
                if '/xeber/gun/' in u.find(NS).text}

    def index_lastmods(self):
        return dict(re.findall(r'<loc>([^<]+)</loc><lastmod>([^<]+)</lastmod>', (self.root / 'xeber' / 'sitemap.xml').read_text(encoding='utf-8')))

    def test_lastmod_is_when_the_page_changed_not_the_newest_story(self):
        t0 = updater.time.time()
        late, past_row = story(3, hours=30.5), story(2, hours=30.5)   # keçmiş gün; late-in səhifəsi gec açılır
        self.feed = [story(1, hours=3), past_row]
        with patch.object(updater.time, 'time', return_value=t0):
            updater.write_public()
        arch, idx = self.archive_lastmods(), self.index_lastmods()
        self.assertTrue(arch and idx)
        self.new_job()
        with patch.object(updater.time, 'time', return_value=t0 + 3600):
            updater.write_public()
        self.assertEqual((self.archive_lastmods(), self.index_lastmods()), (arch, idx), 'dəyişməyən səhifənin lastmod-u eyni qalır')
        self.new_job()
        self.feed = [late]
        with patch.object(updater.time, 'time', return_value=t0 + 7200):
            updater.write_public()
        when = updater._iso_utc(datetime.datetime.fromtimestamp(int(t0 + 7200), datetime.timezone.utc))
        past = datetime.datetime.fromtimestamp(updater._parse_dt(late['publishedAt']).timestamp(), updater.BAKU).date().isoformat()
        now_arch, now_idx = self.archive_lastmods(), self.index_lastmods()
        self.assertEqual(now_arch[f'{updater.SITE}xeber/gun/{past}/'], when, 'gec qoşulan xəbər keçmiş günün lastmod-unu indi edir')
        self.assertEqual(now_idx[f'{updater.SITE}xeber/sitemap-{past}.xml'], when, 'günlük xəritənin də')
        for loc, t in arch.items():
            if past not in loc and not loc.endswith('/xeber/gun/'):
                self.assertEqual(now_arch[loc], t, 'başqa günlər dəyişmir')
        for loc, t in idx.items():
            if past not in loc:
                self.assertEqual(now_idx[loc], t)

    def test_kept_archive_reports_its_own_lastmod_not_the_checkout_time(self):
        self.feed = [story(1, hours=3), story(2, hours=30)]
        updater.write_public()
        arch = self.archive_lastmods()
        job_start = updater.time.time() + 5000
        for p in (self.root / 'xeber' / 'gun').rglob('index.html'):
            os.utime(p, (job_start, job_start))   # actions/checkout hər faylın vaxtını işin başlanğıcı edir (cp -a saxlayır)
        self.new_job()
        with patch.object(updater, 'write_story_pages', side_effect=RuntimeError('sınaq')):
            updater.write_public()
        self.assertEqual(self.archive_lastmods(), arch, 'saxlanan arxiv öz dəyişmə vaxtını verir')

    def test_robots_and_section_footer_point_only_at_files_that_exist(self):
        self.feed = [story(1, hours=3)]
        with patch.object(updater, 'write_story_pages', side_effect=RuntimeError('sınaq')):   # birləşmədən sonrakı ilk dövrə alınmadı
            updater.write_public()
        self.assertNotIn('xeber/sitemap.xml', (self.root / 'robots.txt').read_text(encoding='utf-8'), 'faylı olmayan xəritə yoxdur')
        self.assertNotIn('xeber/gun/', (self.root / 'bolme' / 'idman' / 'index.html').read_text(encoding='utf-8'), 'arxiv yoxdursa keçid yoxdur')
        self.crawl_locs()
        updater.write_public()
        self.assertIn(f'Sitemap: {updater.SITE}xeber/sitemap.xml', (self.root / 'robots.txt').read_text(encoding='utf-8'))
        self.assertIn('<a href="../../xeber/gun/">Xəbər arxivi</a>', (self.root / 'bolme' / 'idman' / 'index.html').read_text(encoding='utf-8'))
        self.crawl_locs()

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

    def test_every_story_page_is_in_a_day_sitemap_and_a_past_day_file_does_not_change(self):
        now = 1798200000
        stories = {f'{i:016x}': [now - i * 60, 4, 'gundem', updater.STORY_VER] for i in range(1, 9001)}   # ~6 gün
        with tempfile.TemporaryDirectory() as tmp, patch.object(updater, 'STORY_DIR', pathlib.Path(tmp)):
            base = pathlib.Path(tmp)
            updater.write_story_sitemaps(stories)
            index = ET.parse(base / 'sitemap.xml').getroot()
            self.assertTrue(index.tag.endswith('sitemapindex'))
            files = [e.text for e in index.iter(NS)]
            locs = [e.text for f in files for e in ET.parse(base / f[len(updater.SITE + 'xeber/'):]).getroot().iter(NS)]
            self.assertEqual(sorted(locs), sorted(f'{updater.SITE}xeber/{sid}/' for sid in stories), 'hər səhifə bir dəfə, 5 000 həddi yoxdur')
            oldest = base / files[-1][len(updater.SITE + 'xeber/'):]
            text, stamp = oldest.read_text(encoding='utf-8'), oldest.stat().st_mtime_ns
            past = {p.name: p.read_bytes() for p in base.glob('sitemap-*.xml')}
            updater.write_story_sitemaps({**stories, 'f' * 16: [now + 60, 4, 'gundem', updater.STORY_VER]})   # yeni xəbər bu gün
            changed = [n for n, b in past.items() if (base / n).read_bytes() != b]
            self.assertEqual(changed, [f'sitemap-{datetime.datetime.fromtimestamp(now + 60, updater.BAKU).date()}.xml'],
                             'yalnız bugünkü fayl dəyişir: repo hər yayımda böyük fayl yazmır')
            self.assertEqual((oldest.read_text(encoding='utf-8'), oldest.stat().st_mtime_ns), (text, stamp), 'keçmiş gün yazılmır')

    def test_days_are_baku_days(self):
        late = int(datetime.datetime(2026, 12, 24, 20, 30, tzinfo=datetime.timezone.utc).timestamp())   # Bakı: 25.12 00:30
        stories = {'a' * 16: [late, 4, 'idman'], 'b' * 16: [late - 3600, 4, 'idman']}            # Bakı: 24.12 23:30
        days = updater.story_archive_days(stories, {sid: ('Başlıq ' + sid[0], '') for sid in stories})
        self.assertEqual([[r[1] for r in rows] for rows in days.values()], [['a' * 16], ['b' * 16]])
        self.assertEqual(list(days), ['2026-12-25', '2026-12-24'])
        self.assertIn('<small>00:30</small>', updater.story_archive_page('2026-12-25', days['2026-12-25']))
        with tempfile.TemporaryDirectory() as tmp, patch.object(updater, 'STORY_DIR', pathlib.Path(tmp)):
            updater.write_story_sitemaps(stories)
            self.assertIn('a' * 16, (pathlib.Path(tmp) / 'sitemap-2026-12-25.xml').read_text(encoding='utf-8'))
            self.assertIn('b' * 16, (pathlib.Path(tmp) / 'sitemap-2026-12-24.xml').read_text(encoding='utf-8'))

    def test_archive_page_escapes_titles_and_links_its_neighbours(self):
        title = 'A <b> & "__SITE__" __URL__ __MOD__ __CSP__ __ITEMS__'
        ts = int(datetime.datetime(2026, 12, 24, 10, 0, tzinfo=datetime.timezone.utc).timestamp())
        page = updater.story_archive_page('2026-12-24', [(ts, 'a' * 16, 'idman', title)], newer='2026-12-25', older='2026-12-23')
        with tempfile.TemporaryDirectory() as tmp:
            path = pathlib.Path(tmp) / 'index.html'
            self.assertEqual(updater._write_stamped(path, page, ts + 60), ts + 60)
            text = path.read_text(encoding='utf-8')
            self.assertEqual(updater._write_stamped(path, page, ts + 999), ts + 60, 'eyni məzmun: köhnə vaxt qalır')
        self.assertIn(f'<a href="{updater.SITE}xeber/{"a" * 16}/">{updater._xml(title)}</a>', text, 'başlıq olduğu kimi, qaçışla')
        self.assertNotIn('<b>', text)
        self.assertEqual(text.count('__MOD__'), 1, 'başlıqdakı __MOD__ toxunulmur, şablondakı vaxtdır')
        self.assertIn('<meta name="dcterms.modified" content="2026-12-24T10:01:00+00:00" />', text)
        self.assertIn('Content-Security-Policy', text)
        self.assertNotIn('__CSP__" />', text.split('</head>')[0], 'CSP yeri doldurulub')
        ld = json.loads(re.search(r'<script type="application/ld\+json">(.*?)</script>', text).group(1))
        self.assertEqual([i['item'] for i in ld['itemListElement']], [updater.SITE, f'{updater.SITE}xeber/gun/', f'{updater.SITE}xeber/gun/2026-12-24/'])
        nav = re.search(r'<p>(<a href="[^"]*xeber/gun/2026-12-23/">← [^<]*</a> · <a href="[^"]*xeber/gun/2026-12-25/">[^<]* →</a>)', text)
        self.assertTrue(nav, '← köhnə gün, yeni gün →')

    def test_old_code_does_not_read_the_full_title_cache(self):
        """Son sağlam nüsxə (köhnə kod, section_page-də hədd yoxdur) eyni işdə işə düşsə bütün başlıqları görüb bölməyə 4 000 keçid
        yazmasın: tam keşin faylı başqa addadır."""
        with tempfile.TemporaryDirectory() as tmp, patch.object(updater, 'CACHE_DIR', pathlib.Path(tmp)), \
                patch.object(updater, 'STORY_DIR', pathlib.Path(tmp) / 'xeber'):
            a = story(8, hours=1)
            (pathlib.Path(tmp) / 'xeber' / a['id']).mkdir(parents=True)
            (pathlib.Path(tmp) / 'xeber' / a['id'] / 'index.html').write_text(updater.story_page(a, {}), encoding='utf-8')
            updater._story_titles({a['id']: [1, 13, 'idman', updater.STORY_VER]}, [])
            self.assertFalse((pathlib.Path(tmp) / 'story_titles.json').exists(), 'köhnə kodun faylı')
            self.assertTrue(list(pathlib.Path(tmp).glob('story_titles*.json')))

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
