// Saytın öz yazılarının tərcüməsi. Yalnız Azərbaycan dilindən başqa dil seçiləndə yüklənir: Azərbaycan dilində giriş bu faylı görmür (3-cü qırmızı xətt).
// Xəbər mətni tərcümə olunmur. Yazı lüğətdə tam uyğun gəlməlidir, ona görə xəbər başlığına toxunmur.
const MON = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avqust", "sentyabr", "oktyabr", "noyabr", "dekabr"];
const DAYS = { "bazar ertəsi": 0, "çərşənbə axşamı": 1, "çərşənbə": 2, "cümə axşamı": 3, "cümə": 4, "şənbə": 5, "bazar": 6 };
const monthOf = s => MON.indexOf(s.toLowerCase());
const shortOf = s => MON.findIndex(m => m.slice(0, 3) === s);
const ATTRS = ["title", "aria-label", "placeholder"];
const SKIP = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA"]);
// Milli komandaların ölkə adları (data/milli-menyu.json) -> ISO kodu; ad brauzerin öz siyahısından (Intl.DisplayNames, CLDR) gəlir.
// Futbolda başqa yazılanlar (Uels, Konqo DR, Fələstin…) lüğətdədir, lüğət birinci yoxlanır. Yeni komandanın kodunu bura yazın.
const REGION = Object.fromEntries("Meksika:MX|Çexiya:CZ|İsveçrə:CH|Kanada:CA|Bosniya və Herseqovina:BA|Qətər:QA|Mərakeş:MA|Haiti:HT|Avstraliya:AU|Paraqvay:PY|Ekvador:EC|Kürasao:CW|Yaponiya:JP|İsveç:SE|Tunis:TN|Misir:EG|İran:IR|Yeni Zelandiya:NZ|Kabo-Verde:CV|Uruqvay:UY|Səudiyyə Ərəbistanı:SA|Norveç:NO|Seneqal:SN|İraq:IQ|Argentina:AR|Avstriya:AT|Əlcəzair:DZ|İordaniya:JO|Kolumbiya:CO|Özbəkistan:UZ|Xorvatiya:HR|Qana:GH|Panama:PA|Yunanıstan:GR|Serbiya:RS|Danimarka:DK|Sloveniya:SI|Şimali Makedoniya:MK|Macarıstan:HU|Ukrayna:UA|Gürcüstan:GE|Kosovo:XK|İrlandiya:IE|İsrail:IL|Polşa:PL|Rumıniya:RO|Albaniya:AL|Belarus:BY|Finlandiya:FI|San-Marino:SM|Monteneqro:ME|Kipr:CY|Ermənistan:AM|Latviya:LV|Slovakiya:SK|Farer adaları:FO|Moldova:MD|Qazaxıstan:KZ|İslandiya:IS|Estoniya:EE|Bolqarıstan:BG|Lüksemburq:LU|Malta:MT|Cəbəllütariq:GI|Andorra:AD|Litva:LT|Lixtenşteyn:LI|Küveyt:KW|Oman:OM|Bəhreyn:BH|Şimali Koreya:KP|Suriya:SY|Qırğızıstan:KG|Çin:CN|Tacikistan:TJ|Sinqapur:SG|BƏƏ:AE|Vyetnam:VN|Yəmən:YE|Tailand:TH|İndoneziya:ID|Qabon:GA|Niger:NE|Lesoto:LS|Anqola:AO|Malavi:MW|Cənubi Sudan:SS|Qambiya:GM|Somali:SO|Qvineya:GN|Keniya:KE|Eritreya:ER|Zimbabve:ZW|Ekvatorial Qvineya:GQ|Syerra-Leone:SL|Benin:BJ|Burkina-Faso:BF|Mavritaniya:MR|Mərkəzi Afrika Respublikası:CF|Kamerun:CM|Komor adaları:KM|Namibiya:NA|Uqanda:UG|Botsvana:BW|Liviya:LY|Zambiya:ZM|Toqo:TG|Burundi:BI|Mozambik:MZ|Sudan:SD|Efiopiya:ET|Ruanda:RW|Mali:ML|Liberiya:LR|Qvineya-Bisau:GW|Nigeriya:NG|Madaqaskar:MG|Tanzaniya:TZ|Çad:TD|Dominikan Respublikası:DO|Kosta-Rika:CR|Trinidad və Tobaqo:TT|Nikaraqua:NI|Qvatemala:GT|Yamayka:JM|Surinam:SR|Honduras:HN|Martinika:MQ|Salvador:SV|Qayana:GY|Puerto-Riko:PR|Kayman adaları:KY|Dominika:DM|Barbados:BB|Kuba:CU|Sent-Lüsiya:LC|Qvadelupa:GP|Bermud adaları:BM|Sent-Kits və Nevis:KN|Qrenada:GD|Sent-Vinsent və Qrenadinlər:VC|Fransız Qvianası:GF|Beliz:BZ|Sint-Marten:SX|Monserrat:MS|Törks və Kaykos adaları:TC|Britaniya Virgin adaları:VG|Antiqua və Barbuda:AG|Aruba:AW|Angilya:AI|Sen-Marten:MF|ABŞ Virgin adaları:VI|Baham adaları:BS".split("|").map(x => x.split(":")));

