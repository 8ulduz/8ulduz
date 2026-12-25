# Xəbərin qısa mətni (saytda və aparıcı üçün)

Sahib, 2026-12-25: «paylaşılmış linklə bizim saytda açılan xəbər haqqında məlumat daha çox olsun. bu çoxluğu elə aparıcıda da istifadə edək». Süni uzatma istəmir: «süni uzat demirəm. buna nə gərək var».

Əvvəl paylaşılan keçidi açan oxucu yalnız başlığı, şəkli və «mənbədə oxu» düyməsini görürdü. İndi şəklin altında xəbərin qısa mətni var. Düymə və mənbələrin siyahısı yerindədir.

## Necə yazılır

`.github/scripts/metn.cjs` (iş: `.github/workflows/metn.yml`) 90 saniyədən bir lentə baxır:

1. Son 24 saatın azərbaycanca xəbərləri. Çox mənbənin yazdığı xəbər əvvəldir, çünki paylaşılan odur. Prezident bölməsi, öz xəbərlərimiz, videolar və sosial şəbəkə yazıları götürülmür.
2. Mənbənin səhifəsi oxunur, eyni hadisəni yazan daha iki mənbə varsa, onlar da.
3. Gemini yalnız həmin faktlarla 2–8 cümlə yazır. Mənbədə az şey varsa, mətn qısadır; heç nə yoxdursa, mətn yoxdur.
4. Yoxlamalar: mənbədə olmayan rəqəm, ad və say; Azərbaycan dili; media qaydası; saytın mənbə qaydası; mənbənin cümləsini köçürmə. Prezident və birinci vitse-prezidentdən danışan mətn yazılmır (sahibin təsdiqi qaydası). Sonda ikinci sorğu mətni mənbə ilə tutuşdurur. Birindən keçməyən mətn sayta çıxmır.

Xəbərə sonradan ən azı iki mənbə qoşulsa, mətn bir dəfə yenilənir.

## Harada saxlanır

«metn» budağı, `<id-nin ilk iki hex rəqəmi>.json`, 10 gün. `main`-ə və GitHub Pages-ə fayl əlavə olunmur, budaq tarixçəsizdir. Sətir:

| Sahə | Məna |
|---|---|
| `m` | mətn |
| `b`, `s`, `u`, `c` | başlıq, mənbə, mənbənin ünvanı, bölmə |
| `n` | neçə mənbədən yazılıb |
| `sn` | aparıcının oxunuşu, saniyə (saniyədə 2 söz; 2026-12-25 ölçüsü: 48–61 söz 25–34 s) |
| `t` | yazılma vaxtı |

**Aparıcı** həmin `m` mətnini oxuyur. 20–40 saniyəlik buraxılış üçün `sn` sahəsi 20-dən böyük olan xəbər seçilir.

## Saytda

`assets/metn.js` tənbəl moduldur, yalnız xəbər səhifəsində yüklənir. Mətn gələnə qədər şəkildən aşağısı görünmür (ən çox 1,2 saniyə), ona görə səhifə sıçramır. Mətn yoxdursa mənbənin xülasəsi göstərilir; o da başlığın təkrarıdırsa, heç nə. Azyaşlının (18 yaşdan kiçik) ölümü, xəsarəti və ya cinayət işi haqqında mətndə heç bir şəxs adı, inisial, məktəb və ünvan olmur (`azyasliAd`; Media haqqında Qanun 15.1.5): belə mətn yazılmır, bir dəfə adsız yenidən yazılır; əvvəl yazılıbsa silinir. Bu mövzuda mənbənin xülasəsi də göstərilmir. Mətnin altında mənbəsi yazılır (süni intellekt qeydi yoxdur: sahib, 2026-12-25, «bu nəyə lazım»).

Google-un oxuduğu `xeber/<id>/` səhifələrinə bu mətn düşmür (`docs/axtaris-google.md`).

## Hədlər

- Üçüncü Gemini açarı, kvota günündə ən çox 360 sorğu (`GUNLUK`), gün boyu bölünür. Videonun əsas açarları bu işə verilmir.
- İş düşsə, lent və səhifə əvvəlki kimi işləyir, sadəcə mətn olmur.
- Söndürmək: Actions → «Xəbər mətni» → Disable workflow.
