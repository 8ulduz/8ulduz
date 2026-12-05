# GitHub-dan kənar gözətçi (Cloudflare Worker «gozetci»)

2026-12-03 auditi, [proses-xeritesi.md](proses-xeritesi.md), boşluq 1. Kod: [.github/gozetci-worker/worker.js](../.github/gozetci-worker/worker.js).

## Nə edir

Xəbər işi, nəzarətçi və sayt yayımı GitHub Actions-dadır. Actions dayananda və ya iki zəncir eyni anda qırılanda onları yalnız GitHub-un cədvəli başladır. Bu repoda cədvəl həftədə cəmi 18 dəfə işləyib. Belə vaxtlarda heç kim xəbər tutmurdu.

Gözətçi Cloudflare-dədir, ona görə GitHub dayananda da işləyir. Hər 5 dəqiqədən bir:

1. Lentin **son uğurlu nəşrinə** (`checkedAt`) iki yerdən baxır: live budağından (`raw.githubusercontent.com`) və saytın özündən (`8ulduz.az/data/status.json`). Hansı təzədirsə, o götürülür.
   - Biri oxunmasa, digəri kifayətdir, oxunmayan mənbə üçün isə xəbərdarlıq gedir.
   - Son cəhdin vaxtına (`attemptedAt`) baxılmır: uğursuz cəhd də onu təzələyir və dayanmanı gizlədir.
2. Son nəşr 15 dəqiqədən köhnədirsə, zəncirləri bərpa edir. Hər zəncir ayrıca bərpa olunur: xəbər işi (`update.yml`) və nəzarətçi (`watchdog.yml`).
   - Birində gedən iş digərini bloklamır.
   - **İlişmiş iş:** 75 dəqiqədən çox gedən xəbər işi, 30 dəqiqədən çox gedən nəzarətçi və ya 15 dəqiqədən çox növbədə qalan iş. Gözətçi onu özü ləğv edir və yenisini başladır.
   - **Fasilə:** təkrar başlatmalar arasında fasilə artır — 5, 10, 20, 40, sonra 60 dəqiqə.
3. **Bərpanı** işin başladılması ilə yox, sonrakı **təzə nəşri görməklə** təsdiqləyir. Təzə nəşr görüləndə sizə «bərpa olundu» yazır.
4. Sizə Telegram-da yazır: dayanmanın əvvəlində bir dəfə, sonra saatda bir. GitHub-un insidenti varsa, mesajda bunun GitHub-un problemi olduğu deyilir. Bu, yalnız məlumatdır, gözətçinin qərarına təsir etmir.
5. Tokeni **gündə bir dəfə** yoxlayır. Token işləmirsə və ya bitməsinə 30 gündən az qalıbsa, sizə yazır.
6. **Qarşılıqlı nəzarət:** hər yoxlamanın vaxtını saxlayır. GitHub-dakı nəzarətçi bu vaxtı oxuyur. Gözətçi 30 dəqiqədən çox susursa, «[sağlamlıq] Gözətçi susur» issue-su açılır, sizə e-poçt gedir.

Lent qaydasındadırsa, gözətçi yalnız iki faylı oxuyur. Pulsuzdur: gündə 288 yoxlama Workers-in pulsuz həddinə (gündə 100 000) az təsir edir. KV gündə ~300 yazı edir, pulsuz hədd 1000-dir.

## Qurulum (sahib, bir dəfə, ~15 dəqiqə)

### 1. GitHub tokeni (yalnız iş başlatmaq və ilişmiş işi ləğv etmək üçün)

1. GitHub-da **8ulduz** hesabı ilə daxil olun. Sağ yuxarıda şəkil → **Settings** → aşağıda **Developer settings** → **Personal access tokens** → **Fine-grained tokens** → **Generate new token**.
2. **Token name:** `gozetci`. **Expiration:** 1 il. Gözətçi bitməyə 30 gün qalanda özü xəbər verəcək.
3. **Resource owner:** `8ulduz`.
4. **Repository access:** **Only select repositories** → `8ulduz/8ulduz`.
5. **Permissions** → **Repository permissions** → **Actions** → **Read and write**. Başqa heç nə seçməyin. «Metadata: Read» özü əlavə olunur, bu normaldır.
6. **Generate token** → tokeni kopyalayın. O, yalnız bir dəfə göstərilir.