export function makeTr(lang, code) {
  // Lüğət prototipsiz: «constructor», «valueOf» kimi söz Object.prototype-dən «tərcümə» tapırdı («F1: constructor» → «F1: function Object() {…}»).
  const { t, mon, monN, mon3, days } = lang, w = Object.assign(Object.create(null), lang.w);
  let names = null;
  try { if (code && globalThis.Intl?.DisplayNames) names = new Intl.DisplayNames([code], { type: "region" }); } catch {}
  const out = new Set(Object.values(w));
  const seen = new Map();
  const put = (tpl, ...parts) => parts.reduce((s, p, i) => s.replace(`$${i + 1}`, p), tpl);
  const distance = (n, unit, approx) => {
    const value = (code === "en" ? n.replace(",", ".") : n.replace(".", ",")) + " " + w[unit.toLowerCase()];
    return approx ? put(t.approx, value) : value;
  };
  const RULES = [
    [/^(\d+) dəqiqə əvvəl$/, m => put(t.min, m[1])],
    // Telefonda qısa yazı (app.js ago) və namaza qalan vaxt (app.js prayLeft): sahib, 2026-11-08 «XX dəq əvvəl dil dəyişmir».
    [/^(\d+) dəq əvvəl$/, m => put(t.minS, m[1])],
    [/^(\d+) saat (\d+) dəq$/, m => put(t.hm, m[1], m[2])],
    [/^(\d+) dəq$/, m => put(t.mins, m[1])],
    // Tıxac-İndi. Rayonun tıxac və ləng hərəkət məsafələri eyni mətn düyünündə ola bilər.
    [/^(təxm[iİ]nən )?(\d+(?:[,.]\d+)?) (k?m) boyunca t[ıI]xac var(?:\. (\d+(?:[,.]\d+)?) (k?m) boyunca hərəkət ləngd[iİ]r)?$/iu,
      m => put(t.jam, distance(m[2], m[3], m[1])) + (m[4] ? ". " + put(t.slow, distance(m[4], m[5])) : "")],
    [/^(\d+(?:[,.]\d+)?) (k?m) boyunca hərəkət ləngdir$/, m => put(t.slow, distance(m[1], m[2]))],
    [/^(təxm[iİ]nən )?(\d+(?:[,.]\d+)?) (k?m) t[ıI]xac$/iu, m => put(t.jamLength, distance(m[2], m[3], m[1]))],
    [/^(\d+) m-dən az tıxac$/, m => put(t.jamLength, put(t.under, distance(m[1], "m")))],
    [/^([^.]+)\. (Tıxacın uzunluğu 0–50 m arasındadır|\d+ m-dən az tıxac|\d+(?:[,.]\d+)? k?m boyunca hərəkət ləngdir)$/,
      m => w[m[1]] ? w[m[1]] + ". " + tr(m[2]).replace(/^./, c => c.toUpperCase()) : null],
    [/^([^·]+) · ((?:şəhərdən çıxış|şəhərə doğru) · \d+ dəq gecikmə(?: · .+)?)$/, m => m[1] + " · " + tr(m[2])],
    [/^(\d+) dəq gecikmə$/, m => put(t.delay, m[1])],
    [/^adətən (\d+) dəq$/, m => put(t.usual, m[1])],
    [/^(Digər marşrutlar|Digər küçələr) \((\d+)\)$/, m => w[m[1]] + " (" + m[2] + ")"],
    [/^(Abşeron|Binəqədi|Nərimanov|Nizami|Xətai|Səbail|Qaradağ|Yasamal|Nəsimi|Sabunçu|Xəzər|Suraxanı) rayonu$/, m => put(t.district, tr(m[1]))],
    [/^(\d+) saat$/, m => put(t.hrs, m[1])],
    [/^(\d+) saat əvvəl$/, m => put(t.hour, m[1])],
    [/^(\d+) gün əvvəl$/, m => put(t.day, m[1])],
    [/^(\d+) mənbə$/, m => put(t.src, m[1])],
    [/^(\d+) xəbər$/, m => put(t.count, m[1])],
    [/^(\d+) yeni xəbər$/, m => put(t.fresh, m[1])],
    [/^(\d{1,2}) ([\p{L}-]+)$/u, m => w[m[2]] ? m[1] + " " + w[m[2]] : null],
    [/^Daha çox \((\d+)\)$/, m => put(t.more, m[1])],
    [/^Bütün mənbələr \((\d+)\)$/, m => put(t.allSrc, m[1])],
    [/^Səhifə (\d+)$/, m => put(t.page, m[1])],
    [/^(.+) haqqında son 5 gündə xəbər tapılmadı$/, m => put(t.noTeamNews, m[1])],
    [/^Hazırda (\d+) mənbə izlənilir\. Hər lentin vəziyyətini$/, m => put(t.tracked, m[1])],
    [/^(.+): (\d+) oyun, (\d+) Q · (\d+) H · (\d+) M, qol (.+)$/, m => put(t.form, tr(m[1]), m[2], m[3], m[4], m[5], m[6])],
    [/^(\d{4}) 8ulduz\. Bütün xəbər mətnlərinin hüququ müvafiq mənbələrə aiddir$/, m => put(t.copy, m[1])],
    [/^(\d+)-[cç][iıuü] tur$/, m => put(t.round, m[1])],
    [/^(\d+)-[cç][iıuü] yer$/, m => put(t.place, m[1])],
    [/^(\d+)-[cç][iıuü] mərhələ$/, m => put(t.stage, m[1])],
    [/^yoxlanıb (.+)$/, m => put(t.checked, tr(m[1]))],
    [/^(.+) oyunları hələ əlavə olunmayıb$/, m => put(t.noGames, tr(m[1]))],
    [/^(\d{1,2}) (\p{L}+) oyunlarına qədər$/u, m => monthOf(m[2]) < 0 ? null : put(t.until, `${m[1]} ${mon[monthOf(m[2])]}`)],
    [/^(\p{L}+(?: \p{L}+)?), (\d{1,2}) (\p{L}+) (\d{4})$/u, m => { const k = m[1].toLowerCase(), d = Object.hasOwn(DAYS, k) ? DAYS[k] : undefined, i = monthOf(m[3]); return d === undefined || i < 0 ? null : `${days[d]}, ${m[2]} ${mon[i]} ${m[4]}`; }],
    [/^(\d{1,2}) (\p{L}+)( \d{4})?$/u, m => monthOf(m[2]) < 0 ? null : `${m[1]} ${mon[monthOf(m[2])]}${m[3] || ""}`],
    [/^(\d{1,2}) (\p{L}{3})(, \d{1,2}:\d{2})?$/u, m => shortOf(m[2]) < 0 ? null : `${m[1]} ${mon3[shortOf(m[2])]}${m[3] || ""}`],
    [/^(\p{L}+) (\d{4})$/u, m => monthOf(m[1]) < 0 ? null : `${monN[monthOf(m[1])]} ${m[2]}`],
    // İdmanın milli yarışları (sahib, 2026-11-08: «İdmanın alt bölmələri AZ-dakı kimi deyil»): «Dünya Çempionatı 2026»,
    // «Afrika Millətlər Kuboku 2027: seçmə», «Millətlər Liqası A», «Qrup C». Yarışın adı lüğətdən tam uyğun gəlməlidir.
    [/^(.+?) (\d{4})(: seçmə)?$/, m => w[m[1]] ? `${w[m[1]]} ${m[2]}${m[3] ? ": " + w["seçmə"] : ""}` : null],
    [/^(.+?) ([A-D])$/, m => w[m[1]] ? `${w[m[1]]} ${m[2]}` : null],
    [/^Qrup ([A-Z]|\d{1,2})$/, m => put(t.group, m[1])],
  ];
  const core = s => {
    if (w[s] !== undefined) return w[s];
    if (names && Object.hasOwn(REGION, s)) { const r = names.of(REGION[s]); if (r && r !== REGION[s]) return r; }
    for (const [rx, fn] of RULES) {
      const m = s.match(rx);
      const r = m && fn(m);
      if (r) return r;
    }
    // Birləşmiş yazı: «Namaz · Bakı», «Yeniləndi: indicə», «Bakı, Sumqayıt».
    // Tərcümə olunmayan hissə yalnız ad ola bilər — hər sözü böyük hərflə və ya rəqəmlə başlayır («AMB», «12:05», «Misli Premier League»):
    // kiçik hərfli sözü olan tərcüməsiz hissə xəbər mətnidir. Əvvəl bir hissə tanınan kimi qalanı olduğu kimi birləşdirilirdi:
    // «Prezident: yeni sərəncam» → «President: yeni sərəncam», «Bakı, Gəncə və Sumqayıtda…» → «Baku, Gəncə…» (audit 2026-11-29).
    for (const sep of [" — ", " · ", ": ", ", "]) {
      if (!s.includes(sep)) continue;
      const parts = s.split(sep), done = parts.map(tr);
      if (done.some((p, i) => p !== parts[i]) && done.every((p, i) => p !== parts[i] || !/(?:^|\s)\p{Ll}/u.test(p))) return done.join(sep);
    }
    return null;
  };
  function tr(text) {
    if (seen.has(text)) return seen.get(text);
    let res = text;
    if (!out.has(text)) {
      const m = text.match(/^([^\p{L}\p{N}«]*)(.*?)([^\p{L}\p{N})]*)$/su);
      const got = w[text] !== undefined ? w[text] : m && m[2] ? core(m[2]) : null;
      if (got !== null && got !== undefined) res = w[text] !== undefined ? got : m[1] + got + m[3];
    }
    if (seen.size < 5000) seen.set(text, res);
    return res;
  }
  return tr;
}

