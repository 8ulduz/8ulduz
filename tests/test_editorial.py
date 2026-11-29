import base64
import importlib.util
import io
import json
import pathlib
import tempfile
import unittest
import sys

import content_policy

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / ".github/scripts"))
from check_outputs import enforce_policy
spec = importlib.util.spec_from_file_location("editorial_sync", ROOT / ".github/scripts/editorial_sync.py")
sync = importlib.util.module_from_spec(spec)
spec.loader.exec_module(sync)


class EditorialTest(unittest.TestCase):
    def test_publish_gate_purges_withdrawal_from_updated_archives_and_share_indexes(self):
        withdrawn={"id":"5e6cc2e84ced07dd","source":"Nocomment.az","sourceUrl":"https://nocomment.az/changed-title-555222","title":"Removed","category":"sosial"}
        kept={"id":"kept","source":"APA","sourceUrl":"https://apa.az/other-story-12345","title":"Kept","category":"sosial"}
        with tempfile.TemporaryDirectory() as tmp:
            root=pathlib.Path(tmp)
            for name in ("arxiv/sosial.json","paylas/11.json"):
                path=root/'data'/name
                path.parent.mkdir(parents=True,exist_ok=True)
                path.write_text(json.dumps({"articles":[withdrawn,kept],"count":2}),encoding="utf-8")
            result=enforce_policy(root)
            self.assertEqual(set(result),{"arxiv/sosial.json","paylas/11.json"})
            for name in result:
                data=json.loads((root/'data'/name).read_text(encoding="utf-8"))
                self.assertEqual([a['id'] for a in data['articles']],["kept"])
                self.assertEqual(data['count'],1)

    def test_the_requested_story_and_changed_slug_are_blocked_but_its_neighbour_is_allowed(self):
        self.assertTrue(content_policy.removed_article({"sourceUrl":"https://www.nocomment.az/another-title-555222?utm_source=x"}))
        self.assertTrue(content_policy.removed_article({"id":"5e6cc2e84ced07dd"}))
        self.assertFalse(content_policy.removed_article({"sourceUrl":"https://nocomment.az/another-title-555223"}))
        self.assertFalse(content_policy.removed_article({"sourceUrl":"https://apa.az/another-title-555222"}))

    def test_archive_and_alternative_sources_cannot_reintroduce_the_withdrawn_story(self):
        withdrawn={"source":"Nocomment.az","sourceUrl":"https://nocomment.az/new-title-555222","title":"Changed title"}
        kept={"source":"APA","sourceUrl":"https://apa.az/other-12345","title":"Other story","alts":[withdrawn]}
        clean,dropped=content_policy.enforce([withdrawn,kept])
        self.assertEqual(len(clean),1)
        self.assertEqual(clean[0]['alts'],[])
        self.assertEqual(sum(dropped.values()),1)

    def test_background_sync_uses_only_the_fixed_github_endpoint_and_keeps_the_last_good_list(self):
        row={"key":"apa.az#12345","urls":["https://apa.az/story-12345"],"keys":["apa.az#12345"],"ids":["id"]}
        def opener(records):
            def get(request,timeout):
                self.assertEqual(request.full_url,"https://api.github.com/repos/8ulduz/8ulduz/contents/assets/content-policy.js?ref=main")
                value='window.CONTENT_POLICY = '+json.dumps({"removedArticles":records})+';'
                return io.BytesIO(json.dumps({"encoding":"base64","content":base64.b64encode(value.encode()).decode()}).encode())
            return get
        with tempfile.TemporaryDirectory() as tmp:
            self.assertTrue(sync.sync_once(tmp,"8ulduz/8ulduz","test-only",opener({row['key']:row})))
            self.assertFalse(sync.sync_once(tmp,"8ulduz/8ulduz","test-only",opener({})))
            path=pathlib.Path(tmp)/'.cache/editorial-removals.json'
            before=path.read_text()
            with self.assertRaises(ValueError):sync.sync_once(tmp,"8ulduz/8ulduz","test-only",opener({"bad":{"urls":None}}))
            self.assertEqual(path.read_text(),before)
            older={**row,'urls':["https://apa.az/story-12345?old=1"]}
            sync.sync_once(tmp,"8ulduz/8ulduz","test-only",opener({row['key']:older}))
            self.assertEqual(set(json.loads(path.read_text())[row['key']]['urls']),{row['urls'][0],older['urls'][0]})

    def test_an_unchanged_policy_file_is_asked_conditionally_so_it_does_not_use_up_the_api_limit(self):
        """Kod auditi 2026-11-29: fayl 15 saniyədən bir şərtsiz soruşulurdu — saatda 240 sorğu, iş açarının saatlıq həddi 1000-dir.
        Dəyişməmiş fayla GitHub 304 qaytarır (həddə sayılmır); son siyahı yerində qalır, qərar yenə 15 saniyəyə çatır."""
        import email.message
        import urllib.error
        row = {"key": "apa.az#12345", "urls": ["https://apa.az/story-12345"], "keys": ["apa.az#12345"], "ids": ["id"]}
        sent = []
        class Reply(io.BytesIO):
            headers = {"ETag": 'W/"abc123"'}
        def get(request, timeout):
            sent.append(request.get_header("If-none-match"))
            if sent[-1] == 'W/"abc123"':
                raise urllib.error.HTTPError(request.full_url, 304, "Not Modified", email.message.Message(), None)
            value = 'window.CONTENT_POLICY = ' + json.dumps({"removedArticles": {row["key"]: row}}) + ';'
            return Reply(json.dumps({"encoding": "base64", "content": base64.b64encode(value.encode()).decode()}).encode())
        sync._ETAG.clear()
        self.addCleanup(sync._ETAG.clear)
        with tempfile.TemporaryDirectory() as tmp:
            path = pathlib.Path(tmp) / '.cache/editorial-removals.json'
            self.assertTrue(sync.sync_once(tmp, "8ulduz/8ulduz", "test-only", get))
            before = path.read_text()
            self.assertFalse(sync.sync_once(tmp, "8ulduz/8ulduz", "test-only", get), "304: dəyişiklik yoxdur")
            self.assertEqual(sent, [None, 'W/"abc123"'], "ikinci sorğu şərtlidir")
            self.assertEqual(path.read_text(), before, "son siyahı yerindədir")
            path.unlink()
            self.assertTrue(sync.sync_once(tmp, "8ulduz/8ulduz", "test-only", get), "yerli fayl itibsə şərtsiz soruşulur və yenidən yazılır")
            self.assertIsNone(sent[-1])
        other = "8ulduz/basqa"
        with tempfile.TemporaryDirectory() as tmp:
            def broken(request, timeout):
                return Reply(json.dumps({"encoding": "base64", "content": base64.b64encode(b'window.CONTENT_POLICY = {"removedArticles": {"bad": {"urls": null}}};').decode()}).encode())
            with self.assertRaises(ValueError):
                sync.sync_once(tmp, other, "test-only", broken)
            self.assertNotIn(other, sync._ETAG, "yoxlamadan keçməyən cavabın ETag-ı saxlanmır")

    def test_the_site_keeps_content_sources_and_the_fast_cycle_independent_of_admin_network_calls(self):
        self.assertIn('EDITORIAL_PID=$!',(ROOT/'.github/scripts/pipeline.sh').read_text())
        self.assertNotIn('editorial_sync', (ROOT/'updater.py').read_text())
        self.assertNotIn('api.github.com',(ROOT/'assets/app.js').read_text())
