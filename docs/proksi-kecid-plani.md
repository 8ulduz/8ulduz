# `8ulduz.az` kökünü Cloudflare proksisinə keçirmək — sınaq planı (2026-11-29)

Vəziyyət: yalnız plan. DNS-ə, panelə və Worker-ə bu sənədlə toxunulmur. Addımları sahib edir (sahib, 2026-11-29: «Bəli, başla»).

## 1. Nə üçün

Paylaşma keçidi `www.8ulduz.az/<id>?h=…` iki bağlantı açır:

- `www` Cloudflare-dədir (Worker, Bakı düyünü GYD, RTT ~13 ms): 302 cavabı 0,07–0,13 s-də gəlir.
- 302 kökə (`8ulduz.az`) aparır. Kök isə GitHub Pages-dədir (Fastly, Rotterdam, RTT ~90 ms), «DNS only». Brauzer ikinci dəfə DNS, TCP və TLS edir, sonra HTML alır: 0,34–0,69 s (curl, 2026-11-29). `curl -L`: `redirects=1 connects=2`.

Kök proksiyə keçəndə `www` və kök eyni Cloudflare IP-lərində və eyni sertifikatda olur. Universal SSL `8ulduz.az` və `*.8ulduz.az`-ı örtür. Chrome HTTP/2 bağlantısını bölüşə bilər (connection coalescing), onda 302-dən sonra yeni bağlantı açılmır. Buna zəmanət yoxdur, ölçülməlidir.

Bu keçid nəyə toxunmur:

- **Dəqiqəlik lent:** brauzer `raw.githubusercontent.com/8ulduz/8ulduz/live/m/<dəqiqə>/…`-dən alır. Bunu `assets/app.js` `LIVE_BASE`/`liveDirect` və `sw.js` `LIVE` edir. Ehtiyat kanal `MIRROR = raw.githubusercontent.com/…/main/`-dir, o da kökdən keçmir. Qırmızı xətt 1 (≤ 60 s) kökün keşindən asılı deyil.
- **Workers həddi:** proksi Worker deyil, sorğular 100 000/gün həddinə düşmür.
- **Digər hostlar:** `img`, `video`, `www`, `x` dəyişmir.

## 2. Keçiddən əvvəl yoxlanır (sahib, panel, ~2 dəq)

1. **SSL/TLS → Overview:** rejim **Full** olmalıdır. «Flexible» GitHub-un «Enforce HTTPS»-i ilə sonsuz yönləndirmə verər. «Full (strict)» GitHub sertifikatı yenilənməyəndə 526 verər.
2. **DNS → Records:** kökün (`@`) 4 A qeydi (185.199.108–111.153) və 4 AAAA qeydi var, hamısı «DNS only», TTL 1 dəq.
3. **Caching → Cache Rules:** qayda yoxdur (0).
4. **Pages sertifikatı:** 2027-01-27-dək etibarlıdır (riskə bax, §6).

## 3. Ölçü (keçiddən əvvəl və sonra eyni alətlə)

Hər variant üçün eyni saatda, Bakıdan (bu kompüter) və GitHub runner-dən (`speed.yml`, `workflow_dispatch` → `canli`).