// Xəbər başlığının yerləri (app.js: kart, slayd, Zuğulba kartı, son dəqiqə zolağı, foto zolağı, xəbər səhifəsi): mətn tərcümə olunmur.
// Başlığın içindəki sayt yazısı (.tag: «Birinci xanım») istisnadır. html-in öz lang atributu sayılmır.
const NEWS = ".card-hit,.hero-main h2,.pcard .t,#ticker a,.phrow span,.article-detail h1,[lang]:not(html)";
const news = n => { const p = n.parentNode; return !!p?.closest?.(NEWS) && !p.matches(".tag"); };
export function translateTree(root, tr) {
  const doc = root.ownerDocument || root;
  if (root.nodeType === 3) return news(root) ? undefined : textNode(root, tr);
  if (root.nodeType === 1 && SKIP.has(root.tagName)) return;
  const walker = doc.createTreeWalker(root, 4);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) if (!SKIP.has(n.parentNode?.tagName) && !news(n)) textNode(n, tr);
  if (root.nodeType === 1) attrs(root, tr);
  root.querySelectorAll?.("[title],[aria-label],[placeholder]").forEach(el => attrs(el, tr));
  root.querySelectorAll?.("template").forEach(el => translateTree(el.content, tr));
}
function textNode(n, tr) {
  const v = n.nodeValue, m = v.match(/^(\s*)([\s\S]*?)(\s*)$/);
  if (!m[2]) return;
  const r = tr(m[2].replace(/\s+/g, " "));
  if (r !== m[2] && r !== m[2].replace(/\s+/g, " ")) n.nodeValue = m[1] + r + m[3];
}
function attrs(el, tr) {
  for (const a of ATTRS) {
    const v = el.getAttribute(a);
    if (v) { const r = tr(v); if (r !== v) el.setAttribute(a, r); }
  }
}
// Bu dildə xəbəri olmayan bölmənin keçidi gizlənir. İdman bütün dillərdədir.
export function emptySections(articles, code) {
  const all = new Set(), mine = new Set();
  for (const a of articles || []) {
    all.add(a.category);
    if ((a.lang ?? "az") === code) mine.add(a.category);
  }
  all.delete("idman");
  return [...all].filter(c => !mine.has(c));
}

export async function startDil(S, code) {
  const { default: lang } = await import(`./dil-${code}.js`);
  const tr = makeTr(lang, code);
  let from, empty = [];
  const hide = () => {
    if (from !== S.data?.articles) { from = S.data?.articles; empty = emptySections(from, code); }
    // Bölmə keçidləri əsl ünvandır (/bolme/<ad>/); köhnə «#/bolme/» seçicisi heç nə tapmırdı və boş bölmələr gizlənmirdi.
    document.querySelectorAll('a[href^="/bolme/"]').forEach(a => { a.style.display = empty.includes(a.getAttribute("href").slice(7).split(/[/?#]/)[0]) ? "none" : ""; });
  };
  document.documentElement.lang = code;
  S.tr = root => translateTree(root, tr);
  const ask = window.confirm.bind(window);
  window.confirm = text => ask(tr(String(text)));
  translateTree(document.documentElement, tr);
  hide();
  new MutationObserver(list => {
    for (const m of list) {
      if (m.type === "attributes") attrs(m.target, tr);
      else if (m.type === "characterData") textNode(m.target, tr);
      else m.addedNodes.forEach(n => translateTree(n, tr));
    }
    hide();
  }).observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}
