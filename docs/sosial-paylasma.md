# Xəbərlərin profillərimizdə paylaşılması

Sahibin göstərişi (2026-11-05): «bizim xəbərlərimiz profillərimizdə paylaşılsın».

## Necə işləyir

- `.github/workflows/social.yml` hər 20 dəqiqədən bir (:07, :27, :47) işə düşür. Xəbər axınından ayrıdır, main-ə yazmır (`/ig/` siyahısı 2026-12-01-dən yenilənmir — `IG_SIYAHI`), sayta yük gətirmir.
- `.github/scripts/social.cjs` lentdən ən vacib xəbəri seçir: son 3 saatda ən azı 4 mənbənin yazdığı azərbaycanca xəbər və ya Prezident bölməsinin xəbəri. Ən çox mənbəli birinci gedir.
- Hər şəbəkəyə bir dövrədə bir post gedir, yəni saatda ən çox 3. Eyni xəbər iki dəfə getmir.
- Keçid saytın paylaşma səhifəsidir (`https://www.8ulduz.az/<nömrə>?h=<saat>`). Önizləmədə başlıq və şəkil görünür, oxucu saytda açılır.
- Şəbəkə yalnız açarı GitHub-da yazılanda işləyir. Açar yoxdursa heç nə göndərilmir.

Açarlar burada yazılır: GitHub → 8ulduz/8ulduz → Settings → Secrets and variables → Actions.
«Secrets» tabına gizli açarlar, «Variables» tabına gizli olmayan nömrələr.

## Telegram (pulsuz, 3 dəqiqə)

1. Telegram-da @BotFather-ə yazın: `/newbot`. Ad və `_bot` ilə bitən istifadəçi adı verin. BotFather tokeni göndərəcək.
2. Kanalda: İdarəçilər → İdarəçi əlavə et → yeni bot. «Mesaj göndərmək» icazəsi kifayətdir. (t.me/sekkizulduz kanal deyil, şəxsi hesabdır: bot ora yaza bilmir.)
3. Secrets: `TELEGRAM_BOT_TOKEN` = BotFather-in verdiyi token.

### Telegram seyrəkdir (2026-11-29)

Sahibin tövsiyəsi: kanal oxucusu hər postu bildiriş kimi alır, ona görə Telegram-a gündə ~50 post (28 noyabrda 52, gecə 02:00–03:00-da da) əvəzinə yalnız ən vacib 8–10 xəbər və səhər/axşam icmalı gedir. Facebook və digər şəbəkələrin qaydası dəyişməyib.

- Yalnız ən azı **8 mənbənin** yazdığı xəbər (və ya Prezident bölməsinin xəbəri, əvvəlki kimi). Ən çox mənbəli birinci.
- Postlar arası ən az **80 dəqiqə**, Bakı vaxtı ilə yalnız **08:00–23:00** arası.
- Bakı günü ərzində ən çox **10 xəbər**. Səhər (09:00) və axşam (19:00) icmalı bu sayğaca girmir, saat pəncərəsini və aranı gözləmir.
- Jurnalda: «paylaşıldı — … (bu gün 3/10, 12 mənbə)», «bugünkü hədd dolub (10/10), yalnız icmal», «pəncərədən kənar (Bakı 8–23), yalnız icmal».
- Dəyişmək (Variables): `TELEGRAM_DAILY_MAX` (10), `TELEGRAM_MIN_SOURCES` (8), `TELEGRAM_MIN_GAP_MIN` (80), `TELEGRAM_HOURS` (`8-23`).

Kanal ünvanı yazmaq lazım deyil: iş axını botun admin edildiyi kanalı botun öz yeniləmələrindən tapır və yadda saxlayır (jurnalda «kanal tapıldı — ad (nömrə)»). Bot 24 saatdan əvvəl əlavə edilibsə, onu kanaldan çıxarıb yenidən admin edin. Başqa kanal seçmək üçün Variables: `TELEGRAM_CHAT` = `@kanal_adi` və ya `-100…` nömrəsi.

## Facebook

