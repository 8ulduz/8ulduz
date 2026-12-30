# 8ulduz.az studiyası

Azərbaycan dilində xəbərin səhifəsində **Videoxəbərə bax** düyməsi oxunuş hazır olanda görünür. Səhifə həmin xəbərin mətnini gətirən JSON cavabından səsin hazır olduğunu öyrənir. Oxucu düyməni basanda studiya açılır. Animasiya üçün brauzerdə WebGL lazımdır. Virtual aparıcı real insan çəkilişi deyil.

## Xərc və iş prinsipi

- `.github/workflows/metn.yml` yalnız açıq repoda mövcud standart Linux icraçısında SARA-nı quraşdırır. Yeni server, API açarı, ödənişli səs xidməti, GPU və ya ödənişli ehtiyat rejimi yoxdur. SARA alınmasa mətn işi davam edir. Yerli işdə kompüter, internet və elektrik istifadə olunur.
- İlk oxunuşlar işin başlamasından sonra bir neçə dəqiqə çəkə bilər. `metn` budağında ən yeni 180 uyğun xəbər arasından hər dövrədə ən çox 16 oxunuş işlənir. Mətn dövrəsinin qalan vaxtı kifayət etməsə növbəti dövrədə davam edir. GitHub keşi düymənin görünməsini gecikdirə bilər.
- `metn.cjs` mənbə, azyaşlı hadisəsi və sahib təsdiqi yoxlamalarını tətbiq edir. Mətn dəyişmədən oxunur. `m` yoxdursa lentin xülasəsindəki tam cümlələr işlənir. Birinci tam cümlə belə 80 sözü və ya 40 saniyəni keçərsə səs hazırlanmır. Cümlə yarıda kəsilmir.
- `studiya.py` repodakı `az_text.py` və lüğətlə rəqəm, ixtisar və adları hazırlayır. BHOSAI-nin [SARA_TTS](https://huggingface.co/BHOSAI/SARA_TTS) modeli [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) ilə verilib. Model dəyişdirilmir. VITS-in hərf müddətləri, cümlə vaxtları və MP3 eyni paketdədir. Səs yerli CPU-da hesablanır.
- `assets/studiya.js`, `assets/aparici.js`, `assets/jest.js` və `assets/nitq.js` yalnız baxışda yüklənir. Səhnənin vaxtı səsdən gəlir. Brauzer oxunuş başlamazdan əvvəl saitlərdə səsin gücünü və əvvəlki hissəyə görə artımını ölçür. Bu ölçülər, fasilələr, rəqəmlər və görüntüyə istinadlar jestin vaxtını müəyyənləşdirir. Cihaz MP3-ü Web Audio ilə aça bilmirsə, hərəkət üçün SARA-nın vaxt işarələri kifayət edir. Baxış, baş, çiyin və bilək müxtəlif anlarda hərəkətə başlayır. Çiyin, dirsək, bilək və barmaqlar üçölçülü modeldə hərəkət edir. Aparıcı ekrana baxıb əli ilə görüntüyə işarə edir, sonra kameraya dönür. Qəza və itki ilə bağlı açar sözlər jestləri zəiflədir. Fon və aparıcı bu layihə üçün yaradılmış təsvirlərdir. Kompasın ölçüləri `video-xeber.cjs` ilə eynidir.
- Böyük ekran xəbərin `xv.u` sahəsindəki X videosunu səssiz göstərir. Video qısa olanda son kadr qalır. Video açılmırsa xəbərin şəkli, şəkil də açılmırsa başlıq göstərilir. Xəbərdəki `video: true` təkbaşına fayl ünvanı vermir.
- Sayt səhnəni cihazda oynadır. Hər xəbər üçün MP4 saxlanmır. Sosial şəbəkələrə avtomatik paylaşım yoxdur.

## Yerli MP4

FFmpeg, Node 22+, Playwright və Chromium ilə hazır oxunuşu çıxarmaq olur. Müvafiq xəbərin öz şəklini və ya MP4 faylını verin. Yerli `.metn` nüsxəsi `metn` budağının köküdür. Bir xəbər üçün iki fayl kifayətdir — `<id-nin ilk iki simvolu>.json` və onun `efir` sahəsinin göstərdiyi `studiya/<fayl>`.

```sh
npm install --no-save --no-package-lock playwright
CHROME=/usr/bin/chromium node .github/scripts/studiya-mp4.cjs .metn 63949fdb38168772 xeber.jpg buraxilis.mp4
```

İxrac brauzerə yalnız yerli faylları verir. 1280×720 ölçüdə saniyədə 25 kadr yazır. Mövcud MP4-ün üstünə yazmır. Yerli yoxlama üçün `node --test tests/studiya.test.cjs tests/metn.test.cjs` işlədin.
