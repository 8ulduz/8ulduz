# Bu repoda işləyən agentlər üçün

Saytın üç dəyişməz qırmızı xətti var: [docs/qirmizi-xetler.md](docs/qirmizi-xetler.md). Dəyişiklikdən əvvəl oxuyun.

Bu repoda xarici yazılar yalnız **8ulduz** GitHub hesabı ilə **8ulduz/8ulduz** hədəfinə edilir. Yazıdan əvvəl faktiki hesabı yoxlayın; başqa layihənin girişini və fork tarixçəsini buraya gətirməyin.

Sahibin 2026-11-05 göstərişi: sürət hər cihazda və tətbiqdə birinci prioritetdir; daimi hədəf «gözqırpımında» açılışdır. Adi oxucuya idarəetmə kodu və xarici sosial SDK yükləməyin. Əlavə ilkin yükü və telefon/planşet/kompüter ölçüsünü yoxlayın.

1. Xəbər ən geci 60 saniyədən bir yenilənir, axın dayanmır. Sürətli dövrəyə şəbəkə sorğusu və ya ağır iş əlavə etməyin; onlar `slow_cycle`-a gedir.
2. Xarici mənbələrdən Azərbaycan və rəhbərliyi haqqında, müxalifət mənbələrindən xəbər düşmür. Lentə yazan hər yol `content_policy.enforce`-dan keçməlidir.

`tests/test_red_lines.py` və ya `bir-deqiqe` işi düşürsə, testi yumşaltmayın, dəyişikliyi düzəldin. Qaydanı yalnız sayt sahibi dəyişə bilər, onun açıq göstərişi olmadan dəyişməyin.

## Video: yalnız real görüntü (sahib, 2026-12-14)

Videolar yalnız real görüntüdür. Xəbər, maraqlı, hava, kino və idman daxil olmaqla heç bir növ foto, kart, slayd, stok və ya bank klipindən paylaşılmır — köhnə sistemdə və v2-də. Paylaşım yalnız mənbənin öz video faylı montaja girəndə gedir. Köhnə evergreen maraqlı mövzu (məsələn `maraqli-gepard-2026-11-24`) seçilmir. Seçim birbaşa endirilən Telegram, X və Instagram videosuna üstünlük verir. Paylaşım silinmir.

## app.js və app.min.js

Oxucuya `assets/app.min.js` gedir: `assets/app.js`-in kiçildilmiş nüsxəsi (sahibin qərarı, 2026-11-08). Kodu yalnız `assets/app.js`-də dəyişin, sonra nüsxəni qurun:

```
npm ci --prefix .github/kicilt --ignore-scripts   # bir dəfə
node .github/kicilt/kicilt.cjs
```

`app.min.js`-i əl ilə dəyişməyin. Köhnə qalsa və ya mənbədən fərqli HTML versə `node --test tests/*.test.cjs` düşür. Ölçü həddi (170 000 bayt) `app.min.js`-ə aiddir.

## GitHub hesabı

Sayt **`8ulduz`** hesabınındır; `VM6666AZ` (Karvansara/Xeyirli reposunun hesabı) bu sayta toxunmur (sahibin qərarı, 2026-11-02 və 2026-11-07).

- `git push` özü `8ulduz` ilə gedir: `C:\Users\user\8ulduz` klonunun yerli `credential.https://github.com.helper` ayarı `8ulduz`-un `gh` açarına bağlıdır və bütün worktree-lərə şamildir. Bunu dəyişməyin. Commit müəllifi `8ulduz <346370484+8ulduz@users.noreply.github.com>`-dur.
- `gh` əmrləri aktiv hesabla gedir; aktiv hesab `8ulduz`-dur. Əmin olmaq üçün: `GH_TOKEN="$(gh auth token --user 8ulduz)" gh pr merge ...`
- **`gh auth switch` işlətməyin.** Başqa repoda VM6666AZ lazımdırsa, orada `GH_TOKEN="$(gh auth token --user VM6666AZ)"` ilə işlədin.