Bu token yalnız bu reponun işlərini başlada və ləğv edə bilir. Kodu, saytı və sirləri dəyişə bilməz.

### 2. Worker-i yaratmaq

1. Cloudflare panelində (V.z.muradov hesabı): **Workers & Pages** → **Create** → **Create Worker**.
2. **Name:** `gozetci` → **Deploy** (nümunə kodla).
3. **Edit code** → nümunə kodun hamısını silin → repodakı [.github/gozetci-worker/worker.js](../.github/gozetci-worker/worker.js) faylının məzmununu yapışdırın → **Deploy**.

### 3. Vəziyyət yaddaşı (KV)

1. **Storage & Databases** → **KV** → **Create** → ad: `gozetci`.
2. Worker-in səhifəsi → **Settings** → **Bindings** → **Add** → **KV namespace** → **Variable name:** `GOZETCI`, namespace: `gozetci` → **Deploy**.

KV olmasa da gözətçi işləyir, amma bərpanın təsdiqi və qarşılıqlı nəzarət olmur.

### 4. Sirlər və dəyişənlər

Worker-in səhifəsi → **Settings** → **Variables and Secrets** → **Add**:

| Növ | Ad | Dəyər |
|---|---|---|
| Secret | `GH_DISPATCH_TOKEN` | 1-ci addımdakı token |
| Secret | `TELEGRAM_BOT_TOKEN` | saytın Telegram botunun tokeni. İstəyə bağlıdır: yoxdursa mesaj getmir, qalan hər şey işləyir. |
| Secret | `SAHIB_TELEGRAM` | sizin Telegram chat nömrəniz (GitHub-da Variables → `SAHIB_TELEGRAM` ilə eyni) |
| Text | `STALE_MIN` | `15` (istəyə bağlı) |

### 5. Cədvəl

Worker-in səhifəsi → **Settings** → **Trigger Events** (və ya **Triggers**) → **Cron Triggers** → **Add** → `*/5 * * * *` → **Add**.

### 6. Qarşılıqlı nəzarətin ünvanı

GitHub-da: repo → **Settings** → **Secrets and variables** → **Actions** → **Variables** → **New repository variable**:

- **Name:** `GOZETCI_URL`
- **Value:** Worker-in workers.dev ünvanı, məsələn `https://gozetci.<hesab>.workers.dev`

Bu dəyişən yoxdursa, nəzarətçi gözətçini yoxlamır.

### 7. Yoxlamaq

- Worker-in **workers.dev** ünvanını açın. Bu ünvan yalnız yoxlamanın nəticəsini göstərir: heç nə başlatmır, ləğv etmir, mesaj göndərmir. Cavabda bunlar olmalıdır:
  - `"lentinYasiDeq": 1`, `"dayanib": false`;
  - `"token": true` — bu, tokenin real yoxlamasından sonra görünür;
  - `"tokenGunQalir"`;
  - `"telegram": true`, `"kv": true`;
  - bir neçə dəqiqə sonra `"sonYoxlama"`.
- Worker → **Logs** (və ya **Observability**): hər 5 dəqiqədən bir bir sətir görünməlidir.

## Necə söndürmək olar

Worker → **Settings** → **Triggers** → cron-u silin, və ya Worker-i silin. GitHub-da `GOZETCI_URL` dəyişənini də silin, yoxsa 30 dəqiqə sonra «Gözətçi susur» issue-su açılar. Saytın özünə heç nə toxunmur: domen yoxdur, sayt Worker-dən asılı deyil.

## Hədlər

- Hər iki mənbə 5 dəqiqəyə qədər köhnə məlumat verə bilər. Ona görə hədd 15 dəqiqədir, dayanma ən geci ~20 dəqiqəyə bilinir.
- GitHub tam dayananda işi başlatmaq mümkün olmaya bilər. Mesaj yenə gedir, bərpa isə təzə nəşr görüləndə təsdiqlənir.
- İki mənbə də oxunmasa, gözətçi zəncirləri iş siyahısına görə yoxlayır və xəbərdarlıq edir.

