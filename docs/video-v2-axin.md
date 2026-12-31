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

## Instagram və Facebook üçün 15 dəqiqəlik ara

Hər hesabın son avtomatik videosunun qəbzindən 15 dəqiqə keçəndə həmin hesabın növbəsi açılır. Məsələn, Facebook təsdiqi saat 12:58:14-də, Instagram təsdiqi 12:59:30-da gələrsə, növbəti imkanlar müvafiq olaraq 13:13:14 və 13:14:30-dur. Saatın və ya Bakı gününün dəyişməsi aranı qısaltmır. Aktiv rezerv və cavabı itən cəhd də öz hesabını qoruyur. Şəxsi tapşırıq, imzalı təsdiq və 20:45 hava buraxılışı bu aranı dəyişmir. Platforma məhdudiyyətləri hər zaman saxlanılır.

İki montajçı imkan daxilində fərqli mövzulardan xəbər seçir. Son 60 dəqiqənin mövzu tarixçəsində eyni video bir dəfə sayılır. Avtomobil, sürücü, yol qəzası, tıxac və qaraj hadisələri birlikdə ən çox bir təzə avtomatik xəbər yeri tutur. Hazır videonun əvvəlcədən nəzərdə tutulmuş digər hesaba çatdırılması eyni xəbərin davamıdır. Mövzu başlıq hazır olduqdan sonra və rezerv zamanı da yoxlanır.

## Ayrı material üzrə bərpa

Təzə xəbər faylını oxuyarkən müvəqqəti bağlantı və ya server xətası olsa, vaxt imkan verirsə, 40 saniyəlik ümumi müddət daxilində ən çox bir əlavə oxunuş edilir. Eyni yararsız fayl başqa mənbədən gələndə ikinci dəfə montaj olunmur. Başqa uyğun xəbər dərhal öz növbəsinə keçə bilər.

Kino və tamaşa axtarışında hər əsərin arxiv səhifəsi ayrıca yadda qalır. Material uyğun gəlməsə və başqa namizəd varsa, onun növbəsi açılır. Müəyyən texniki xətalar bir dəfə ayrıca yoxlanır. Təhlükəsizlik, əsərin adı, Azərbaycan dilində dialoq və dərc təsdiqi tələbləri saxlanılır. Gündə iki müxtəlif əsər arasında ən azı altı saat qalır.

## Dərc və bağlanma

İlk xəbər üçün ayrılmış yerlər dolanda sahibin şəxsi videosu və uyğun önbaxış ayrıca yoxlanır. Əvvəlcə həmin xəbərin yayımlandığı hesablar müəyyən edilir. Bir hesaba çıxmış xəbər digər hesaba çatanda hər hesabın öz saatlıq sayına düşür. Ümumi bölgüdə isə bir xəbər olaraq qalır.

Eyni videonun müxtəlif Telegram mesajları üçün ayrı şifrəli paketlər saxlanılır. Hazır video üzrə ilk təsdiqli dərcdən əvvəl bot qərarı yenidən oxunur. İmzalı rədd və ya qəbul olunmuş başlıq dəyişikliyi köhnə mesajın icazəsini bağlayır. Jurnal əlçatmaz olanda paket növbədə qalır.

Eyni prosesdə `video-v2-durum` budağına yazı sorğuları ardıcıl icra olunur. Yanaşı gələn vəziyyət bildirişləri birləşdirilir. Hər rezervin öz identifikatoru var. Şəbəkə cavabı itəndə yalnız həmin işçiyə, videoya, vaxta və hesablara uyğun rezerv təsdiq sayılır. Naməlum vəziyyətdə yeni dərc açılmır.

Hər hesabda bir dərc sorğusu işləyir. Uğurlu cavab dərhal yerli jurnalda qeyd olunur. Uzaq yazı bitənədək hesab növbəsi boşdur, göndərişin yekunlaşması isə yazını gözləyir.

Ortaq jurnalın dəyişiklikləri ardıcıldır. `hal.cjs` hər yeni rezervdə təkrarları, hesab hədlərini və işçi kilidini yenidən yoxlayır. Təsdiqli kilid yalnız cari prosesdə bir dəqiqə ərzində seçimi sürətləndirir. Jurnal təsdiqlənməsə dərc açılmır.

Montajçı nəticəni təhvil verəndə faylın yeri müvəqqəti tutulur. Hesablara göndəriş ayrıca nüsxədən gedir. `catdir.bitir()` xidmət dəyişəndə həm aktiv yoxlamaların, həm də onların yaratdığı göndərişlərin bitməsini gözləyir.

## Avtomatik bərpa

Seçimdə xəta yarananda işçi 1, 2, 4, 8, sonra ən çox 12 saniyə gözləyir. Növbəti dövrə işçi kilidini yenidən yoxlayır. İş təhvil veriləndə cavabı itən başlanğıc sorğusu təkrarlanmır. Yalnız platformanın açıq sürət məhdudiyyətində gözləməklə ən çox üç cəhd edilir.

İşçi quraşdırmada dayanarsa, yeniləmə nəzarətçisi əsas budaqdakı işləri yoxlayır. Aktiv və ya gözləyən iş yoxdursa, canlı rejimi və növbəni yenidən oxuyur. Yalnız bundan sonra yeni iş istəyir. Növbəti yoxlamada işin başladığı təsdiqlənir. Ardıcıl uğursuzluqlarda gözləmə ən çox 15 dəqiqəyə yüksəlir. GitHub Actions özü dayanarsa, yoxlama xidmət qayıdandan sonra işləyə bilər.