| Nə | Alət | Nümunə | Meyar |
|---|---|---|---|
| Paylaşma keçidində bağlantı sayı | Başsız Chrome + CDP. Hər `Network.responseReceived`-in `connectionId`, `connectionReused` və `remoteIPAddress`-i yazılır. `www` 302 ilə kök HTML eyni bağlantıdadırmı? | 20 soyuq açılış (təmiz profil) | Neçə faizi 1 bağlantı |
| Paylaşma keçidinin vaxtı | Eyni skript: `timing.dnsStart…sslEnd` (kök üçün), keçiddən xəbər başlığının (`h1`) görünməsinə qədər. `speed.cjs`-in canlı rejimindəki «paylaşma keçidi (www → sayt)» sətri. | 20 + `speed.cjs` REPS=3 | median, p90 |
| curl ilə zəncir | `curl -sL -o /dev/null -w "%{num_connects} %{time_connect} %{time_appconnect} %{time_starttransfer} %{time_total}"` (Sec-Fetch başlıqları ilə oxucu kimi) | 20 | `num_connects`, total |
| Soyuq açılış (ana səhifə) | `speed.cjs https://8ulduz.az/ --budget` (canlı): ilk boya, görünmə, LCP | REPS=3 | Fərq |
| Kod fayllarının gəlişi | Eyni Chrome skripti: `index.html`, `assets/app.min.js`, `assets/app.css` `responseEnd`. Başlıqlar: `CF-Cache-Status`, `Age`, `Server`, `Via`. | 20 | median, keş statusu |
| HTML və JSON təzəliyi | `curl -sI https://8ulduz.az/` və `https://8ulduz.az/data/first.json`: `Age` ≤ 600, `CF-Cache-Status`. Pages yayımından (main push) sonra yeni `index.html` neçə saniyəyə görünür? | Hər 5 dəq, 1 saat | ≤ 10 dəq (bugünkü Fastly kimi) |
| Dəqiqəlik lent | `status.json`-un `updatedAt`-i (`raw…/live/m/`) | Hər dəq, 30 dəq | ≤ 60 s (dəyişməməlidir) |
| Xəta | `curl -s -o /dev/null -w "%{http_code}"`: `/`, `/data/first.json`, `/assets/app.min.js`, `/.well-known/assetlinks.json`, `/xeber/<id>/`, `/404-yoxdur` | Hər dəq, 30 dəq | 5xx, 52x, yönləndirmə dövrəsi yoxdur |

Əvvəlki ölçü (2026-11-29, curl, Bakı):

| | Server | TCP | TLS | HTML | Ümumi |
|---|---|---|---|---|---|
| `www` 302 | GYD | ~13 ms | ~40 ms | ~20 ms | 0,07–0,13 s |
| kök | Fastly RTM | ~90 ms | ~105 ms | ~90 ms (HIT) | 0,34–0,69 s |

## 4. Sahibin addımları (Cloudflare paneli, zona `8ulduz.az`)

**Sakit saat:** Bakı vaxtı 04:00–06:00 (00:00–02:00 UTC). Oxucu azdır, sahib 30 dəqiqə paneldə qalmalıdır: keçid + ölçü + qərar.

1. **Önəri, birinci mərhələ: keşi söndür.** Caching → Cache Rules → **Create rule**:
   - ad «kök keşsiz (sınaq)»;
   - *Custom filter expression*: `Hostname` **equals** `8ulduz.az`;
   - *Cache eligibility*: **Bypass cache** → **Deploy**.

   Bu qayda olmasa Cloudflare `.js`/`.css`/şəkil fayllarını Pages-in `max-age=600`-ü ilə keşləyər, HTML-i isə keşləməz. Onda yeni `index.html` köhnə `app.min.js` ilə 10 dəqiqəyə qədər qarışa bilər: `index.html` onu versiyasız ünvanla çağırır, Pages yayımı Fastly-ni təmizləyir, Cloudflare-i yox. Birinci mərhələdə Cloudflare yalnız bağlantı verir, keş Fastly-də qalır.
2. **DNS → Records:** kökün (`@`) 8 qeydinin hər birində **Edit** → *Proxy status* düyməsini narıncıya (**Proxied**) çevir → **Save**. Qeydin TTL-i «Auto» olacaq.
3. 2–3 dəqiqə sonra: `curl -sI https://8ulduz.az/` cavabında `server: cloudflare` və `cf-ray: …-GYD` olmalıdır. Sonra §3-ün ölçüləri.
4. GitHub → repo → Settings → Pages: «DNS check unsuccessful» xəbərdarlığı çıxa bilər, gözləniləndir (§6). Custom domain sahəsinə toxunma.

## 5. Geri qaytarma

- **Düymə:** DNS → Records → kökün 8 qeydində *Proxy status*-u boza (**DNS only**) qaytar, **Save**. Cache Rule-u **Disable** et.
- **Təsir vaxtı:** proksili qeydin TTL-i 300 s-dir. Ən geci ~5 dəqiqəyə (və brauzerin DNS keşi ~1 dəq) bütün oxucular yenidən GitHub IP-lərinə gedir. Sahibin öz kompüterində dərhal yoxlamaq: `ipconfig /flushdns`, sonra `curl -sI https://8ulduz.az/` → `server: GitHub.com`.
- Keçid geri qaytarılanda heç nə itmir: Pages, sertifikat və məzmun dəyişmir.

