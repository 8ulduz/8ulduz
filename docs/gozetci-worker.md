# GitHub-dan kənar gözətçi (Cloudflare Worker «gozetci»)

2026-12-03 auditi, [proses-xeritesi.md](proses-xeritesi.md), boşluq 1. Kod: [.github/gozetci-worker/worker.js](../.github/gozetci-worker/worker.js).

## Nə edir

Xəbər işi, nəzarətçi və sayt yayımı GitHub Actions-dadır. Actions dayananda, və ya iki zəncir eyni anda qırılanda, onları yalnız GitHub-un cədvəli başladır. Bu repoda cədvəl həftədə cəmi 18 dəfə işləyib. Belə vaxtda heç kim xəbər tutmurdu.

Gözətçi Cloudflare-dədir, ona görə GitHub dayananda da işləyir. Hər 5 dəqiqədən bir lentin son yazısına baxır. Lent 15 dəqiqədən çox yenilənməyibsə:

1. GitHub-un status səhifəsindən Actions-ın vəziyyətini oxuyur. İnsident varsa, mesajda bunun GitHub-un problemi olduğu yazılır.
2. Gedən iş yoxdursa xəbər işini və nəzarətçini yenidən başladır.
3. Sahibə Telegram-da yazır: dayanmanın əvvəlində bir dəfə, sonra saatda bir.

Lent qaydasındadırsa yalnız bir fayl oxuyur, başqa heç nə etmir. Pulsuzdur: gündə 288 yoxlama Workers-in pulsuz həddinə (gündə 100 000) çox az təsir edir.

## Qurulum (sahib, bir dəfə, ~10 dəqiqə)

### 1. GitHub tokeni (yalnız iş başlatmaq üçün)

1. GitHub-da **8ulduz** hesabı ilə: sağ yuxarıda şəkil → **Settings** → aşağıda **Developer settings** → **Personal access tokens** → **Fine-grained tokens** → **Generate new token**.
2. **Token name:** `gozetci`. **Expiration:** 1 il. Bitmə tarixini təqvimə yazın, il sonunda bu addımlar təkrarlanır.
3. **Resource owner:** `8ulduz`.
4. **Repository access:** **Only select repositories** → `8ulduz/8ulduz`.
5. **Permissions** → **Repository permissions** → **Actions** → **Read and write**. Başqa heç nə seçməyin. «Metadata: Read» özü əlavə olunur, o normaldır.
6. **Generate token** → tokeni kopyalayın. O bir dəfə göstərilir.

Bu token yalnız bu reponun işlərini başlada bilir. Kodu, saytı və sirləri dəyişə bilməz.

### 2. Worker-i yaratmaq

1. Cloudflare panelində (V.z.muradov hesabı): **Workers & Pages** → **Create** → **Create Worker**.
2. **Name:** `gozetci` → **Deploy** (nümunə kodla).
3. **Edit code** → bütün nümunə kodu silin → repodakı [.github/gozetci-worker/worker.js](../.github/gozetci-worker/worker.js) faylının məzmununu yapışdırın → **Deploy**.

### 3. Sirlər və dəyişənlər

Worker-in səhifəsi → **Settings** → **Variables and Secrets** → **Add**:

| Növ | Ad | Dəyər |
|---|---|---|
| Secret | `GH_DISPATCH_TOKEN` | 1-ci addımdakı token |
| Secret | `TELEGRAM_BOT_TOKEN` | saytın Telegram botunun tokeni (istəyə bağlı — yoxdursa mesaj getmir, qalan hər şey işləyir) |
| Secret | `SAHIB_TELEGRAM` | sizin Telegram chat nömrəniz (GitHub-da Variables → `SAHIB_TELEGRAM` ilə eyni) |
| Text | `STALE_MIN` | `15` (istəyə bağlı) |

### 4. Cədvəl

Worker-in səhifəsi → **Settings** → **Trigger Events** (və ya **Triggers**) → **Cron Triggers** → **Add** → `*/5 * * * *` → **Add**.

### 5. Yoxlamaq

- Worker-in **workers.dev** ünvanını açın (məs. `https://gozetci.<hesab>.workers.dev`). Bu ünvan yalnız yoxlamanın nəticəsini göstərir, heç nə başlatmır və mesaj göndərmir. Cavab belə görünməlidir: `"lentinYasiDeq": 1`, `"dayanib": false`, `"token": true`, `"telegram": true`.
- Worker → **Logs** (və ya **Observability**): hər 5 dəqiqədən bir bir sətir görünməlidir.

## Necə söndürmək olar

Worker → **Settings** → **Triggers** → cron-u silin. Və ya Worker-i silin. Saytın özünə heç nə toxunmur: domen yoxdur, sayt Worker-dən asılı deyil.

## Hədlər

- Lent `raw.githubusercontent.com`-dan oxunur, o isə faylı 5 dəqiqəyə qədər köhnə verə bilər. Ona görə hədd 15 dəqiqədir. Dayanma ən geci ~20 dəqiqəyə bilinir.
- GitHub özü tam dayananda iş başlatmaq mümkün olmaya bilər. Mesaj yenə gedir, GitHub qayıdanda zəncir özü davam edir.
- Token il sonunda bitir. Bitəndə gözətçi yalnız xəbərdarlıq edir (`"token": true` qalır, amma işə salma `HTTP 401` verir — jurnalda görünür).
