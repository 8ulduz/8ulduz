# Xəbərin mətni (saytda və aparıcı üçün)

Sahib, 2026-12-25: «paylaşılmış linklə bizim saytda açılan xəbər haqqında məlumat daha çox olsun. bu çoxluğu elə aparıcıda da istifadə edək», «məzmun yenə azdır. 30% artır», «niyə mənbədən copy edib paste etmirsən», «tam təhlükəsiz əlavə işsiz variantdır. artıq kod və işi də sil getsin».

Şəklin altında mənbənin yazısının əvvəli olduğu kimi göstərilir, altında mənbənin adı var. «Xəbərin tam mətnini mənbədə oxu» düyməsi və mənbələrin siyahısı yerindədir.

Həmin gün qısa müddət mətni süni intellekt yazırdı. 39 mətnin müstəqil yoxlamasında 22 səhv təsdiqləndi, ona görə silindi. Mətni yenidən yazan kod bir də əlavə olunmur.

## Necə götürülür

`.github/scripts/metn.cjs` (iş: `.github/workflows/metn.yml`, açarsız) 90 saniyədən bir lentə baxır:

1. Son 24 saatın azərbaycanca xəbərləri, çox mənbənin yazdığı əvvəl. Prezident bölməsi, öz xəbərlərimiz, videolar və sosial şəbəkə yazıları götürülmür.
2. Mənbənin səhifəsi oxunur. O açılmırsa və ya 45 sözdən qısadırsa, eyni hadisəni yazan daha iki mənbəyə baxılır.
3. İlk tam cümlələr götürülür, cəmi 100 sözə qədər (`SOZ`). Bütöv məqalə köçürülmür. Başlığın təkrarı, «bizi izləyin» kimi cümlələr, telefon və keçid düşür.
4. Götürülmür: saytın mənbə qaydası ilə bağlı olan; Prezident və birinci vitse-prezidentdən danışan (sahibin təsdiqi qaydası); başqa xəbərin mətni; azyaşlının ölümü, xəsarəti və ya cinayət işi (`usaqHadise`; mənbə adını yaza bilər, Media haqqında Qanun 15.1.5).

## Harada saxlanır

«metn» budağı, `<id-nin ilk iki hex rəqəmi>.json`, 10 gün. `main`-ə və GitHub Pages-ə fayl əlavə olunmur, budaq tarixçəsizdir. Sətir: `m` mətn; `b`, `s`, `u`, `c` başlıq, mənbə, ünvan, bölmə; `sn` aparıcının oxunuşu (saniyə, saniyədə 2 söz); `t` vaxt.

**Aparıcı** həmin `m` mətnini oxuyur. 40 saniyədən uzundursa, tam cümlənin sonunda dayanmalıdır (~80 söz).

## Saytda

`assets/metn.js` tənbəl moduldur, yalnız xəbər səhifəsində yüklənir. Mətn gələnə qədər şəkildən aşağısı görünmür (ən çox 1,2 saniyə), ona görə səhifə sıçramır. Mətn yoxdursa lentdəki xülasə göstərilir; o da başlığın təkrarıdırsa, heç nə. Google-un oxuduğu `xeber/<id>/` səhifələrinə bu mətn düşmür (`docs/axtaris-google.md`).

İş düşsə, lent və səhifə əvvəlki kimi işləyir, sadəcə mətn olmur. Söndürmək: Actions → «Xəbər mətni» → Disable workflow.
