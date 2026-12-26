# Sahibin video qaydaları — reyestr

Sahibin tapşırığı (2026-12-03): «Videolarla bağlı mənim ən son qüvvədə olan bütün tapşırıqlarım yerinə yetirilsin… bütün proseslər avtomatik yoxlansın, səhvlər tapılıb düzəldilsin».

Bu fayl sahibin videoya aid qüvvədə olan bütün qaydalarını bir yerə yığır. Hər qayda üçün yazılıb:
- tarix;
- sahibin sözbəsöz sözü;
- kodda harada tətbiq olunduğu;
- onu hansı test qoruyur;
- hökm.

Mənbələr: kodun şərhləri, `docs/`, PR təsvirləri. Sitat yoxdursa, bu açıq yazılıb: qayda koordinatorundursa «koordinator», mətndə yalnız izah varsa «izah».

**Hökmlər**
- **tətbiq olunub** — kod bütün yollarda tətbiq edir və test var;
- **qismən** — bəzi yolda yoxdur, yoxlama alınmayanda video keçir, ya da testi yoxdur;
- **yoxdur** — kodda yoxdur.

**Qısaltmalar:** SV — `.github/scripts/sosial-video.cjs`, VX — `video-xeber.cjs`, VO — `video-ortuk.cjs`, YML — `.github/workflows/sosial-video.yml`.

**Söndürmə açarları.** Repoda video açarı qurulmayıb (Variables-də yalnız `IMG_HOST` var), ona görə bütün qaydalar standart dəyərləri ilə işləyir. Beş açar skriptdə oxunur, amma iş axınına ötürülmür: `QADAGA`, `TERCUME_TAM`, `TERCUME_MENA`, `FUTBOL_QOLLAR`, `SAHIB_NOVBE`. Deməli onları Variables-dən söndürmək olmur. Bu sərtlik tərəfidir: qayda söndürülə bilmir. Sənədlərdə onlar söndürülə bilən kimi yazılıb.

## Cədvəl

| № | Qayda | Tarix | Hökm |
|---|---|---|---|
| 1 | Yalnız hadisənin real videosu | 2026-11-29 | tətbiq olunub |
| 2 | Qan qadağası (müharibə olar, qan/meyit/ölüm anı yox) | 2026-11-27 | **qismən** |
| 3 | Yad loqo, su nişanı: ört və ya sil, yoxsa getmir | 2026-11-29 | tətbiq olunub |
| 4 | Yad altyazı | 2026-11-29 | tətbiq olunub |
| 5 | Uşaq qapısı və sahibin icazəsi («dayan») | 2026-12-01 | tətbiq olunub |
| 6 | Tərcümə tam və mənalı | 2026-12-01 / 12-02 | **qismən** |
| 7 | Liqaların oyun kadrı olar, film/klip yox; futbolda bütün qollar | 2026-11-26 / 11-29 | **qismən** |
| 8 | Klip başlığın dediyini göstərsin | 2026-11-29 | **qismən** |
| 9 | Media qaydası | 2026-11-27 | tətbiq olunub |
| 10 | Qırmızı xətt 2 videoda (xarici mənbədən Azərbaycan, müxalifət) | 2026-10-30 | tətbiq olunub |
| 11 | «Maraqlı» rubrikası söndürülüb (heyvan, təbiət, kosmos yox) | 2026-11-26 | tətbiq olunub |
| 12 | Dil qapısı (düzgün yaz və oxu) | 2026-11-29 | tətbiq olunub |
| 13 | Xidmət videoları: valyuta yox, hava gündə bir | 2026-11-30 | tətbiq olunub |
| 14 | Gündə bir hava videosu | 2026-11-23 / 11-30 | tətbiq olunub |
| 15 | Türkiyə: gündə 1, ən çox 2 | 2026-12-01 | tətbiq olunub |
| 15a | Türkiyə videolarının sırası | — | **yoxdur** (sahibin sözü tapılmadı) |
| 16 | Eyni hadisə: 24 saatda 1 şəkilli post və 1 video | 2026-12-02 / 12-03 | tətbiq olunub |
| 17 | Azərbaycandan saatda 2, dünya/X ≤ 1 | 2026-11-30 | **qismən** |
| 18 | Tempo: Instagram saatda 3–4, Facebook 2 | 2026-11-29 / 11-30 | **qismən** |
| 19 | Sahibin videosu bütöv, ən çox ~2 dəqiqə | 2026-12-01 | tətbiq olunub (sahibin sitatı yoxdur) |
| 20 | Növbə ilə bütün hesablarda | 2026-12-01 | **qismən** |
| 21 | Təzəlik: ən son hadisə ən tez | 2026-11-29 / 11-30 | **qismən** |
| 22 | Gecə yığını, qaynar hadisə gecə də | 2026-11-27 / 11-29 | tətbiq olunub |
| 23 | YouTube əsas mühərrik, bütün növlər (4 zəif növ xaric) | 2026-11-29 / 11-30 | tətbiq olunub |
| 24 | Abunə çağırışı | 2026-11-25 / 11-26 / 12-01 | tətbiq olunub |
| 25 | Tam en çərçivə (yarım kadr yox) | 2026-12-01 / 12-02 | tətbiq olunub |
| 26 | Düzüm: Baku WS formatı, bizim rəng və loqo, mənbə sətri yox, iri başlıq | 2026-11-26 / 11-29 / 11-30 | tətbiq olunub |
| 27 | Səs, oxunuş, şərh həddi | 2026-11-25 / 11-27 / 11-29 | tətbiq olunub |
| 28 | Təkrarsız klip, epizod axıradək, söz yarımçıq qalmasın | 2026-11-29 / 11-30 | tətbiq olunub |
| 29 | Başlıq oxunmur | 2026-11-24 / 11-25 | tətbiq olunub |
| 30 | Sonluq: «Dünyanın 8 tərəfindən xəbərlər», 8 istiqamətli kompas | 2026-11-29 | tətbiq olunub |
| 31 | Stok video əvəzinə kart və real görüntü | 2026-11-29 | tətbiq olunub |
| 32 | Qara/donmuş ekran getmir | 2026-12-01 | tətbiq olunub |
| 33 | Saytın video zolağı «gözqırpımı» | 2026-11-25 | tətbiq olunub (açılış vaxtı ölçülmür) |
| 36 | Mənbənin başlığı və xəbər lövhəsi: kəs və ya sil, bütün videolarda | 2026-12-23 | tətbiq olunub |
| 37 | Azərbaycan və türk nitqi yazıya çevrilmir | 2026-12-24 | tətbiq olunub |
| 38 | Təzə xəbərin həddi: ilk dərcdən 6 dəqiqə | 2026-12-25 | tətbiq olunub |

