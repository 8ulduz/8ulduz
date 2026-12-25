# Proses xəritəsi: ehtiyat, aşkarlama, bərpa, təcrid

2026-12-03 tarixli audit. Kod dəyişməyib, yalnız oxunub. Sahibin 2026-12-03 tələbi:

- hər proses avtomatik olsun və avtomatik ehtiyatı olsun;
- nasazlıq dərhal bilinsin, düzəliş özü başlasın, düzələndə iş əsas yola qayıtsın;
- proseslər bir-birinə zərər verməsin;
- fors-major (GitHub insidenti, API limiti, kvota, token) özü tanınsın.

Bu sənəd hər prosesi bu tələblə tutuşdurur. Mənbələr:

- `.github/workflows/*` və `.github/scripts/*` kodu;
- son 7 günün işləri (2026-11-26 – 12-03): 164 uğursuz, 105 ləğv, 0 başlamayan, 0 vaxtı keçən;
- 18 nümunə jurnal;
- keş və cron ölçüləri.

Audit 8ulduz hesabının API limitindən ~270 sorğu işlətdi.

«Ehtimal» yazılan yer koddan çıxarılıb, ölçülməyib.

## Ən vacib 6 fakt

1. **Bu repoda cron demək olar işləmir.** 7 gündə bütün workflow-lar üçün cəmi 178 cron işi olub. Hər iş təxminən gündə 2–3 dəfə başlayıb, iki cron arasındakı ən uzun ara 19–31 saatdır. Nümunələr:

   | İş | Cron | Gözlənilən | Real |
   |---|---|---|---|
   | Xəbər işi | `*/5` | 2016 | 18 |
   | Telegram botu | `*/10` | ~1000 | 18 |
   | Paylaşım nəzarətçisi | 15 dəqiqədən bir | ~100 | 0 |
   | IG izləyici | 2 saatdan bir | ~20 | 1 |

   Ona görə «cron ehtiyatdır» yazılan hər yerdə faktiki ehtiyat yoxdur. Yalnız cron-a bağlı işlər isə faktiki işləmir.
2. **Bütün iş axınları bir API limitini bölüşür.** Hamısı `GITHUB_TOKEN` işlədir. GitHub sənədində bu hədd repo üçün saatda 1000 sorğu yazılıb, amma ölçü başqa rəqəm göstərir.
   - **Düzəliş (2026-12-03, ölçü):** nəzarətçinin jurnalında `rate_limit` həddi saatda **5000** göstərir. Adi sərf saatda ~1000–1100 sorğudur, partlayışda 5 dəqiqədə ~340.
   - Bu hədd əvvəl heç yerdə idarə olunmurdu (PR «GitHub API büdcəsi», boşluq 2).
   - Bitəndə dispatch-lar və nəzarətçinin bütün yoxlamaları səssiz düşür, issue da açılmır.
   - Sessiyaların tokeni (saatda 5000, 2026-12-03 05:12-də bitən) ayrı limitdir, iş axınlarına toxunmur.
3. **GitHub Actions dayananda heç kim xəbər tutmur.** Xəbər işi, sayt yayımı və nəzarətçi eyni platformadadır, `githubstatus.com` yoxlanmır. GitHub-dan kənar gözətçi yoxdur.
4. **Keş 10 GB həddinin 9,35 GB-dadır** (1608 keş).
   - 7,4 GB-ı Whisper nitq modelinin nüsxələridir (`dil-asr-large-v3-turbo-v1`), onlardan 5,9 GB-ı PR-larda qalıb.
   - Bir neçə prosesin vəziyyəti yalnız keşdədir: Telegram abunəçiləri, TikTok tokeni, paylaşılanlar siyahısı.
   - Keş dolub silinməyə başlasa bunlar itə bilər.
