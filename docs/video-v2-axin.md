# Avtomatik videoxəbərin iş qaydası

Canlı v2 xidmətində mənbələrdən və montajçılardan gələn siqnallar eyni seçimi oyadır. Bir neçə siqnal üst-üstə düşəndə həmin dövrədə bütün hazır nəticələr yoxlanır. Birdəfəlik çağırış öz nəticəsini gözləyir.

| İş | Nəyi gözləyir | Gecikəndə nə baş verir |
|---|---|---|
| Yerli xəbər | İki montaj yerindən birini və uyğun hesabı | Vaxtı az qalan hazır xəbər birinci yoxlanır. Altı dəqiqə ilk dərcdən hesablanır. Telegram-dan endirmə də bu vaxta daxildir. |
| Sahibin tapşırığı | Öz montaj yerini, imzanı və əvvəlki paylaşımların yoxlanmasını | Eyni videonun avtomatik nüsxəsi gözləyir. Başqa təzə xəbər irəliləyir. |
| Təsdiq və başlıq dəyişikliyi | Botun qərarını və yoxlanmış faylı | Köhnə faylın bərpası ayrıca prosesdə gedir. İcazəsi artıq alınmış paketlər gözləmir. |
| Hazır paket | İmzanı, müddəti və yalnız qalan hesabların icazəsini | Qəbzi olan və ya dərc cavabı naməlum qalan hesaba yenidən göndərilmir. |
| Kino və önbaxış | Ortaq montaj gücünü, ayrıca fayl qovluqlarını | Hesab gözləyən hazır səhnə önbaxışın montaj yerini tutmur. |
| Hava | Öz proqnozunu, vaxtını və sahibin üstünlüyünü | Hazırlıq xətası həmin buraxılışın jurnalına düşür. Xəbər seçimi davam edir. |

## Dərc və bağlanma

Hər hesabda bir dərc sorğusu işləyir. Uğurlu cavab dərhal yerli jurnalda qeyd olunur. Uzaq yazı bitənədək hesab növbəsi boşdur, göndərişin yekunlaşması isə yazını gözləyir.

Ortaq jurnalın dəyişiklikləri ardıcıldır. `hal.cjs` hər yeni rezervdə təkrarları, hesab hədlərini və işçi kilidini yenidən yoxlayır. Təsdiqli kilid yalnız cari prosesdə bir dəqiqə ərzində seçimi sürətləndirir. Jurnal təsdiqlənməsə dərc açılmır.

Montajçı nəticəni təhvil verəndə faylın yeri müvəqqəti tutulur. Hesablara göndəriş ayrıca nüsxədən gedir. `catdir.bitir()` xidmət dəyişəndə həm aktiv yoxlamaların, həm də onların yaratdığı göndərişlərin bitməsini gözləyir.

## Yoxlama

Layihənin kökündə Linux, Node.js, FFmpeg, FFprobe və Python üçün OpenCV ilə işlədin.

```sh
TZ=UTC node --test tests/video-v2*.test.cjs tests/qaydalar.test.cjs
```

`video-v2-paralel.test.cjs` gecikən botu, eyni anda hazır olan xəbərləri, ləğv edilmiş şəxsi əmri və vaxtı keçmiş rezervi sınaqdan keçirir. Şəbəkə cavabları sınaqda əvəz olunur. Canlı paylaşım edilmir.
