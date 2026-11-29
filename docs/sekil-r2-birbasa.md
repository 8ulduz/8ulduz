# Şəkli Worker-siz vermək: R2-nin öz ünvanı — layihə (2026-11-29)

Vəziyyət: yalnız layihə. Kod, DNS, panel və Worker yayımı yoxdur. Məqsəd: oxucu artanda Cloudflare Workers-in pulsuz həddinə (gündə 100 000 sorğu, `img` və `x` Worker-ləri ortaq) düşməmək. Şərt: pullu heç nə yoxdur (sahib).

## 1. İndiki yol və onun həddi

`https://img.8ulduz.az/?url=<mənbə>&w=<en>&we&output=webp&q=70` sorğusunu Worker qəbul edir. Sıra belədir: düyünün keşi → R2 (`8ulduz-sekil`, açar `v1/<sha256(sorğu)>`) → wsrv.nl. Rəsmi sənəd: Worker keşdən **əvvəl** işləyir. Ona görə keşdən verilən hər şəkil də bir Worker sorğusudur. Bir ana səhifə açılışı ~15 şəkildir (2026-11-29 ölçüsü). Deməli ~6 600 soyuq açılış gündəlik həddi doldurur, `x` Worker-i, isitmə və CI sayılmadan.

## 2. Təklif

R2-də olan şəkli **anbarın öz ünvanı** verir: public bucket, custom domain, məsələn `r2.8ulduz.az`, proksili. Worker yalnız şəkil hələ R2-də olmayanda çağırılır, o da şəkli R2-yə yazır. Sənəddən yoxlanmış faktlar (2026-11-29):

- Public bucket-in custom domain-i Cloudflare keşindən keçir. Standart uzantılı fayllar (`.jpg .png .webp .avif .gif`) keşlənir.
- Keş vuruşu R2 B əməliyyatı saymır.
- Bu yol Worker deyil, Workers həddinə düşmür.
- R2 pulsuz həddi: ayda 10 milyon B, 1 milyon A əməliyyatı, 10 GB yer, çıxış trafiki pulsuz. Bu dövr: 129 MB, 5 min A, 18,5 min B.
- **R2-də xərc həddi yoxdur**, büdcə xəbərdarlığı yalnız xəbər verir. Bu, aşağıda sui-istifadə riskinin səbəbidir.

## 3. Açar

Keşlənmə uzantıdan asılıdır, ona görə açar **`.webp` ilə bitməlidir**. wsrv.nl həmişə `output=webp` verir. Orijinal (`X-Sekil: orig`) R2-yə yazılmır.

```
v2/<en>/<h>.webp        h = 16 hex (64 bit) heş, sorğunun «url» parametrindən
https://r2.8ulduz.az/v2/360/9f3c1a7b2e4d6f80.webp
```

Heşi kim hesablayır? Free planda Transform Rules `sha256`/`md5` vermir (Pro-dan yuxarıdır), regex isə Business-dəndir. Deməli açar ya brauzerdə, ya da axında qurulmalıdır:

| Variant | Necə | Büdcəyə təsir | Qiymət |
|---|---|---|---|
| **A. Axında** | `updater.py` hər xəbərin şəkli üçün `h`-ı `first.json`/`latest.json`-a yazır (məs. `"ih":"9f3c1a7b2e4d6f80"`). Sayt yalnız sətri birləşdirir. | `first.json.gz`: 189 sətir × ~22 bayt ≈ 4 KB xam, **~1,7 KB gzip** (hex pis sıxılır). Büdcə 80 000, indi 73 441: sığır. | Brauzerdə heş kodu yoxdur. Sahə yoxdursa köhnə yol işləyir. iOS/Android da sahəni oxuyur. |
| B. Brauzerdə | Sinxron 64 bitlik heş (FNV-1a) `app.js` `sized()`-da | `app.min.js`: ~250–350 bayt. **Büdcə 170 000, indi 169 957: 43 bayt yer var**, sahibin büdcə qərarı və ya başqa yerdən qənaət lazımdır. | Data dəyişmir, amma heş üç yerdə (sayt, iOS, Android) eyni olmalıdır. |

**Önəri: A.** `app.js`-də dəyişiklik yenə lazımdır (yeni host + aşağıdakı yaş qaydası, ~120–180 bayt). Bu da `app.min.js` büdcəsini keçir: ya sahibin qərarı (`docs/qirmizi-xetler.md` «Büdcə cədvəli», tarix və səbəblə), ya da eyni PR-da bərabər qənaət.

Worker dəyişikliyi: R2-yə yazanda həm `v1/<sha256>` (indiki Worker oxuyur), həm `v2/<en>/<h>.webp` yazılır (`httpMetadata.cacheControl: public, max-age=31536000, immutable`). `v1` 30 gündən sonra öz qaydası ilə silinir. Keçid bitəndə yalnız `v2` qalır.

## 4. Sayt ünvanı necə tapır və olmayan şəkil

Sayt R2-də nəyin olduğunu bilmir. Hər şəkli əvvəl R2-dən istəsə, təzə şəkildə R2-nin 404-ü bir gediş-gəliş itirər (~30–300 ms). Qayda **yaşa görə** seçilir:

- Xəbər **≥ 5 dəqiqəlik**dirsə: `r2.8ulduz.az/v2/<en>/<h>.webp`. İsitmə (`sekil-isit.cjs`, `isit_loop`) `first.json` dəyişəndən ≤ 20 s sonra ilk ekranı və video posterlərini R2-yə yazır. Qalan şəkilləri ilk oxucu Worker ilə yazır.
- Xəbər **< 5 dəqiqəlik**dirsə: indiki kimi `img.8ulduz.az` (Worker) — şəkil orada R2-yə düşür.
- **Ehtiyat zənciri** (indiki `imgFail`/`viaWsrv`-in önünə bir addım): R2 404/xəta → eyni sorğu `img.8ulduz.az` → wsrv.nl → orijinal.
- `imgBad` sayğacı R2 üçün də işləyir: iki xətadan sonra bu ziyarətdə R2 atlanır.
- R2-nin 404-ü keşlənmir. Free planda məcburi Edge TTL ən azı 2 saatdır, 404-ü keşləmək şəkli 2 saat «yoxdur» saxlayar.

`tests/fixtures/ucuncu-terefler.json`-a `r2.8ulduz.az` yazılır: `vaxt: "açılış"`, `yonlendirir: false`. Public bucket yönləndirmir, bfcache saxlanır. `index.html`-də `preconnect` əlavə olunmur, bağlantı eyni Cloudflare IP-ləri ilə bölüşülə bilər. Bunu ölçmək lazımdır.

## 5. Sui-istifadə

- **Açıq proksi yoxdur:** public bucket yalnız mövcud obyektləri oxumağa verir. Yazmaq, başqa ünvanı çəkmək olmaz. Bu, Worker-dən daha dar səthdir.
- **Başqa saytın şəkillərimizi işlətməsi:** çıxış pulsuzdur, keş vuruşu B əməliyyatı deyil, keş qaçışı B-dir (ayda 10 milyon pulsuz).
- **Risk: təsadüfi açarlarla keşsiz sorğu axını.** Olmayan obyekt də B əməliyyatıdır, R2-də xərc həddi yoxdur. Ayda 10 milyondan sonra $0,36 / milyon. Qorunma pulsuz alətlərlədir:
  - WAF → **Rate limiting rule** (Free planda 1 qayda, 10 saniyəlik pəncərə), `r2.8ulduz.az` üçün IP başına məsələn 200 sorğu / 10 s;
  - R2 → Settings → **r2.dev** ünvanı söndürülü qalır, yalnız custom domain olur;
  - R2 **büdcə xəbərdarlığı** (məs. $0,01) — xəbər verir, dayandırmır.
- Sahibin «pullu heç nə olmasın» şərti bu riski sıfıra endirmir, yalnız kiçildir. Sahib bunu bilərək qərar verməlidir.

## 6. Mərhələlər

1. **Worker (kod, PR):** `v2` açarını da yazır. Yayım sahibin addımıdır (`docs/img-worker.md`).
2. **Axın (kod, PR):** `first.json`/`latest.json`-a `ih`. Büdcə yoxlanır (`tests/budce.json` `first.json.gz`).
3. **Sahib, panel:** R2 → `8ulduz-sekil` → Settings → **Custom Domains** → `r2.8ulduz.az` (Cloudflare DNS qeydini özü yaradır, proksili). **Public access: r2.dev söndürülü.** WAF rate limiting qaydası. Büdcə xəbərdarlığı.
4. **Yoxlama:** `curl -sI https://r2.8ulduz.az/v2/360/<h>.webp` iki dəfə → `200`, `content-type: image/webp`, ikincidə `cf-cache-status: HIT`. Olmayan açar → `404`.
5. **Sayt (kod, PR, bayraqla):** yaş qaydası və ehtiyat zənciri. Əvvəl yalnız «Son xəbərlər» kartları, sonra hamısı. Ölçülür: `speed.cjs --ab`, sürət yoxlama siyahısı (AGENTS.md).
6. **iOS/Android:** eyni qayda, eyni `ih` sahəsi.
7. **Müşahidə (1 həftə):** Workers sorğuları/gün, R2 A/B əməliyyatları, 404 nisbəti (R2 analitikası).

Geri qaytarma: sayt bayrağı söndürülür və hamı yenə `img.8ulduz.az`-a gedir. Custom domain qala bilər.

## 7. Təxmini qazanc

Fərziyyə (ölçülməyib, sınaqda təsdiqlənməlidir): oxucunun gördüyü şəkillərin çoxu 5 dəqiqədən köhnə xəbərlərindir. Lentdə 189 sətir var, yeni xəbər dəqiqədə ~1–3-dür, ona görə ≥ 85–90% gözlənilir.

| Gündə oxucu şəkli | İndi Worker (hamısı) | R2 ilə Worker (~10–15%) |
|---|---|---|
| 30 000 | 30 000 | 3 000–4 500 |
| 100 000 | **100 000 (hədd dolur)** | 10 000–15 000 |
| 300 000 | mümkün deyil | 30 000–45 000 |

Sürət: GYD keşindən R2 cavabı təxminən indiki Worker keş vuruşu qədərdir (~30 ms) və Worker işə düşmür. Keşsiz R2 Bakıdan 200–340 ms-dir, bu da indiki R2 vuruşu ilə eynidir (2026-11-29 ölçüsü). Qazanc sürətdə yox, həddə və dayanıqlığadır: hədd dolanda R2 yolu işləməyə davam edir, 1027-də yalnız təzə şəkillər wsrv.nl-ə düşür.