## Qaydalar

### 1. Yalnız hadisənin real videosu — tətbiq olunub
- **Sahib, 2026-11-29:** «Videolarımızda yalnız hadisənin real videosu olsun!!!!» (`docs/sosial-video.md`, SV `realKadr`). Futbol halında da: «OLMAZ — tapşırmışam axı yalnız real görüntülər olsun». 2026-11-30: «Əsas baxılan real kadrlı videolardır. Bizdə də 90 faizdən çox belə videolar olmalıdır, lakin 1 dəqiqəyə».
- **Kod:** üç qat yoxlanır:
  - seçimdə (SV `realKadr`, `ortukluSec`);
  - montajda (VX `render` — oxunan mənbə klipi yoxdursa xəta);
  - son qapıda (SV `realQapi`, YML «Real kadr (bağlı qapı)»).
  Paylaşım `steps.real` uğurunu tələb edir. `VIDEO_REAL=0` söndürür, qurulmayıb. İstisnalar: hava, xidmət videosu, PR nümunəsi.
- **Test:** `tests/video-secim.test.cjs` («only the event's real footage…», «real kadr: … the final gate refuses»).

### 2. Qan qadağası — qismən
- **Sahib, 2026-11-27:** «müharibə videolarını tamamən qadağan etmək olmaz. qan şiddət və s. ümumi qadağalara riayət etsək kifayətdir»; «…onu dəyiş qan qalsın» (`docs/sosial-video.md` «Qan qadağası»).
- **Kod:**
  - **Mətn.** Bütün yollarda: `video-qayda.cjs` `qadaganMetn` (SV `ortukluSec`, VX `render`).
  - **Kadr.** `video-qayda.cjs` `KADR_SETIRLER` «qan», `kadrHokmu`. X, kanal və mənbə videosunun kadr yoxlamasında işləyir.
- **Test:** `tests/qadaga.test.cjs`, `tests/video-qayda.test.cjs`.
- **Boşluq:**
  - Kadr yoxlaması cavab verməyəndə (açar yoxdur, Gemini cavab vermir) X, dünya və mənbə yolunda video keçir.
  - Hazır videonun son qapısı (`qadaga.cjs`, Decision API) qan barədə də soruşur (`SUAL_QAN`, koordinator, 2026-12-03). Hələlik bu yalnız jurnala yazılır, video bloklanmır: `QAN_HEDD` 0,5-dən yuxarı bal `::warning::` verir. Həddi koordinator təsdiqləməlidir. Ölçü: 45 real videoda qansız ən yüksək bal 0,43 idi.

### 3. Yad loqo və su nişanı — tətbiq olunub
- **Sahib, 2026-11-29:** «Maraqlı TV-də BUS videosu — onun öz alt yazısı və loqoları görünməməlidir. Heç bir videoda belə olmasın! Su işarə və logoları altyazıları ya ört ya sil.» (VO başlığı, `docs/sosial-video.md`).
- **Kod:**
  - seçimdə tapma və təmizləmə (SV `ortukluSec`, VO `tap`, `duzelt`, `onYoxla`);
  - son qapı VO `yoxla` (YML «Yad örtük (bağlı qapı)»).
  Yoxlama alınmasa video getmir. `VIDEO_ORTUK=0` yalnız təmizləməni söndürür, son qapı qalır.
- **Test:** `tests/video-ortuk.test.cjs` (~20 test), `tests/video-ekran.test.cjs`, PR-da «Yad örtük nümunələri».

### 4. Yad altyazı — tətbiq olunub
- **Sahib:** eyni söz (№3, «öz alt yazısı», «altyazıları ya ört ya sil»).
- **Kod:**
  - Son qapıda OCR: VO `YOXLA_OCR`, `tutusdur`. Kadrdakı yazının ≥75%-i bizim ASS sətirləri ilə üst-üstə düşməlidir.
  - Boş və ya xətalı cavab olanda video getmir.
  - Montajdan əvvəlki yoxlamada hər üst yazı yad sayılır.
- **Test:** `tests/video-ortuk.test.cjs` (aktyor nümunəsi hər PR-da), `tests/qara-kadr.test.cjs` («Bal yarmarkası»).

### 5. Uşaq qapısı və sahibin icazəsi — tətbiq olunub
- **Sahib:** uşaq qapısının özü sahibin sözü deyil. Onu koordinator 2026-12-01-də qoyub: Instagram İzmir postunu silmişdi, iş 46454436500. Qapı media qaydasına söykənir (sahib, 2026-11-27: «Hamısını əlavə et»).
  - **Növbə.** Sahibin 2026-12-01 sözü: «Bunların hamısına keyfiyyətli video hazırlansın. Əskiksiz olmalarına diqqət et. Növbə ilə bütün hesablarda paylaşılar.»
  - **Gözləmə.** `.github/video-sahib.json`-da «dayan» işarəsi var: «sahibin cavabı gözlənilir».
- **Kod:**
  - **Uşaq qapısı.** Üç qatdır və hamısında şübhə olanda video getmir:
    - mətn: `video-qayda.cjs` `usaqZorakiliq`;
    - kadr: «usaq_zorakiliq», «usaq»;
    - hazır kadr: `qadaga.cjs` (seçimdə və son qapıda).
  - **«dayan».** İki dəfə bağlıdır: seçimdə (`video-dunya.cjs`) və hər paylaşımda (SV `paylas`, `youtube.cjs`, `tiktok.cjs`, `veb-video.cjs`).
- **Test:** `tests/qadaga.test.cjs`, `tests/video-sahib.test.cjs` («dayan … locked twice»), `tests/video-qayda.test.cjs`.

### 6. Tərcümə tam və mənalı — qismən
- **Sahib, 2026-12-01:** «Axıra qədər bütün tərcümə verilməlidir ki, mənası olsun videonun» (`video-yazi.cjs`, VX, `video-kanal.cjs`).
- **Sahib, 2026-12-23:** «Səsli tərcümə lazım deyil. Düzgün yazı kifayət edir». Tərcümə yalnız yazı ilə verilir, videonun səsi orijinaldır (`v2/boru.cjs`, test: `tests/video-v2.test.cjs`).
- **Koordinator, 2026-12-02:** mənaya ikinci yoxlama tətbiq olunur. Rachel işi: səhv sətir bir dəfə yenidən tərcümə olunur, yenə səhvdirsə video yoxdur.
- **Kod:**
  - Tamlıq: `tercumeYoxla` (əhatə ≥90%).
  - Məna: `video-yazi.cjs` `tercumeMena`. Yalnız X (`video-dunya.cjs` `xHazirla`), dünya və hesab (`video-hesab.cjs`) yolunda çağırılır.
- **Test:** `tests/tercume-mena.test.cjs`.
- **Boşluq:** kanal yolu (`video-kanal.cjs` `metnYaz`) və sayt xəbərinin mənbə klipi (SV, `VS.ssenari`) xarici danışığı tərcümə edir, amma məna yoxlamasından keçmir.

### 7. Liqaların oyun kadrı, film/klip yox, futbolda bütün qollar — qismən
- **Sahib:**
  - 2026-11-26: «liqaların oyun kadrını niyə götürmürük?» → «3 et. Xəbərdarlıq gəlsə sənə deyərəm».
  - 2026-11-29: «futbolda nəticə haqqında videolarda bütün qollar verilsin».
  - Film və klipin qadağası üçün sahibin sözbəsöz sitatı tapılmadı. `video-qayda.cjs`-də izah kimi var: «Sahib: film və klip kadrı götürülmür».
- **Kod:**
  - Kadr qapısı: `video-qayda.cjs` «yayim» (rəsmi oyun yayımı real kadrdır), `video-menbe.cjs` başlıq süzgəci.
  - Futbol: `video-futbol.cjs`. Yalnız sayt xəbərinin mənbə videosu yolunda işləyir (SV).
- **Test:** `tests/sahib-puma-premyer.test.cjs`, `tests/video-futbol.test.cjs`, `tests/video-menbe.test.cjs`, `tests/video-kanal.test.cjs`.
- **Boşluq:**
  - Filmin rəddi Gemini-nin hökmünə söykənir. Premyer Liqa klipini səhvən film saymışdı, 2026-12-03-də düzəldi.
  - «Bütün qollar» qaydası kanal və X yolunda yoxdur.

### 8. Klip başlığın dediyini göstərsin — qismən
- **Sahib, 2026-11-29:** «qarabağ 5 oyun sonra qələbə qazandı videosunda sumqayıtın qolu göstərilir. Məntiqsizdir axı».
- **Kod:** `video-menbe.cjs` `kadrYoxla` Gemini-nin «uygunsuz» cavabını işlədir.
- **Test:** `tests/video-qayda.test.cjs` («uygunsuz → dayan»).
- **Boşluq:** yoxlama cavab verməyəndə video keçir (`if (r.yox) return { kecdi: … }`).
- **Sahib, 2026-12-07:** «metro videosunda eskalatorun dayanması görünmür, amma deyir eskalator dayanıb» (iş 47833963728, Metbuat Telegram 35783; diktor metronun şübhəli əşya elanını oxuyurdu).
- **Kod:** `video-qayda.cjs` `UYGUN_SETIRLER`, `uygunHokmu`, `basliqQapi`, `basliqYaz`; hər yolun öz kadr sorğusunda: kanal `video-kanal.cjs` `kadrYoxla`, xəbər/dünya/hesab `video-menbe.cjs` `kadrYoxla` (futbol montajı istisna), X `video-dunya.cjs` `xKadrYoxla`, hesabın birləşmiş sorğusu `video-hesab.cjs` `kadrCavabi` (yeni Gemini sorğusu yoxdur). Başlığın əsas iddiası kadrda görünmürsə başlıq kadrda görünənə uyğunlaşdırılır (saytın qaydası, qadağan mətn, dil qapısı, mənbədə olmayan rəqəm yoxlanır; köhnə qısa başlıq atılır). Yazılmırsa video getmir. Diktor mətni başlıqdan tamam başqa mövzudadırsa video getmir.
- **Test:** `tests/basliq-kadr-uygun.test.cjs` (kanal), `tests/video-kanal.test.cjs` («hazirla puts the frame-matched title»), `tests/video-menbe.test.cjs` («xəbər videosu: metro-type», «dünya videosu: metro-type»), `tests/video-hesab.test.cjs` («hesab: metro-type»), `tests/basliq-kadr-x.test.cjs` (X).
- **Boşluq:** futbol montajında (bütün qollar) bu suallar soruşulmur; yoxlama cavab verməyəndə əvvəlki qayda qalır.

### 9. Media qaydası — tətbiq olunub
- **Sahib, 2026-11-27:** «Hamısını əlavə et».
- **Kod:** `video-qayda.cjs` `yoxla`. `VS.checkText` vasitəsilə işləyir, hər Gemini mətn sorğusunda qayda var.
- **Test:** `tests/video-qayda.test.cjs` («media qaydası 1–4»).

### 10. Qırmızı xətt 2 videoda — tətbiq olunub
- **Sahib, 2026-10-30:** xarici mənbələrdən Azərbaycan və rəhbərliyi haqqında, müxalifət mənbələrindən xəbər yoxdur. Bu izahdır, sözbəsöz sitat deyil: `docs/qirmizi-xetler.md`.
- **Kod:** VX `render` (`policyViolation`), `video-kanal.cjs` `muxalifet`, `bizimdir`.
- **Test:** `tests/video-kanal.test.cjs`, `tests/video-menbe.test.cjs` («qırmızı xətt 2»), `tests/test_red_lines.py`.

### 11. «Maraqlı» söndürülüb — tətbiq olunub
- **Sahib, 2026-11-26:** «nə heyvan nə təbiət nə kosmos ... eyni məsələni neçə dəfə demək olar?»
- **Kod:** `MARAQLI_VIDEO=1` olmadan açılmır (YML).
- **Test:** `tests/video-movzu.test.cjs`.

### 12. Dil qapısı — tətbiq olunub
- **Sahib, 2026-11-29:** «Türk videoda daşqın yerinə taşkın yazır və oxuyur… Düzgün yazan və oxuyan birdəfəlik həll tap.»
- **Kod:**
  - `dil-yoxla.cjs` — mətni yoxlayır.
  - `dil_oxu.py` — səsi geri dinləyir.
  - YML «Videonu yoxla» addımı — bağlı qapı.
  - `VIDEO_DIL_QAPI=0` qapını söndürür. Yalnız sahib söndürə bilər.
- **Test:** `tests/dil-yoxla.test.cjs`, `tests/test_dil_oxu.py`.

### 13. Xidmət videoları — tətbiq olunub
- **Sahib, 2026-11-30:** «Valyuta lazımsızdır, tıxac real vaxtda dəyərlidir. Hava gündə 1 dəfə sabahın havası».
- **Kod:** SV `xidmetReddi`.
- **Test:** `tests/video-secim.test.cjs` («xidmət: no video from exchange-rate or forecast stories»).

### 14. Gündə bir hava videosu — tətbiq olunub
- **Sahib:** eyni söz (№13). Hava videosunun başlanğıcı (`video-hava.cjs`): «öz gündəlik hava videomuzu ən peşəkar səviyyədə qur».
- **Kod:** dörd qat yoxlanır:
  - vəziyyət (SV `havaDue`, `state.hava`);
  - platformanın öz siyahısı (`video-tekrar.cjs` `platformaTekrar` — video, YouTube, TikTok);
  - paralel işlərin növbəsi (`video-durum.cjs`);
  - nəzarətçi (`paylasim-nezaret.cjs`, gündə > 1 hava videosu — həmin gün hava bağlanır).
- **Test:** `tests/sosial-video.test.cjs`, `tests/hava-tekrar.test.cjs`, `tests/paylasim-nezaret.test.cjs` (02.12: Instagram 8, Facebook 4 nüsxə).

### 15. Türkiyə: gündə 1, ən çox 2 — tətbiq olunub
- **Sahib, 2026-12-01:** «Türkiyə haqqında gündə 1 maks. 2 video bəsdir».
- **Kod:** SV `turkiyeRedd`.
  - İkinci video yalnız bu hallarda gedir: qaynar hadisə, sahibin növbəsi, 8+ mənbə və ya 1 mln+ baxış.
  - Bütün yollar `ortukluSec`-dən keçir. Gemini-dən əvvəl `evvelReddOf` yoxlanır.
  - Nəzarətçi: Türkiyə günü bağlanır.
- **Test:** `tests/video-turkiye.test.cjs`, `tests/video-sahib.test.cjs`, `tests/paylasim-nezaret.test.cjs`.

### 15a. Türkiyə videolarının sırası — yoxdur
Sahibin Türkiyə videolarının sırası barədə sözü tapılmadı. Məsələn, ardıcıl getməsin, günün müəyyən vaxtında olsun kimi qayda yoxdur. Kodda yalnız «ikincisi güclü olsun» şərti var. Sahibin növbəsində ümumi «eyni mövzu dalbadal yox» qaydası da var (`video-dunya.cjs`), amma o Türkiyəyə xas deyil. Koordinatordan qaydanın mətni gözlənilir.

### 16. Eyni hadisə: 24 saatda 1 şəkilli post və 1 video — tətbiq olunub
- **Sahib, 2026-12-02:** «paşinyan ikinci dəfədir verilir… bezdirdin məni».
- **Koordinator, 2026-12-03:** «bir hadisədən 24 saat ərzində ən çox bir şəkilli post və bir video». Şəkilli postdan sonra video bir dəfə gedə bilər, videodan sonra şəkilli post getmir. Real yeni inkişaf olanda ən tezi 3 saat sonra yenə gedə bilər.
- **Kod:**
  - `video-tekrar.cjs` (`hadiseTekrar`, `platformaTekrar`, `eyniIz`);
  - SV `ortukluSec`, `paylas`;
  - `social.cjs` (`SOCIAL_PLATFORMA`), `son-deqiqe.cjs` (`SON_DEQIQE_PLATFORMA`);
  - nəzarətçi.
- **Test:** `tests/hadise-butun-yollar.test.cjs`, `tests/hadise-tekrar.test.cjs`, `tests/paylasim-nezaret.test.cjs`.

### 17. Azərbaycandan saatda 2, dünya/X ≤ 1 — qismən
- **Sahib, 2026-11-30:** «Ümumiyyətlə qayda müəyyən et: gündə paylaşılan videolar hansı düsturla hazırlanacaq?» Paylar (2 və 1) koordinatorundur.
- **Koordinator, 2026-12-06 («D»):** «Kim Çen İn Azərbaycan payına düşməməlidir». Pay mövzudan sayılır, mənbənin növündən yox: qaynar, hava, sahibin seçimi; mətndə Azərbaycan, şəhər, rayon, Bakı qəsəbəsi adı; rəhbərliyin adı (`assets/content-policy.js` leaderTerms); saytın yerli bölməsi. Qalanı dünya/X payıdır. Düstur və nəzarətçi eyni funksiyanı işlədir. 05–06.12-nin 24 saatında 8 video Azərbaycandan dünyaya keçərdi (Mançester, Putin, Hörmüz, Panetta, Zelenski, Ağ Ev–Ukrayna, Elon Mask, Polşada boks).
- **Kod:** SV `dustur`, `saatBolgu` (`AZ_SAATDA` 2, `DUNYA_X_SAATDA` 1; pəncərə jurnalında `az`), `turkiyeSira`; `az-movzu.cjs` `azMovzu`; nəzarətçi `azMi`, `saatHesabati`.
- **Test:** `tests/video-dustur.test.cjs`, `tests/az-movzu.test.cjs`.
- **Boşluq:**
  - Azərbaycanın 2 videosu yalnız sıra üstünlüyüdür, minimum deyil.
  - Dünya/X üçün 1 tavan deyil: Azərbaycan namizədi olmayanda boş yeri dünya/X tutur (`sira ["az","dx","hesab"]`).
  - Nəzarətçi bu payı yoxlamır.

### 18. Tempo: Instagram saatda 3–4, Facebook 2 — qismən
- **Sahib:**
  - 2026-11-29: «1 saatda 3-4 video getsin… saatda instaqram azı 3 çoxu 4 video. facebook 2».
  - 2026-11-30: «Instagrama çalış 4 video getsin saatda».
- **Kod:** SV `options`, `due` (aralıq 15 dəq, tolerans ilə 12), `dustur` (`VIDEO_SAAT_HEDEF` 4), `fbNovbe`; `qaynar-hesabat.cjs` saatbasaat hesabat.
- **Test:** `tests/sosial-video.test.cjs`, `tests/video-durum.test.cjs`, `tests/video-qaynar.test.cjs`.
- **Boşluq:**
  - «Azı 3» yalnız hesabatda görünür. Hədəfə çatmayan saat namizəd olmayanda boş qalır.
  - «Çoxu 4» aşıla bilər: SV `dustur` hədəf dolanda Azərbaycan hadisəsinə 5-ci yer verir. Qaynar hadisə saata sayılmır.
  - Nəzarətçinin həddi 5-dir (saatda 5-dən çox olanda fasilə).

### 19. Sahibin videosu bütöv, ən çox ~2 dəqiqə — tətbiq olunub, sahibin sitatı yoxdur
- **Mənbə:** «ən çox 2 dəqiqə» həddi üçün sahibin sözü tapılmadı. Hədd koordinatorundur (2026-12-01, «kəsmə yoxdur»). Sahibin sözləri:
  - «epizod sonadək göstərilir»;
  - «Toplunun bütün qolları axıradək olsun»;
  - YouTube üçün: «getsin, xəbərdarlıq gəlsə dayandırarıq» (2026-11-29).
- **Kod:**
  - Hədlər: VX `TAM_MAX_S` 120, `SAHIB_MAX_S` 116; `video-menbe.cjs` `tamKlip`.
  - Seçim: SV `sahibMaxS` — uzun klip növbədə gözləyir.
  - Son yoxlama: YML «Videonu yoxla», #633.
  - Facebook: 90 s-dən uzun video səhifə videosu kimi gedir.
  - YouTube: `YOUTUBE_SAHIB_MAX_S` 180.
- **Test:** `tests/video-tam.test.cjs`, `tests/video-sahib.test.cjs`, `tests/youtube.test.cjs`.

### 20. Növbə ilə bütün hesablarda — qismən
- **Sahib, 2026-12-01:** «Bunların hamısına keyfiyyətli video hazırlansın. Əskiksiz olmalarına diqqət et. Növbə ilə bütün hesablarda paylaşılar.»
- **Kod:**
  - Növbə: `.github/video-sahib.json`, SV `sahibSec`.
  - Facebook: `fbNovbe` sahibin videosunda aralığı gözləmir.
  - TikTok: düstur sahibin videosuna şamil olunmur.
  - YouTube: `pilleOf` sahibin videosunu 1-ci pilləyə qoyur.
  - Sonradan göndərmək üçün: `video-yeniden.yml`.
- **Test:** `tests/video-sahib.test.cjs`, `tests/sahib-paylasim.test.cjs`.
- **Boşluq:**
  - Platformanın həddləri qalır: Facebook 24 saatda 30, TikTok 5 qaralama, YouTube kanal həddi ~10.
  - Facebook və Instagram-a xəta ilə getməyən video 15 və 30 dəqiqə sonra yenidən göndərilir («sonra göndər» modulu `video-sonra.cjs` → `video-yeniden.yml` FB/IG işi, test `tests/paylasim-tekrar.test.cjs`). Gündəlik hesabatda şəbəkə üzrə sayğac var. TikTok və YouTube-da avtomatik ikinci cəhd yoxdur.
  - Nəzarətçi şəbəkələr arasındakı boşluğu yoxlamır.

### 21. Təzəlik — qismən
- **Sahib:**
  - 2026-11-29: «Ən son maraqlı hadisəni müəyyən edib ən tez həmin videonu yerləşdirmək lazımdır».
  - 2026-11-30: «Niyə 30 dəq və 3 saat? Bu qəbuledilməzdir. Bunu əvvəl razılaşmışdıq ki, 1-2 dəqiqəyə verilməlidir».
- **Kod:**
  - Köhnəlmə həddləri: `social.cjs` `tezeOptions` (`AZ_YAS_DEQ` 30, `DX_YAS_DEQ` 180). Kodun öz sözü ilə bunlar «hədəf deyil».
  - Sürət: isti iş (`VIDEO_ISTI`), `teziKecid`, «Son dəqiqə» kartı (`son-deqiqe.cjs`).
- **Test:** `tests/video-secim.test.cjs`, `tests/sosial-video.test.cjs`, `tests/son-deqiqe.test.cjs`.
- **Boşluq:**
  - 1–2 dəqiqə hədəfinə yalnız şəkilli kart çatır.
  - Videonun mənbədən Instagram-a median gecikməsi ~12 dəqiqədir (`docs/sosial-video.md`).

### 22. Gecə — tətbiq olunub
- **Sahib:**
  - 2026-11-27: «A» (gecə yığını);
  - 2026-11-29: «gecədə olsa olsun — İstənilən vaxt 1-cilər arasında olmalıyıq».
- **Kod:** `VIDEO_SAAT` 8–23; `yasBasi` gecə hadisəsinin yaşını 08:00-dan sayır; `QAYNAR_GECE`.
- **Test:** `tests/video-secim.test.cjs`, `tests/video-qaynar.test.cjs`, `tests/sosial-video.test.cjs`.

### 23. YouTube — tətbiq olunub
- **Sahib:**
  - 2026-11-29: «YouTube-u əsas video mühərriki et … zəif qalan ümumi fakt videolarını YouTube-da dayandır…»;
  - 2026-11-30: «YouTube video getmir».
- **Kod:** `youtube.cjs` `ATLA` (maraqlı, valyuta, bazar, icmal), `pilleOf`, siqnal olanda avtomatik dayanma.
- **Test:** `tests/youtube.test.cjs`.

### 24. Abunə çağırışı — tətbiq olunub
- **Sahib:**
  - 2026-11-25: «sosial mediada videolara baxış var, lakin baxanlar hesaba abunə olmurlar»;
  - 2026-11-26: «abunə ol yazısını elə et üstünə basanda hansı sos şəbəkədədirsə orada abunə olsun»;
  - 2026-12-01: «Bugün Instagramda abunə olan yoxdur. Hər gün var idi. Səbəb?»
- **Kod:**
  - Videoda: VX `subOutro` (sonluq), `abuneCagiris` (videonun içində kapsul — A/B sınağı, cüt günlər).
  - Post mətnində: SV `fbAbune`, `igAbune`, `fbSerh`.
- **Test:** `tests/video-cagiris.test.cjs`, `tests/sosial-video.test.cjs`.

### 25. Çəkilişin tam saxlanması və mənbə çərçivəsinin ayrılması

Sahibin 1–2 dekabr və 16 dekabr 2026 göstərişləri avtomatik, təsdiqlənmiş və Telegram vasitəsilə göndərilmiş bütün videolara aiddir.

- 9:16 çəkiliş 1080×1920 ekranı doldurur. Başqa nisbətdə hər dörd kənar görünür, görüntü dartılmır. Video üz, obyekt və ya yazıya görə böyüdülüb kəsilmir.
- Mənbənin ayrıca dizaynı varsa, bir neçə anda en boyunca sabit sərhəd, kənardakı qrafika və içəridə hərəkət yoxlanılır. Yalnız çəkilişdən aydın ayrılan üst və alt panellər çıxarılır. Sərhəd şübhəlidirsə, bütün görüntü saxlanılır.
- Üst fon və aşağı başlıq 8ulduz.az üslubunda hazırlanır. Mənbənin dizaynı fon üçün də istifadə edilmir. Çəkilişin özündəki yazılar kəsim üçün əsas deyil.
- Hər iki montaj yolu `video-telefon.cjs` modulundakı `xerite` və `pencere` funksiyalarından, eləcə də `video-xeber.cjs` modulundakı `sablonOf` funksiyasından istifadə edir.
- Sınaqlar `tests/video-cerceve.test.cjs`, `tests/video-uz.test.cjs` və `tests/video-v2-yerlesme.test.cjs` fayllarındadır.

### 26. Düzüm — tətbiq olunub
- **Sahib:**
  - 2026-11-26: «videolarda yazı və logo Baku WS bənzəri olsun eynisi yox. hazırda videonun üstünü örtür»;
  - 2026-11-29: «digər hesablardakı kimi əsas qısa yazının şrifti indikindən 2 dəfə böyük olsun»;
  - mənbə sətri barədə: «mənbə sətri lazımdırmı? bizdən başqa heç bir hesabda olmur» → «heç harda saxlama»;
  - 2026-11-30, loqo barədə: «kiçik yaxşıdır».
- **Kod:** VX `LF`, `blok`, `PLATFORMA`. `VIDEO_MENBE=1` mənbə sətrini qaytarır, qurulmayıb.
- **Test:** `tests/video-duzum.test.cjs`, `tests/video-montaj.test.cjs`, `tests/video-ssenari.test.cjs`.

### 27. Səs, oxunuş, şərh — tətbiq olunub
- **Sahib:**
  - 2026-11-25: «oxunuş sürətlidir. oxunuşu normal et»;
  - 2026-11-27: «belə çox qısa və şərhi çox az və başa düşülməyən olmasın videolar»;
  - dil qapısı (№12).
- **Kod:**
  - Səs: `video_ses.py` — Babək, alınmasa SARA.
  - Şərh həddi: `video-ssenari.cjs` `SERH_MIN` (3 cümlə, 180 simvol). Diktorsuz video üçün `SERH_ORIJINAL` (2 cümlə, 120 simvol) — bu koordinatorun yumşaltmasıdır.
  - Hədd YML «Videonu yoxla»-da yoxlanır.
- **Test:** `tests/test_video_ses.py`, `tests/video-oxunus.test.cjs`, `tests/video-menbe.test.cjs`, `tests/video-kanal.test.cjs`.

### 28. Təkrarsız klip, epizod axıradək — tətbiq olunub
- **Sahib:**
  - 2026-11-29: «Videoların orijinalını təkrarlayıb uzatmayaq oxunuşa görə»;
  - 2026-11-30: «Formula1 videosu-- belə videolarda o epizoda uyğun intriqanı tam axıradək göstərmək lazımdır»;
  - 2026-11-30: «… söz yarıyarımçıq qalmasın …».
- **Kod:** VX timeline, `klipPlani`, `sonKadr`; `video-serhed.cjs`.
- **Test:** `tests/video-montaj.test.cjs`, `tests/video-klip-sonu.test.cjs`, `tests/video-serhed.test.cjs`.

### 29. Başlıq oxunmur — tətbiq olunub
- **Sahib:** 2026-11-24 «Başlıqları oxumasın»; 2026-11-25 «8ulduz videolarında başlıq oxunmamalı idi».
- **Test:** `tests/sosial-video.test.cjs` («the headline is shown, never voiced»).

### 30. Sonluq kompası — tətbiq olunub
- **Sahib, 2026-11-29:**
  - «"Dünyanın 8 tərəfindən xəbərlər" və 8 rəqəmindən sonra yaxşı görünən kompas şəkli olsun»;
  - «kompas işarəsində 4 əsas 4 əlavə 8 istiqamət olmalıdır».
- **Test:** `tests/video-montaj.test.cjs`, `tests/video-klip-sonu.test.cjs`.

### 31. Stok video əvəzinə kart və real görüntü — tətbiq olunub
- **Sahib, 2026-11-29:** «Instagram və TikTok videolarında stok video əvəzinə qısa, diqqətçəkən başlıqlı xəbər kartları və real görüntülər işlənsin».
- **Kod:** `VIDEO_BANK` standartda söndürülüb. Hadisə videosunda real kadr qaydası (№1) üstündür.
- **Test:** `tests/video-sekil.test.cjs`.

### 32. Qara/donmuş ekran — tətbiq olunub
- **Sahib, 2026-12-01:** «Bal yarmarkası qara ekrandır».
- **Kod:** VO `qaraDonmus`. Klipin 20%-dən çoxu qara və ya donmuşdursa video getmir.
- **Test:** `tests/qara-kadr.test.cjs`.

### 33. Saytın video zolağı — tətbiq olunub
- **Sahib, 2026-11-25:** «ən vacib qırmızı cizgi-gözqırpımı sürətidir»; «video xəbərlərdə bəzi videolar (əsasən azərbaycan) 1-2 saniyəyə açılır».
- **Kod:** `veb-video.cjs` (720×1280, ≤ 2,8 MB, moov əvvəldə), `assets/vlent.js`.
- **Test:** `tests/veb-video.test.cjs`, `tests/test_veb_video.py`, `tests/vlent.test.cjs`. Real açılış vaxtını heç bir test ölçmür.

### 34. Saatda 3–4 video və gündə 1–2 kino — zəmanət, tətbiq olunub
- **Sahib, 2026-12-10:** «saatda 3-4 video, gündə 1-2 azərbaycan kino videosu verilməsin üçün əsas yoxdur. Qayda odur ki, bunlar hesablara getməlidir. Necəsini sən tap.»
- **Ölçü (09.12 11:00 – 10.12 14:00 Bakı, 284 video işinin jurnalı):** Instagram-a 28 video — saatda ~1. Səbəblər: Azərbaycan hadisəsi və kanal paylaşımı 30 dəqiqədən köhnələn kimi səssiz düşürdü (2056 dəfə); Meta oxuma həddi özümüzün 60%-ində idi və kanallar 5–20 dəqiqə oxunmurdu (1178 dəfə, istifadə həmişə 60–63%); X 24 saatda 12-də, hesab 180 dəqiqəlik arada dayanırdı; kinoda faylı olan 12 filmdən alınanlar 14 gün gözləyirdi, qalanları düşürdü — 10.12-də kino getmədi.
- **Kod:** `sosial-video.cjs` `zemanet` — son 60 dəqiqədə Instagram-a 3-dən az video gedibsə dövrənin axtarışı genişlənir (Azərbaycan 180 dəq, dünya/X 720 dəq təzəlik; X gündə 40, arası 20 dəq; dünya gündə 30; hesab gündə 16, arası 45 dəq). Təzə namizəd yenə öndədir; qapılar dəyişmir; 3-ə çatanda adi həddlər. `video-kanal.cjs`/`video-hesab.cjs` Meta həddi 75%, kanal sorğusu 8 media. `video-kino.cjs` film arası 3 gün. Söndürmək: `ZEMANET=0`, `KINO_FILM_GUN=14`.
- **Test:** `tests/video-dustur.test.cjs` («zəmanət»), `tests/video-bosluq.test.cjs`, `tests/video-kanal.test.cjs`, `tests/video-hesab.test.cjs`, `tests/video-kino.test.cjs`.

### 35. Danışıq videosunun başlığı danışıqdan — tətbiq olunub

Sahib, 2026-12-12 («gil qab»): videoda qadın ər-arvadın bir-birinə güzəştindən danışırdı, kadrda yemək bişirirdi; başlıq «Gil qabda yemək» yazıldı. Videoda danışıq varsa mövzu danışığın özüdür: arxadan gələn səs, danışanın kadrda başqa iş görməsi və ya görünməməsi «kadrda görünmür» səbəbi deyil. Başlıq və mətn kadrdan yox, danışığın yazısından yazılır (`video-dunya.cjs` `X_KADR_DANISIQ`, `KADR_TEMIR_DANISIQ`); kadrdakı iş başlığa yazılmır, faktlar yalnız danışıqdan.

### 36. Mənbənin başlığı və xəbər lövhəsi — tətbiq olunub
- **Sahib, 2026-12-23:** «Belə xəbərlərdə mənbə yazısını ya silin, ya örtün», «Qayda ümumi olsun». Lövhə ilə örtməyə: «Loqoların üstünü biabırçı şəkildə örtübsən. Mən dedim onun silinmə üsulu olmalıdır». 24 dekabr, hazır videoda bulanıq blok qalanda: «Bu silmə deyil, sadəcə bulanıqla gizlətməkdir».
- **Sahib, 2026-12-25:** onun videosunda videonun öz məzmunu olan böyük yazı (qolların 1–10 siyahısı) silinə bilmirsə, ekranda qalır, yalnız loqo silinir («1 lə razıyam»). Kod: `v2/zolaq.cjs` `mezmunAyir`. Digər videolarda belə yazı silinmirsə, video paylaşılmır.
- **Sahib, 2026-12-26:** 25 dekabrın qərarı pozulmuşdu: siyahı silinməyən lövhə sayılmış, kadrın ondan aşağısı kəsilmişdi («1.2.3.4 qalacaq», «aşağını kəsib, epizod tam görünmür», «bu hallar olmasın»). İndi siyahı montajdan əvvəl tanınır: ilk baxış onu `siyahi` ilə göstərir, ölçü alt-alta düzülən sətirləri sayır (`video_sil.py` `listed`). Sahibin videosunda ilk montajdan bütöv qalır, yalnız loqo silinir, kadr tam görünür. Heç bir videoda kəsim siyahının üstündən keçmir. Sahibin videosunda öz fonu olmayan iri yazıdan da kəsim keçmir, fonlu xəbər lövhəsi əvvəlki kimi silinir və ya kəsilir. Siyahının içindəki loqo yenə silinir (`cixar`). İlk baxış ad verməyibsə, yalnız fonsuz yazı siyahı sayılır: xəbər lövhəsinin sətirləri də alt-alta düzülür. Kod: `v2/zolaq.cjs` `siyahiAyir`, `fonsuzlar`.
- **Kod:** `v2/yoxla.cjs` lövhəni fonu ilə birlikdə ölçür (`zolaqlar`), `v2/zolaq.cjs` kənardakını kəsir (sahib, 24 dekabr: «zolağı kəs yoxlayaq!», şaquli videoda bütün eni tutan böyük zolaq ondan kənardakı hissə ilə birlikdə gedir), içəridəkini `video_sil.py` silir, rəngli lövhə və bulanıq blok qoyulmur, `v2/son-kadr.cjs` hazır videoda qalığı tapıb montajı təkrarlayır. Müəllifin fonsuz yazıları (yer adı, tarix, şərh, emoji) da bura aiddir. Danışıq altyazısı və səhnənin real yazıları qalır.
- **Silinmə:** yazının yerini hər an üçün mətn modeli (PP-OCRv4) tapır, arxasını şəkil modeli (LaMa) çəkir. Model yalnız bir neçə kadrı çəkir, qalan kadrlar kameranın hərəkəti ilə həmin kadrları izləyir, yazının yanında əvvəl görünən real görüntü çəkilmişdən üstün tutulur. Hərəkətli çəkilişdə yerində duran loqonun yalnız hərfləri silinir (`Strokes`): hərflərin arası və halqanın içi əsl görüntüdür, ona toxunulmur. Hər kadr öz ətrafından doldurulur (`Pen`), arxadan keçən adamın üstünə başqa kadrdan rəng gətirilmir. Hərflər səhnədən ayrılmırsa və ya birinci cəhddən iz qalıbsa, loqonun bütün yeri silinir (24 dekabr, Atyalı videosunda loqonun yerində kölgə düzbucaq qalmışdı). Hər iki model işin öz maşınında işləyir, video heç yerə göndərilmir (`video-sil-model.sh`, `VIDEO_SIL_QOVLUQ`). Yazıya bitişik, ekranda tərpənməyən nişan da silinən sahəyə qatılır. Mənbənin çəkilişin ətrafına çəkdiyi nazik çərçivə xətti hər kadrda yanındakı piksellərlə bağlanır (`Border`). Model yoxdursa və ya iri yazı hərəkətli çəkilişdə təmiz silinmirsə (`Paint.LIMIT`, dörd real videoda ölçülüb), video bulanıq blokla yayılmır: montaj rədd olunur və xəbər üçün başqa mənbənin videosu axtarılır.
- **Test:** `tests/video-v2-zolaq.test.cjs`, `tests/video-v2-ortuk.test.cjs`, `tests/test_video_sil.py`, `tests/test_video_silinme.py`.

### 37. Azərbaycan və türk nitqi yazıya çevrilmir — tətbiq olunub
- **Sahib, 2026-12-24:** «Azərbaycan və türk nitqini yazıya çevirmək lazım deyil».
- **Kod:** `video_yazi.py` belə nitqdə yalnız dili tanıyır, söz yazmır. Az və tr ehtimalının cəmi 0,7-dən yuxarıdırsa, ikinci model hansının olduğunu ayırmağa vaxt sərf etmir (`video-yazi.cjs` `YAZI_YERLI_CEM`). Cəm zəifdirsə səs xarici ola bilər: ikinci model bütün nitqi ən çox iki 30 saniyəlik pəncərədə ölçür (`YAZI_PENCERE`). Film səhnəsində dilin azərbaycanca olması əvvəlki kimi ayrıca yoxlanır.
- **Səbəb:** 23 dekabrda təzə xəbərlərin nitq mərhələsi 121 saniyəyə qədər çəkdi, ən azı yeddi xəbər dörd dəqiqəyə sığmadı.
- **Test:** `tests/video-v2-vaxt.test.cjs`, `tests/test_video_yazi.py`.

### 38. Təzə xəbərin həddi: ilk dərcdən 6 dəqiqə — tətbiq olunub
- **Sahib, 2026-12-25:** «Vaxrı 6 dəq et, lakin haxırlanma sürətinə maneçilikləri də aradan qaldır.» Əvvəl 5 dəqiqə idi.
- **Sahib, 2026-12-24:** «Vaxtı da 5 dəqiqə et əgər məsləhət görürsənsə». Əvvəl 4 dəqiqə idi.
- **Səbəb:** həmin gün AZTV xəbəri 241 saniyəyə hazır oldu və Instagram-a çatmadı.
- **Kod:** `v2/qayda.cjs` `TEZE_MAX_SAN`. Bütün mərhələlər qalan vaxtı buradan hesablayır.
- **Sürət:** təzə xəbərin yoxlamasında ilk iki model ən çox 12 saniyə gözlənilir (`GEMINI_KADR_MS`), sonra növbəti model soruşulur. Sahibin öz videosu hazırlananda prosessorda yeri təzə xəbərə verir (`montaj.cjs` `prioritet`).
- **Test:** `tests/qaydalar.test.cjs`, `tests/video-v2-vaxt.test.cjs`.

### 39. Sondakı loqo kartı kəsilir — tətbiq olunub
- **Sahib, 2026-12-24:** «Videonun sonunda yalnız kanalın loqosu görünən hissəni kəsimmi?» sualına «bəli».
- **Kod:** `v2/son-kart.cjs` son 10 saniyəyə baxır. Kart düz fonda, ortada, kiçik və hərəkətsiz loqodur, çəkilişdən kəskin keçidlə ayrılır və 0,8–8 saniyə çəkir. Çoxsətirli məlumat, reklam və qara son kadr kəsilmir. Çəkiliş yenidən kodlaşdırılmır, təkrar yoxlaması orijinal faylın izi ilə gedir.
- **Sınaq:** 19 kanalın 242 videosundan 20-si kəsildi, hamısı loqo kartı idi.
- **Test:** `tests/video-v2-son-kart.test.cjs`.

## Açıq boşluqlar və plan

| Qayda | Boşluq | Plan |
|---|---|---|
| 2 Qan | son qapıda qan sualı var, amma yalnız jurnaldır; kadr yoxlaması cavab verməyəndə video keçir | koordinator həddi təsdiqləyəndən sonra blok (ayrıca kiçik PR) |
| 6 Tərcümə | kanal və sayt xəbəri yolunda məna yoxlaması yoxdur | ayrıca PR: `tercumeMena` iki yolda, test |
| 7 Film/qollar | «bütün qollar» yalnız sayt xəbəri yolunda | koordinatorun qərarı: kanal və X yolunda da lazımdırmı |
| 8 Klip–başlıq | yoxlama cavab verməyəndə video keçir | koordinatorun qərarı: bağlamaq videoların sayını azalda bilər |
| 15a Türkiyə sırası | qayda tapılmadı | koordinatordan qaydanın mətni |
| 17 AZ/dünya payı | dünya/X üçün tavan yoxdur; nəzarətçi yoxlamır | nəzarətçiyə hesabat sətri (blok yox) |
| 18 Tempo | «çoxu 4» 5-ci yerlə aşılır; nəzarətçinin həddi 5-dir | koordinatorun qərarı: 5-ci yer qalsınmı |
| 20 Bütün hesablar | FB/IG-də avtomatik təkrar və sayğac var (`video-sonra.cjs` → `video-yeniden.yml`); TikTok və YouTube-da təkrar yoxdur | nəzarətçiyə şəbəkələr arası boşluq hesabatı |
| — Söndürmə açarları | beşi ötürülmür, sənəd başqa deyir | sənəd düzəlişi (bu PR) |

### Telegramın böyük videoları — açarları gözləyir
- **Sahib, 2026-12-25:** «Teleqram -bəli».
- **Səbəb:** Telegramın veb səhifəsi böyük videonu vermir, təzə yerli xəbərlərin çoxu burada itirdi.
- **Kod:** `v2/tg-api.cjs`, `v2/tg_fayl.py`. Post yenə təsdiqli kanalın səhifəsindən seçilir, yalnız faylı bot öz girişi ilə götürür. Yönləndirilmiş və 5 dəqiqədən uzun video alınmır. Bütün digər yoxlamalar dəyişmir.
- **Açarlar:** GitHub sirləri `TELEGRAM_API_ID` və `TELEGRAM_API_HASH`. Onları my.telegram.org-dan sahib özü götürür və özü yazır. Yoxdursa, bu yol bağlıdır.
- **Test:** `tests/video-v2-tg-api.test.cjs`, `tests/test_tg_fayl.py`.
