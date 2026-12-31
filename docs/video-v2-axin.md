# Avtomatik videoxəbərin iş qaydası

Canlı v2 xidmətində mənbələrdən və montajçılardan gələn siqnallar eyni seçimi oyadır. Bir neçə siqnal üst-üstə düşəndə həmin dövrədə bütün hazır nəticələr yoxlanır. Birdəfəlik çağırış öz nəticəsini gözləyir.

| İş | Nəyi gözləyir | Gecikəndə nə baş verir |
|---|---|---|
| Yerli xəbər | İki montaj yerindən birini və uyğun hesabı | Vaxtı az qalan hazır xəbər birinci yoxlanır. Altı dəqiqə ilk dərcdən hesablanır. Telegram-dan endirmə də bu vaxta daxildir. |
| Sahibin tapşırığı | Öz montaj yerini, imzanı və əvvəlki paylaşımların yoxlanmasını | Eyni videonun avtomatik nüsxəsi gözləyir. Başqa təzə xəbər irəliləyir. |
| Təsdiq və başlıq dəyişikliyi | Botun qərarını və yoxlanmış faylı | Köhnə faylın bərpası ayrıca prosesdə gedir. İcazəsi artıq alınmış paketlər gözləmir. |
| Hazır paket | İmzanı, müddəti və yalnız qalan hesabların icazəsini | Qəbzi olan və ya dərc cavabı naməlum qalan hesaba yenidən göndərilmir. |
| Digər hesaba çatdırılma | İlk ictimai dərcin qəbzini, əvvəlki cəhdin tamamlanmasını və yoxlanmış faylı | Arxiv sorğusu və bərpa ayrıca gedir. Açıq hesabın öz rezervi olur. TikTok qaralaması ictimai dərc sayılmır. |
| Kino və önbaxış | Ortaq montaj gücünü, ayrıca fayl qovluqlarını | Hesab gözləyən hazır səhnə önbaxışın montaj yerini tutmur. |
| Hava | Öz proqnozunu, vaxtını və sahibin üstünlüyünü | Hazırlıq xətası həmin buraxılışın jurnalına düşür. Xəbər seçimi davam edir. |

## Dərc və bağlanma

İlk xəbər üçün ayrılmış yerlər dolanda sahibin şəxsi videosu və uyğun önbaxış ayrıca yoxlanır. Əvvəlcə həmin xəbərin yayımlandığı hesablar müəyyən edilir. Bir hesaba çıxmış xəbər digər hesaba çatanda hər hesabın öz saatlıq sayına düşür. Ümumi bölgüdə isə bir xəbər olaraq qalır.

Eyni videonun müxtəlif Telegram mesajları üçün ayrı şifrəli paketlər saxlanılır. Hazır video üzrə ilk təsdiqli dərcdən əvvəl bot qərarı yenidən oxunur. İmzalı rədd və ya qəbul olunmuş başlıq dəyişikliyi köhnə mesajın icazəsini bağlayır. Jurnal əlçatmaz olanda paket növbədə qalır.

Eyni prosesdə `video-v2-durum` budağına yazı sorğuları ardıcıl icra olunur. Yanaşı gələn vəziyyət bildirişləri birləşdirilir. Hər rezervin öz identifikatoru var. Şəbəkə cavabı itəndə yalnız həmin işçiyə, videoya, vaxta və hesablara uyğun rezerv təsdiq sayılır. Naməlum vəziyyətdə yeni dərc açılmır.

Hər hesabda bir dərc sorğusu işləyir. Uğurlu cavab dərhal yerli jurnalda qeyd olunur. Uzaq yazı bitənədək hesab növbəsi boşdur, göndərişin yekunlaşması isə yazını gözləyir.

Ortaq jurnalın dəyişiklikləri ardıcıldır. `hal.cjs` hər yeni rezervdə təkrarları, hesab hədlərini və işçi kilidini yenidən yoxlayır. Təsdiqli kilid yalnız cari prosesdə bir dəqiqə ərzində seçimi sürətləndirir. Jurnal təsdiqlənməsə dərc açılmır.

Montajçı nəticəni təhvil verəndə faylın yeri müvəqqəti tutulur. Hesablara göndəriş ayrıca nüsxədən gedir. `catdir.bitir()` xidmət dəyişəndə həm aktiv yoxlamaların, həm də onların yaratdığı göndərişlərin bitməsini gözləyir.

## Yoxlama

Layihənin kökündə Linux, Node.js, FFmpeg, FFprobe və Python üçün OpenCV ilə işlədin.

```sh
TZ=UTC node --test tests/video-v2*.test.cjs tests/qaydalar.test.cjs
```

`video-v2-paralel.test.cjs` gecikən botu, eyni anda hazır olan xəbərləri, ləğv edilmiş şəxsi əmri və vaxtı keçmiş rezervi sınaqdan keçirir. Şəbəkə cavabları sınaqda əvəz olunur. Canlı paylaşım edilmir.
