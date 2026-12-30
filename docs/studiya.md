# 8ulduz.az studiyası

Azərbaycan dilində xəbərin səhifəsində **Videoxəbərə bax** düyməsi oxunuş hazır olanda görünür. Səhifə həmin xəbərin mətnini gətirən JSON cavabından səsin hazır olduğunu öyrənir. Oxucu düyməni basanda studiya açılır. İlkin rejimdə WebGL ilə virtual aparıcı işləyir. İcazəli çəkiliş qoşulanda aparıcı videodan göstərilir və xəbər üçün sintetik səslə uyğunlaşdırılır.

## Xərc və iş prinsipi

- `.github/workflows/metn.yml` yalnız açıq repoda mövcud standart Linux icraçısında SARA-nı quraşdırır. Yeni server, API açarı, ödənişli səs xidməti, GPU və ya ödənişli ehtiyat rejimi yoxdur. SARA alınmasa mətn işi davam edir. Yerli işdə kompüter, internet və elektrik istifadə olunur.
- İlk oxunuşlar işin başlamasından sonra bir neçə dəqiqə çəkə bilər. `metn` budağında ən yeni 180 uyğun xəbər arasından hər dövrədə ən çox 16 oxunuş işlənir. Mətn dövrəsinin qalan vaxtı kifayət etməsə növbəti dövrədə davam edir. GitHub keşi düymənin görünməsini gecikdirə bilər.
- `metn.cjs` mənbə, azyaşlı hadisəsi və sahib təsdiqi yoxlamalarını tətbiq edir. Mətn dəyişmədən oxunur. `m` yoxdursa lentin xülasəsindəki tam cümlələr işlənir. Birinci tam cümlə belə 80 sözü və ya 40 saniyəni keçərsə səs hazırlanmır. Cümlə yarıda kəsilmir.
- `studiya.py` repodakı `az_text.py` və lüğətlə rəqəm, ixtisar və adları hazırlayır. BHOSAI-nin [SARA_TTS](https://huggingface.co/BHOSAI/SARA_TTS) modeli [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) ilə verilib. Model dəyişdirilmir. VITS-in hərf müddətləri, cümlə vaxtları və MP3 eyni paketdədir. Səs yerli CPU-da hesablanır.
- `assets/studiya.js`, `assets/aparici.js`, `assets/jest.js` və `assets/nitq.js` yalnız baxışda yüklənir. Səhnənin vaxtı səsdən gəlir. Brauzer oxunuş başlamazdan əvvəl saitlərdə səsin gücünü və əvvəlki hissəyə görə artımını ölçür. Bu ölçülər, fasilələr, rəqəmlər və görüntüyə istinadlar jestin vaxtını müəyyənləşdirir. Cihaz MP3-ü Web Audio ilə aça bilmirsə, hərəkət üçün SARA-nın vaxt işarələri kifayət edir. Baxış, baş, çiyin və bilək müxtəlif anlarda hərəkətə başlayır. Çiyin, dirsək, bilək və barmaqlar üçölçülü modeldə hərəkət edir. Aparıcı ekrana baxıb əli ilə görüntüyə işarə edir, sonra kameraya dönür. Qəza və itki ilə bağlı açar sözlər jestləri zəiflədir. Fon və aparıcı bu layihə üçün yaradılmış təsvirlərdir. Kompasın ölçüləri `video-xeber.cjs` ilə eynidir.
- Böyük ekran xəbərin `xv.u` sahəsindəki X videosunu səssiz göstərir. Video qısa olanda son kadr qalır. Video açılmırsa xəbərin şəkli, şəkil də açılmırsa başlıq göstərilir. Xəbərdəki `video: true` təkbaşına fayl ünvanı vermir.
- Sayt səhnəni cihazda oynadır. Hər xəbər üçün MP4 saxlanmır. Sosial şəbəkələrə avtomatik paylaşım yoxdur.

## Aparıcının çəkilişini qoşmaq

Aparıcının görüntüsündən xəbərlərdə sintetik səslə istifadəyə razılığı olmalıdır. Bir dəfə 50 saniyəlik şaquli video çəkin. `.github/scripts/cekilis.html` yerli qeyd üçün mətn və taymer verir. Brauzerdə yerli fayldan kamera açılmırsa telefonun kamera tətbiqindən istifadə edin. Tam boy kadrın ortasında dayanın. Kamera sabit, fon yaşıl və ya birrəngli olsun. Dördüncü saniyədə kadrın sağına işarə edin. Altıncı saniyədən sonra kameraya baxaraq təbii danışın. Sözlər arasında dodaqların bağlanması, açıq və yuvarlaq saitlər aydın görünsün. Mikrofon lazım deyil. Əllər və ayaqlar kadrda qalsın.

Python 3.12 və FFmpeg olan kompüterdə hazırlayın. Kitabxanaların quraşdırılması internet tələb edir. Çəkiliş yerli kompüterdə işlənir.

```sh
python3.12 -m venv ../ap-env
../ap-env/bin/python -m pip install mediapipe==0.10.21 jax==0.7.1 jaxlib==0.7.1 opencv-contrib-python==4.11.0.86
../ap-env/bin/python .github/scripts/cekilis.py aparici.mp4 ../cekilis --point 4 --plain
CHROME=/usr/bin/chromium node .github/scripts/studiya-mp4.cjs .metn 63949fdb38168772 xeber.jpg yoxlama.mp4 ../cekilis
```

Yaşıl fonda `--plain` parametrini çıxarın. `--point` işarə anını saniyə ilə göstərir. İşarə yoxdursa bu parametri çıxarın. Hazırlayıcı ilk 65 saniyəni oxuyur. Qısa çəkiliş təkrarlanmır. Çəkiliş xəbərdən qısadırsa pleyer xəta göstərir. İlk və son saniyələri, ayaqları, barmaqları və dodaq uyğunluğunu yerli MP4-də yoxlayın. Sadə fonun kənarları yaşıl fon qədər dəqiq ayrılmaya bilər.

Yalnız sayt üçün təsdiqlənmiş hazırlıqların `kadr.mp4`, `ses.webp` və `plan.json` fayllarını `assets/aparici/` altına yerləşdirin. Bu üç fayl saytda hamıya açıq olacaq. Xam videonu və virtual mühiti repoya əlavə etməyin. `assets/studiya.js` faylında `useRecording=true` seçin və `node .github/kicilt/kicilt.cjs` işlədin. Həmin rejimdə WebGL modeli yüklənmir. Pleyer səssiz videonun sol yarısından rəngi, sağ yarısından şəffaflığı alır. Gözlər, saçlar, duruş və jestlər çəkilişdən gəlir. Səsin vaxtlarına görə dodaq sahəsi eyni şəxsin çəkilişindən götürülən ağız formaları ilə uyğunlaşdırılır. Üz izlənməyən kadrlarda ilkin görüntü qalır. Çəkilişin başlanğıcı ilk ekran işarəsinə uyğun seçilir. Sonrakı jestlərin xəbərin hər sözünə uyğun gəlməsinə zəmanət yoxdur.

## Masa arxasında çəkiliş

Kadr beldə bitirsə, `--desk` seçimi aparıcını ön masanın arxasına yerləşdirir. Çəkilişi əvvəlcədən elə seçin ki, kadrın ortasında yalnız bir aparıcı görünsün. Kənar süjetləri və keçid effektlərini çıxarın. Sistem mərkəzdən 550 × 620 ölçüsündə kadr götürür. İki fərqli plan aşkar olunarsa hər biri üçün ayrıca dodaq kadrları seçilir. Üzün görünmədiyi və ya qismən örtüldüyü kadrlarda dodaqların uyğunluğu zəifləyə bilər.

```sh
../ap-env/bin/python .github/scripts/cekilis.py secilmis.mp4 ../masa --desk --plain
../ap-env/bin/python tests/test_cekilis.py
CHROME=/usr/bin/chromium node .github/scripts/studiya-mp4.cjs .metn 63949fdb38168772 xeber.jpg sinaq.mp4 ../masa
```

Masa rejimində pleyer və MP4 üzərində süni səsləndirmə və sınaq qeydi görünür. Bu nümunə üçün `useRecording` parametrini dəyişmək lazım deyil. Test materialını repoya əlavə etməyin.

## Yerli MP4

FFmpeg, Node 22+, Playwright və Chromium ilə hazır oxunuşu çıxarmaq olur. Müvafiq xəbərin öz şəklini və ya MP4 faylını verin. Yerli `.metn` nüsxəsi `metn` budağının köküdür. Bir xəbər üçün iki fayl kifayətdir — `<id-nin ilk iki simvolu>.json` və onun `efir` sahəsinin göstərdiyi `studiya/<fayl>`.

```sh
npm install --no-save --no-package-lock playwright
CHROME=/usr/bin/chromium node .github/scripts/studiya-mp4.cjs .metn 63949fdb38168772 xeber.jpg buraxilis.mp4
```

İxrac brauzerə yalnız yerli faylları verir. 1280×720 ölçüdə saniyədə 25 kadr yazır. Mövcud MP4-ün üstünə yazmır. Yerli yoxlama üçün `node --test tests/studiya.test.cjs tests/metn.test.cjs` işlədin.