API yalnız Facebook **səhifəsinə** yazır, şəxsi profilə yazmır. Botun yazdığı səhifə «8ulduz»dur (`facebook.com/8ulduz.az` — 2026-11-30-dan istifadəçi adı; profil nömrəsi 61596264031461, köhnə səhifə nömrəsi 1470250006171917). Saytın «izlə» düyməsi 6 noyabra qədər səhvən «Səkkiz Ulduz» profilinə (`61596034210996`, 1 izləyici) aparırdı.

1. developers.facebook.com → Create App → «Other» → «Business».
2. Graph API Explorer: səhifəni seçin, `pages_manage_posts` və `pages_read_engagement` icazələri ilə səhifə tokeni alın, sonra Access Token Debugger-də «Extend» ilə uzunmüddətli edin.
3. Secrets: `FB_PAGE_TOKEN`. Səhifənin nömrəsi (8ulduz: 1470250006171917) social.yml-də yazılıb; başqa səhifə üçün Variables: `FB_PAGE_ID`.

2026-11-05-də qurulub: səhifə «8ulduz», Meta tətbiqi «8ulduz paylasma» (1000332509080909). Səhifə açarı uzadılmış (60 günlük) istifadəçi açarından alındığı üçün müddətsizdir; Facebook parolu dəyişsə və ya tətbiqin icazəsi götürülsə, yenidən alınmalıdır.