## Sürət yoxlama siyahısı (hər PR; sahib, 2026-11-09)

Sahibin qərarı: sürət «gözqırpımı»dır — açılışda, keçidlərdə, mənbəyə gedib qayıdanda, paylaşımda və paylaşımdan açılanda; gələcək əlavələr onu azaltmamalıdır. Hər dəyişiklikdə:

1. Yeni xüsusiyyət = tənbəl modul (`import()`); ilk açılışa yeni fayl, yeni sorğu, yeni iş yoxdur (`tests/struktur.test.cjs`, `tests/acilis-muqavilesi.test.cjs`). Açılışdan sonrakı iş `afterNews(() => …)` içinə.
2. Xarici ünvan əlavə edirsinizsə `tests/fixtures/ucuncu-terefler.json`-a yazın; səhifə açıq olarkən soruşulan ünvan yönləndirməməlidir (3xx cavab bfcache-i söndürür: mənbədən geri qayıdış ani əvəzinə ~0,7 s).
3. Çəkiliş kodunda yerləşdirmə oxuması (`getBoundingClientRect`, `offsetTop`, `innerWidth`, `scrollY` …) əlavə etməyin — ölçünü hadisədən (resize/scroll) və ya `afterFrame`-dən sonra oxuyun (`tests/cpu-guard.test.cjs` sayır, yalnız azala bilər).
4. `node .github/kicilt/kicilt.cjs`, sonra `node --test tests/*.test.cjs`. Bütün büdcələr `tests/budce.json`-dadır; dəyişməsi yalnız sahibin qərarı ilə, eyni PR-da `docs/qirmizi-xetler.md` «Büdcə cədvəli»nə tarix və səbəblə.
5. Ölçün və PR-a yazın: `node .github/scripts/serve.cjs . 8080 &`, baza nüsxəsi (main) `node .github/scripts/serve.cjs ../8ulduz 8081 &`, sonra `SPEED_QUICK=1 SPEED_REPS=3 node .github/scripts/speed.cjs http://localhost:8080/ --budget --ab http://localhost:8081/`. Eyni kodun ölçüsü ±40% oynaya bilər: yalnız eyni anda ölçülən baza ilə fərq (`ab` sətri) qəbul olunur; alət brauzeri hər soyuq ölçüdən əvvəl özü 404.html ilə isidir. CI (`speed.yml`) PR-da bunu hədəf budaqla özü edir; ilk boya, CLS, bfcache və sorğu sayı da ölçülür (`tests/budce.json` speed).

## Sahibin video qaydaları (daimi)

English summary: News (text and video) goes out within 1–4 minutes of first appearing; at least 60% of each day's videos are that fresh. Of every 10 posted videos, 6 are fresh Azerbaijani news and those always go before a queued owner video. The other 4 slots are the owner's queue first (no approval), then already approved videos and weather. A local site reposting a foreign event is not Azerbaijani news. Selection takes at most 10 seconds. Weather is real footage and not a stale day. Every other video waits for the owner's Təsdiq or Rədd. Captions have no links and are complete Azerbaijani that matches the video, otherwise the video is not posted. An owner-queue item already posted is never posted again. Reject only for nudity/child safety, blood/death, the political red line, or AI/fake footage. Never delete posts, never message third parties, never print secrets.

Rəqəmlər kodda `.github/scripts/v2/qayda.cjs` sabitləridir. `tests/qaydalar.test.cjs` onları yoxlayır; testi yumşaltmayın.

