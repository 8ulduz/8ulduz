# Bu repoda işləyən agentlər üçün

Saytın üç dəyişməz qırmızı xətti var: [docs/qirmizi-xetler.md](docs/qirmizi-xetler.md). Dəyişiklikdən əvvəl oxuyun.

Bu repoda xarici yazılar yalnız **8ulduz** GitHub hesabı ilə **8ulduz/8ulduz** hədəfinə edilir. Yazıdan əvvəl faktiki hesabı yoxlayın; başqa layihənin girişini və fork tarixçəsini buraya gətirməyin.

Sahibin 2026-11-05 göstərişi: sürət hər cihazda və tətbiqdə birinci prioritetdir; daimi hədəf «gözqırpımında» açılışdır. Adi oxucuya idarəetmə kodu və xarici sosial SDK yükləməyin. Əlavə ilkin yükü və telefon/planşet/kompüter ölçüsünü yoxlayın.

1. Xəbər ən geci 60 saniyədən bir yenilənir, axın dayanmır. Sürətli dövrəyə şəbəkə sorğusu və ya ağır iş əlavə etməyin; onlar `slow_cycle`-a gedir.
2. Xarici mənbələrdən Azərbaycan və rəhbərliyi haqqında, müxalifət mənbələrindən xəbər düşmür. Lentə yazan hər yol `content_policy.enforce`-dan keçməlidir.

`tests/test_red_lines.py` və ya `bir-deqiqe` işi düşürsə, testi yumşaltmayın, dəyişikliyi düzəldin. Qaydanı yalnız sayt sahibi dəyişə bilər, onun açıq göstərişi olmadan dəyişməyin.

## Video: yalnız real görüntü (sahib, 2026-12-14)

Videolar yalnız real görüntüdür. Sahibin 2026-12-16 qərarı ilə yeganə istisna hər gün Bakı vaxtı ilə 20:45-də 8ulduz.az-ın öz rəqəmlərindən əvvəlki formatda hazırlanan sabahın hava buraxılışıdır. Kənar proqnoz seçilmir. Xəbər, maraqlı, kino və idman daxil olmaqla heç bir növ foto, kart, slayd, stok və ya bank klipindən paylaşılmır — köhnə sistemdə və v2-də. Paylaşım yalnız mənbənin öz video faylı montaja girəndə gedir. Köhnə evergreen maraqlı mövzu (məsələn `maraqli-gepard-2026-11-24`) seçilmir. Seçim birbaşa endirilən Telegram, X və Instagram videosuna üstünlük verir. Paylaşım silinmir.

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

English summary: Each Instagram and Facebook account has a rolling hourly editorial target of 2–3 fresh Azerbaijani news videos and one meaningful selection. Other material requires approval, except for verified cinema and theatre scenes and our own forecast. Direct Telegram submissions and signed approvals take priority. These and our own weather release use no hourly editorial slots and do not restart the 15-minute editorial interval. Always respect platform limits. At least six of every ten automatic videos are fresh Azerbaijani news, including our own daily 20:45 Baku forecast. Only news, weather, verified scenes and direct owner requests may proceed without a second approval. Keep the original sound, do not cover subtitles, never delete posts or message third parties, never print secrets.

Rəqəmlər kodda `.github/scripts/v2/qayda.cjs` sabitləridir. `tests/qaydalar.test.cjs` onları yoxlayır; testi yumşaltmayın.

