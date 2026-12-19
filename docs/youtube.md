# YouTube Shorts-da video xəbərlər

**Niyə (2026-11-22 yoxlaması).** Google saytın Videolentini indeksləmir:

- `#/videolent?r=` ünvanında `#`-dan sonrası ayrıca səhifə sayılmır;
- videonu indeksləmək üçün hər videonun öz səhifəsi olmalıdır;
- başqasının X videosundan qurulan yüzlərlə səhifə Google-un spam qaydalarına düşür.

Google-un video nəticələrinə ən real yol öz, orijinal videolarımızın YouTube Shorts-da olmasıdır. Google Shorts-u axtarışda «Qısa videolar» bölməsində göstərir.

| Nə | Kim | Harada |
|---|---|---|
| Videonu hazırlamaq, yuxarıda «8ulduz.az» yazısı | video modulu | `.github/scripts/video-xeber.cjs`, `.github/workflows/sosial-video.yml` |
| Videonu YouTube-a yükləmək, başlıq, təsvir, teqlər, təkrarın qarşısı | hazırdır | `.github/scripts/youtube.cjs`, `.github/workflows/youtube.yml`, `tests/youtube.test.cjs` |
| Kanal, Google Cloud layihəsi, açarlar | **siz** | aşağıdakı addımlar |

Açar yoxdursa iş axını heç nə göndərmir, sakitcə ötürür. Xəbər axınından ayrıdır: saytın sürətinə və dəqiqəlik yenilənməyə toxunmur, repoya yazmır.

## Video v2-də videonu idarə etmək

Hazırda Video v2 videonu açıq yayımlayır. Telegram-la verdiyiniz tapşırıq YouTube-a uğurla yüklənəndə botun cavabındakı **YouTube Studio-da idarə edin** keçidi həmin videonu açır. Kanalın idarəçi hesabı ilə daxil olun.

Telefonda **YouTube Studio → Контент → Shorts** və ya **Видео** bölməsindən videonu seçin. Qələm işarəsinə toxunun. **Доступ** bölməsində yalnız özünüz görmək üçün **Ограниченный доступ**, hamının görməsi üçün **Открытый доступ** seçin və **Сохранить** düyməsinə toxunun. Əvvəldən açıq yayımlanmış videonu belə gizlətmək olar. İlk yayımdan əvvəl baxış üçün yükləmə rejimi ayrıca dəyişdirilməlidir.

## Qısa: sizin addımlarınız