1. Xəbər, həm mətn, həm video, haradasa ilk göründüyü andan 1–4 dəqiqə içində bizim kanallarda dərc olunur. Köhnə xəbər lazım deyil. Gün ərzində paylaşılan videoların ən azı 60%-i belə təzə xəbər videosu olmalıdır.
2. Seçim (gətir, təkrar, təzəlik, götür) ən çoxu 10 saniyə çəkir. «Namizəd yoxdur» olmamalıdır: xəbər həmişə var, sistem onu tapmalıdır.
3. Hər 10 videonun 6-sı təzə Azərbaycan xəbəridir (1–4 dəqiqə, avtomatik) və belə namizəd olanda sahibin növbəsindən əvvəl gedir. 4 dəqiqəlik Azərbaycan xəbəri sahibin təzə göndərişindən də əvvəl gedir. Belə kadr yoxdursa, son 30 dəqiqədə gələn sahib videosu gedir. Son 10 paylaşımda 6-sı hələ dolmayıbsa, ondan sonra son 6 saatın Azərbaycan xəbəri köhnə sahib növbəsindən əvvəl gedir. Qalan 4 yer əvvəl sahibin növbəsidir (təsdiq lazım deyil), sonra təsdiqlənmiş video və hava. Azərbaycan xəbəri: hadisə Azərbaycanda baş verir və ya birbaşa Azərbaycanı, azərbaycanlını əhatə edir. Yerli saytın xarici hadisəni (Praqa, Mayami, İsrail) paylaşması Azərbaycan xəbəri deyil. Hava təsdiqsiz gedir (real görüntü, köhnə gün yox). Qalan hər video (dünya, Türkiyə, idman, maraqlı, kino) sahibin botuna videonun özü, başlıq və mənbə ilə gedir; düymələr «Təsdiq» və «Rədd»dir. Yalnız Təsdiqdən sonra paylaşılır. Xəbər 30 dəqiqə, maraqlı və kino 6 saat içində təsdiqlənməsə paylaşılmır və bot bunu yazır. Üçüncü şəxsə mesaj getmir. Artıq paylaşılmış sahib elementi bir də götürülmür.
4. Rədd yalnız bu səbəblərdəndir: çılpaqlıq və ya uşaq təhlükəsizliyi, qan və ya ölüm, siyasi qırmızı xətt, süni intellektlə düzəldilmiş və ya saxta görüntü. Təhlükəsizlik rəddi yapışıqdır; `video-tehlukesizlik.json` istisna siyahısı onu açır. Sahibin öz videoları keyfiyyətə görə rədd olunmur, təmir olunur. Rədd olanda sahibin botu səbəbi sadə azərbaycanca yazır və sonuna «İstisna istəsəniz, bildirin.» əlavə edir.
5. Öz səsi olan video orijinal səsi saxlayır, üstünə diktor qoyulmur. Xarici danışıq azərbaycanca altyazı alır. Meta-nın səs yoxlaması ötürülmür.
6. Başlıq və yazı tam, qrammatik azərbaycancadır və yalnız videodakı görüntüyə uyğundur. Uyğun gəlmirsə və ya azərbaycanca deyilsə video paylaşılmır. Yazıda keçid yoxdur: mənbə linki, «Ətraflı» linki və səhifə linki yazılmır. Uydurma iddia və rəqəm yoxdur. Aşağı blok hər videoda eynidir: 8ulduz.az loqosu, sarı «saytına baxın» nişanı, ağ başlıq və sarı gediş xətti. Üfüqi kadrda bu blok boş zolaqdadır, şəklin üstünü örtmür.
7. Təkrar yoxdur: eyni hadisə 45 dəqiqə içində, və ya eyni media hash, bir də getmir.
8. Kino: yalnız film adı, gündə 2, araları 6 saat, müddət 59 saniyədən çox deyil.
9. Paylaşım silinmir (sahib özü silir). Üçüncü şəxslərə mesaj getmir. Sirr yazılmır. Gemini yalnız pulsuz kvotadır (açar 1–3).
10. 8ULDUZ Facebook, Instagram, Telegram, TikTok və YouTube-da fəaldır. X-də paylaşım yoxdur.