5. **Video işi qırmızı olanda bu çox vaxt nasazlıq deyil, qapının rəddidir.** 54 qırmızı video işindən 43-nü video qapıları dayandırıb: yad örtük, oxunuş, tərcümə pəncərəsi. Real nasazlıqlar (Instagram 400, Facebook 403) bunların arasında itir.
6. **Platforma tokenlərinə gündəlik nəzarət yoxdur.** Facebook-un 403 (#200) xətası 4 gün ərzində 15 qırmızı işdə təkrarlandı, issue açılmadı.

## Ortaq resurslar

| Resurs | Kim işlədir | Hədd | İzlənirmi |
|---|---|---|---|
| `GITHUB_TOKEN` REST API | bütün iş axınları | saatda 5000 / repo (ölçü; sənəddə 1000) | Ölçülən sərf: saatda ~1000–1100. Koddan təxmin: xəbər işi 250–350, nəzarətçi ~250, video seçən 150–400, X dövrəsi 30–60. `dil-hesabat` bazar ertəsi yüzlərlə jurnal çəkir (6 paralel `gh run view --log`). İdarə: boşluq 2-nin PR-ı (siniflər, «[sağlamlıq]» issue). |
| Sessiyaların tokeni (8ulduz) | Claude sessiyaları | saatda 5000 | Yox; iş axınlarından ayrıdır |
| Gemini (2 açar) | video, X yazıçısı, son dəqiqə, video arxivi, səs lüğəti, dil hesabatı | model başına gündəlik | Dəftərə yalnız video, X və son dəqiqə yazır. Pay qapısını yalnız video oxuyur. |
| Meta Graph tətbiq limiti (#4) | profillər, video, son dəqiqə, tıxac, paylaşım nəzarətçisi, hesabatlar, meta yoxlaması | Meta-nın tətbiq həddi | Yox. 12-01 və 12-02-də (#4) görünüb. |
| Actions keşi | hamısı | 10 GB, köhnəsi silinir | Yox; 9,35 GB doludur |
| Eyni anda işləyən iş | hamısı | pulsuz planda 20 iş | Yox. İnsidentdə saatda 42-yə qədər video işi başladı; bu, xəbər işinin növbəsini gecikdirə bilər (ehtimal). |
| Cloudflare Workers | `img` və `x` (+ sürət ölçüsü) | gündə 100 000 sorğu (pulsuz) | Yox |
| Budaqlar | `live`, `main`, `x-novbe`, `son-deqiqe`, `tixac`, `arxiv`, `video-arxiv`, `dil-lugat`, `ses-lugat`, `video-dayan`, `ig` | — | `main`-ə xəbər işi və PR-lar yazır. Qalan hər budağa audit yalnız bir yazan tapıb. |

## Proseslər

**Prioritet:** Y yüksək, O orta, A aşağı.

**Başlanğıc** ilk sütunda mötərizədədir. «7 gündə N» faktiki işə düşmə sayıdır.

### Xəbər axını

| Proses | Asılılıq | Nasazlıq | Ehtiyat | Aşkarlama | Bərpa | Təcrid | Boşluq, prioritet |
|---|---|---|---|---|---|---|---|
| **Xəbər lenti** `update.yml`, `pipeline.sh`, `updater.py` (özünü dispatch edir, nəzarətçi də başladır; cron `*/5` — 7 gündə 18) | ~200 RSS lenti, futbol və məzənnə API-ləri; `live` budağı hər dəqiqə (`--force`); `main` 10 dəqiqədən bir; keş `updater-lkg2-`; `GITHUB_TOKEN` | mənbə düşür; səhv kod; push rədd olunur; Actions insidenti (12-02 17:51 işi: `live`-a yazılmadı, növbəti iş görünmədi, keş saxlanmadı); API limitində dispatch-lar düşür | LKG kodu, son sağlam fayl (`guard_outputs`), lentə 20 s, `self_watch`, nəzarətçi | yalnız jurnalda `::warning::`; LKG ilə işləmə, `degraded`, `main`-ə yazılmama səssizdir | var: zəncir özü davam edir, kod düzələndə LKG yenilənir | 8 prosesi bu iş başladır (yayım, profillər, son dəqiqə, X, tıxac, video, arxiv, nəzarətçi): dayansa hamısı dayanır, cron onları əvəz etmir | **Y** — «queued»da ilişən iş zənciri bloklayır (`update.yml:69-74` onu «işləyir» sayır); checkout düşəndə də fasiləsiz yeni iş başladır. **O** — LKG və `degraded` üçün issue yoxdur. |
| **Nəzarətçi** `watchdog.yml` (özünü 270 s-dən bir başladır; xəbər işi 5 dəqiqədən bir yoxlayır; cron — 7 gündə 17) | GitHub API (bir işdə ~20–25 sorğu, ehtimal), `live`-dakı `status.json` | API limiti bitəndə hər çağırış boş qaytarır, nəzarətçi heç nə etmir; Actions insidentində özü də işləmir | xəbər işi onu yenidən başladır | tək issue «Sayt yenilənmir», düzələndə özü bağlanır | ilişmiş işi dayandırır (yalnız `in_progress`), `update.yml`-i yenidən aktivləşdirir, Pages-i yenidən qurdurur | `GITHUB_TOKEN` limitinin ən böyük istehlakçısıdır; Zuğulba və paylaşım nəzarətçisini də yalnız o başladır | **Y** — Actions insidentini, API limitini, kvotanı, tokeni tanımır; «queued» işi ləğv etmir; GitHub-dan kənar ehtiyatı yoxdur. |
| **Sayt yayımı** `pages.yml` (PR birləşəndə; `main` yazısından sonra 3 cəhd; nəzarətçi) | Pages artefaktı və yayımı | artefakt siyahıda gecikir (11-29, düzəldilib); Pages insidenti | 8 s sonra bir təkrar; sayt əvvəlki yayımda qalır; dəqiqəlik məlumat `live`-dan gəlir | qırmızı iş; 30 dəqiqə köhnəlsə nəzarətçinin issue-su | növbəti `main` yazısı (10 dəqiqə) və ya nəzarətçi | yaxşıdır (`concurrency: pages`) | **A** — uzun Pages insidentində köhnə rejimə keçid əl ilədir. |
| **Xəbər arxivi** `arxiv.yml` (xəbər işi 15 dəqiqədən bir; cron — 17; push) | sayt lentləri, `arxiv` budağı (`--force`) | budaq oxunmur — toxunulmur | — | `::error::`, qırmızı iş | növbəti dövrədə | yaxşıdır | **A** — xəbər işi dayananda bu da dayanır. |
| **Xəbər mətni** `metn.yml` (5 saat 20 dəqiqəlik dövrə, növbəti iş növbədə; cron ehtiyatdır; 2026-12-25) | sayt lentləri, mənbə səhifələri, Gemini açar 3 (gündə ≤360 sorğu), `metn` budağı (`--force`) | budaq oxunmur — toxunulmur; Gemini cavab vermir — növbəti dövrədə | — | `::warning::`, qırmızı iş | növbəti dövrədə | yaxşıdır | **A** — düşsə səhifədə yalnız mətn olmur. |
| **Zuğulba gözətçisi** `zugulba-yoxla.yml` (nəzarətçi 6 saatdan bir; cron — 4) | `news.json`, mənbə səhifələri | skriptin özü düşə bilər | — | issue «Zuğulbada sübutsuz qeyd var» (7 gündə 5 qırmızı iş — qapı düzgün işləyib) | təmizlənəndə issue bağlanır | yalnız oxuyur | **A** — skript xətasında issue açılmır. |

### Video zənciri

| Proses | Asılılıq | Nasazlıq | Ehtiyat | Aşkarlama | Bərpa | Təcrid | Boşluq, prioritet |
|---|---|---|---|---|---|---|---|
| **Video xəbər: seçim, montaj, Facebook və Instagram** `sosial-video.yml`, `sosial-video.cjs`, `video-durum.cjs` (xəbər işi 3 dəqiqədən bir; seçən növbətini özü başladır; profillərin «qaynar» işi; cron — 17) | Gemini, Graph API (`FB_PAGE_TOKEN`), Open-Meteo, FxTwitter, t.me, IG Business Discovery; keş `sosial-video-<iş>-<cəhd>`; artefakt `video-durum` (X yazıçısı və son dəqiqə də yazır); `GITHUB_TOKEN` | insidentdə növbə görünüşü köhnəlir: 12-02-də hava videosu 4+8 dəfə getdi (#626 düzəltdi); seçən keşin yaşını yoxlamır; FB tokeni ölsə seçim və Gemini sərfi davam edir, namizəd «getdi» sayılır; Instagram `ProcessingFailedError` (7 iş, 4 cəhddən sonra); API limitində iş «artıq» sayılıb çıxır, video getmir | növbə təsdiqi (#626); platformanın son postları ilə təkrar yoxlaması; ffmpeg 3 cəhd; Edge alınmasa SARA səsi; seçən düşsə gözləyən davam edir | yalnız `::warning::`/`::error::` və qırmızı iş; issue yoxdur; qırmızıların 80%-i qapı rəddidir | növbə 3 dəqiqədən sonra yenidən qurulur | Actions səviyyəsində paralel işə hədd yoxdur (`concurrency` qrupu `run_id`-dir); Gemini kvotası və `GITHUB_TOKEN` başqaları ilə ortaqdır; fərq artefaktları yalnız son 30-u oxunur | **Y** — «N dəqiqədir video getməyib» siqnalı və issue yoxdur; köhnə keş yoxlaması yoxdur; paralel işə hədd yoxdur. **O** — FB tokeni ölsə seçim dayanmır; Instagram-a sonradan təkrar göndərmə yoxdur. |
| **Gemini qatı** `video-ssenari.cjs`, `gemini-say.cjs`, `x_yazici.py`, `son-deqiqe.cjs` (ortaq) | iki açar; ən yeni 3 flash + 2 flash-lite; ikinci açar yalnız birincinin günlük limitindən sonra; kvota günü 08:00 UTC | kvota bitir (12-02 axşamı video getmədi); etibarsız açar (400/403) «növbəti model» sayılır | flash → flash-lite; ikinci açar; limiti bitən model 60 dəqiqə soruşulmur; 6 saatlıq cavab keşi; kvota tempi və səhər ehtiyatı; önizləmə 80%-də dayanır. **Gemma yoxdur.** | jurnal, `gemini.json` dəftəri, gündəlik cədvəl; issue yoxdur | kvota günü yenilənəndə | X yazıçısı (gündə ~72 iş) flash-dan başlayır və ikinci açarı da yeyir; dəftərə yazır, pay qapısını oxumur. Video arxivi, səs lüğəti, dil hesabatı dəftərsizdir. | **Y** — prosesə görə pay yoxdur (xəbər və video önə keçmir); Gemma ehtiyatı yoxdur; etibarsız açar tanınmır. |
| **TikTok** `tiktok.yml`, video işinin `tiktok` addımı | TikTok API; refresh token hər yenilənəndə dəyişir. Audit vaxtı yalnız keşdə idi (`tiktok-state-`); boşluq 6-nın PR-ından sonra əsas yer `tiktok-veziyyet` budağıdır (şifrəli), keş ehtiyatdır | keş yazılmasa token itir, «yenidən qoşulmalıdır» (əl ilə); `tiktok` qrupuna üçüncü iş gələndə gözləyən ləğv olur | yoxdur | qırmızı iş; bitməyə 14 gün qalanda adi jurnal sətri | token itəndə yox | yalnız öz keşi | **Y** — token keşdən kənarda saxlanmalı və planlı yoxlanmalıdır. **O** — ləğv olunan video təkrar göndərilmir. |
| **YouTube və veb-video (R2)** `youtube.yml`, video işinin `youtube` və `veb-video` addımları | YouTube Data API, R2 | `invalid_grant`; `quotaExceeded`; `uploadLimitExceeded` (11-26); «kanal» növü xəbərdarlıqda dayanır, `YOUTUBE_ACIQ` ilə açılır (Axar.az, 12-01-dən; sahibin qaydası) | `quotaExceeded`-də pauza, sonra özü davam edir | qırmızı iş; gündəlik hesabat Telegram-a | kvota üçün bəli; token üçün yox | qrupa üçüncü iş gələndə gözləyən ləğv olur | **O** — planlı token yoxlaması yoxdur; ləğv olunan video təkrar göndərilmir. |
| **Paylaşım nəzarətçisi** `paylasim-nezaret.yml` (nəzarətçi 15 dəqiqədən bir; hər paylaşımdan sonra; cron — 0) | Graph, YouTube, Telegram; `video-dayan` budağı | FB tokeni ölsə xəta udulur; bir şəbəkə oxunsa da iş yaşıldır; TikTok oxunmur | üç başlanğıc yolu | pozuntuda «[nəzarətçi]» issue və Telegram | blok əl ilə açılır (sahibin qərarı) | yaxşıdır | **A** — qismən kor qalanda issue açılmır. |
| **Video arxivi** `video-arxiv.yml` (yalnız cron — 8) | Gemini (dəftərsiz), Pexels/Pixabay, `video-arxiv` budağı (`--force`) | kvota, açar | budaq oxunmasa montaj repodakı nüsxəni götürür | qırmızı iş | növbəti cron | Gemini sərfi görünmür | **A** |

### Profillər və köməkçi işlər

| Proses | Asılılıq | Nasazlıq | Ehtiyat | Aşkarlama | Bərpa | Təcrid | Boşluq, prioritet |
|---|---|---|---|---|---|---|---|
| **Profillərdə paylaş** `social.yml` (`main` yazısından 90 s sonra; cron — 17; push) | Telegram, Graph (FB, IG), LinkedIn, IndexNow; X-in açarları yoxdur, ona görə X ötürülür; keş `social-state-` | FB HTTP 403 (#200) icazə xətası: 11-29 – 12-02 arası 15 qırmızı iş; (#4) limitinə 6 saatlıq FB/IG fasiləsi ilə cavab verir; vəziyyət yalnız işin sonunda yazılır — iş kəsilsə təkrar post; keş tam itsə həmin dövrədə heç nə paylaşmır | iki başlanğıc yolu; FB/IG-də öz son postları ilə müqayisə (eyni başlığı təkrar saymır) | qırmızı yalnız heç bir şəbəkə alınmayanda; issue yoxdur | növbəti dövrə | Graph limiti ortaqdır; «qaynar» işi video işini başladır | **Y** — vəziyyəti hər postdan sonra və keşdən kənarda saxlamaq. **O** — token xətası (190, 200) üçün issue. |
| **Son dəqiqə kartı** `son-deqiqe.yml` (yalnız xəbər işi başladır, 20 s-dən bir yoxlayır; cron yoxdur; 7 gündə 110) | Gemini, Graph (FB, IG hekayə), Telegram, Chrome; `son-deqiqe` budağı (`--force`), `live` | xəbər işi və ya API limiti dayansa başlamır; Gemini cavab verməsə kart getmir; budaq oxunmadı (11-30) | dispatch alınmasa 20 s sonra təkrar | «Paylaş» addımı `continue-on-error` — xəta yaşıl qalır | növbəti namizəd | Gemini lite payı; IG kart sayğacı tıxacla ortaqdır | **O** — ehtiyat başlanğıc yoxdur; paylaşım xətası görünmür. |
| **X yazıçısı** `x-yazici.yml`, `x_yazici.py` (xəbər işi dəqiqədə bir yoxlayır; cron — 17) | FxTwitter (rəsmi API deyil), Gemini (flash-dan başlayır, embedding); `x-novbe` budağı (`--force-with-lease`); `az-maraq-` keşi | Gemini bitəndə X xəbəri yazılmır, iş yaşıl qalır; FxTwitter bağlansa yalnız «açılmayan hesab: N» | qısa videolar Gemini-siz gedir (ən çox baxılan); Anthropic yalnız Gemini açarı **yoxdursa** işləyir, ehtiyat deyil | qırmızı yalnız budaq və ya push alınmasa | kvota yenilənəndə | Gemini-nin ən böyük istehlakçısı; dəqiqədə bir `gh run list` | **Y** — lite model və pay qapısı. **O** — FxTwitter və Gemini düşəndə xəbərdarlıq. |
| **Tıxac** `tixac.yml` (xəbər işi; cron — 23) | Mapbox (gündə ≤3000), Graph, Telegram, `tixac` budağı (`--force`) | Mapbox tokeni; FB tokeni | budaq oxunmasa tarixçə qorunur | token xətası qırmızı; paylaşım xətası `continue-on-error` ilə səssiz | növbəti dövrə | Graph limiti | **A** — Mapbox-un aylıq həddi izlənmir. |
| **Telegram botu** `izle.yml` (yalnız cron `*/10` — 7 gündə 18) | Telegram; audit vaxtı abunəçilər yalnız keşdə idi (`izle-state-`); boşluq 6-nın PR-ından sonra əsas yer `izle-veziyyet` budağıdır (şifrəli), keş ehtiyatdır | cron demək olar işləmir: «Başlat»a saatlarla cavab gəlmir, 09:00/19:00 buraxılışı gecikə bilər; keş itsə abunəçilər həmişəlik itir | yoxdur | səssiz | yoxdur | eyni bot açarında `social.cjs` də `getUpdates` çağırır (toqquşma ehtimalı) | **Y** — zəncirə qoşmaq; abunəçiləri keşdən kənarda saxlamaq. |
| **Meta açarı yoxlaması** `meta-yoxla.yml` (yalnız cron — həftədə bir; PR) | Graph | 12-01-də (#4) limiti «açar etibarsızdır» kimi yazılıb (2 iş) | — | etibarsız açar qırmızıdır; bitməyə 14 gün qalanda yalnız `::warning::`, iş yaşıldır | — | Graph limitinə sorğu | **Y** — gündəlik yoxlama, issue, düzələndə bağlanması; limiti tokendən ayırmaq. |
| **Dil hesabatı** `dil-hesabat.yml` (cron — həftədə bir; PR) | `GITHUB_TOKEN`; 7 günün video işlərinin jurnalı (6 paralel); Gemini (dəftərsiz); `dil-lugat` budağı | jurnal xətaları udulur (`2>/dev/null`, `true`) | — | səssiz | — | bazar ertəsi `GITHUB_TOKEN` limitini tükəndirə bilər (ehtimal), onda xəbər işinin dispatch-ları düşür | **Y** — sorğu sayına hədd və ya jurnalı başqa yolla toplamaq. |
| **Hesabat və ölçülər** `ig-izleyici`, `az-maraq`, `qaynar-hesabat`, `sinaq-hesabat`, `ses-lugat`, `repo-olcu`, `speed` (hamısı yalnız cron; PR) | Graph, YouTube, Gemini (səs lüğəti, dəftərsiz), Worker | cron işləmir: 12-01-dən IG izləyici 1 dəfə (gözlənilən ~20), maraq balı 1 dəfə (gözlənilən ~7) — X yazıçısı köhnə maraq balı ilə işləyir (ehtimal); `sinaq-hesabat` Graph-a limitsiz sorğu edir; `qaynar-hesabat` PR-da da canlı tokenlə ≤130 sorğu edir | — | qırmızı iş; `qaynar-hesabat` YouTube dayananda sahibə Telegram yazır | növbəti cron | Graph (#4) limitini başqaları ilə bölüşür; `speed` `cancel-in-progress` ilə planlı ölçünü ləğv edə bilər; IG tarixçəsi yalnız keşdədir | **O** — zəncirə qoşmaq; Graph sorğularına pay. |

### GitHub-dan kənar

| Proses | Asılılıq | Nasazlıq | Ehtiyat | Aşkarlama | Bərpa | Təcrid | Boşluq, prioritet |
|---|---|---|---|---|---|---|---|
| **Cloudflare Worker-lər** `img`, `x`, `dinle` | Cloudflare pulsuz planı (gündə 100 000), R2, `live` budağı, Pages | `img` düşsə şəkil `wsrv.nl`-dən, sonra mənbədən gəlir (yalnız yavaşlıq); `x` düşsə paylaşma keçidləri, `/i/` şəkilləri, `.well-known` işləmir | `img` üçün var, `x` üçün yox | yoxdur | — | `img` və `x` bir gündəlik payı bölüşür: şəkil trafiki doldursa paylaşma keçidləri gecə yarısına qədər düşür | **O** — repodan yükləmə və sağlamlıq yoxlaması yoxdur. Worker-in cron tetiyi GitHub-dan kənar gözətçi ola bilər. |
| **Hetzner serveri** 46.225.217.90 (ehtiyat sayt `8ulduz-standby`, sınaq xidməti) | server, Caddy | — | — | repoda onu yoxlayan iş yoxdur | `Restart=always` | — | **Y** — ehtiyat sayta avtomatik keçid yoxdur. Repodan onun yeniləndiyi görünmür; serverə baxmaq lazımdır. |

### Yalnız əl ilə və yalnız PR

- `fb-sil.yml`, `video-yeniden.yml`: yalnız əl ilə işə salınır, bu normaldır.
- `check.yml`, `android.yml`, `ios.yml`, `oz-xeber.yml`, `oz-modul.yml`, `oz-menbe-yoxla.yml`, `ses-yoxla.yml`, `ses-server.yml`, `tiktok-demo.yml`: canlı budaqlara yazmır. Yan təsirləri:
  - Whisper keşləri (`dil-asr-…`) PR başına 1,5 GB tutur.
  - `main`-də sürət testi dəyişkəndir: 12-01-də push-da 5 dəfə düşüb (`second publishNews … less than half`).

## Son 7 günün uğursuz işləri: səbəblər

PR işlərini çıxanda 98 uğursuz iş qalır. Düşən addımlar və nümunə jurnallar üzrə:

| Say | İş və addım | Səbəb | Növ |
|---|---|---|---|
| 22 | Video: «Yad örtük» | kadrda yad yazı və ya loqo qalıb, video getmir | qapı (düzgün) |
| 11 | Video: «Videonu yoxla» | oxunuş və ya dil qapısı (nümunə: səsdə «Jorje» eşidilmir) | qapı (düzgün) |
| 10 | Video: «Video hazırla» | «danışıq 13,2 s, pəncərə 13,0 s — tərcümə axıradək verilmir»: fərq 0,2–0,4 s-dir | qapı; sərhəd hesabı yoxlanmalıdır |
| 7 | Video: «Paylaş» | Instagram `ProcessingFailedError` 4 cəhddə; Facebook getdi | platforma |
| 4 | Video: digər | apt-dən ffmpeg alınmadı; YouTube `uploadLimitExceeded`; kadr yoxlaması; xəbər seçimi | platforma / bizim |
| 15 | Profillərdə paylaş | Facebook HTTP 403 (#200) icazə xətası | token, icazə |
| 5 | Zuğulba gözətçisi | sübutsuz qeyd tapılıb (issue açılıb) | qapı (düzgün) |
| 5 | Kodu yoxla (push main) | `main`-də test düşüb (dəyişkən sürət testi) | bizim |
| 5 | Sürət ölçüsü | büdcə aşımı (ölçü səs-küyü, slayd şəkli 3 > 1) | ölçü |
| 2 | Meta açarı (main) | (#4) tətbiq limiti «açar etibarsızdır» kimi yazılıb | platforma; təsnif səhvdir |
| 2 | Qaynar hadisə | YouTube «kanal» növü dayandırılıb (video silinib) | sahibin qaydası |
| 1 | Xəbərləri yenilə | 12-02 insidenti: `live`-a yazılmadı, növbəti iş görünmədi, keş saxlanmadı | fors-major |
| 1 | Saytı yayımla | artefakt siyahıda gecikdi (11-29, düzəldilib) | platforma |
| 1 | Son dəqiqə | `son-deqiqe` budağı oxunmadı | platforma |
| 7 | Meta, tıxac, iOS (`claude/*`, `feat/*` budaqları) | birdəfəlik ölçülər və sınaqlar | — |

**Ləğv olunan 105 iş:**

- 55-i köhnə Pages rejimindəndir (11-26 – 11-29);
- qalanı əvəz olunan PR və sürət işləridir;
- 6-sı video, 4-ü profil işidir.

**12-02 insidenti (16:00–19:30):** 227 iş başladı, onlardan 100-ü video idi (saatda 33–42).

## Prioritetli boşluqlar (Mərhələ 2 üçün)

Zərərə görə sıralanıb. Mötərizədə tapşırığın istiqaməti göstərilib: (a) sağlamlıq nəzarətçisi, (b) resurs büdcəsi, (c) təcrid, (d) reqressiya testləri. Hər düzəlişə (d) testi əlavə olunur.

1. **Y — GitHub-dan kənar gözətçi və insidentin tanınması (a).**
   - Actions dayananda lent, yayım və nəzarətçi birlikdə dayanır, heç kim xəbər tutmur.
   - Cron ehtiyat deyil: xəbər işi 7 gündə 2016 əvəzinə 18 dəfə işləyib.
   - Plan: «[sağlamlıq]» iş axını `githubstatus.com`-u oxusun. Ayrıca, GitHub-dan kənarda pulsuz Cloudflare Worker cron-u `live/status.json`-a baxsın; köhnəlibsə xəbərdarlıq etsin və dispatch etsin.
2. **Y — `GITHUB_TOKEN` limitinə büdcə (b).**
   - `x-ratelimit-remaining` ölçülsün.
   - Limit azalanda ikinci dərəcəli işlər dayansın: dil hesabatı, video növbəsinin tez-tez yoxlaması, X dövrəsi. Xəbər lentinin dispatch-ları önə keçsin.
   - Limit bitəndə nəzarətçi sıfırlanma vaxtına qədər gözləsin və «[sağlamlıq] API limiti» issue-su açsın.
3. **Y — Xəbər zəncirinin ilişməsi (a).**
   - 6 dəqiqədən çox «queued» qalan iş ləğv olunsun.
   - Başlanğıc düşəndə dispatch fasilə ilə təkrarlansın (fasiləsiz fırlanmasın).
4. **Y — Video: paralel hədd, köhnə keş, ürək döyüntüsü (b, c, a).**
   - Seçən rolu keşin yaşını yoxlasın.
   - Eyni anda işləyən video işlərinə hədd qoyulsun.
   - «N dəqiqədir video getməyib» olanda issue açılsın, video gedəndə bağlansın.
   - FB tokeni ölübsə seçim dayansın.
5. **Y — Platforma tokenləri (a).**
   - Facebook, YouTube və TikTok gündəlik yoxlansın. Xətada issue açılsın, düzələndə bağlansın.
   - (#4) limiti etibarsız tokendən ayrılsın.
   - TikTok refresh tokeni keşdən kənarda saxlansın.
6. **Y — Vəziyyət keşdə, keş isə doludur (c).**
   - Telegram abunəçiləri, TikTok tokeni və paylaşılanlar siyahısı budağa (və ya başqa davamlı yerə) köçsün; yazılanda yoxlansın, səhv olsa geri qaytarılsın.
   - PR-ların Whisper keşləri təmizlənsin; PR-da böyük model keşi saxlanmasın.
7. **Y — Gemini payı və Gemma ehtiyatı (b).**
   - Pay prosesə görə bölünsün: X yazıçısı lite modellə işləsin və pay qapısından keçsin.
   - Dəftərsiz işlər (video arxivi, səs lüğəti, dil hesabatı) dəftərə qoşulsun.
   - Flash-lite-dan sonra Gemma gəlsin. JSON və şəkil dəstəyi əvvəlcə sınanmalıdır.
   - Etibarsız açar ayrıca tanınsın.
8. **Y — Profillərdə təkrar post riski (c).** Vəziyyət hər postdan sonra yazılsın; Telegram və LinkedIn üçün də platforma yoxlaması olsun.
9. **O — Yalnız cron-a bağlı işlər (a).** Telegram botu, IG izləyici və maraq balı nəzarətçi zəncirinə qoşulsun.
10. **O — Qapı rəddi nasazlıq sayılmasın (a).** Qapı rəddi işi qırmızı etməsin və ayrıca sayılsın, onda qırmızı iş yalnız real nasazlıq deməkdir. «Tərcümə pəncərəsi» rəddinin 0,2 s-lik sərhədi yoxlansın.
11. **O — Səssiz paylaşım xətaları.** Son dəqiqə və tıxacda `continue-on-error` xətanı gizlətməsin; son dəqiqənin ehtiyat başlanğıcı olsun.
12. **O — Ləğv olunan video.** TikTok, YouTube və veb-video qruplarında ləğv olunan video, həmçinin Instagram `ProcessingFailed` olan video sonradan təkrar göndərilsin.
13. **O — Worker-lər və Hetzner.**
    - Worker-lər repodan yüklənsin, sağlamlığı yoxlansın, gündəlik payı izlənsin.
    - Hetzner-dəki ehtiyat saytın vəziyyəti yoxlansın.
14. **A — Kiçik işlər:**
    - Mapbox-un aylıq həddi və LinkedIn tokeni (60 gün) izlənsin.
    - `main`-dəki dəyişkən sürət testi düzəlsin.
    - `video-durum` fərqləri səhifələnsin (indi yalnız son 30-u oxunur).
    - Zuğulba skripti düşəndə issue açılsın.
    - `speed`-in `cancel-in-progress`-i yoxlansın.

### Mərhələ 2-də sahibdən və ya koordinatordan lazım olanlar

- **1-ci bənd üçün:** GitHub-dan kənar gözətçinin dispatch etməsi üçün yalnız `actions:write` hüququ olan ayrıca, incə (fine-grained) token. Sirri o sahibi və ya koordinator Cloudflare-ə qoyur.
- **13-cü bənd üçün:** Hetzner serverinə baxmaq icazəsi.