**Açar yoxlanmayanda Facebook ötürülür** (koordinator, 2026-12-06). Hər dövrədə əvvəl səhifənin açarı soruşulur (`prepare`; sirrdə istifadəçi açarı olsa, ondan səhifə açarı alınır). Əvvəl bu sorğu xəta qaytaranda iş səssizcə davam edirdi və post istifadəçi açarı ilə gedirdi. İş 47653056571 («Profillərdə paylaş», #699-dan sonra) belə 403 #200 ilə qırmızı oldu. İndi şəbəkə xətasında, oxunmayan cavabda və ya Graph xətasında Facebook həmin dövrədə ötürülür. Jurnala `::warning::facebook: səhifə açarı yoxlanmadı (…) — bu dövrədə Facebook ötürülür` yazılır, iş qırmızı olmur. Video Reels-də (`sosial-video.cjs`) də eyni qayda var, funksiya ortaqdır: `social.cjs` `fbAcarSorgu`. Xəta mətnində açar olmur: şəbəkə xətasından yalnız ad və kod, Graph xətasından kod və qısa mətn götürülür. Test: `tests/fb-prepare.test.cjs`.

## Instagram

Sahibin göstərişi (2026-11-06). Ayrıca açar lazım deyil, Facebook açarı ilə işləyir. Hesab bağlanana qədər iş axını Instagram-ı sakitcə ötürür.

1. Telefonda Instagram hesabı açın (məsələn `8ulduz.az`). Parametrlər → Hesab növü → **Peşəkar hesab** → **Biznes** (kateqoriya: «Xəbər və media saytı»).
2. Facebook-da «8ulduz» səhifəsi → Parametrlər → Bağlı hesablar → Instagram → **Qoşul**.
3. developers.facebook.com → «8ulduz paylasma» tətbiqi → istifadə ssenarisi əlavə edin: Instagram məzmununu idarə etmək. İcazələr: `instagram_basic`, `instagram_content_publish`.
4. Graph API Explorer: əvvəlki icazələr (`pages_show_list`, `pages_read_engagement`, `pages_manage_posts`) üstəgəl yuxarıdakı ikisi ilə yeni açar alın, «Extend» edin. Secrets: `FB_PAGE_TOKEN`-i yeniləyin.

Nə paylaşılır: Facebook-dakı qayda ilə seçilən, **şəkli olan** xəbər, 120 dəqiqədən bir (2026-11-26-dan; `IG_MIN_GAP_MIN`, gündə ən çox ~12). Mətn: başlıq, xülasə, «Ətraflı: 8ulduz.az (sayt keçidi profildədir)». Instagram postdakı keçidi basılan etmir; profildə (2026-12-01, sahib) 5 keçid var: sayt `8ulduz.az`, YouTube `@8ULDUZ?sub_confirmation=1`, Telegram, Facebook `8ulduz.az`, TikTok. `8ulduz.az/ig/` profildən çıxarılıb: səhifə köhnə keçidlər üçün son siyahı ilə açıq qalır, siyahı yenilənmir (`IG_SIYAHI=1` qaytarır). Instagram şəkli qəbul etməsə (format, ölçü), həmin xəbər ötürülür. Söndürmək: Variables `INSTAGRAM` = `0`.

## Canlı tıxac (sahib, 2026-11-30)

Sahibin sözü: «Tıxac haqqında xəbəri saytımızın canlı tıxac bölməsindən götürüb 1–2 dəqiqəyə hesablarda vermək mümkündür? Hazırki tıxac olub mənasızdır.» Başqa saytların tıxac xəbərindən video (köhnə yol) bağlanır; bu yol yalnız öz ölçümüzdəndir.

- **Harada işləyir:** `tixac.yml`-in ölçü işində, ölçüdən dərhal sonra (`tixac-paylas.cjs gonder`). Ayrıca dispatch yoxdur, Mapbox sorğusu artmır. Kart başsız Chrome ilə çəkilir (runner-də hazırdır, quraşdırma yoxdur), ~1 saniyə.
- **Nə vaxt:** yol bu ölçüdə ciddi tıxaca düşəndə — «sıx tıxac», və ya «tıxac» ən azı 1 km (`TIXAC_MIN_KM`) — və tıxac son 20 dəqiqədə başlayıbsa. Bir ölçüdə bir neçə yol varsa bir post: ən ağırı əsas, qalanı «Həmçinin» sətrində.
- **Spam qoruması:** eyni yol və istiqamət 90 dəqiqə təkrar getmir (`TIXAC_SERIN_DEQ`), yalnız «tıxac» → «sıx tıxac» pisləşməsi gözləmir. Postlar arası 10 dəqiqə (`TIXAC_ARA_DEQ`), saatda 4 (`TIXAC_SAATDA`), gündə 16 (`TIXAC_GUNDE`). Bakı vaxtı 07:00–22:00 (`TIXAC_SAAT`), gecə heç nə. 29–30 noyabr ölçüləri ilə sınaq: həftə içi ~13, bazar günü ~5 post.
- **Telegram** (@sekkizulduz_az, `TELEGRAM_CHAT` ilə başqası): yalnız əsas yol «sıx tıxac»dırsa, gündə 6 (`TIXAC_TG_GUNDE`), aralarında 40 dəqiqə (`TIXAC_TG_ARA_DEQ`). Xəbər postlarının 10-luq sayğacına girmir.
- **Kart köməkçidir.** Sahib (2026-11-30): «Əsas baxılan real kadrlı videolardır. Bizdə də 90 faizdən çox belə videolar olmalıdır, lakin 1 dəqiqəyə». Ona görə kart əsasən Instagram hekayəsinə və Telegram-a gedir. Lentdə (Facebook səhifəsi + Instagram lenti) kartların payı, tıxac və son dəqiqə birlikdə, son 24 saatın bütün lent postlarının 10%-dən az olmalıdır (`KART_LENT_PAYI`, 0.1). Ümumi say paylaşımdan əvvəl API-dən oxunur (səhifənin postları + Instagram mediası); alınmasa kart lentə getmir. Jurnalda: «facebook ✓ 12 s (lentdə kart 3/85)».
- **Facebook səhifəsi:** yalnız «sıx tıxac» və yalnız pay icazə verəndə. Postda kart şəkli, mətn, saytın Tıxac bölməsinə keçid (https://8ulduz.az/bolme/tixac/) və abunə çağırışı var. Adi «tıxac» yalnız hekayəyə gedir.
- **Instagram hekayəsi:** hər post, 9:16 kart, gündə 16 (`TIXAC_IG_HEKAYE_GUNDE`). Instagram-ın 24 saatlıq API həddi 100-dür (Reels və şəkillə birlikdə). Kartlara (tıxac + son dəqiqə) 24 saatda ən çox 36 düşür (`IG_KART_24`), videolara ən azı 64 yer qalır. Söndürmək: `TIXAC_IG_HEKAYE` = `0`.
- **Instagram lenti:** kart getmir (sahib, 2026-11-30). `TIXAC_IG_LENT` = `1` yazılsa pik saatın (07–10, 17–20) ilk «sıx tıxac» postu gedir: gündə ən çox 2, lent payı daxilində.
- **Tıxac açılanda:** ölçü «tıxac azalıb» deyəndə (son 3 saatın postu) Telegram və Facebook postunun altına bir dəfə «✅ 18:20 yeniləmə: tıxac azalıb…» yazılır. Bu redaktədir, yeni bildiriş getmir.
- **Vəziyyət və say:** `tixac` budağında `paylas.json`: sərinləmə, gündəlik say (`gun`: post, telegram, facebook, hekaye, lent, aciq), son postların nömrəsi, gecikmə (`gecikme`: ölçünün vaxtından platformada görünənə qədər saniyə). Jurnal sətri: «tıxac-paylaş: 08:12 Moskva prospekti (şəhərə doğru) sıx tıxac 4,5 km +3 dəq → telegram ✓ 9 s · facebook ✓ 12 s · instagram hekayə ✓ 31 s | bu gün 3 post (…)». İşin xülasəsində keçidlər və gecikmənin medianı.
- **Söndürmək:** Variables `TIXAC_PAYLAS` = `0`.
- **Sahibdən nə lazımdır:** yeni açar və icazə yoxdur. Facebook açarındakı `pages_manage_posts` şəkil postu üçün, `instagram_content_publish` hekayə üçün kifayətdir. Telegram-da bot @sekkizulduz_az kanalında idarəçidir və yaza bilir (2026-11-30 yoxlaması); bot öz postunu əlavə icazəsiz redaktə edir. `feat/tixac-*` budağına push edəndə sınaq işi kartı çəkir (artifact `tixac-kart`) və bunları yalnız oxuyaraq yoxlayır, heç nə paylaşmır.

## Son dəqiqə kartı (sahib, 2026-11-30)

Sahibin sözü: «Niyə 30 dəq və 3 saat? Bu qəbuledilməzdir. Bunu əvvəl razılaşmışdıq ki, 1-2 dəqiqəyə verilməlidir.» Real kadrlı video 5–8 dəqiqə çəkir. Bu birinci pillədir: vacib hadisə saytın canlı lentinə düşən kimi hesablarda şəkilli kart gedir. Video sonra adi qaydada gedir, kart onu saxlamır.

- **Necə işə düşür:** xəbər işinin arxa plan döngüsü (`pipeline.sh` `son_deqiqe_loop`) hər 20 saniyədə dəqiqəlik kanala gedən yerli faylı (`latest.az.json`) yoxlayır. Bu yoxlama şəbəkəsizdir, 0,1–0,2 s çəkir və sürətli dövrədən ayrıdır. Namizəd varsa `son-deqiqe.yml` başlayır. İş lenti `live` budağından oxuyur, seçimi təkrar yoxlayır, kartı çəkir (başsız Chrome, Gemini və ffmpeg yoxdur) və paylaşır. Vəziyyət `son-deqiqe` budağındadır.
- **Hansı xəbər:**
  - 1 sayt bəs edir (sahib, 2026-12-01: «Son dəqiqə 1 sayt versə də olar»; əvvəl 20 dəqiqədə 5 sayt idi — `SON_DEQIQE_N`); siqnal (ilk xəbər) 15 dəqiqədən köhnə deyil (`SON_DEQIQE_YAS_DEQ`);
  - vaciblik balı: sayt sayı (ən çox 6) + ağır hadisə (ölüm, yaralanma, 3) + təbii fəlakət (3) + Azərbaycan (1). Bal 3-dən azdırsa kart deyil (`SON_DEQIQE_MIN_BAL`): tək saytlı adi xəbər («Çempionunun mülkü yandı») getmir;
  - növ: qəza, yanğın, partlayış, təbii fəlakət, ordu, tanınmış adamın vəfatı, yerli idmanın nəticəsi;
  - xaricdən yalnız təbii fəlakət;
  - getməyənlər: rəsmi tədbir, protokol, Prezident bölməsi, reklam və elan, proqnoz, oyun anonsu, ildönümü, davam xəbəri («vəziyyəti açıqlanıb», «adları»);
  - bir neçə namizəd varsa balı yüksək olan birincidir (sonra Azərbaycan, sonra təzə);
  - eyni hadisəyə bir kart: xəbərləri, mövzusu, eyni yerdə eyni növ hadisə 3 saat;
  - saytın qaydası (qırmızı xətt 2), media qaydası və dil qapısının deterministik hissəsi başlığa və xülasəyə tətbiq olunur;
  - qan qadağası: ölüm, yaralanma, qətl xəbərində hadisə yerinin şəkli göstərilmir. Tanınmış adamın vəfatında (nekroloq) onun portreti olar (koordinator, 2026-12-01).
- **Kartın mətni:** saytdakı başlıq və xülasə. Xülasə hadisənin bütün xəbərlərindən deterministik seçilir: yalnız tam cümlələr (ən azı 4 söz), ən çox 260 simvol, ən dolğunu birinci, dil qapısından (say qapısı da) keçən. «… xəbər verir ki» kimi istinad cümlələri çıxır. Uyğun cümlə yoxdursa xülasə sətri olmur (2026-12-01-in ilk kartında tək «Müğənni» sözü idi). Xülasə və ya konkret subyekt yoxdursa, mənbə səhifəsinin təsviri götürülür. Bunu hadisənin ilk iki mənbəsindən paralel oxuyuram (hər biri ≤ 4 s, Publika.az-da 1,4 s), eyni qaydalarla, dil modeli yoxdur. «X xəbər verir ki,» girişi kəsilir, cümlə qalır.
- **Konkret subyekt (koordinator, 2026-12-01):** başlıqda və ya xülasədə ad, yer, qurum olmalıdır: böyük hərfli söz (cümlənin ilk sözü deyil), ilk sözdə yer şəkilçisi («Bakıda»), qısaltma («FHN»), dırnaqdakı ad. «İkiqat olimpiya çempionu öldü», «Tanınmış aktyor vəfat edib» tipli başlıqda mənbə səhifəsindən də ad tapılmasa kart getmir. Səhifə xəbərin xaricdən olduğunu göstərirsə («Amerikalı üzgüçü») kart yenə getmir, təbii fəlakət istisnadır. 27–30.11 arxivi: qapı 57 namizəddən 4-nü saxlayır, həddlərlə seçilən 29 kartdan heç birini saxlamır; o 29 kartdan 11-nin xülasəsini ehtiyat doldurur.
- **Hadisə quruluşu (koordinator, 2026-12-01, iki yalançı kartdan sonra):** başlıqda keçmiş zamanlı hadisə feli (baş verib, yanıb, toqquşub, həlak olub, partlayıb, vəfat edib, öldürdü, püskürdü, məğlub edib, qazanıblar …) və ya hadisə adı (yanğın, qəza, partlayış, zəlzələ, «ölən və yaralananlar var», «bədbəxt hadisə») olmalıdır. Kart olmayanlar: oçerk, şüar və müsahibə forması (dırnaqdan kənar mətndə nida və ya sual, birinci hissəsində hadisə olmayan «X – Y»), ordu oçerki, məhkəmə, «son vəziyyəti», «siyasi zəlzələ», roman, sığorta. Eyni yerdə eyni növ hadisə 6 saatda bir kartdır (Bakı və «Azərbaycanda» 3 saat), təbii fəlakət 2 saatda bir. Xarici ölkə və şəhər siyahısı genişləndi.
- **7 günlük arxiv (24.11–01.12, 1 sayt, əl ilə yoxlanıb):** namizəd 140 → 112; yalançı ~56 (~40%) → ~13 (~12%); itən real hadisə 2 («Vəfat edən DSX əsgərinin» — başlıq yarımçıq; eyni axşam Astarada ikinci qəza 4 saat sonra). Həddlərlə kart 81 → 77.
- **Semantik son qapı (koordinator, 2026-12-01, bir gündə üç yalançı kartdan sonra):** deterministik süzgəclərdən keçən hər namizəd bir dəfə Gemini Decision API-dən (`/v1beta/decisions`, `gemini-decision-1`) keçir. Açar eynidir, pay ayrıcadır (gündə 10 000), əsas Gemini payına dəymir. İki sual verilir: «indi baş vermiş konkret hadisədir» (qəza, yanğın, partlayış, fəlakət, ölüm, silahlı hücum, idman nəticəsi) və «qeyri-hadisədir» (məhkəmə, müraciət, oçerk, müsahibə, anons/proqnoz, xatırlatma, davam xəbəri). Kart yalnız `hadisə − qeyri-hadisə ≥ 0,45` olanda gedir (`SON_DEQIQE_SEMANTIK`).
  - Hədd 160 əl ilə etiketlənmiş xəbərlə seçilib (7 günlük arxiv və 01.12-nin 3 yalançı kartı): yalançı 0, real itki 3: «Babasıgilə qonaq gedən 16 yaşlı qız vəfat etdi», yarımçıq «Vəfat edən DSX əsgərinin» və «Naxçıvan» qazisinin «- Video» variantı — o biri variantı keçir. Ehtiyat payı kiçikdir: ən yüksək qeyri-hadisə 0,449 alır («Kanalda boğularaq ölən yeniyetmənin FOTOSU»). Gecikmə median 0,2 s, ən pis 0,6 s.
  - Decision cavab verməsə ehtiyat Gemini modeli (`GEMINI_MODEL`, standart `gemini-flash-lite-latest`) YES/NO deyir; o da alınmasa kart getmir.
  - Söndürmək: `SON_DEQIQE_SEMANTIK` = `0`.
- **Sərt qapı (koordinator, 2026-12-01; Instagram postumuzu çılpaqlıq qaydası ilə sildi, ən uyğun — uşaqlara zorakılıq görüntüsü):** videolarla eyni qayda (#575).
  - Mətn, semantik qapıdan əvvəl, şəbəkəsiz: başlıq, xülasə və eyni hadisənin başlıqlarında eyni cümlədə uşaq sözü + zorakılıq və ya ölüm sözü, ya da sahibin qan qadağası sözü (qanlı, meyit, cəsəd, ölüm anı, edam …) varsa (`video-qayda.cjs` `qadaganMetn`, #582) kart getmir. Söndürmə açarı yoxdur.
  - Şəkil, kart çəkiləndən sonra, heç bir şəbəkəyə getməzdən əvvəl: hazır lent kartı (hekayədəki şəkil eynidir) `qadaga.cjs` `sekiller` ilə Decision API-yə gedir — azyaşlıya zorakılıq və ya çılpaqlıq/cinsi məzmun balı ≥ 0,45 olsa, ya da Decision cavab verməsə kart getmir (şübhədə rədd) və günlük saya düşmür. Jurnal: `şəkil qapısı — keçdi: uşaq …, çılpaqlıq …`. İş axınında söndürmə açarı yoxdur.
- **Şəkilsiz və xülasəsiz kart:** başlıq böyük şriftlə kartın ortasındadır, boşluq qalmır. Kartda və post mətnində mənbə/kredit sətri yoxdur (sahib, 2026-11-29: «bizdən başqa heç bir hesabda olmur»); mənbə keçidləri saytın xəbər səhifəsində qalır.
- **Həddlər:** saatda 3 (`SON_DEQIQE_SAATDA`), gündə 12 (`SON_DEQIQE_GUNDE`), aralarında 10 dəqiqə (`SON_DEQIQE_ARA_DEQ`). Limitə yaxınlaşanda yalnız ən vacib gedir:
  - saatın 2-ci və 3-cü kartı, gecə (Bakı 00–07) və günün yarısından sonrası üçün bal ən azı 7 olmalıdır (`SON_DEQIQE_VACIB_BAL`);
  - gün boyu tempo: 07–23 arası büdcə bərabər paylanır (10:00-da ~3, 15:00-da ~7, 18:00-da ~9), tempodan qabağa yalnız bal ≥ 9 keçir (`SON_DEQIQE_COK_VACIB`);
  - Telegram: ilk 2 kartdan sonra yalnız bal ≥ 7.
- **Ölçü (27–30 noyabr arxivi, 1 sayt həddi, 5 dəqiqəlik addım):**
  - növ süzgəcindən keçən xəbər gündə 13–24 hadisədir (həddsiz, bal ≥ 3);
  - həddlərlə gündə 8–12 kart (28.11 — 12, 29.11 — 8, 30.11 — 9), gün boyu yayılmış; Telegram-a 3 gündə 15;
  - əvvəlki «15 istiqamət» süzgəci ilə tək mənbədə gündə 51–92 namizəd olardı.
- **Silmə (tək mənbə səhv çıxa bilər):** kartın xəbəri saytdan çıxarılsa kart avtomatik silinir: Telegram mesajı, Facebook postu, Instagram hekayəsi. Səbəblər: redaksiyanın silinənlər siyahısı (lentin `removed`-i), mənbədə ölü keçid (`dead`, 404/410), saytın qaydası xəbəri indi rədd edir. Xəbər işinin döngüsü öz başlatdığı hadisəni 48 saat izləyir və silinəndə işi `sil` girişi ilə başladır; iş səbəbi özü yoxlayır. Jurnal: `son-dəqiqə: SİLİNDİ — <başlıq>: <səbəb> → telegram ✓ · facebook ✓ · instagram hekayə …`. Instagram API-nin hekayəni silməyə icazə verib-verməməsi cavabda görünür; hekayə onsuz da 24 saatda düşür.
- **Hara gedir:**
  - Telegram: gündə ən çox 5 (`SON_DEQIQE_TG_GUNDE`), 23:00–08:00 arası səssiz. Gecə də işləyir.
  - Instagram hekayəsi: kartlara (tıxac + son dəqiqə) 24 saatda ən çox 36 (`IG_KART_24`).
  - Facebook səhifəsi: 1 saytdan (`SON_DEQIQE_FB_N`, 2026-12-01-dən; lent payı 10% qoruyur). Hadisənin videolu mənbəyi varsa kart Facebook-a getmir: real kadrlı videonu video işi hazırlayır və lentə o gedir. Lent payı tıxacla ortaqdır, 10%-dən az qalmalıdır. Postda kart, başlıq, xülasə, xəbərin `www.8ulduz.az/<nömrə>` keçidi və səhifə keçidi var.
  - Instagram lentinə kart getmir (sahib, 2026-11-30: kart köməkçidir, lentdə 90%-dən çox real kadrlı video).
- **Təkrar yoxdur:** `social.yml` kartla getmiş xəbərləri link postlarının yaddaşına yazır (`son-deqiqe.cjs social-isaret`). Eyni xəbər sonra Facebook, Telegram və Instagram-a link postu kimi ikinci dəfə getmir, Telegram-ın qaynar hadisəsi də getmir.
- **Gecikmə:** hadisənin saytın canlı lentində göründüyü andan (döngünün gördüyü an) platformaya qədər ölçülür. Jurnal sətri: `son-dəqiqə: 15:50 <başlıq> (6 sayt, siqnal 15:42) → telegram ✓ 25 s · facebook ✓ … | saytda görünəndən`. `son-deqiqe.json`-da `gecikme`, işin xülasəsində median və ən pis hal.
- **Söndürmək:** Variables `SON_DEQIQE` = `0`. Ayrıca: `SON_DEQIQE_TG` = `0`, `SON_DEQIQE_IG` = `0`.

## X

1. developer.x.com → Project və App yaradın. User authentication settings → «Read and write».
2. İcazəni dəyişəndən **sonra** Keys and tokens → Access Token and Secret yaradın.
3. Secrets: `X_API_KEY`, `X_API_SECRET`, `X_ACCESS_TOKEN`, `X_ACCESS_SECRET`.

X API-də yazma ödənişli ola bilər; qiyməti developer portalında yoxlayın.

## LinkedIn

Paylaşımlar yalnız **8ULDUZ şirkət səhifəsi** adından gedir. Şəxsi profil (adı və loqosu 8ULDUZ olsa da) şirkət səhifəsi deyil; `urn:li:person:…` müəllifi ilə heç nə göndərilmir.

1. 8ULDUZ-un `linkedin.com/company/…` səhifəsi olmalıdır. Şəxsi hesab həmin səhifənin adminidir; oxucular postun müəllifi kimi səhifəni görür. Mövcud səhifə varsa yenisi yaradılmır, onun idarəetmə girişi yoxlanır.
2. linkedin.com/developers → tətbiq 8ULDUZ səhifəsinə bağlanır. **Community Management API** çıxışı, `w_organization_social` icazəsi və səhifədə uyğun admin rolu lazımdır. Təkcə «Share on LinkedIn» / `w_member_social` səhifə adından yazmağa kifayət etmir. LinkedIn tələb olunan məhsul çıxışını təsdiqləməlidir.
3. GitHub sirri: `LINKEDIN_TOKEN` (dəyər çata və repoya yazılmır). Variable: `LINKEDIN_AUTHOR` = həmin 8ULDUZ səhifəsinin `urn:li:organization:<rəqəmli ID>` müəllifi. Şəxsi profilin `sub` nömrəsi istifadə edilmir. ID səhifənin idarəetmə ünvanı və adı ilə tutuşdurulur.
4. `LINKEDIN_VERSION` istəyə bağlıdır; standart `202610` rəsmi aktiv versiyadır (2026-11-11 yoxlanıb). Əvvəlki `202510` 15 oktyabr 2026-da bağlanıb. Aktiv versiyanın dəyişməsi rəsmi versiya cədvəli ilə yoxlanır.
5. Açar və ya müəllif çatmırsa jurnalda sahənin adı göstərilir və LinkedIn ötürülür. Müəllif şəxsi profil və ya səhv formatdadırsa post göndərilmir. Tokenin vaxtı və icazələri LinkedIn portalında yoxlanır; müddəti bitəndə yeni token təhlükəsiz şəkildə GitHub sirrinə yazılmalıdır.

Rəsmi mənbələr: [Posts API və səhifə icazələri](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/posts-api), [aktiv versiyalar və bağlanma tarixləri](https://learn.microsoft.com/en-us/linkedin/marketing/integrations/migrations), [səhifələrə admin girişi](https://www.linkedin.com/help/linkedin/answer/a8045027).

## Video xəbərlər (Reels)

Facebook səhifəsinə və Instagram-a öz hazırladığımız video xəbərlər ayrıca iş axını ilə gedir (`.github/workflows/sosial-video.yml`, 2 saatdan bir, eyni `FB_PAGE_TOKEN`). Araşdırma, video modulu, icazələr və tənzimləmə: [sosial-video.md](sosial-video.md).

## TikTok

Ayrıca iş axınıdır (`tiktok.yml`, `tiktok.cjs`): öz video xəbərlərimiz, açarlar, audit və qoşulma — [tiktok.md](tiktok.md).

## YouTube

Ayrıca iş axınıdır (`youtube.yml`, `youtube.cjs`): öz video xəbərlərimiz YouTube Shorts-da, kanal, açarlar və qoşulma — [youtube.md](youtube.md).

## Tənzimləmə (Variables, istəyə bağlı)

- `SOCIAL_MIN_SOURCES`: neçə mənbə yazanda paylaşılsın (standart 4). Az yazsanız, post çoxalır. Telegram-ın öz həddi var (`TELEGRAM_MIN_SOURCES`, yuxarıda).
- `SOCIAL_PER_RUN`: hər 20 dəqiqədə şəbəkəyə neçə post (standart 1).
- `SOCIAL_COLD`: paylaşılanların siyahısı (Actions keşi) itəndə iş həmin dövrədə heç nə paylaşmır və lentdəki xəbərləri paylaşılmış sayır — köhnə xəbərlər təkrar getmir (2026-11-29). Siyahını məqsədli sıfırlayıb dərhal paylaşmaq üçün `1`.
- `TELEGRAM_CHAT`: yazılmayıbsa kanal keşdə saxlanır; keş itsə bot kanalı yenidən axtarır, «izlə» botu eyni açarla işlədiyi üçün bu alınmaya bilər. Kanalın nömrəsini (`-100…`, jurnalda «kanal tapıldı») bura yazmaq daha etibarlıdır.

## Yoxlama

GitHub → Actions → «Profillərdə paylaş» → son iş. Jurnalda hər şəbəkə üçün «paylaşıldı» və ya «alınmadı — səbəb» yazılır. Açar heç vaxt jurnala düşmür.

## Telegram: qaynar hadisə (sahib, 2026-11-29)
Qaynar hadisə: 20 dəqiqədə 5 sayt yazıb, videolu mənbə var (`sosial-video.cjs` `qaynarlar`). Telegram-da belə hadisə:
- fasiləni, 8 mənbə həddini və 8–23 pəncərəsini gözləmir;
- gecə (23:00–08:00) səssiz gedir;
- gündəlik 10-a sayılmır (ayrıca sayğac, gündə ən çox `TELEGRAM_QAYNAR_MAX` = 5).

Söndürmək: `TELEGRAM_QAYNAR=0`. Ətraflı: docs/sosial-video.md «Qaynar hadisə».
