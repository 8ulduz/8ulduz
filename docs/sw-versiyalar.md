# `sw.js` versiya qeydləri

Bu siyahı əvvəl `sw.js`-in `VERSION` sətrində şərh kimi dururdu (7,8 KB) və hər oxucunun brauzeri onu faylla birlikdə endirirdi.
2026-11-13-də (sahib: «hədd artırılmır, artıq olan silinir, yer boşaldılsın») buraya köçürüldü: `sw.js` gzip büdcəsi 9 000 baytdır.
Yeni versiya artıranda qeydi bu faylın **başına** yazın; `sw.js`-də yalnız `const VERSION = "vNNN";` dəyişir.
- v189 — «Dinlə» server axını ilk cümlədən başlayır; yeni xəbərin səsi dərc anında isidilir. dinle.js keşi yenilənsin.
- v188 — «Dinlə» səs serveri dinle.v-z-muradov.workers.dev ünvanına keçdi (Azure açarı olmadan Edge Babək). config.js keşi yenilənsin.
- v187 — «Dinlə» Azərbaycan xəbərini türk səsi ilə oxumur; səs serveri Azure alınmasa Edge Babək verir. Köhnə dinle.js keşi yenilənsin.
- v186 — Günlük xəbər arxivi (/xeber/gun/) işçinin keşinə düşmür: JS-siz siyahıdır, keşdəki köhnə nüsxə günün yeni xəbərlərini gizlədərdi (PR 1152). Arxiv canlıda bu versiyadan əvvəl yox idi, silinəcək köhnə nüsxəsi yoxdur; versiya qayda üzrə artır (qirmizi-xetler: kod dəyişəndə `VERSION` artır), oxucunun kod keşi bir dəfə yenilənir.
- v185 — Tıxac bölməsində yol məlumatları xəritəni əvəz edir. Əvvəlki xəritə modulunun yeni menyu ilə birlikdə işləməməsi üçün kod keşi yenilənir. Xəbər keşi saxlanılır.
- v184: dəyişməyən kod yayımdan sonra yenidən endirilmir: işçi əvvəl `assets/kod.json`-u (kod faylların izləri, ~0,6 KB gzip) soruşur, izi eyni olan .js/.css/.webmanifest faylını şəbəkədən istəmir (aşağıda «Kod izləri»)
- v183: sıçramalar və şəkillər: telefonda bölmənin gec kartlarının yeri saxlanır, kart yeri 206 px; Safari-də ekranın üstündəki blok dəyişəndə səhifə yerində qalır; ilk sürüşmədən sonra şəkil 2,5 ekran qabaqdan yüklənir; açılışda dəqiqəlik lent tam lentlə paralel gəlir və «Son xəbərlər»in yeni şəkilləri dərhal istənir; video zolağında YouTube kartı telefonda özü oynamır (vlent.js)
- v182: əlaqə ünvanı info@8ulduz.az (config.js təzədən yüklənsin)
- v181: aşağı menyuda hər telefonda eyni ölçülü çəkilmiş işarələr və 12 px yazı; telefonda məzənnə kartları alçaq (yazı ölçüsü eyni)
- v180: aşağıdakı menyu saytın göy rəngindədir (tünd görünüşdə fondan açıq göy, işıqlı görünüşdə tünd göy), saytdan aydın seçilir
- v179: namaz, hava və çevirici pəncərələrindən və altlıqdan /bolme/namaz/, /bolme/hava/, /bolme/mezenne/ səhifələrinə keçid (PR #205)
- v178: ani tıxac xəbəri son dəqiqə zolağının altında narıncı-qırmızı zolaqla görünür (2 saat, ✕ ilə bağlanır)
- v177: Tıxac səhifəsinin adı «Tıxac-İndi»; ölçü mətnlərindən «avtomatik» sözü çıxdı
- v176: Tıxac səhifəsində bütün Bakı: 35 marşrut, rayonlar üzrə tıxac balı, tıxaclı küçələrin sayı

- v175: «Bakıda tıxac indi»: səkkiz əsas yol, rəsmi elanlar (NİİM, BNA, DYP), pik saat bülletenləri
- v174: Tıxac səhifəsində avtomatik ölçü (Mapbox): tıxaclı küçələr və avtomatik xəbərlər, pik saatlarda 5 dəqiqədən bir
- v173: telefonda Waze xəritəsi alçaq (300–400 px, əvvəl ekran boyu)
- v172: «N yeni xəbər» artıq ekranda olan xəbəri saymır (əsas keçidi dəyişən xəbər, üst qatdan çıxan sətir; səhifə başqa yolla çəkiləndə sayğac sıfırlanır)
- v171: telefonda bölmə və Tıxac başlığı bir sətirdə, altındakı izah gizli; Namaz və hava pəncərəsi kənara toxunanda bağlanır
- v170: «Tıxac» yenə saytın səhifəsidir; telefonda da Waze xəritəsi dərhal və ekran boyu (ehtiyat: Yandex), «Waze tətbiqində aç» düyməsi
- v169: telefonda alt zolaqdakı «Tıxac» düyməsi birbaşa Waze tətbiqini açır (tətbiq yoxdursa Waze səhifəsi); kompüterdə tıxac səhifəsi qalır
- v168: telefonda yuxarı sətirdə yenə «İşıqlı/Tünd» yazısı (A−/A+ kiçik), valyuta zolağı açılışda hazır və yeniləmədə yerində qalır, «Son dəqiqə» lentində oxunan xəbər itmir, «N yeni xəbər» yalnız seçilmiş dili sayır
- v167: telefonda xəbərin vaxtı, mənbə adı və «N mənbə» yazısı 13px (əvvəl 16px); düymələr dəyişmir
- v166: telefonda siyahı və Zuğulba şəkillərinin hündürlüyü yenə yazıya bağlıdır (3 sətir), eni də onunla böyüyür ki, şəkil yanlardan az kəsilsin
- v165: telefonda Zuğulba kartı başlıq + iki meta sətrinə sığır (böyük şriftdə kəsilirdi), məzənnə adları xanaya sığır, «Rəsmi sosial hesablar»da artıq ▶ işarəsi yoxdur
- v164: standart şrift əvvəlki «A+ iki klik» ölçüsüdür (pillələr 0–6, standart 4); 36 saatdan köhnə saxlanmış nüsxə əvəzinə əvvəl təzəsi (2,5 s gözləmə)
- v163: «/haqqinda» (sonda «/» yox) açılır
- v162: Dinlə xarici dilli xəbərin də tam mətnini istəyir
- v161: ölçmədə başlıq etiketsiz
- v160: xəbər keçidi ayrıca ölçülür (news_outbound_click)
- v159: /bolme/ və /xeber/ həqiqi keçid (Google)
- v158: idarə paneli işçidən keçmir
- v157: ☰ fonsuz, sağda iki sətir hündürlüyündə
- v156: ☰ ortada
- v155: «Son xəbərlər» əvvəlki görünüşdə; ana səhifənin bölmə sıralarında (Gündəm…) kartlar eyni hündürlükdə, qısa başlıqda şəkil uzanır
- v154: «Günün 10 əsas xəbəri» zolağı yazı enində
- v153: telefonda kartda başlığa 4 sətir, şəkil kartın hündürlüyündə
- v152: «Dinlə» başlıqdakı «- Video», «(FOTO)» kimi nişanları oxumur
- v151: «8ULDUZ-u izlə» panelində TikTok (@8ulduz.az), Android-də TikTok tətbiqində açılır
- v150: alt zolaqda 4 düymə (Bölmələr, Axtar çıxdı), ana ekrandan açılanda Gündəm və Dünya qayıdır, dar/böyük şriftli telefonda bölmə sətri sınmır, bölmə siyahısında kartlar eyni hündürlükdə, «Haqqımızda» yeni mətn
- v149: telefonda «📲 Ana ekrana» ən solda, «Son dəqiqə» lenti hündür və yazısı böyük, «İzlə» paneli Instagram/Facebook/X/YouTube/LinkedIn-i Android-də öz tətbiqində açır
- v148: telefonda «📲 Ana ekrana» sətirdə həmişə görünür (Gündəm və Dünya ☰-də), brauzer təklif verməyəndə əllə əlavə etmə yolu (ana-ekran.js)
- v147: keçidlər — ana səhifə qayıdışda saxlanmış DOM-dan, axtarış mətni və bölmə hovuzu yaddaşda, keçidə toxunanda lazım olan fayl əvvəlcədən
- v146: dəqiqəlik lentdə dəyişməyən sətirlər yenidən hazırlanmır (publishNews yaddaşı; yeni sətir yenə mənbə qaydasından keçir)
- v145: kompüterdə slayderin ilk şəkli bir dəfə yüklənir (hazır 640 saxlanır, 800 ilə əvəz olunmur)
- v144: paylaşma siyahısı 256 hissə (bir keçid ~8 KB gzip, əvvəl 32 hissə ~54 KB; köhnə bölgülü fayl görünəndə köhnə hissəyə də baxır)
- v143: paylaşma ünvanı www.8ulduz.az (köhnə x. işləyir); sayt məlumatı CDN nüsxəsindən — dəqiqəlik ?t= açarı yoxdur, yalnız əllə yeniləmədə r= (sahib, 2026-11-09)
- v142: sürət — məlumat keşi yayımdan sonra silinmir (adı versiyasız «8ulduz-data»), işçi ilk ekrandan sonra qurulur (tam lenti gözləmir), ilkin keşdə yalnız ilk açılış faylları (ikonlar və og şəkli yox), «shell-updated» lent ekrandadırsa gözdən itəndə
- v141: 9 Noyabr Dövlət Bayrağı Günü təbriki (bayram.js, bayram-bayraq.webp)
- v140: rəsmi hesabların YouTube yazıları (Mehriban Əliyeva, Prezident) dəqiqəlik kanaldan, yalnız yeni yazı olanda çəkilir
- v139: «Telegram-da izlə» saytın dilində, bot o dildə yazır və o dildəki xəbərləri göndərir
- v138: «Günün 10 əsas xəbəri» saytın dilində, başqa dildə bot həmin dildə göndərir
- v137: idmanın milli yarışları, qrupları və ölkə adları saytın dilində
- v136: «5 dəq əvvəl» və namaza qalan vaxt saytın dilində
- v135: işıqlı temada telefonda slayderin «Dinlə» və «N mənbə» düyməsi görünür
- v134: «Dinlə» saytın dilində (yazı) və xəbərin dilində (cihazın o dildəki səsi)
- v133: paylaşma keçidi x.8ulduz.az (og səhifəsi hər dəqiqə: təzə xəbərdə və telefonun sistem pəncərəsində də)
- v132: oxucuya kiçildilmiş kod gedir (assets/app.min.js, mənbə app.js; ilkin keşdə yalnız kiçik nüsxə)
- v131: videolarda «Paylaş» (saytın keçidi, ?v= ilə video birinci), video xəbərdə Dinlə/Paylaş
- v130: ana səhifə bölmələri «N mənbə»li xəbərdə dağılmır (başlıq bölmədən çıxırdı)
- v129: telefonda siyahı TASS kimi (Son xəbərlər, bölmələr): qutusuz, başlıq solda, şəkil sağda başlıq hündürlüyündə, ☆ düymələrin yanında
- v128: «Dinlə» basılan xəbər bitəndə dayanır (növbətiyə keçmir)
- v127: «Dinlə» hazır səsi 4 dəqiqəyədək gözləyir (səs ~1 dəqiqəyə hazır olur)
- v126: Zuğulba kartında «Dinlə» şəklin altında (hər ekranda); dar yerdə «Dinlə»+«Paylaş» birlikdə alt sətrə keçir
- v125: Zuğulba kartında «Dinlə» enə uzanmır (küncdə, telefonda şəklin altında)
- v124: «Dinlə» gözləyəndə «Səs hazırlanır…» qalır, cihazda Azərbaycan səsi varsa dərhal oxuyur
- v123: «Dinlə» Babək serveri qoşuldu (dinle.8ulduz-az.workers.dev): hazır səs basılan anda
- v122: «Dinlə» dinle serverinə hazır (hazır səs / Azure Babək, gözləmə)
- v121: «Dinlə» SARA serverinə hazır (sesServer boş olanda dəyişiklik yoxdur)
- v120: «Dinlə» hazır səs yoxdursa tam mətn serverdən (sesWorker)
- v119: hazır səs siyahısı dəqiqədə bir
- v118: «Dinlə» pəncərəsiz: düymə özü «■ Bitir» olur, ikinci basış bitirir
- v117: «Dinlə» tam səsi olmayan xəbərdə «qısa oxunur» deyir
- v116: paylaşılan xəbər tam lenti gözləmədən çəkilir (lent sonra)
- v115: paylaşılan xəbər lenti gözləmədən dərhal çəkilir
- v114: səslə axtarış modulu açılışdan 3 s sonra (xəbərlərlə yarışmır)
- v113: «Dinlə» ikinci basışda dayanır, slayderdə basanda slayder dayanır, mənbədən qayıdanda yer bərpa olunur
- v112: kartlarda «Dinlə» (Paylaş yanında), telefonda «dəq», paylaşılan keçid xəbəri gözləmədən açır
- v111: «Dinlə» zəif internetdə səs faylını 20 s gözləyir
- v110: «Dinlə» səssiz klipin gecikən siqnalı xəbəri bitirmir
- v109: «Dinlə» xəbərin tam mətni, Edge Babək səsi (8ulduz/ses reposu), «Növbəti» əvvəl hazır səsli xəbərə
- v108: «Dinlə» hazır təbii Azərbaycan səsi (ses budağı), türk səsində ə/x/q düzgün, sürət seçimi
- v107: ilkin keşdə yalnız ilk açılış faylları (tənbəl modullar lazım olanda)
- v106: «🔊 Dinlə» xəbər səhifəsində (assets/dinle.js; Azərbaycan səsi, yoxdursa türk)
- v105: sosial yazı paylaşımında «İlham Əliyev: …» / «Mehriban Əliyeva: …»
- v104: 8 Noyabr Zəfər Günü təbriki (assets/bayram.js, yalnız günündə)
- v103: xəbər ünvanında saat (?h=), saatsız köhnə keçid idx ilə arxivdən
- v102: mövzu mətni sürətli (Transfer/Futbol ilk açılış ~35% tez)
- v101: köhnə keçid arxivdən gəlir, lent arada yüklənsə də
- v100: paylaşma keçidində xəbərin saatı (?h=), köhnə keçid arxiv budağından açılır
- v99: köhnə paylaşma keçidi 30 günlük xəbər səhifəsinə, səhifə xəbərin sətrini özündə gətirir
- v98: xəbərin sonunda və izlə pəncərəsində Telegram mövzu düyməsi
- v97: axtarışda «Telegram-da izlə» (istənilən mövzu)
- v96: klub səhifəsində «Telegram-da izlə»
- v95: «Telegram-da izlə» düyməsi (@sekkizulduz_xeber_bot)
- v67: #/bolme/bolgeler?m=Quba keçidi mövzunu açır (rayon/idman səhifələri); v66: GA4 yüngül göndərici (assets/ga.js, sayt açılandan sonra); v65: ilk açılış telefonun rejimi ilə (seçim yoxdursa); v64: 3 rəng (göy, qızılı, qırmızı), açıq rejim ağımtıl, telefonda valyutada faiz yerinə ox; v63: telefonda məzənnə zolağının əvvəlki dörd kartlı formatı qaytarıldı (rənglər qalır); v62: telefonda bir sətir bölmə (Son dəqiqə, Gündəm, İdman, Zuğulba) və ☰ — bütün bölmələr aşağıdan siyahı ilə; v61: telefonda məzənnə zolağında 3 kart (qiymət tam) və › düyməsi, qızıl/gümüş/neft öz rəngində; v60 və əvvəlkilər: git tarixçəsində

## Xəbər səhifələri (kod keşində son 40; 2026-11-29, versiya artmır)

Açılan hər naviqasiya səhifəsi kod keşinə (`8ulduz-static-vNNN`) yazılır ki, təkrar açılış şəbəkəni gözləməsin. Keş yalnız `VERSION` dəyişəndə silinir; kod izləri (v184) ilə versiya nadir artır (əvvəl ayda ~180 dəfə idi), ona görə Google-dan və paylaşımdan açılan hər `xeber/<id>/` səhifəsi (~9 KB) əbədi qalırdı: gündə 20 xəbər açan oxucuda ayda ~5 MB. Brauzer yer azalanda saytın bütün yaddaşını (lent keşi, seçilmişlər) birlikdə silir.

İndi `cachedShell` xəbər səhifəsini saxlayandan sonra (`trimPages`) keşdə yalnız son 40 xəbər səhifəsini qoyur, ən köhnələri silir (`cache.keys()` yazılma sırası ilədir; yenidən açılan səhifə sona keçir). Qabıq (`./`), kod faylları, bölmə və xidmət səhifələri toxunulmur. İş arxa plandadır (`event.waitUntil`), cavabı gözlətmir. `VERSION` qəsdən artmır: artsa hər oxucu qabığı bir dəfə yenidən endirərdi; köhnə səhifələr ilk xəbər açılışında özü azalır.

Yoxlama: `tests/browser-logic.test.cjs` («the code cache keeps only the newest 40 story pages»).

## Kod izləri (`assets/kod.json`, v184)

**Problem.** GitHub Pages hər yayımda bütün faylların ETag-ını yayım id-sindən qurur (`"6b09839d-2978b"`), baytlar eyni qalsa da. Botlar main-ə 7–13 dəqiqədən bir yazır, yəni demək olar hər təkrar açılış yayımdan sonradır. İşçinin arxa yoxlaması (`cachedShell`) kod faylını `cache: "no-cache"` ilə soruşurdu və 304 əvəzinə tam 200 alırdı: app.min.js 62 KB, app.css 23 KB, content-policy.js 4 KB, config.js 1 KB, sonra açılan tənbəl modullar (vlent.js, lent.js, assistant.js …) — ölçüdə açılış başına ~130 KB gzip, telefonda first.json, lent və şəkillərlə yarışırdı.

**Necə işləyir.**
- `node .github/kicilt/kicilt.cjs` app.min.js-dən sonra `assets/kod.json`-u da yazır (`.github/kicilt/kod.cjs`): `assets/` və `ig/` içindəki hər .js/.css və `manifest.webmanifest` üçün iz — mətnin (BOM-suz, CRLF → LF) UTF-8 baytlarının SHA-256-sı, ilk 12 bayt base64url ilə. Bir sətir — bir fayl (birləşmədə toqquşmur). `tests/kod-izi.test.cjs` fayl köhnə qalanda düşür; `check.yml` testi PR-da və main-ə hər kod yazısında işlədir.
- İşçi naviqasiyada (və saxlanmış kod faylı istənəndə) `kod.json`-u `no-cache` ilə soruşur; bir açılışın sorğuları onu 60 s bölüşür, cavab STATIC keşə yazılır. Kod faylının saxlanmış nüsxəsi əvvəlki kimi dərhal verilir. Arxada: nüsxənin izi `kod.json`-dakı ilə eynidirsə fayl şəbəkədən istənmir. Fərqlidirsə, fayl siyahıda yoxdursa, `kod.json` alınmırsa (oflayn, 404, HTML, xətalı JSON) və ya brauzerdə WebCrypto yoxdursa — əvvəlki yol: fayl `no-cache` ilə gəlir, saxlanır, .js/.css mətni dəyişibsə «shell-updated».
- 36 saat qaydası (v164) qalır. Dəyişməyən fayl artıq hər açılışda yenidən yazılmadığı üçün onun `date` başlığı köhnəlir; ona görə 36 saatdan köhnə nüsxəni son 36 saatda alınmış `kod.json` (keşdəki nüsxə, öz `date`-i ilə) təsdiqləyirsə, o təzədir və dərhal verilir. Təsdiq yoxdursa (oxucu 36 saatdan çox gəlməyib, `kod.json` yoxdur və ya başqa iz deyir) əvvəlki kimi təzəsi 2,5 s-dək gözlənilir.
- Siyahıdan kənar: `assets/content-policy.js` — idarə paneli (`assets/editorial-store.js`, «xəbəri çıxar») onu birbaşa main-ə yazır, `kicilt.cjs` işləmir; siyahıda olsaydı oxucu çıxarılmış xəbəri görməyə davam edərdi. `editorial-store.js` və `idare/` işçidən heç keçmir. index.html və digər səhifələr hər yayımda dəyişir, əvvəlki kimi hər açılışda təzələnir.
- Botlar main-ə kod yazmır (`publish_main` yalnız məlumat və səhifələr; test bunu yoxlayır). Kod `kicilt.cjs`-siz main-ə düşsə (məs. GitHub saytında əl ilə), `kod.json` köhnə qalar — `check.yml` main-də qırmızı olur. Müdafiə: 3 gündən köhnə nüsxə `kod.json` təsdiqləsə də arxada yenidən endirilir (açılış gözləmir), yəni köhnə `kod.json` oxucunu yeni koddan ən çox 3 gün ayıra bilər; bunun qiyməti hər faylın 3 gündə bir endirilməsidir (əvvəl hər açılışda).

**Brauzerin öz `sw.js` yoxlaması.** Hər naviqasiyadan sonra brauzer `sw.js`-i özü `no-cache` ilə soruşur (Service Worker spesifikasiyası, «soft update»); yayımdan sonra ETag dəyişdiyi üçün tam 200 gəlir (v184: ~7,2 KB gzip, ölçüdə açılışdan 8–19 s sonra — açılışla yarışmır). Bunu işçi dəyişə bilməz: faylı `importScripts` ilə bölmək kömək etmir — brauzer idxal olunan skriptləri də hər yoxlamada bayt-bayt tutuşdurur (`updateViaCache: "none"`). Yeganə yol `sw.js`-in özünü kiçik saxlamaqdır: uzun izahı bura yazın, faylın özünə yox.
