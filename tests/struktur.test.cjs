// Struktur qoruyucuları (sahib, 2026-11-07: «strukturu elə qur ki, nə əlavə etsək, dəyişsək belə sayt ağırlaşmasın; bütün qırmızı
// cizgilərimiz ETİBARLI qorunsun»). Bu testlər konkret xüsusiyyəti yox, gələcək dəyişikliyin növünü tutur: yeni fayl ilk açılışa
// düşərsə, tənbəl modul şişərsə, sayta sərhədsiz qovluq əlavə olunarsa, xəbər yazan yeni skript mənbə qaydasını keçməzsə — test
// qırmızı olur və səbəbi deyir. Qaydanı yumşaltmaq yalnız sahibin açıq göstərişi ilə (docs/qirmizi-xetler.md, «Struktur»).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), zlib = require("node:zlib");
const root = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8").replace(/\r\n/g, "\n");
const gz = f => zlib.gzipSync(Buffer.from(read(f)), { level: 9 }).length;
const B = require("./budce.json"); // bütün büdcələr bir yerdə (sahib, 2026-11-09)

test("struktur 1: the first visit loads exactly these files — a new feature must be a lazy module, not another startup file", () => {
  const html = read("index.html");
  const scripts = [...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)].map(m => m[1]).sort();
  assert.deepEqual(scripts, ["./assets/app.min.js", "./assets/config.js", "./assets/content-policy.js"],
    "ilk açılışa yeni skript əlavə olunub — onu app.js-dən import() ilə yalnız lazım olanda yükləyin (bax: bayram.js, dinle.js)");
  const styles = [...html.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*href="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(styles, ["./assets/app.css"], "ilk açılışa yeni CSS faylı — stili tənbəl modulun özü yazsın");
  const preload = [...html.matchAll(/<link\b[^>]*rel="(?:modulepreload|preload)"[^>]*href="([^"]+)"/g)].map(m => m[1]);
  assert.ok(preload.every(h => h === "./assets/app.min.js" || /^https:\/\/wsrv\.nl\//.test(h)), "əvvəlcədən yükləmə yalnız app.min.js və ilk şəkil: " + preload.join(", "));
  const shellImgs = [...html.replace(/<main[\s\S]*?<\/main>/, "").matchAll(/<img\b[^>]*src="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(shellImgs, ["./assets/logo-80.png"], "qabıqda (hazır ilk ekrandan kənarda) yalnız loqo şəkli olur");
});

test("struktur 2: startup bytes have one total ceiling (gzip), so many small additions cannot add up unnoticed", () => {
  // Oxucuya gedən fayllar: kod kiçildilmiş nüsxədir (assets/app.min.js, mənbəsi app.js).
  const files = ["index.html", "assets/app.min.js", "assets/app.css", "assets/config.js", "assets/content-policy.js"];
  const sizes = Object.fromEntries(files.map(f => [f, gz(f)])), total = Object.values(sizes).reduce((a, b) => a + b, 0);
  assert.ok(sizes["index.html"] < B.kod["index.html.gz"], `index.html ${sizes["index.html"]} B gzip ≥ ${B.kod["index.html.gz"]} — hazır ilk ekran böyüyüb (prerender.cjs; büdcə tests/budce.json)`);
  assert.ok(total < B.kod["acilis.gz"], `ilk açılış kodu ${total} B gzip ≥ ${B.kod["acilis.gz"]}: ${JSON.stringify(sizes)} (büdcə tests/budce.json)`);
});

test("struktur 3: app.js has no static imports; every lazily loaded module exists and stays small", () => {
  const js = read("assets/app.js");
  assert.ok(!/^\s*import\s+[\w{*]/m.test(js), "app.js-də statik import ilk açılışı ağırlaşdırır — import() işlədin");
  const lazy = new Set([...js.matchAll(/import\(\s*[`'"](?:\$\{ASSET\}|\.\/)([\w-]+\.js)[`'"]\s*\)/g)].map(m => m[1]));
  assert.ok(lazy.size >= 5, "tənbəl modullar tapılmadı: " + [...lazy]);
  for (const f of lazy) {
    const p = path.join(root, "assets", f);
    assert.ok(fs.existsSync(p), "import() olmayan fayla: " + f);
    const n = read("assets/" + f).length;
    assert.ok(n < B.kod["tenbel.js"], `${f} ${n} B — tənbəl modul ${B.kod["tenbel.js"]} baytdan kiçik qalsın, böyüyürsə hissələrə bölün (tests/budce.json)`);
  }
  const pre = (read("sw.js").match(/cache\.addAll\(\[([^\]]*)\]/) || [])[1] || "";
  assert.ok(pre.includes("./assets/app.min.js") && !pre.includes("./assets/app.js"), "sw ilkin keş siyahısı tapılmadı (və ya mənbə app.js də endirilir)");
  for (const f of lazy) assert.ok(!pre.includes(f), `${f} service worker-in ilkin keşinə düşməsin (ilk ziyarətdə arxada endirilir)`);
});

test("struktur 4: pictures shipped with the site stay small", () => {
  for (const f of fs.readdirSync(path.join(root, "assets")).filter(f => /\.(png|jpe?g|webp|gif|svg|avif)$/i.test(f))) {
    const n = fs.statSync(path.join(root, "assets", f)).size;
    assert.ok(n < B.kod.sekil, `assets/${f} ${n} B — ${B.kod.sekil} baytdan böyük şəkil olmaz (kiçildin və ya wsrv.nl ilə verin; tests/budce.json)`);
  }
});

test("struktur 5: the site (GitHub Pages) only gets folders with a known bound — per-story files go to the arxiv branch", () => {
  const sh = read(".github/scripts/pipeline.sh").replace(/\s#\s[^\n]*/g, "");
  const added = new Set();
  for (const line of sh.split("\n").filter(l => /git -C "\$REPO_DIR" add /.test(l))) {
    for (const m of line.matchAll(/add ([^2>;|]+?)(?: 2>|;|$)/g)) m[1].trim().split(/\s+/).filter(x => !x.startsWith("\"$")).forEach(x => added.add(x));
  }
  for (const m of sh.matchAll(/for name in ([a-z .-]+); do \[ -e "\$REPO_DIR\/\$name" \] && git -C "\$REPO_DIR" add/g)) m[1].trim().split(/\s+/).forEach(x => added.add(x));
  // Hər qovluğun həddi (sayı nə qədər xəbər olsa da böyümür) — yenisini əlavə edəndə həddini də burada yazın.
  const BOUND = {
    data: "sabit adlı fayllar; arxiv bölmə başına 200 xəbər", "sitemap.xml": "bir fayl", "sitemap-news.xml": "bir fayl", "feed.xml": "bir fayl", "robots.txt": "bir fayl", "index.html": "bir fayl",
    bolme: "bölmə səhifələri + sosial yazı səhifələri (30 gün, ≤ 400)", x: "paylaşma səhifələri, 25 saat (prune_share_pages)", xeber: "3+ mənbəli xəbərlər, 30 gün",
    icmal: "gündə 2 icmal", rayon: "rayon siyahısı qədər", movzu: "bölmələrin alt mövzuları qədər (assets/bolme.js)", bolmeler: "bir səhifə", menbeler: "bir səhifə", idman: "idman mövzuları; cədvəldə yeri olan komandalar və liqalar; oyunlar: başlamasına 14 gün qalandan 60 gün sonraya qədər, Azərbaycan yarışları mövsüm boyu; transfer: liqa başına bir səhifə (komanda-sehife.cjs)", "sitemap-movzu.xml": "bir fayl", "sitemap-idman.xml": "bir fayl",
  };
  assert.deepEqual([...added].sort(), Object.keys(BOUND).sort(), "sayta yeni qovluq yazılır — həddi yoxdursa arxiv budağına (arxiv.cjs) yazın");
  const up = read("updater.py");
  assert.ok(/SHARE_KEEP_S, SHARE_PARTS = 25 \* 3600/.test(up) && /STORY_KEEP_S = 30 \* 86400/.test(up) && /SOCIAL_ARCHIVE_DAYS, SOCIAL_ARCHIVE_MAX = 30, 400/.test(up), "qovluqların silinmə müddəti dəyişib");
});

test("struktur 6: every Node script that sends or publishes stories applies the site's source rule (red line 2)", () => {
  const writers = ["gunluk-plan.cjs", "topics.cjs", "komanda-sehife.cjs", "izle.cjs", "arxiv.cjs", "social.cjs", "prerender.cjs", "sosial-video.cjs", "video-ssenari.cjs", "video-xeber.cjs", "video-hava.cjs", "video-maraqli.cjs", "video-dunya.cjs", "video-kanal.cjs", "video-hesab.cjs", "video-kino.cjs", "tiktok.cjs", "youtube.cjs", "son-deqiqe.cjs", "sahib-bot.cjs", "metn.cjs"];
  for (const f of writers) assert.ok(/policyViolation|content-policy/.test(read(".github/scripts/" + f)), `${f} mənbə qaydasını (policyViolation) işlətmir`);
  // tixac.cjs: öz ölçüsü (Mapbox), başqa saytın xəbərini yazmır. meta-yoxla.cjs: Meta açarını və statistikanı yalnız oxuyur, heç nə paylaşmır.
  // tiktok-demo.cjs: saytın ekran yazısı (TikTok App review demo), xəbər yazmır və paylaşmır — göstərdiyi sayt və video artıq qaydadan keçib.
  // video-arxiv.cjs: yalnız klip metadatası (yer, lisenziya, yoxlama) yazır, xəbərin mətnini və başlığını işlətmir.
  // veb-video.cjs: YouTube-a yüklənmiş (youtube.cjs policyReason-dan keçmiş) videonun kiçik nüsxəsini və YouTube nömrələrinin siyahısını
  // R2-yə yazır; mətn yoxdur, lentə yalnız data/video.json-da onsuz da olan öz videomuz düşür.
  // video-menbe.cjs: xəbərin mənbə səhifəsindən video faylını yükləyir (görüntü), mətn yazmır; xəbərin özü və videonun mətni qaydadan sosial-video.cjs və
  // video-xeber.cjs-də keçir. Dünya videoları (video-dunya.cjs) xarici mənbədən mətn gətirir — yuxarıdakı siyahıdadır.
  // video-dil.cjs: video dil profilini (.github/video-dil/*.json) oxuyur, heç nə yazmır və paylaşmır; profili işlədən skriptlər yuxarıdakı siyahıdadır.
  // video-qayda.cjs: media qaydası (sahib, 2026-11-27) — yalnız mətni və kadrın cavabını yoxlayır, şəbəkə işi yoxdur, heç nə yazmır; onu
  // video-ssenari.cjs checkText çağırır (o, yuxarıdakı siyahıdadır və saytın qaydasını da işlədir).
  // video-sekil.cjs: xəbərin mənbə səhifəsindən şəkilləri yükləyir (görüntü), mətn yazmır; xəbərin özü və videonun mətni qaydadan
  // sosial-video.cjs və video-xeber.cjs-də keçir (video-menbe.cjs kimi).
  // qaynar-hesabat.cjs: qaynar hadisə videomuzun vaxtını rəqiblərin Instagram Reels vaxtı ilə müqayisə edir — yalnız oxuyur (Business
  // Discovery), işin xülasəsinə cədvəl yazır, heç nə paylaşmır və lentə yazmır.
  // sinaq-hesabat.cjs: oxunuş sınağının hesabatı — öz videolarımızın Instagram/Facebook statistikasını yalnız oxuyur, işin xülasəsinə
  // cədvəl yazır, heç nə paylaşmır və lentə yazmır.
  // video-ai.cjs: klipin süni intellektlə hazırlanıb-hazırlanmadığını yoxlayır (kadrlar, mənbə mətni, metadata) — xəbərin mətnini yazmır, heç nə paylaşmır;
  // ai-yoxla.cjs onun canlı kalibrovkasıdır (heç nə yazmır və paylaşmır).
  // video-ortuk.cjs: mənbə klipinin kadrlarında yad loqo, su nişanı, altyazı qutularını tapır (ffmpeg, Gemini) və hazır videonu yoxlayır —
  // xəbərin mətnini işlətmir və yazmır, heç nə paylaşmır; xəbərin özü və mətni qaydadan sosial-video.cjs və video-xeber.cjs-də keçir.
  // sekil-isit.cjs: img Worker-dən yalnız şəkil soruşur (R2-ni isidir), heç nə yazmır və paylaşmır; ünvanlar prerender.cjs-in homeView-undandır.
  // dil-yoxla.cjs: dil qapısı (sahib, 2026-11-29) — yalnız mətnin sözlərini lüğətlə yoxlayır, şəbəkə işi yoxdur, heç nə yazmır və paylaşmır; onu
  // video-ssenari.cjs checkText çağırır (o, yuxarıdakı siyahıdadır). dil-lugat.cjs: arxiv budağındakı (artıq qaydadan keçmiş) sətirlərdən
  // söz siyahısı və həftəlik hesabat qurur — xəbər yazmır, paylaşmır.
  // video-futbol.cjs: futbol nəticəsinin bütün qollarını hadisənin mənbə səhifələrindəki kliplərdən yığır (video-menbe.cjs kimi görüntü,
  // Gemini yalnız kadrdakı qolları sayır) — mətn yazmır, paylaşmır; xəbər və mətn qaydadan sosial-video.cjs və video-xeber.cjs-də keçir.
  // video-yazi.cjs: mənbə videosunun danışığını yazır (video_yazi.py, faster-whisper) — şəbəkə işi yoxdur, heç nə yazmır və paylaşmır; yazını
  // işlədən video-hesab.cjs və video-dunya.cjs yuxarıdakı siyahıdadır: yazının özü və ondan qurulan mətn xarici mənbə qaydasından orada keçir.
  // gemini-say.cjs: Gemini kvota dəftəri — yalnız sorğuları sayır (model, məqsəd), xəbər mətni görmür, heç nə yazmır və paylaşmır.
  // tixac-paylas.cjs: öz tıxac ölçümüzü (tixac.json, Mapbox) paylaşır — mətn küçə adı və rəqəmlərdən qurulur, başqa saytın xəbəri yoxdur
  // (tixac.cjs kimi); xəbər lentinə yazmır.
  // qadaga.cjs: sərt qapı — şəkli/kadrı Decision API-yə verib bal alır (azyaşlıya zorakılıq, çılpaqlıq); mətn yazmır, paylaşmır.
  // video-serhed.cjs: mənbə klipinin səs enerjisini ölçür (ffmpeg) və klipin başını/sonunu fasiləyə çəkir — mətn görmür, heç nə yazmır və paylaşmır;
  // onu video-xeber.cjs çağırır (yuxarıdakı siyahıdadır).
  // video-durum.cjs: video işlərinin növbəsi (GitHub Actions API) və vəziyyətin (seçim siyahısı, Gemini dəftəri) bir işdən o birinə birləşməsi —
  // xəbər seçmir, mətn qurmur, lentə yazmır və paylaşmır; siyahıdakı xəbərlər artıq sosial-video.cjs-də qaydadan keçib.
  // video-x-isti.cjs: isti X hesablarının təzə videolarını (FxTwitter) işin qovluğuna yığır — xəbər yazmır, paylaşmır; mətni saytın qaydasından
  // video-dunya.cjs xNamizedler/xMetn-də keçir (yuxarıdakı siyahıdadır).
  // video-tecili.cjs: xəbərin və kanal paylaşımının təcili olub-olmadığını başlıqdan, yaşdan və baxışdan deyir — şəbəkə işi yoxdur, heç nə
  // yazmır və paylaşmır; onu sosial-video.cjs teciliSec çağırır (yuxarıdakı siyahıdadır, qayda orada keçir).
  // video-turkiye.cjs: videonun Türkiyə haqqında olub-olmadığını mətndən və mənbədən deyir (Türkiyə payı) — şəbəkə işi yoxdur, heç nə yazmır və
  // paylaşmır; onu sosial-video.cjs çağırır (yuxarıdakı siyahıdadır).
  // ig-artim.cjs: öz Instagram hesabımızın statistikasını və izləyici sayını yalnız oxuyur (GET), işin xülasəsinə cədvəl yazır, heç nə
  // paylaşmır və lentə yazmır (meta-yoxla.cjs kimi).
  // az-maraq.cjs: Azərbaycan maraq balının ölçüsü — öz videolarımızın Instagram statistikasını yalnız oxuyur (sinaq-hesabat.cjs kimi), çəki
  // cədvəlini öz keşinə və işin xülasəsinə yazır; xəbər mətni qurmur, lentə yazmır və paylaşmır.
  // videolent-yoxla.cjs: Videolentin növbə faylında türkcə izahı silir və eyni hekayənin videolarını qruplayır («hk») — mətn yazmır,
  // yalnız sahə silir və nişan qoyur; lentə gedən sətir saytda oz_x.reel_check-dən (Azərbaycan mövzusu qaydası) keçir.
  // fb-sil.cjs: sahibin göstərişi ilə adı açıq verilən Facebook videolarını silir (və ya başlığa görə nömrəni yalnız oxuyur) — xəbər yazmır,
  // paylaşmır.
  // paylasim-nezaret.cjs: öz video postlarımızı platformalardan yalnız oxuyur (Graph, YouTube), qaydaları yoxlayır, video-dayan budağına blok,
  // GitHub-a issue və sahibə Telegram xəbərdarlığı yazır — xəbər yazmır, paylaşmır və lentə yazmır. video-blok.cjs: həmin blokları oxuyur və yazır.
  // video-tekrar.cjs: hadisənin izi və platformanın öz siyahısında təkrar (2026-12-02) — yalnız mətnləri müqayisə edir, şəbəkə işi yoxdur,
  // heç nə yazmır və paylaşmır; onu sosial-video.cjs, youtube.cjs və tiktok.cjs çağırır (yuxarıdakı siyahıdadır).
  // video-qoruyucu.cjs: video zəncirinin qoruyucuları (fırlanma, Facebook açarının yoxlaması, köhnə keş; 2026-12-03 auditi) — iş siyahısını və
  // açarı oxuyur, xəbər seçmir, mətn qurmur, lentə yazmır və paylaşmır.
  // veziyyet.cjs: proseslərin vəziyyət faylını (Telegram abunəçiləri, TikTok token zənciri) şifrəli paket kimi öz *-veziyyet budağına
  // aparır və oradan bərpa edir (2026-12-03 auditi) — xəbər seçmir, mətn qurmur, lentə yazmır və paylaşmır.
  // saglamliq.cjs: «[sağlamlıq]» issue-larını açır və bağlayır (2026-12-03 auditi) — xəbər seçmir, mətn qurmur, lentə yazmır və paylaşmır.
  // video-sonra.cjs: «sonra göndər» növbəsi (2026-12-03) — youtube.cjs/tiktok.cjs-in vəziyyətinə qeyd yazır və video-yeniden.yml-i
  // dispatch edir; xəbər yazmır, özü heç nə paylaşmır (paylaşmanı youtube.cjs/tiktok.cjs edir, yuxarıdakı siyahıdadır).
  // gozetci-yoxla.cjs: GitHub-dan kənar gözətçinin (Cloudflare Worker) status ünvanını oxuyur və «[sağlamlıq] Gözətçi susur» issue-su
  // yazır (qarşılıqlı nəzarət, 2026-12-03) — xəbər seçmir, mətn qurmur, lentə yazmır və paylaşmır.
  // video-xeta.cjs: video işlərinin uğursuzluqlarını addıma görə təsnif edir (qapı rəddi / real xəta) və «[sağlamlıq]» issue yazır — xəbər yazmır.
  // token-yoxla.cjs: platforma tokenlərini yoxlayır (2026-12-03 auditi) və «[sağlamlıq] Token: …» issue-ları yazır — xəbər yazmır, paylaşmır.
  // x-dil.cjs: X yazıçısının sətirləri üçün dil qapısı (dil-yoxla.cjs; 2026-12-03, PR #659) — yalnız yoxlayır, heç nə yazmır və paylaşmır.
  // reqem.cjs: rəqəm qapısının oxunuşu (2026-12-06; 70,000 = 70 000 = 70 min) — təmiz funksiya, heç nə yazmır, şəbəkə işi yoxdur.
  // az-movzu.cjs: videonun mövzusu Azərbaycandırmı (2026-12-06, «D»; düstur və nəzarətçi) — təmiz funksiya, saytın qaydasını (content-policy.js
  // leaderTerms) yalnız oxuyur, heç nə yazmır və paylaşmır.
  // gecikme.cjs: xəbərin aşkarlama gecikməsi (sahib 2026-12-06) — update.yml jurnalından yalnız mənbə adı və saniyələri oxuyur, işin
  // xülasəsinə cədvəl və «[sağlamlıq] Xəbər gecikir» issue-su yazır; xəbər mətni görmür, lentə yazmır və paylaşmır.
  // ig-url.cjs: hazır videonu Instagram üçün R2-yə müvəqqəti yazır və imzalı ünvan verir (2026-12-07) — mətn görmür, xəbər yazmır;
  // paylaşmanı sosial-video.cjs edir (yuxarıdakı siyahıdadır), fayl konteyner hazır olan kimi silinir.
  // sahib-axtar-yoxla.cjs: sahibin ekran şəkli axtarışının canlı yoxlaması (2026-12-09) — X-dən yalnız oxuyur, heç nə yazmır və paylaşmır.
  // video-dogrula.cjs: başlığın dəqiqliyi qapısı (2026-12-09) — başlığı sübutla tutuşdurur, yalnız sübutdan yenidən yazır; xəbər seçmir və mənbə qaydasını aşmır (seçim ortukluSec-də policyViolation-dan keçib).
  // Video qaydaları və növbə qeydlərinin oxunması. Bu üç modul xəbər dərc etmir.
  // video-baxis.cjs yalnız əvvəlcədən yoxlanmış videonu özəl çata göndərir, ictimai xəbər dərc etmir.
  // video-telefon.cjs yalnız kadr həndəsəsi və FFmpeg filtrlərini hesablayır.
  assert.doesNotMatch(read(".github/scripts/video-telefon.cjs"), /\b(?:require|fetch|import)\b/);
  // transfer.cjs: transfer siyahılarını (Vikipediya, CC BY-SA) yığır: oyunçu, klub, tarix, məbləğ — xəbər mətni yoxdur, lentə yazmır və
  // paylaşmır. transfer-bolme.cjs həmin siyahını səhifə bölməsinə çevirir, səhifəni komanda-sehife.cjs yazır (yuxarıdakı siyahıdadır).
  // sahib-yeniden.cjs şəxsi əmrin imzasını və hesab siyahısını yoxlayır, məzmun göndərmir.
  const known = new Set([...writers, "transfer.cjs", "transfer-bolme.cjs", "sahib-yeniden.cjs", "video-telefon.cjs", "video-baxis.cjs", "video-axin.cjs", "video-novbe-oxu.cjs", "video-paket-oxu.cjs", "video-paket.cjs", "video-dogrula.cjs", "video-faza.cjs", "video-eman.cjs", "video-ai.cjs", "ai-yoxla.cjs", "sahib-axtar-yoxla.cjs", "ig-url.cjs", "gunluk-xulase.cjs", "gecikme.cjs", "x-dil.cjs", "reqem.cjs", "az-movzu.cjs", "gozetci-yoxla.cjs", "video-xeta.cjs", "video-qoruyucu.cjs", "dil-qrammatika.cjs", "meta-post-status.cjs", "veziyyet.cjs", "token-yoxla.cjs", "saglamliq.cjs", "paylasim-nezaret.cjs", "video-blok.cjs", "indexnow.cjs", "milli.cjs", "serve.cjs", "speed.cjs", "tixac.cjs", "meta-yoxla.cjs", "tiktok-demo.cjs", "video-arxiv.cjs", "ses-lugat.cjs", "veb-video.cjs", "video-dil.cjs", "video-menbe.cjs", "video-qayda.cjs", "video-sekil.cjs", "sekil-isit.cjs", "video-ortuk.cjs", "qaynar-hesabat.cjs", "sinaq-hesabat.cjs", "dil-yoxla.cjs", "dil-lugat.cjs", "video-futbol.cjs", "video-yazi.cjs", "gemini-say.cjs", "tixac-paylas.cjs", "video-serhed.cjs", "video-durum.cjs", "video-x-isti.cjs", "video-turkiye.cjs", "video-tecili.cjs", "video-tecili-lent.cjs", "video-kilid.cjs", "az-maraq.cjs", "ig-artim.cjs", "qadaga.cjs", "fb-sil.cjs", "videolent-yoxla.cjs", "video-tekrar.cjs", "video-sonra.cjs"]);
  // video-berpa.cjs yalnız yerli klipdəki qeyd olunmuş kadr sahələrini bərpa edir.
  known.add("video-berpa.cjs");
  const all = fs.readdirSync(path.join(root, ".github/scripts")).filter(f => f.endsWith(".cjs"));
  assert.deepEqual(all.filter(f => !known.has(f)), [], "yeni Node skripti: xəbər yazırsa policyViolation işlətsin və bu siyahıya əlavə olunsun");
});

test("struktur 7: the live-site speed check also runs in the busy part of the day (data grows, code does not change)", () => {
  const wf = read(".github/workflows/speed.yml");
  const cron = (wf.match(/cron: "([^"]+)"/) || [])[1] || "";
  const hours = cron.split(" ")[1].split(",").map(Number);
  assert.ok(hours.length >= 4 && hours.some(h => h >= 8 && h <= 14), "sürət ölçüsü gün ərzində (lent ən böyük olanda) da işləsin: " + cron);
});