Instagram-da yeni kadr təkrarı yalnız həmin hesaba fasilə qoyur. İlk hadisədə ən azı 15, son 24 saatda ikinci hadisədə 60, sonrakılarda 180 dəqiqə gözlənilir. Eyni cüt müddəti uzatmır. Fasilənin açılması üçün həmin hesabın tam siyahısı və uyğun videoların kadr izləri yoxlanmalı, yeni cüt olmamalıdır. Təkrarlanan material 24 saat ayrıca bağlı qalır. Əvvəlki ümumi, əl ilə qoyulan və kino hüququ blokları avtomatik açılmır.

Hər dərcdən əvvəl son məlum nəzarətçi qaydaları yoxlanır. Oxuma alınmayanda yeni dərc gözləyir və 10 saniyədən sonra oxuma yenidən mümkündür. Platforma limitləri ayrıca saxlanır. Nəzarətçinin cavabı və ya TikTok qutusunun açılması başqa hesabın məhdudiyyətini götürmür. Qəbzi itmiş göndəriş avtomatik təkrarlanmır.

Kino məhdudiyyəti olan hesab seçim, rezerv və göndərişdən çıxarılır. Hesab göstərilməyibsə və ya adı tanınmırsa, kino bütün hesablarda bağlı qalır.

Hər təzə xəbərin montajı ilk dərcin altı dəqiqəlik vaxtına tabedir. Montajçı son yoxlamaya və dərcə qalan vaxtın beşdə birini, ən azı 15 və ən çoxu 45 saniyə saxlayır. Adi kodlama və kadr bərpası eyni son həddi bölüşür. Bərpa vaxtında bitməsə, yerli xəbər üçün fərqli orijinal mənbə ilk vaxtla yenidən yoxlanır.

YouTube-un giriş sorğusu müvəqqəti şəbəkə xətasında ən çox bir dəfə təkrarlanır. Dərc üçün açılmış sessiyanın cavabı itəndə başqa sessiya açılmır. Telegram-a bağlantı qurulmayıbsa imzalı tapşırıq növbədə qalır. Sorğu çatmış ola bilərsə, avtomatik təkrar yoxdur.

TikTok-da şifrəli jurnalın yazı cavabı itəndə eyni nüsxə yenidən oxunaraq təsdiqlənir. Başqa nüsxənin üzərinə köhnə məlumat yazılmır. Qəbul qəbzi ilkin rezervlə tutuşdurulur. Naməlum nəticədə eyni yükləmənin statusu yoxlanır. Gələnlər qutusuna çatmaq ictimai dərc sayılmır.

## Dərc cavabı itəndə

Canlı işçi son 24 saatda cavabı itmiş cəhdləri hər hesab üçün ayrıca yoxlayır. TikTok üçün şifrəli yükləmə qəbzi istifadə edilir. Digər hesablar üzrə `qebz-izle.cjs` yalnız artıq mövcud videoları oxuyur. Telegram-da böyük media görünmürsə, bot yalnız öz açıq kanalındakı uyğun postun növünü, mətnini və vaxtını soruşur. Fayl endirilmir. YouTube-da yükləmə fasiləsi qüvvədə olanda yoxlama da gözləyir.

Təsdiq üçün eyni hesab, uyğun vaxt, yeganə dərc nömrəsi və eyni mətn tələb olunur. Yeni Meta və Telegram rezervlərində tam mətnin izi, köhnə qeydlərdə ayrıca sətirdəki tam, fərqləndirici başlıq yoxlanır. Qəbz yazılmamışdan əvvəl son jurnal, işçinin kilidi və cəhdin vaxtı yenidən tutuşdurulur. Bir nömrə iki cəhdi bağlamır.

`qebzYoxla` sahəsində hər hesabın son yoxlama vaxtı, cəhd vaxtı, yoxlama sayı və nəticəsi saxlanır. `tapildi` təsdiqdir. `tapilmadi`, `ziddiyyet`, `natamam` və `oxunmadi` nəticələrində cəhd bağlı qalır. Yoxlama aralığı 3, 10 və sonra 30 dəqiqəyə artır. 24 saat keçməsi təkrar göndəriş icazəsi yaratmır.

YouTube yükləməni açıq şəkildə rədd edibsə, eyni etibarlı imzalı paket hesabın fasiləsindən sonra ilk uyğun dövrədə işlənir. Platformanın gözləmə vaxtı, digər məhdudiyyətlər və paketin altı saatlıq müddəti qüvvədədir. Yükləmədən sonra status sorğusunun rəddi faylın çatmadığını sübut etmir. Bu halda yeni yükləmə açılmır.

## Yoxlama

Layihənin kökündə Linux, Node.js, FFmpeg, FFprobe və Python üçün OpenCV ilə işlədin.

```sh
TZ=UTC node --test tests/video-v2*.test.cjs tests/qaydalar.test.cjs
```

`video-v2-paralel.test.cjs` gecikən botu, eyni anda hazır olan xəbərləri, ləğv edilmiş şəxsi əmri və vaxtı keçmiş rezervi sınaqdan keçirir. Şəbəkə cavabları sınaqda əvəz olunur. Canlı paylaşım edilmir.