## DNS keçidi: GitHub tam dayananda sayt ehtiyat serverə keçir (söndürülüb)

Ehtiyat server (Hetzner, `46.225.217.90`) GitHub-dan asılı deyil. Onun öz yeniləyicisi xəbəri dəqiqədə bir yeniləyir, qırmızı xətt filtri eynidir. DNS keçidi qoşulubsa, gözətçi bunları edir:

- **Keçid.** GitHub-dakı lent (live budağı və sayt) 15 dəqiqədən köhnədirsə və ya oxunmursa, ehtiyatın lenti isə təzədirsə, ardıcıl **3 yoxlamadan** (~15 dəqiqə) sonra 8ulduz.az-ın DNS qeydini ehtiyatın IP-sinə çevirir. Ehtiyat köhnədirsə, keçid olmur.
- **Qayıdış.** Daha uzun sabitlik lazımdır: GitHub-dakı lent ardıcıl **6 yoxlama** (~30 dəqiqə) ərzində 5 dəqiqədən təzə olmalıdır. Bir pis yoxlama sayğacı sıfırlayır. Əvvəlki qeydlər olduğu kimi qaytarılır.
- **Gündəlik hədd.** Gündə ən çoxu **3 keçid**. Həddə çatanda keçid olmur, sizə yazılır. Qayıdışa hədd yoxdur.
- **Hər keçiddə** sizə Telegram mesajı gedir. Sayt ehtiyatdadırsa, GitHub-da «[sağlamlıq] Sayt ehtiyat serverdədir» issue-su açıqdır, qayıdışda özü bağlanır. Issue-nu GitHub-dakı nəzarətçi status ünvanından açır, çünki Worker-in tokeni issue yaza bilmir.
- **Tələsik geri qaytarmaq.** Cloudflare → 8ulduz.az → DNS → `8ulduz.az` qeydini əvvəlki dəyərinə qaytarın (GitHub Pages: `185.199.108.153`, `.109.153`, `.110.153`, `.111.153`), sonra Worker-də `DNS_KECID`-i `0` edin.

## Sahibin işləri (bir dəfə; hamısı bir siyahıda)

1. **GitHub tokeni:** yuxarıdakı 1-ci addım. Fine-grained, yalnız `8ulduz/8ulduz`, yalnız «Actions: Read and write». Worker-də Secret `GH_DISPATCH_TOKEN`.
2. **Worker, KV və cədvəl:** 2–5-ci addımlar. KV `gozetci` → bağlama adı `GOZETCI`; cron `*/5 * * * *`.
3. **GitHub dəyişəni `GOZETCI_URL`:** 6-cı addım, Worker-in workers.dev ünvanı.
4. **Cloudflare DNS tokeni** (yalnız DNS keçidi üçün): Cloudflare → sağ yuxarıda profil → **API Tokens** → **Create Token** → **Edit zone DNS** şablonu.
   - **Zone Resources:** Include → Specific zone → `8ulduz.az`.
   - Yaradın və tokeni Worker-də Secret `CF_API_TOKEN` kimi əlavə edin.
   - Zone ID: 8ulduz.az → **Overview** → sağda **API** → **Zone ID**. Worker-də Text `CF_ZONE_ID` kimi əlavə edin.
5. **`ehtiyat.8ulduz.az` qeydi:** Cloudflare → 8ulduz.az → **DNS** → **Add record** → Type `A`, Name `ehtiyat`, IPv4 `46.225.217.90`, **Proxy: DNS only** (boz bulud).
   - Ehtiyat serverdə Caddy bu adı qəbul etməlidir: `http://ehtiyat.8ulduz.az` yalnız `/data/*`-ı verir. Bu, server dəyişikliyidir, sizin icazənizlə edilir.
   - Worker IP-yə birbaşa sorğu göndərə bilmir, ona görə ehtiyatın təzəliyi bu addan oxunur.
6. **DNS keçidini qoşmaq:** yuxarıdakılar hazır olandan sonra Worker-də Text `DNS_KECID` = `1`.