1. YouTube kanalı açın: «8ulduz.az» ([1](#1-kanal)).
2. Google Cloud-da layihə yaradın, «YouTube Data API v3»-ü yandırın ([2](#2-google-cloud-layihəsi)).
3. OAuth razılıq ekranını qurun və tətbiqi **«In production»** edin. «Testing» rejimində token 7 gündə ölür ([3](#3-oauth-razılıq-ekranı)).
4. «Web application» klienti yaradın ([4](#4-oauth-klienti)).
5. OAuth Playground-da refresh token alın ([5](#5-refresh-token-oauth-playground)).
6. Üç açarı `gh secret set` ilə GitHub-a yazın ([6](#6-açarları-github-a-yazın)).
7. Actions → «YouTube Shorts» → `yoxla`, sonra `sinaq` ([7](#7-yoxlayın)).

Açarı, parolu və kodu heç kimə göndərməyin, söhbətə yapışdırmayın. Onları yalnız siz görürsünüz və yalnız GitHub Secrets-ə yazırsınız.

## Əvvəlcə bilməli olduğunuz qaydalar

1. **Yalnız öz montajımız.** X-in xam videosu (`data/reels.json`-dakı fayl) YouTube-a getmir; böyük media şirkətlərinin X videoları (Fox News, BBC, Disney və s.) heç bir yolla getmir. Liqaların oyun kadrı 2026-11-26-dan gedir (sahib 2026-11-26: «liqaların oyun kadrını niyə götürmürük?» → «3 et. Xəbərdarlıq gəlsə sənə deyərəm»). 2026-11-26-dan (sahib: «X qoş… həm sayt həm də sos şəbəkələrdə "çox baxılan" videolar», YouTube və TikTok üçün «Bəli, hamısına») X-in ən çox baxılan videolarından hazırladığımız «Çox baxılan» montajı (`kind: "x"`: öz başlığımız, səsimiz, altyazımız; ən çox 30 s) gedir — [sosial-video.md](sosial-video.md) «Görüntünün mənbəyi». Risk sahibə məlumdur: YouTube-un qaydası belədir: 1 dəqiqədən uzun Shorts-a müəllif hüququ iddiası (Content ID) gələrsə, video bütün dünyada bloklanır. Təkrar pozuntu kanalı da riskə salır. Yükləyici yalnız bu şərtlərin hamısı ödənəndə göndərir:
   - JSON-da `"own": true` var;
   - faylın metadatasında «8ulduz.az» nişanı var (`ffmpeg -metadata comment=8ulduz.az`);
   - JSON-da başqa saytın video keçidi yoxdur, xəbərin mənbəyi video və ya sosial şəbəkə saytı deyil;
   - video `data/reels.json`-da deyil;
   - video şaquli və ya kvadratdır və **60 saniyədən uzun deyil**. Bu hədd dəyişəndə də 60-dan yuxarı qalxmır.
2. **Qırmızı xətt 2.** Videonun aid olduğu hər xəbər saytın öz mənbə qaydasından (`policyViolation`) keçir. Xarici mənbədən Azərbaycan və rəhbərlik mövzusu, müxalifət mənbəyi olan video yüklənmir. Qayda faylı oxunmasa, iş dayanır və heç nə yüklənmir.
3. **Kvota.** 2026-06-01-dən yükləmənin ayrıca kvotası var: gündə 100 yükləmə, hər biri 1 vahid. Kvota Sakit okean vaxtı ilə gecə yarısı yenilənir: Bakı vaxtı ilə qışda 12:00, yayda 11:00.
   - Bizim seçim: gündə ən çox 30 video, aralarında ən az 20 dəqiqə (sahib, 2026-11-24: video sayı 10 qat; əvvəl 8 və 30 dəqiqə). «Günün icmalı» aranı gözləmir. Gündəlik hava videosu bu 30-a sayılmır (xəbər videosunun həddinə də sayılmır), yəni gündə 30 xəbər + 1 hava. 
   - Kvota dolsa, yükləyici yenilənməyə qədər fasilə verir.
   - **Kanalın öz həddi** layihənin kvotasından ayrıdır və daha kiçikdir: 24 və 26 noyabrda ~10–11 yükləmədən sonra `uploadLimitExceeded`. Ondan necə istifadə olunur — «9b».
4. **Audit lazım deyil.** 2020-07-28-dən 2026-11-02-dək yoxlanmamış layihənin videoları məcburi gizli (private) olurdu. YouTube 2026-11-02-də bu məhdudiyyəti götürdü. İndi video birbaşa ictimai (public) çıxır. YouTube videonu yenə də gizli qoysa, jurnalda «DİQQƏT» yazılır.
5. **Token.** Razılıq ekranı «Testing» rejimindədirsə, Google-un refresh tokeni **7 gündə** ölür. Ona görə tətbiqi «In production» edin (3-cü addım).
   - Google tətbiqi yoxlamayıbsa, icazə verəndə «Google hasn't verified this app» xəbərdarlığı çıxır. Öz hesabınız üçün bu normaldır.
   - Token 6 ay işlənməsə və ya icazəni geri götürsəniz də ölür.
6. **Təsvirdəki keçid.** Hər videonun təsvirində saytın səhifəsi var: xəbərin paylaşma səhifəsi `https://www.8ulduz.az/<nömrə>?h=<saat>` və ya icmal səhifəsi.
   - YouTube Shorts təsvirindəki keçidi basılan etməyə bilər.
   - Keçid sətrindən sonra abunə çağırışı gəlir: «Ən vacib xəbərlər hər gün — abunə olun: https://www.youtube.com/@8ULDUZ?sub_confirmation=1» (vəd video növünə görə; `docs/sosial-video.md` «Abunə çağırışı»).
   - Kanalın «haqqında» bölməsindəki keçid basılır, ona görə sayt ünvanını oraya mütləq yazın (1-ci addım).
7. **Süni intellekt bildirişi.** Səs SARA modelidir, amma real insanı və ya real hadisəni təqlid etmir, ona görə bildiriş tələb olunmur və `containsSyntheticMedia` `false` gedir. Video modulu JSON-da `"aigc": true` yazsa, YouTube-a bildirilir.

## 1. Kanal

1. youtube.com-a 8ulduz-un Google hesabı ilə daxil olun (məsələn, Search Console-dakı hesab).
2. Sağ yuxarıda şəkil → **Kanal yaradın** (Create a channel). Ad: **8ulduz.az**. Şirkət adı ilə yaradılan kanal «Brand Account» olur, belə də yaxşıdır.
3. YouTube Studio → **Fərdiləşdirmə** (Customization) → **Əsas məlumat**:
   - Ad: **8 Ulduz | Səkkiz Ulduz xəbər** (2026-11-24: kanalın adı «8ULDUZ» idi, təsviri və açar sözləri boş idi; YouTube «8 ulduz» axtarışını iki söz kimi oxuyur və kanal çıxmırdı, «8ulduz» axtaranda çıxırdı). Tutacaq (@8ULDUZ) dəyişmir.
   - Təsvir: «8 Ulduz (Səkkiz Ulduz, 8ulduz.az) — xəbər saytı: Azərbaycan və dünyadan son xəbərlər, hər dəqiqə yenilənir. 8ulduz, səkkizulduz.»
   - **Keçidlər** → `https://8ulduz.az/`.
4. Studio → **Ayarlar** → **Kanal** → **Qabaqcıl ayarlar** → Auditoriya: «Xeyr, uşaqlar üçün deyil».
   Eyni yerdə (**Ayarlar** → **Kanal** → **Əsas məlumat**) **Açar sözlər**: `8 ulduz`, `8ulduz`, `8ulduz.az`, `səkkiz ulduz`, `səkkizulduz`, `səkkiz`, `8`, `xəbər`, `xəbərlər`, `son xəbərlər`, `Azərbaycan xəbərləri`. Yükləyici hər videonun teqlərinə və təsvirinə də bu yazılışları qoyur (`youtube.cjs` `BASE_TAGS`, `TAGLINE`).
5. Studio → **Ayarlar** → **Yükləmə standartları** → Dil: Azərbaycan dili. Bu istəyə bağlıdır, yükləyici dili özü də göndərir.
6. İstəyə bağlı: youtube.com/verify — telefonla təsdiq. Shorts üçün şərt deyil və **gündəlik yükləmə həddini artırmır** (YouTube-un «Feature eligibility» cədvəlində yükləmə sətri: təsdiqsiz — «Limited daily limit», telefonla — dəyişmir, «advanced» — «Higher daily limit»; support.google.com/youtube/answer/9890437). Həddi yalnız «advanced features» artırır — «9b», sahibin addımı.

## 2. Google Cloud layihəsi

1. console.cloud.google.com → yuxarıda layihə seçimi → **New project** → ad: `8ulduz-youtube` → Create.
2. **APIs & Services** → **Library** → «YouTube Data API v3» → **Enable**.

Ödəniş kartı lazım deyil: YouTube Data API pulsuzdur.

## 3. OAuth razılıq ekranı

Google Cloud → **Google Auth Platform** (köhnə adı «OAuth consent screen»):

1. **Branding**:
   - App name: `8ulduz`;
   - User support email: öz ünvanınız;
   - Developer contact: öz ünvanınız;
   - istəyə bağlı: App home page `https://8ulduz.az/`, Privacy policy `https://8ulduz.az/mexfilik/`.
2. **Audience**: User type **External**, sonra **Publish app** → **In production**. Bu vacibdir, yoxsa token 7 gündə ölür. Google yoxlama istəsə belə, öz hesabınız üçün işləyir.
3. **Data access** → **Add or remove scopes** → bu ikisini seçin:
   - `https://www.googleapis.com/auth/youtube.upload` — video yükləmək;
   - `https://www.googleapis.com/auth/youtube.readonly` — kanalın adını görmək və eyni videonun iki dəfə getməməsi üçün son videoları yoxlamaq (istəyə bağlı, amma tövsiyə olunur).

## 4. OAuth klienti

1. Google Auth Platform → **Clients** → **Create client**.
2. Application type: **Web application**, ad: `8ulduz GitHub`.
3. **Authorized redirect URIs** → **Add URI** → `https://developers.google.com/oauthplayground`.
4. **Create**. Ekranda **Client ID** və **Client secret** görünür. Google sirri sonradan bir daha göstərməyə bilər, ona görə JSON-u yükləyin və ya pəncərəni bağlamayın, 6-cı addımda lazım olacaq.

## 5. Refresh token (OAuth Playground)

1. developers.google.com/oauthplayground səhifəsini açın.
2. Sağ yuxarıda dişli çarx (⚙):
   - **Use your own OAuth credentials** işarələyin;
   - 4-cü addımdakı Client ID və Client secret-i yazın;
   - «Access type» **Offline** qalsın.
3. Solda **Step 1** → aşağıdakı xanaya bunu yazın və **Authorize APIs** basın:
   `https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly https://www.googleapis.com/auth/youtube.force-ssl`
   (`youtube.force-ssl` videonun altına keçidli şərh üçündür, 9a).
4. Google hesabını seçin:
   - kanal Brand Account-dadırsa, növbəti ekranda **8ulduz.az kanalını** seçin;
   - «Google hasn't verified this app» → **Advanced** → **Go to 8ulduz (unsafe)** → bütün icazələri işarələyin → **Continue**.
5. **Step 2** → **Exchange authorization code for tokens**. Sağda **Refresh token** görünür, `1//` ilə başlayır. Onu kopyalayın.
6. Playground pəncərəsini bağlayın. İstəyə bağlı: 4-cü addımdakı redirect URI-ni sonra silə bilərsiniz, token işləməyə davam edir.

## 6. Açarları GitHub-a yazın

Öz kompüterinizdə PowerShell-də. Hər əmr dəyəri soruşur («Paste your secret»): yapışdırıb Enter basın. Dəyər ekranda görünmür və əmrlər tarixçəsinə düşmür.

```powershell
gh secret set YOUTUBE_CLIENT_ID --repo 8ulduz/8ulduz
```

```powershell
gh secret set YOUTUBE_CLIENT_SECRET --repo 8ulduz/8ulduz
```

```powershell
gh secret set YOUTUBE_REFRESH_TOKEN --repo 8ulduz/8ulduz
```

`gh` 8ulduz hesabı ilə işləməlidir (`gh auth status`). Başqa yol: GitHub → 8ulduz/8ulduz → Settings → Secrets and variables → Actions → **New repository secret**.

## 7. Yoxlayın

1. GitHub → Actions → **YouTube Shorts** → **Run workflow** → `əmr: yoxla`. Jurnalda «kanal — 8ulduz.az (https://www.youtube.com/channel/…)» yazılmalıdır. Kvotaya dəymir, heç nə yüklənmir.
2. Yenə **Run workflow** → `əmr: sinaq`. 6 saniyəlik sınaq videosu (yuxarıda «8ulduz.az») **gizli** (private) yüklənir. Jurnalda ünvan yazılır. YouTube Studio → Məzmun bölməsində görünəcək, baxandan sonra silin.

Hər şey qaydasındadırsa, videolar özü gedəcək: video modulu hər 30 dəqiqədən bir yoxlayır, vaxtı çatanda (30 dəqiqədən bir, gündə ən çox 30, Bakı vaxtı 8:00–23:59) video hazırlayır, hazır video YouTube-a da yüklənir.

## 8. Video modulu ilə qoşulma

Qoşulub. Video modulu (`.github/scripts/video-xeber.cjs`, `.github/workflows/sosial-video.yml`) videonu hazırlayıb yoxlayır, sonra `youtube` işi `youtube.yml`-i çağırır:

```yaml
  youtube:
    needs: video
    if: ${{ !cancelled() && github.ref == refs/heads/main && needs.video.outputs.paylas == 1 && needs.video.outputs.yoxlandi == 1 }}
    uses: ./.github/workflows/youtube.yml
    with:
      artifact: video-xeber
    secrets:
      YOUTUBE_CLIENT_ID: ${{ secrets.YOUTUBE_CLIENT_ID }}
      YOUTUBE_CLIENT_SECRET: ${{ secrets.YOUTUBE_CLIENT_SECRET }}
      YOUTUBE_REFRESH_TOKEN: ${{ secrets.YOUTUBE_REFRESH_TOKEN }}
```

- Bu iş TikTok işi ilə eyni şərtlərlə işləyir: yalnız `main`-də, əsl paylaşım dövrəsində (`paylas == 1`: PR nümunəsi və `paylas=false` önizləməsi getmir) və video «Videonu yoxla» addımından keçəndə (`yoxlandi == 1`).
- Facebook və ya Instagram alınmasa da hazır video YouTube-a gedir. Bu işə yalnız YouTube sirləri verilir.
- «Xəbər seç» addımı (`VIDEO_ACAR`) Facebook, TikTok **və ya YouTube** açarı olanda video hazırlayır. YouTube Facebook-dan asılı deyil.
- Modul ən çox 59 saniyəlik video hazırlayır (`MAX_S = 59`), YouTube həddi 60 saniyədir.

Artefaktda `video.mp4` və `video.json` var. `xeber.json` kimi cütü olmayan fayllar oxunmur. Müqavilə TikTok yükləyicisi ilə eynidir, bir JSON hər ikisinə gedir:

- `<ad>.mp4`: şaquli (1080×1920), H.264 + AAC, `-movflags +faststart -metadata comment=8ulduz.az`. Konteynerin müddəti **≤ 60,0 s** olmalıdır: 60,02 s da qəbul edilmir.
- `<ad>.json`: video modulunun yazdığı sahələr `{ id, own: true, title, summary, text, source, sourceUrl, category, lang, publishedAt, duration, … }`. Təsvirdə `summary` gedir; o boşdursa, videodakı izahın (`text`) əvvəli. Gələcək video növləri üçün istəyə bağlı sahələr:
  ```json
  { "kind": "icmal", "url": "https://8ulduz.az/…", "createdAt": "ISO", "hashtags": ["…"],
    "items": [{ "title": "…", "source": "…", "sourceUrl": "…" }], "aigc": false }
  ```

Məzmun növləri (`kind`):

| `kind` | Nə | Keçid | Mənbə yoxlaması |
|---|---|---|---|
| `xeber` | əsas xəbər | `url`; yoxdursa `https://www.8ulduz.az/<nömrə>?h=<saat>` (`publishedAt`-dan) | `source` + `sourceUrl` |
| `icmal` | «Günün icmalı», 09:00 və 19:00 (`updater.write_digest`); `id`: `icmal-<tarix>-seher` / `-axsam` | `https://8ulduz.az/icmal/<tarix>-seher/` | hər `items` sətrində `source` + `sourceUrl` **olmalıdır**, yoxdursa yüklənmir |
| `hava`, `valyuta`, `bazar` | hava və valyuta (`data/markets.json`) | `url` (saytın səhifəsi), yoxdursa ana səhifə | xəbər yoxdur, yoxlanmır |

Video modulu əsas xəbərdən (`xeber`) və 2026-11-23-dən gündəlik hava proqnozundan (`hava`, `video-hava.cjs`, `url`: `https://8ulduz.az/bolme/hava/`) video hazırlayır; icmal və valyuta videoları əlavə olunanda yükləyici onları da `kind`-ə görə tanıyır. Hava/valyuta/bazar videosunun keçidi hər gün eyni səhifədir: kanalda təkrar yalnız tarixli başlıqla axtarılır (keçidlə axtarış xəbər və icmal üçündür). Keçid yalnız 8ulduz.az-a ola bilər: başqa saytın ünvanı verilsə, ana səhifə yazılır.

## 9. Tənzimləmə (Variables, istəyə bağlı)

GitHub → Settings → Secrets and variables → Actions → **Variables**:

| Ad | Standart | Nə edir |
|---|---|---|
| `YOUTUBE` | — | `0` — YouTube-u söndürür |
| `YOUTUBE_PRIVACY` | `public` | `unlisted` və ya `private` (məsələn ilk günlər) |
| `YOUTUBE_MAX_DAY` | `30` | 24 saatda ən çox neçə video, hava videosundan başqa (ən çox 50, kvota 100-dür) |
| `YOUTUBE_MIN_GAP_MIN` | `20` | iki video arasında ən az dəqiqə (icmal gözləmir) |
| `YOUTUBE_MAX_AGE_H` | `12` | bundan köhnə video yüklənmir |
| `YOUTUBE_MAX_S` | `60` | ən uzun video, saniyə (60-dan yuxarı qalxmır) |
| `YOUTUBE_NOTIFY` | — | `0` — abunəçilərə bildiriş göndərilmir |
| `YOUTUBE_ATLA` | `maraqli,valyuta,bazar,icmal` | YouTube-a getməyən növlər (vergüllə). `-` — hamısı gedir. Yalnız YouTube-a aiddir |
| `YOUTUBE_SERH` | — | `0` — videonun altına keçidli şərh yazılmır |
| `YOUTUBE_KANAL_HEDD` | `10` (öyrənilir) | kanalın öz 24 saatlıq yükləmə həddi (9b) |
| `YOUTUBE_ACIQ` | — | dayanmış növü/mənbəni yenidən açır: dayanmanın nömrəsi, vergüllə bir neçəsi (9b); köhnə ad `HESAB_YOUTUBE_ACIQ` da işləyir |

## 9a. Növ seçimi və şərh (2026-11-29)

Sahibin tövsiyəsi: «YouTube-u əsas video mühərriki et». YouTube-a yerli hadisə, hava, tıxac və idman gedir. Zəif ümumi fakt növləri getmir.

### Növ üzrə baxış

Ölçü 29 noyabrda aparılıb: kanalın bütün 48 videosu (22–28 noyabr), Data API `videos.list` ilə. Əmr: `youtube.yml` → Run workflow → `hesabat`. Növ videonun teqlərindən tanınır. Son günün videoları hələ az baxış yığıb.

| Növ | Video | Orta baxış | Median |
|---|---:|---:|---:|
| xəbər: gündəm (tıxac siyahısı) | 1 | 591 | 591 |
| xəbər: həyat | 2 | 272 | 272 |
| xəbər: bölgələr | 9 | 237 | 255 |
| hava | 4 | 343 | 201 |
| xəbər: siyasət | 5 | 265 | 185 |
| xəbər: cəmiyyət | 15 | 243 | 117 |
| xəbər: idman | 4 | 193 | 36 |
| xəbər: bölməsiz | 2 | 29 | 29 |
| maraqlı fakt | 3 | 59 | 19 |
| dünya (dünya videosu, X, dünya xəbəri) | 3 | 130 | 5 |
| **hamısı** | 48 | 229 | 95 |

### YouTube-a getməyənlər

Standart siyahı (`YOUTUBE_ATLA`): `maraqli`, `valyuta`, `bazar`, `icmal`. 2026-11-30-dan dünya, X, kanal və hesab videoları gedir — «9b».

- Maraqlı fakt rəqəmlə zəifdir: median 19, ümumi median isə 95.
- Valyuta, bazar və icmal videosu kanala heç getməyib. Bunlar ümumi fakt və icmal növləridir. Bağlı qalırlar.
- Ötürülən video xəta sayılmır, iş yaşıl qalır.
- TikTok, Instagram və saytın seçimi dəyişmir.
- Bir dövrədə bir neçə fayl olsa, öndə bunlar gedir: hava, idman, bölgələr, cəmiyyət, gündəm.
- İdmanın medianı aşağıdır (4 video), amma bu, sahibin fokus mövzusudur, ona görə qalır.

## 9b. Bütün növlər gedir, kanalın həddi içində sıra ilə (2026-11-30)

Sahib: «YouTube video getmir». Ölçü (30.11, 04:00–14:40 UTC): 5 yükləmə (hamısı öz görüntülü sayt xəbəri), qalanı ötürülüb — «x» növü 8, «xəbər video/sosial şəbəkədəndir» 7, «mənbə qaydası (Qafqazinfo, İki Sahil…)» 7, «dunya» 4, «12 saatdan köhnədir» (hesab) 4. Hesab videoları üçün sahibin qərarı («getsin xəbərdarlıq gəlsə dayandırarıq») bütün növlərə tətbiq olundu:

- **Dünya və X** gedir (`YOUTUBE_ATLA`-dan çıxdı).
- **Kanal videosu** (siyahıdakı saytın Telegram/Instagram paylaşımı): qırmızı xətt 2 saytın öz ünvanı (`sayt`) ilə yoxlanır — seçimdə `video-kanal.cjs` və montajda `video-xeber.cjs` eyni sətri yoxlayır. Əvvəl Telegram ünvanı ilə yoxlanırdı və hər kanal videosu «mənbə qaydası» ilə, Instagram-dakı isə «sosial şəbəkədəndir» ilə düşürdü. Qayda yumşalmayıb: sayt siyahıda deyilsə, adla ünvan uyğun gəlmirsə, müxalifət saytıdırsa — yenə düşür. TikTok da eyni.
- **Yaş**: videonun hazırlandığı vaxt (`createdAt`) və ya xəbərin öz vaxtı. Kanal, hesab, X və dünya videosunda `publishedAt` mənbədəki paylaşımın vaxtıdır, video isə bu dövrədə hazırlanıb — yaşa düşmür.

**Kanalın öz həddi.** YouTube kanalın 24 saatda nə qədər yükləyə biləcəyini məhdudlaşdırır — masaüstü, telefon və API birlikdə (support.google.com/youtube/answer/10383400); rəqəm dərc olunmur. Bizdə ~10–11 (24 və 26.11). Əvvəl hədd dolanda yükləyici 24 saat fasilə verirdi və səhərin videoları həddi doldurub axşamı və növbəti səhəri bağlayırdı. İndi:

- hədd öyrənilir (`uploadLimitExceeded` gələndə 24 saatdakı yükləmə sayı), 3 gün dəyməsə bir artırılır; `YOUTUBE_KANAL_HEDD` əl ilə verir; standart 10. Hava videosu da sayılır;
- hədd dolanda fasilə 24 saat yox — 24 saatlıq pəncərədən ən köhnə yükləmə çıxanadək (+5 dəq);
- sıra (`novbeReason`): **qaynar hadisə** — ara gözləmir, yalnız hədd; **Azərbaycan** (xəbər, hava, kanal) — 1 yer qaynara saxlanır, ritm: aktiv 16 saat həddə bölünür (10 → 96 dəq); **dünya/X/hesab** — daha 2 yer Azərbaycana saxlanır, ritmin 1,5 qatı (144 dəq). 2026-12-06-dan (koordinator, «E»; sahib, 12-03: «sahib → AZ → qalanı») sahibin videosu üçün də 1 yer saxlanır (`ytEhtiyat`): hədd 10-da qaynar 10-a, sahib 9-a, Azərbaycan 8-ə, dünya/X/hesab 6-ya qədər. Əvvəl hədd dolanda sahibin videosu getmirdi, sahibin növbəsi isə gündə 20 video ilə dolacaq. Yəni gündə ~10 video, səhərdən gecəyə paylanır, Azərbaycan videosu gəlməyəndə boş yeri dünya/X/hesab tutur. Ötürülən video xəta deyil, jurnalda səbəbi: «növbə…».

**12 dekabr 2026 yeniləməsi.** Gündəlik plan aktivdirsə, YouTube üçün Bakı vaxtı ilə 08:00–00:00 aralığında 15 video hədəflənir. Üç yer yalnız sahibin seçdiyi videolar üçündür. Qalan 12 yer üçün hədəf 6 Azərbaycan xəbəri, 3 dünya xəbəri və 3 maraqlı videodur. İlk yer 08:00-da, qalan yerlər 64 dəqiqə ara ilə açılır. Əvvəlki boş yer üçün yenidən 64 dəqiqə gözlənilmir. Kanalın daha aşağı həddi aşkarlanarsa, növbə 24 saat ona uyğunlaşır. Minimum fasilə, kanalın son 24 saatlıq həddi və paylaşım yoxlamaları qalır. API cavabında görünməyən video sonrakı yoxlamalarda yenidən soruşulur. Həmin video təkrar yüklənmir. Bu hal bütün mənbəni dayandırmır. Sahibin təsdiqlədiyi əvvəlki qeydlər üçün `berpa` əmri yalnız statusu yoxlayır və uyğun qrupları açır, video göndərmir.

**Siqnal gələndə avtomatik dayanma** (#451 mexanizmi, indi bütün başqasının görüntüsü olan videolara): hər dövrədə son 7 günün videolarının statusu oxunur (`videos.list`, 50 video = 1 vahid). Rədd (`rejected`), silinmə, ölkələrdə blok görünsə həmin **növ** (hesab, x, dunya) və ya **mənbə** (`kanal:Qafqazinfo`, xəbərdə `menbe:APA`) dayanır; öz videolarımız (hava, şəkilli xəbər) dayanmır. Dayanma jurnalda `::error::`, gündəlik hesabatda (`qaynar-hesabat.yml`) sətir və sahibə Telegram mesajıdır. İş yalnız sahibə xəbər verilməmiş dayanmada qırmızı olur. Xəbər verilmiş dayanma `::warning::` olur və sətir hesabatda qalır. Yaddaş hesabatın keşindədir, keş itərsə 72 saatdan köhnə dayanma xəbər verilmiş sayılır (sahib, 2026-12-06: «kanal:Axar.az» və «dunya» üçün «Dayansın», bu iki dayanma açılmayacaq). Yenidən açmaq sahibin qərarıdır: Variables `YOUTUBE_ACIQ=<dayanmanın nömrəsi>`. Strike və Content ID iddiası Data API-də görünmür — onlar YouTube Studio-da və e-poçtla gəlir; gələrsə sahib `YOUTUBE_ATLA`-ya həmin növü yazır (məs. `maraqli,valyuta,bazar,icmal,x`).

**Həddi artırmaq — sahibin addımı.** Telefonla təsdiq (youtube.com/verify) yükləmə həddini artırmır. «Higher daily limit» yalnız «advanced features» ilədir:

1. YouTube Studio → **Ayarlar** (Settings) → **Kanal** → **Xüsusiyyətlərə uyğunluq** (Feature eligibility).
2. «Advanced features» bölməsi «Enabled» deyilsə → **Access features** → üç yoldan biri: video ilə təsdiq (üzü kameraya göstərmək), şəxsiyyət vəsiqəsi, ya da kanal tarixçəsi kifayətdirsə özü açılır. Təsdiqdən sonra 24 saat gözləmək lazım ola bilər.
3. Açılandan sonra heç nə dəyişməyə ehtiyac yoxdur: yükləyici növbəti həddə dəyməyəndə həddi özü 3 gündə bir artırır; tez görmək üçün Variables `YOUTUBE_KANAL_HEDD` (məs. 20) yazın.

Tıxac videosu üçün ayrıca növ yoxdur. `tixac.cjs` saytın Tıxac səhifəsini qurur, videonu qurmur. Tıxac xəbərləri adi xəbər kimi gəlir. Ən çox baxılan video da belə xəbərdir: «Bakıda bu yollarda sıxlıq var». Təklif: pik saatlarda `tixac.json`-dan gündə 1–2 tıxac videosu hazırlamaq (`video-hava.cjs` nümunəsi ilə). Bu, video modulunun işidir, sahibin qərarı lazımdır.

### Şərh və təsvir

- Təsvirin ilk sətri `Ətraflı: <saytdakı keçid>` olur. YouTube təsvirin yalnız başını göstərir.
- Yükləmədən sonra videonun altına qısa şərh yazılır (`commentThreads.insert`). Mətn: `.github/video-dil/az.json` → `youtube.serh`, içində saytdakı keçid var.
- Şərh üçün tokendə `youtube.force-ssl` icazəsi lazımdır. İndiki tokendə bu icazə yoxdur, yalnız `youtube.upload` və `youtube.readonly` var. İcazə olmayanda şərh yazılmır, jurnalda səbəb görünür: «şərh yazılmadı — tokendə youtube.force-ssl icazəsi yoxdur». Video yüklənmiş qalır.
- API şərhi **pin edə bilmir**. Pin yalnız YouTube Studio-da əl ilə edilir.

### Şərh

Sahibin addımları:

1. 5-ci addımı təkrarlayın, Step 1-də üç icazə yazın:
   `https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly https://www.googleapis.com/auth/youtube.force-ssl`
2. Google Auth Platform → **Data Access** bölməsində `youtube.force-ssl` əlavə olunmayıbsa, əlavə edin.
3. Yeni refresh tokeni `YOUTUBE_REFRESH_TOKEN`-ə yazın: `gh secret set YOUTUBE_REFRESH_TOKEN --repo 8ulduz/8ulduz`.
4. Yoxlayın: Actions → YouTube Shorts → Run workflow → `yoxla`. İcazələrin içində `youtube.force-ssl` görünməlidir.
5. Pin istəyirsinizsə: YouTube Studio → **Comments** → şərhin ⋮ menyusu → **Pin**. Bunu hər video üçün əl ilə edirsiniz.

## 10. Token köhnələndə

Jurnalda «token alınmadı (invalid_grant)» yazılırsa:

1. Google Auth Platform → **Audience**: tətbiq «In production»-dırmı? Deyilsə, **Publish app** basın.
2. 5-ci addımı təkrarlayın. Yeni refresh token alın.
3. `gh secret set YOUTUBE_REFRESH_TOKEN --repo 8ulduz/8ulduz` ilə yeniləyin. Client ID və secret dəyişmir.

## Necə işləyir

- Video modulu videonu artifact kimi verir, `youtube.yml` onu alır. Bir dövrədə bir video yüklənir: əvvəl sınaq videosu, sonra icmal, sonra yerli növ (9a), sonra ən təzə xəbər. Zəif növlər getmir (9a).
- Yükləmədən əvvəl yoxlanır:
  - öz videomuzdurmu;
  - mənbə qaydasından keçirmi;
  - MP4 qutularına görə ölçüsü və müddəti necədir (ffprobe lazım deyil);
  - 24 saatlıq hədd, ara və fasilə.
- Başlıq xəbərin başlığıdır, ən çox 100 simvol.
- Təsvirdə ilk sətir «Ətraflı:» keçididir, sonra xülasə (icmalda xəbərlərin siyahısı), mənbə, saytın bir sətirlik təqdimatı və `#8ulduz #xəbərlər #Shorts` var, ən çox 5000 bayt.
- Teqlər: 8ulduz, xəbərlər, bölmə adı və s., cəmi ≤ 500 simvol. Kateqoriya «News & Politics» (25), dil `az`, «uşaqlar üçün deyil».
- Eyni video iki dəfə getmir:
  - yüklənənlərin nömrəsi, fayl izi və başlıq izi `.youtube/state.json`-da 30 gün saxlanır (actions/cache, içində açar yoxdur);
  - keş itsə, yükləmədən əvvəl kanalın son 50 videosuna baxılır: eyni başlıq və ya eyni keçid varsa, video yüklənmir.
- Yükləmə «resumable» üsulu ilədir: əlaqə kəsilsə, qalan hissə göndərilir, fayl yenidən göndərilmir.
- Açar, token və yükləmə ünvanı jurnala yazılmır.
- Heç nə alınmayanda iş qırmızı olur, GitHub sizə xəbər verir. Ötürmə və fasilə yaşıl qalır.