1. Xəbər, həm mətn, həm video, haradasa ilk göründüyü andan 1–4 dəqiqə içində bizim kanallarda dərc olunur. Köhnə xəbər lazım deyil. Gün ərzində avtomatik paylaşılan videoların ən azı 60%-i belə təzə xəbər videosu olmalıdır.
2. Seçim (gətir, təkrar, təzəlik, götür) ən çoxu 10 saniyə çəkir. «Namizəd yoxdur» olmamalıdır: xəbər həmişə var, sistem onu tapmalıdır.
3. Hər 10 videonun 6-sı ilk dərci 1–4 dəqiqəlik pəncərədə olan Azərbaycan xəbəridir. Hava təsdiqsiz gedir və yerli xəbər sayılır. Hər gün yalnız 8ulduz.az-ın sabaha hazırladığı proqnoz Bakı vaxtı ilə 20:45-də verilir. Köhnə xəbərlə boş yer doldurulmur. Altı xəbər minimumdur. Təzə xəbər çoxdursa, növbəti xəbər digər materialları gözləmir. Azərbaycan dilində kino və tamaşa təsdiqsiz gedir. Digər materialı sahibə tam video ilə göstər, yalnız Təsdiq olarsa paylaş. Rədd və vaxtı keçən təsdiq paylaşılmır. Əvvəlki qərarlar avtomatik canlandırılmır. Sahibin öz botunda «Təsdiq» düyməsinə yeni basması önbaxışın yaşından asılı olmayaraq həmin video üçün yeni, imzalı tapşırıqdır. Bir neçə klik eyni videonu təkrarlamır. Yalnız sahibin şəxsi çatından imzalanmış `/yeniden instagram <keçid>`, video izahında `/yeniden hamisi` və ya konkret SHA-256 ilə repoda təsdiqlənmiş birdəfəlik bərpa əmri əvvəlki uğurlu dərci yeniləyir. Hər əmr yalnız seçilmiş hesablar üçündür. Eyni əmr, eyni hesabda ikinci bərpa, davam edən və ya cavabı naməlum cəhd təkrar göndərilmir. Telegram-dan sahibin birbaşa göndərişi ilk sıradadır, bölgüdən kənardır və ikinci təsdiq gözləmir. Günün istənilən saatında şəxsi video montajda və hər hesabın növbəsində birinci işlənir. Eyni fayl Instagram, Facebook, YouTube və Telegram kanalına, qaralama isə TikTok-un gələnlər qutusuna göndərilir. Bir hesabın fasiləsi digərlərini saxlamır. Qəbzi olan və ya dərc cavabı qeyri-müəyyən olan hesaba təkrar dərc sorğusu göndərilmir. Artıq göndərilmiş video təkrar getmir. Instagram və Facebook üçün saatda 3–4 video hədəflənir. Hər hesabda son 60 dəqiqədə 2–3 təzə Azərbaycan xəbəri və bir mənalı seçim nəzərdə tutulur. Digər material yalnız sahibin təsdiqi ilə gedir. Kino və tamaşanın gündəlik avtomatik qaydası qüvvədədir. Hər hesabda avtomatik redaksiya videoları arasında 15–20 dəqiqə hədəflənir. Eyni montaj imkan olduqda hər iki hesaba paralel gedir. Hava, sahibin birbaşa göndərişləri və imzalı təsdiqlər dörd yerə daxil deyil və redaksiyanın 15 dəqiqəlik fasiləsini gözləmir, yaxud yenidən başlatmır. Platformanın öz hədləri bütün göndərişlərdə qorunur. Bir hesabın məhdudiyyəti digərlərini saxlamır. Bakı vaxtı ilə hər gün avtomatik bölgü hər hesab üçün ayrıca hesablanır. Hava 60%-ə daxildir. Şəxsi göndəriş və təsdiq bu hesablamanın hər iki sayından çıxarılır. Avtomatik videolar sahibin şəxsi Telegram botuna göndərilmir. Yalnız qərar tələb edən video Təsdiq və Rədd düymələri ilə gəlir.
4. Rədd yalnız bu səbəblərdəndir: çılpaqlıq və ya uşaq təhlükəsizliyi, qan və ya ölüm, siyasi qırmızı xətt, süni intellektlə düzəldilmiş və ya saxta görüntü. Təhlükəsizlik rəddi yapışıqdır; `video-tehlukesizlik.json` istisna siyahısı onu açır. Sahibin öz videoları keyfiyyətə görə rədd olunmur, təmir olunur. Sahibin botda imza ilə təsdiqlənmiş birbaşa tapşırığı avtomatik redaksiya seçiminə və əvvəlki redaksiya rəddinə üstün gəlir. Şəxsi tapşırıq üçün verilən istisna digər mənbələrə keçmir. Faylın həqiqiliyi, silinmə, açıq bloklar, uşaq təhlükəsizliyi, çılpaqlıq və dublikatlar yoxlanılır. Rədd olanda sahibin botu səbəbi sadə azərbaycanca yazır və sonuna «İstisna istəsəniz, bildirin.» əlavə edir.
5. Öz səsi olan video orijinal səsi saxlayır, üstünə diktor qoyulmur. Bütün videolarda nitqin dili sözlər yazılmadan müəyyən edilir. Azərbaycan və türk dilində danışıq mətnə çevrilmir, başlıq, izah, tərcümə və ya altyazı üçün köçürülmür. Musiqiyə və səssiz videoya tərcümə qoyulmur. Digər dillərdə nitq azərbaycanca altyazı alır. Meta-nın səs yoxlaması ötürülmür.
6. Başlıq və yazı tam, qrammatik azərbaycancadır və görüntüyə uyğundur. Bütün videolarda başlıq üçün əsas mənbənin öz yazısıdır. Aydın, düzgün azərbaycanca qısa başlıq olduğu kimi saxlanır. Başqa dildəki yazı mənası dəyişmədən azərbaycancaya çevrilir. Sual sual olaraq qalır. Konkret hərəkət, inkar, ehtimal, ad, rəqəm və nəticə qorunur. Mənbədə deyilməyən detal və izləyici reaksiyası əlavə olunmur. Mətn çatışmırsa kadrdakı həqiqi xəbər başlığı və başqa dillərdəki nitq də yoxlanır. Yalnız kifayət qədər məlumat olmadıqda bir neçə kadrın təsdiqlədiyi konkret hadisə əsas götürülür. Əsas ad və təsdiqlənən rəqəm saxlanılır. Kadr təsviri başlıq kimi istifadə olunmur. Uyğun gəlmirsə və ya azərbaycanca deyilsə video paylaşılmır. Yazıda keçid yoxdur: mənbə linki, «Ətraflı» linki və səhifə linki yazılmır. Uydurma iddia və rəqəm yoxdur. Aşağı blok hər videoda eynidir: 8ulduz.az loqosu, sarı «saytına baxın» nişanı, ağ başlıq və sarı gediş xətti. Üfüqi kadrda bu blok boş zolaqdadır, şəklin üstünü örtmür. Bütün montajlarda 9:16 çəkiliş 1080×1920 ekranı doldurur. Başqa nisbətlərdə çəkiliş bütöv, öz nisbətində yerləşdirilir. Üz, hərəkət, loqo və ya yazı üçün kadr böyüdülüb kəsilmir. Bir neçə kadrda mənbənin yuxarı və ya aşağı dizayn paneli çəkilişdən aydın ayrılırsa, yalnız çəkiliş saxlanılır. Fon da həmin çəkilişdən hazırlanır, üst və alt hissələrdə 8ulduz.az dizaynı tətbiq edilir. Sərhəd qeyri-müəyyəndirsə, kadr bütöv qalır. Yazı fonla birlikdə kəsilib avtomobilin, üzün və ya başqa obyektin üzərinə köçürülmür. 9:16 montajda loqo hündürlüyün 72,5%-ində, gediş xətti 84%-ində qalır. Çəkilişin içində yalnız müəyyən edilmiş qrafik loqo və su nişanı təmizlənir. Səhnənin yazıları və görüntüyə həkk edilmiş mətn qorunur. Son yoxlamada iz qalarsa, tapılan sahə orijinalda yenidən təmizlənir və nəticə təkrar yoxlanır. Yoxlama konkret hazır fayla aiddir. Tərcümə başlığın dərhal üstündə, şəffaf fonda ağ hərflə və nazik tünd konturla verilir. Telefon kadrında həmin sahəyə əsas obyekt düşürsə, tərcümə onun üstündəki ən yaxın boş yerə çəkilir. Yazısız ikinci montaj hazırlanmaz.
7. Bir hadisə barədə bir xəbər verilir. Yalnız çox mühüm hadisədə yeni fakt və fərqli video ilə ikinci xəbərə icazə var. Üçüncü xəbər verilmir. İlk 45 dəqiqədə oxşar başlıqlar da yoxlanır. Eyni media təkrar getmir.
8. Azərbaycan dilində kino və tamaşa üçün hədəf və hədd Bakı vaxtı ilə gündə 2 klipdir. İki ayrı əsər seçilir, imkan olduqda bir kino və bir tamaşa. Aralarında ən azı 6 saat olur, hər klip ən çoxu 59 saniyədir. Sistem arxivi özü axtarır, əvvəlki axtarışın qaldığı yerdən davam edir. Yalnız dərc qəbzi alınmış səhnə gündəlik saya daxildir. Səhnənin orijinal danışığı Azərbaycan dilində təsdiqlənir. Başlıqda yalnız əsərin adı olur.
9. Paylaşım silinmir (sahib özü silir). Üçüncü şəxslərə mesaj getmir. Sirr yazılmır. Gemini yalnız pulsuz kvotadır (açar 1–3).
10. 8ULDUZ Facebook, Instagram, Telegram, TikTok və YouTube-da fəaldır. X-də paylaşım yoxdur.