## 6. Risklər

| Risk | Nə olur | Nə etməli |
|---|---|---|
| GitHub sertifikatı yenilənmir | GitHub DNS yoxlamasında Cloudflare IP-lərini görür, sertifikatın yenilənməsi (2027-01-27-dən əvvəl) alınmaya bilər. «Full» mənbə sertifikatını yoxlamır, oxucu Cloudflare sertifikatını görür, sayt işləyir. | «Full (strict)» qoyulmasın. Yenilənmə vaxtı (2027-01) yaxınlaşanda proksini qısa müddətə söndürüb GitHub-a yeniləmə imkanı vermək. |
| Yönləndirmə dövrəsi | Yalnız «Flexible» rejimdə olur | Rejim «Full» qalır (§2) |
| Köhnə kod faylı | Cache Rule olmasa yuxarıdakı 10 dəqiqəlik qarışıqlıq | Birinci mərhələdə «Bypass cache» |
| HTML gecikməsi | Keşsiz HTML: GYD → Fastly (Cloudflare şəbəkəsi ilə) hər sorğuda. Yeni bağlantının qənaəti ilə müqayisə ölçülməlidir. | §7 meyarı |
| Bağlantı bölüşülmür | Chrome bölüşməsə qazanc yalnız TLS-in GYD-də bitməsidir | Ölçüdə görünür, §7 |
| Başqa brauzerlər | Safari/Firefox bölüşməni fərqli edir | Yalnız ziyan olmadığını yoxla (xəta, vaxt) |
| bfcache, Service Worker | Mənşə (`https://8ulduz.az`) dəyişmir, işçi və yaddaş eyni qalır | Yoxlama: §3 xəta sətri |

## 7. «Davam» və «geri qaytar» meyarları

**Davam** (hamısı birlikdə):
- paylaşma keçidində Chrome açılışlarının ≥ 80%-i bir bağlantıdır, və ya kökün DNS+TCP+TLS mediani ≥ 150 ms azalıb;
- paylaşma keçidində `h1`-in mediani ≥ 150 ms tezdir;
- ana səhifənin soyuq açılışı (görünmə, LCP mediani) +50 ms-dən çox pis deyil;
- 30 dəqiqədə 0 xəta: 5xx, 52x, yönləndirmə dövrəsi, sertifikat xətası;
- dəqiqəlik lent ≤ 60 s, HTML `Age` ≤ 600.

**Geri qaytar** (biri kifayətdir):
- hər hansı 5xx/52x, dövrə və ya sertifikat xətası;
- ana səhifənin soyuq açılışı mediani +100 ms-dən çox pis;
- dəqiqəlik lent > 60 s;
- paylaşma keçidində qazanc yoxdur (< 50 ms). Bu halda da proksi tutulmur: risk qazancsızdır.

## 8. İkinci mərhələ (yalnız birinci uğurlu olsa, ayrıca qərar)

HTML və kod fayllarını Cloudflare-də keşləmək olar, onda HTML GYD-dən ~20 ms-də gəlir. Bunun üçün yayım iş axını (Pages deploy-dan sonra) Cloudflare keşini təmizləməlidir. Təmizləmə pulsuzdur, amma API açarı sahibin işidir. Free planda məcburi Edge TTL ən azı 2 saatdır, ona görə «Respect origin» (Pages 600 s) işlənməlidir. Pages-in qısa `max-age`-inə hörmət olunub-olunmadığı sənəddə aydın deyil, `Age` və `CF-Cache-Status` ilə canlı yoxlanmalıdır. Early Hints Free-də var, amma yalnız `Link` başlıqlı HTML cavablarından yaranır: Pages bu başlığı vermir, Transform Rule ilə əlavə olunanın sayılıb-sayılmadığı sənəddə yoxdur. Bu mərhələ ayrıca plan tələb edir.
