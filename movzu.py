"""İdman xəbərlərinin mövzu etiketləri («tp»): xəbər gələn anda serverdə yazılır (sahib, 2026-12-09: «xəbəri proqram bizim hər dəfə bir
əlavəmizlə yox, xəbər gələn anda avtomatik araşdırıb düzgün yerə göndərsin»).

Necə işləyir:
- Komandalar əl ilə yazılmır: data/futbol/index.json-dakı klub liqalarının (kubok və milli yarış deyil) bütün komandaları, adları və qısa
  adları liqa fayllarından götürülür. Liqaya yeni komanda düşəndə o, növbəti dövrədə özü lüğətə girir.
- Komandanın azərbaycanca, rusca, türkcə yazılışları yavaş dövrədə (research) Wikidata-dan tapılır və data/movzu-adlar.json-a yazılır
  (bir dəfə; dövrədə ən çox RESEARCH_MAX komanda, sürətli dövrəyə şəbəkə sorğusu yoxdur — qırmızı xətt 1).
- Sürətli dövrə yalnız faylları oxuyur (tag_rows): lüğət fayllar dəyişəndə bir dəfə qurulur, xəbər başına iş söz siyahısı üzrə bir keçiddir.
- Etiketlər: komandanın slug-ı (real-madrid, qarabag — saytdakı teamSlug ilə eyni), «transfer», «basketbol».
- Transfer: söz (transfer, трансфер, bonservis, icarə …) + idman konteksti (komanda və ya futbolçu/klub sözü). «Petrol transferi»,
  «bank transfer ücretleri» kimi xəbərdə idman konteksti yoxdur, etiket düşmür.
Etiket xəbərə yalnız mövzu əlavə edir: xəbəri lentə salmır və çıxarmır (content_policy.enforce-dan sonra da, əvvəl də eyni sətirdir).
"""
import json, os, pathlib, re, time, unicodedata, urllib.parse

ROOT = pathlib.Path(os.environ.get("UPDATER_ROOT") or pathlib.Path(__file__).parent)
NAMES_FILE = "data/movzu-adlar.json"
RESEARCH_MAX, RESEARCH_SECONDS = 25, 40

_FOLD = str.maketrans({"ə": "e", "ı": "i", "ö": "o", "ü": "u", "ğ": "g", "ş": "s", "ç": "c", "й": "и", "ё": "е", "'": "", "’": "", "`": "", "ʼ": ""})


def norm(s):
    """Saytdakı topicKey ilə eyni sadələşdirmə: kiçik hərf, ə→e, ı→i …, işarəsiz; dırnaq/apostrof atılır (Galatasaray'ın → galatasarayin)."""
    s = str(s or "").replace("İ", "i").lower().translate(_FOLD)
    s = "".join(c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c) != "Mn")
    return re.sub(r"[^\w]+", " ", s).replace("_", " ").strip()


def slug(s):
    return norm(s).replace(" ", "-")


# Şəkilçilər (azərbaycan, türk, rus): «Qarabağın», «Barselonaya», «Galatasaray'dan», «Барселоны», «Реалу». Uzundan qısaya.
_SUFFIXES = sorted({
    "in", "nin", "un", "nun", "a", "e", "i", "u", "ya", "ye", "yi", "yu", "ni", "nu", "na", "ne", "da", "de", "ta", "te", "dan", "den", "tan", "ten",
    "nda", "nde", "ndan", "nden", "la", "le", "yla", "yle", "dir", "dur", "li", "lu", "ci", "cu", "nin", "lar", "ler", "lari", "leri",
    "а", "я", "у", "ю", "е", "ом", "ем", "ой", "ей", "ы", "и", "ам", "ям", "ах", "ях", "ами", "ями", "ов", "ев"}, key=len, reverse=True)
# Ad sözündəki ümumi hissələr: «FC Barcelona», «Club Brugge KV», «Fenerbahçe SK» → əsas ad da axtarılır.
_GENERIC = {"fc", "cf", "sc", "afc", "fk", "kv", "sk", "ac", "as", "ssc", "us", "bc", "cd", "ca", "rc", "sv", "vfb", "vfl", "tsg", "fsv",
            "club", "football", "futbol", "klubu", "kulubu", "spor", "de", "del", "la", "le", "the", "of", "фк", "клуб", "бк", "pfk", "пфк"}
# Bir sözlük ad yalnız bu siyahıda deyilsə: ümumi söz və ya bir neçə klubun adıdır.
_COMMON = {"real", "inter", "city", "united", "sporting", "athletic", "atletico", "union", "national", "nacional", "olympic", "dynamo",
           "dinamo", "sport", "racing", "royal", "palace", "villa", "forest", "young", "boys", "star", "red", "rapid", "saint", "san", "santa", "west", "north", "south",
           "east", "new", "fc", "реал", "интер", "динамо", "спорт", "lens", "nice",
           "angers", "brest", "metz", "lorient", "paris", "le", "al", "fenix", "orlando", "austin", "miami", "chicago", "dallas", "houston",
           "toronto", "portland", "nashville", "charlotte", "cincinnati", "philadelphia", "columbus", "atlanta", "minnesota", "detroit",
           "denver", "boston", "phoenix", "utah", "memphis", "sacramento", "milwaukee", "cleveland", "indiana", "washington", "brooklyn"}
# Çoxmənalı ad: yalnız dırnaqda sayılır («Sabah» — «sabah» sözü; app.js-dəki quoted ilə eyni).
_QUOTED = {"sabah": "sabah", "turan": "turan-tovuz", "araz": "araz-naxcivan"}
# Başlanğıc adlar (əl ilə — Wikidata tapana qədər; saytın köhnə SPORT_TEAMS siyahısından). Yeni komanda üçün buraya yazmaq lazım deyil.
SEED = {
    "qarabag": ["qarabağ", "qarabakh", "карабах"], "neftci": ["neftçi", "neftchi", "нефтчи"], "sabah": ["sabah fk", "сабах"],
    "zire": ["zirə", "зиря"], "turan-tovuz": ["turan tovuz", "туран товуз"], "araz-naxcivan": ["araz naxçıvan", "араз нахчыван"],
    "galatasaray": ["galatasaray", "qalatasaray", "галатасарай"], "fenerbahce": ["fenerbahçe", "fənərbaxça", "fenerbaxça", "fənərbağça", "fənərbahça", "фенербахче"],
    "besiktas": ["beşiktaş", "бешикташ"], "trabzonspor": ["trabzonspor", "трабзонспор"],
    "real-madrid": ["real madrid", "реал мадрид", "real madrid"], "barcelona": ["barcelona", "barselona", "barça", "барселона"],
    "manchester-city": ["manchester city", "man city", "mançester siti", "манчестер сити"],
    "manchester-united": ["manchester united", "man united", "man utd", "mançester yunayted", "манчестер юнайтед"],
    "liverpool": ["liverpool", "liverpul", "ливерпуль"], "arsenal": ["arsenal", "арсенал"], "chelsea": ["chelsea", "çelsi", "челси"],
    "bayern-munich": ["bayern", "bavariya", "бавария"], "inter-milan": ["inter milan", "internazionale", "интер милан"],
    "ac-milan": ["ac milan"], "juventus": ["juventus", "yuventus", "ювентус"], "paris-saint-germain": ["psg", "psj", "псж", "paris saint germain"],
}
_TRANSFER = re.compile(r"(?<!\w)(transfer|трансфер|bonservis|icar[əe]y[əe] (?:veril|götür|gotur)|kiral[ıi]k|kiralad[ıi]|аренд|перешел в|перешёл в|"
                       r"перейдет в|перейдёт в|signs for|joins on loan|free agent|serbest oyuncu|azad agent)", re.I)
_TRANSFER_NOT = re.compile(r"(?<!\w)(?:ses|səs|veri|data|bilgi|dosya|fayl|para|pul|məlumat|melumat|bilet|enerji|elektrik|ödəniş|ödeme|texnologiya|"
                           r"teknoloji|technology|bank|money|wire|file|liman|havaliman|otel|hotel|kripto|crypto|petrol|neft|oil|yakıt|yanacaq|"
                           r"qaz|gaz|lng|tanker|нефт|газ|денеж)\w{0,6}\s+(?:transfer|трансфер)", re.I)
_SPORT_CONTEXT = re.compile(r"(?<!\w)(futbol|футбол|football|soccer|oyunçu|oyuncu|игрок|player|klub|kulüp|клуб|club|hücumçu|forvet|нападающ|"
                            r"striker|müdafiəçi|defans|защитник|defender|yarımmüdafiəçi|orta saha|полузащитник|midfielder|qapıçı|kaleci|вратар|"
                            r"goalkeeper|məşqçi|teknik direktör|тренер|coach|manager|basketbol|баскетбол|basketball|komanda|takım|команд|"
                            r"pəncərə|pencere|окно|window|müqavilə|sözleşme|контракт|contract|imza|liqa|lig|лига|league|çempionat|чемпионат|"
                            r"qol|gol|гол|goal|matç|maç|матч|match|mövsüm|sezon|сезон|season|heyət|kadro|состав|squad)", re.I)
_BASKET = re.compile(r"(?<!\w)(basketbol|баскетбол|basketball|nba|нба|euroleague|avroliqa|евролиг)", re.I)

_LEX = {"key": None, "lex": None}


def _read(path, default):
    try:
        return json.loads(pathlib.Path(path).read_text(encoding="utf-8"))
    except Exception:
        return default


def club_teams(root=None):
    """{slug: {"names": [...], "sport": ..., "wiki": ...}} — klub liqalarının komandaları (index.json-dan; kubok və milli yarış deyil)."""
    root = pathlib.Path(root or ROOT)
    index = _read(root / "data/futbol/index.json", {})
    out = {}
    for lg in index.get("leagues") or []:
        if lg.get("cup") or lg.get("nat") or not re.fullmatch(r"[a-z0-9-]+", lg.get("id") or ""):
            continue
        doc = _read(root / f"data/futbol/{lg['id']}.json", {})
        wiki = (_read(root / f"data/futbol/heyet-{lg['id']}.json", {}) or {}).get("teams") or {}
        for sid, t in (doc.get("teams") or {}).items():
            if not isinstance(t, dict) or not t.get("name"):
                continue
            row = out.setdefault(sid, {"names": [], "sport": lg.get("sport") or "football", "wiki": None})
            row["names"] += [n for n in (t.get("name"), t.get("short"), t.get("full")) if n]
            w = (wiki.get(sid) or {}).get("wiki") if isinstance(wiki, dict) else None
            row["wiki"] = row["wiki"] or w
    return out


def _variants(name):
    """Adın axtarılan yazılışları: tam, ümumi hissələrsiz («FC Barcelona» → «barcelona»)."""
    full = norm(name).split()
    core = [w for w in full if w not in _GENERIC]
    return {tuple(v) for v in (full, core) if v}


def _stem(w):
    """Rus/azərbaycan adının kökü: «барселона» → «барселон» (Барселоны, Барселону da tutulsun)."""
    return w[:-1] if len(w) > 4 and w[-1] in "aeiouаяуюеиыо" else w


def build(root=None):
    """Lüğət: ilk söz (və kökü) → [(sözlər, slug)]. Fayllar dəyişməyibsə əvvəlki qurulan qaytarılır."""
    root = pathlib.Path(root or ROOT)
    files = [root / "data/futbol/index.json", root / NAMES_FILE]
    key = tuple((str(p), p.stat().st_mtime_ns if p.exists() else 0) for p in files)
    if _LEX["key"] == key:
        return _LEX["lex"]
    teams, found = club_teams(root), _read(root / NAMES_FILE, {})
    names = {sid: set(t["names"]) for sid, t in teams.items()}
    for sid, extra in SEED.items():
        names.setdefault(sid, set()).update(extra)
    for sid, row in (found.get("teams") or {}).items():
        if sid in names:
            names[sid].update(row.get("ad") or [])
    owners = {}
    for sid, ns in names.items():
        for n in ns:
            for v in _variants(n):
                owners.setdefault(v, set()).add(sid)
    lex = {}
    for v, sids in owners.items():
        # Bir sözlük ad: qısa, ümumi və ya bir neçə klubun adıdırsa (Dynamo, Real) etiket vermir; dırnaqlılar ayrıca yoxlanır.
        if len(sids) > 1 or (len(v) == 1 and (len(v[0]) < 4 or v[0] in _COMMON or v[0] in _QUOTED)) and not (len(v) == 1 and v[0] in ("psg", "psv", "псж", "psj")):
            continue
        sid = next(iter(sids))
        for k in {v[0], _stem(v[0])}:
            lex.setdefault(k, []).append((v, sid))
    for k in lex:
        lex[k].sort(key=lambda e: -len(e[0]))
    _LEX.update(key=key, lex=lex)
    return lex


def _cands(tok):
    out = {tok}
    for s in _SUFFIXES:
        if tok.endswith(s) and len(tok) - len(s) >= 3:
            out.add(tok[:-len(s)])
    return out


def _word_ok(tok, want):
    return any(c == want or c == _stem(want) for c in _cands(tok))


def teams_in(text, lex):
    toks, hits = norm(text).split(), []
    for i, tok in enumerate(toks):
        for c in _cands(tok):
            for seq, sid in lex.get(c, ()):
                if i + len(seq) <= len(toks) and all(_word_ok(toks[i + j], w) for j, w in enumerate(seq) if j):
                    hits.append((i, len(seq), sid))
    # Uzun ad qısanı örtür: «Inter Milan» mətnində «Milan» (AC Milan) ayrıca sayılmır.
    covered, found = set(), []
    for i, n, sid in sorted(hits, key=lambda h: (-h[1], h[0])):
        span = set(range(i, i + n))
        if span & covered:
            continue
        covered |= span
        if sid not in found:
            found.append(sid)
    # Dırnaqlı çoxmənalı ad: «Sabah», "Turan"
    for m in re.finditer(r"[«\"“„']\s*([^»\"”'’]{3,20}?)\s*[»\"”'’]", text or ""):
        sid = _QUOTED.get(norm(m.group(1)).split(" ")[0]) if norm(m.group(1)) else None
        if sid and sid not in found:
            found.append(sid)
    return found


def tags(title, summary, lex):
    text = f"{title or ''} {summary or ''}"
    out = teams_in(text, lex)
    if _BASKET.search(text):
        out.append("basketbol")
    if _TRANSFER.search(text) and not _TRANSFER_NOT.search(text) and (len(out) > ("basketbol" in out) or _SPORT_CONTEXT.search(text)):
        out.insert(0, "transfer")
    return out[:8]


# ------------------------------------------------------------------ bölmələrin alt bölmələri (sahib 2026-12-10)
# «Bölmələri seçəndə … altbölmələr çıxsın videodakı kimi. Xəbərlərin həmin bölmələr üzrə toplananda düzgün qruplaşdırılması təmin edilsin.»
# Hər bölmənin alt bölmələri: (etiket, saytdakı ad, sözlər, istisnalar). Söz sözün əvvəlindən tutulur (norm-dan sonra: ə→e, ı→i …);
# «$» ilə bitən söz yalnız tam söz kimi («su$» — «sual» deyil). İstisna sözü mətndə varsa o alt bölmə düşmür («hava limanı» Hava deyil).
# Eyni etiket bir neçə bölmədə ola bilər (hadise — Gündəm və Cəmiyyət). Ad və etiketlər assets/bolme.js-dəki ilə eynidir
# (tests/test_movzu.py tutuşdurur). İdman və Bölgələrin öz alt bölmələri var (app.js SPORT_TABS, REGION_TABS).
_HADISE = ("hadise", "Hadisə", ["qəza", "qeza", "toqquş", "yanğın", "yanıb", "partlayış", "partla", "həlak", "ölüb", "öldü", "öldür", "meyit",
                                 "xəsarət", "yaralan", "boğul", "intihar", "aşıb", "uçqun", "zəhərlən", "itkin", "дтп", "авари", "пожар", "погиб",
                                 "взрыв", "kaza", "yangın"], ["sığorta", "qəzalı bina"])
_POLIS = ("polis", "Polis və məhkəmə", ["polis", "saxlanıl", "saxlanıb", "həbs", "məhkəmə", "cinayət", "prokuror", "din$", "cərimə", "istintaq",
                                         "oğurla", "oğru", "narkotik", "dələduz", "rüşvət", "korrupsiya", "ekstradisiya", "axtarışa ver", "cəza",
                                         "задерж", "арест", "суд", "полиц", "tutuklan", "gözaltı"], [])
_ORDU = ("ordu", "Ordu və təhlükəsizlik", ["ordu", "hərbi", "əsgər", "şəhid", "müdafiə nazir", "müdafiə qüdrət", "zakir həsənov", "qoşun", "tank",
                                         "pua$", "dron", "raket", "müharibə", "silah", "dtx$", "təhlükəsizlik", "pentaqon", "армия", "военн"], [])
_NEQLIYYAT = ("neqliyyat", "Nəqliyyat", ["tıxac", "metro", "avtobus", "bna$", "nəqliyyat", "sürücü", "qatar", "dəmir yol", "ady$", "aeroport",
                                          "hava limanı", "uçuş", "təyyarə", "yol hərəkət", "sürət hədd", "piyada", "taksi", "yol polisi", "avtomobil yol"], [])
SECTION_TOPICS = {
    "gundem": [
        _HADISE, _POLIS,
        ("hava", "Hava", ["hava", "yağış", "qar$", "qarlı", "külək", "temperatur", "şaxta", "dolu", "duman", "sel$", "zəlzələ", "meteo", "mhx$",
                          "погод", "снег", "дожд"], ["hava limanı", "hava yol", "hava hücum", "hava məkan", "hava qüvvə", "hava gəmi", "hava zərbə"]),
        _NEQLIYYAT, _ORDU,
        ("qida-nezaret", "Qida təhlükəsizliyi", ["kolbasa", "qida təhlükəsizliy", "aqta$", "ərzaq", "saxta məhsul", "satışı dayandır", "donuz",
                                                 "inqrediyent", "istehlakçı"], []),
        ("qayda", "Qanun və qaydalar", ["yeni qayda", "qaydası dəyiş", "qaydalar", "qadağan", "sığorta", "icazə", "tələblər", "qanun", "qərar"], []),
        ("kommunal", "Kommunal", ["qaz$", "qazın", "qaza$", "işıq", "su$", "suyun", "elektrik", "azərişıq", "azərsu", "azəriqaz", "kəsil", "enerji təchizat",
                                  "kommunal"], []),
    ],
    "siyaset": [
        ("meclis", "Milli Məclis", ["milli məclis", "deputat", "parlament", "qanun layihə", "plenar", "spiker", "məcəllə", "qanunvericilik", "депутат",
                                    "парламент", "meclis"], []),
        ("xarici", "Xarici siyasət", ["xin$", "xarici işlər", "səfir", "diplomat", "bayramov", "sammit", "bmt$", "atət", "nato$", "aİ$", "ai$",
                                      "xarici siyasət", "dövlət katibi", "rubio", "мид", "посол"], []),
        ("qarabag", "Qarabağ və sülh", ["qarabağ", "ermənistan", "erməni", "paşinyan", "sülh", "sərhəd", "delimitasiya", "zəngəzur", "mina", "qayıdış",
                                        "köç", "işğal", "армени", "карабах", "пашинян"], []),
        _ORDU,
        ("secki", "Partiya və seçki", ["partiya", "seçki", "yap$", "namizəd", "msk$", "выбор"], []),
    ],
    "iqtisadiyyat": [
        ("valyuta", "Valyuta və bank", ["məzənnə", "valyuta", "manatın", "rubl bahala", "rubl ucuzla", "lirə", "bank", "kredit", "faiz dərəcə",
                                        "uçot dərəcə", "amb$", "depozit", "fed$", "курс валют", "банк"], []),
        ("birja", "Birja və kripto", ["kripto", "bitcoin", "bitkoin", "birja", "səhm", "s p$", "dow jones", "nasdaq", "istiqraz", "qızıl", "efir$",
                                      "крипт", "биткоин", "бирж", "акци"], []),
        ("neft", "Neft və enerji", ["neft", "brent", "wti$", "qaz$", "qazın", "qaz ixrac", "socar", "enerji", "bp$", "opek", "opec", "lng$", "elektrik",
                                    "нефт", "газ", "petrol"], []),
        ("qiymet", "Qiymətlər", ["qiymət", "bahalaş", "ucuzlaş", "inflyasiya", "tarif", "цен", "fiyat"], []),
        ("vergi", "Vergi və büdcə", ["vergi", "gömrük", "rüsum", "aksiz", "büdcə", "profisit", "kəsir", "maliyyə nazir", "налог", "бюджет"], []),
        ("ticaret", "Ticarət və ixrac", ["ixrac", "idxal", "ticarət", "dövriyyə", "экспорт", "импорт", "ihracat"], []),
        ("emlak", "Əmlak və avtomobil", ["mənzil", "ev$", "evi$", "evlər", "əmlak", "ipoteka", "kirayə", "avtomobil", "maşın", "elektromobil", "квартир",
                                         "недвижим", "автомоб"], []),
        ("aqrar", "Kənd təsərrüfatı", ["kənd təsərrüfat", "aqrar", "fermer", "taxıl", "buğda", "meyvə", "tərəvəz", "heyvandarlıq", "pambıq", "fındıq",
                                       "üzüm", "çay plantasiya"], []),
    ],
    "dunya": [
        ("rusiya-ukrayna", "Rusiya və Ukrayna", ["rusiya", "ukrayna", "putin", "zelenski", "kiyev", "moskva", "kreml", "peskov", "lavrov", "росси",
                                                 "украин", "путин", "зеленск", "кремл"], []),
        ("yaxin-serq", "Yaxın Şərq", ["israil", "isrоil", "qəzza", "həmas", "iran", "tehran", "suriya", "livan", "hizbullah", "səudiyyə", "netanyahu",
                                      "yəmən", "husi", "iraq", "ərəb", "израил", "иран", "газа"], []),
        ("abs", "ABŞ", ["abş", "amerika", "tramp", "trump", "vaşinqton", "ağ ev", "pentaqon", "konqres", "rubio", "сша", "трамп"], []),
        ("avropa", "Avropa", ["avropa", "aİ$", "ai$", "almaniya", "fransa", "britaniya", "ingiltərə", "brüssel", "nato$", "makron", "merts", "polşa",
                              "italiya", "ispaniya", "serbiya", "европ"], []),
        ("turkiye", "Türkiyə", ["türkiyə", "türkiye", "ərdoğan", "erdoğan", "ankara", "istanbul", "турци", "эрдоган"], []),
        ("qafqaz", "Gürcüstan və Ermənistan", ["gürcüstan", "tiflis", "tbilisi", "ermənistan", "irəvan", "paşinyan", "грузи", "армени"], []),
        ("asiya", "Asiya", ["çin$", "çinin", "çinə", "çində", "çindən", "si cinpin", "hindistan", "yaponiya", "koreya", "pakistan", "əfqanıstan",
                            "qazaxıstan", "özbəkistan", "mərkəzi asiya", "китай", "индия", "япони"], []),
    ],
    "cemiyyet": [
        _HADISE, _POLIS, _NEQLIYYAT,
        ("aile", "Ailə və uşaq", ["ailə", "uşaq", "nikah", "boşan", "qadın", "körpə", "məişət zorakılı", "ana$", "anası", "ata$", "семь", "дет"], []),
        ("din", "Din", ["din$", "dini", "məscid", "namaz", "ramazan", "qafqaz müsəlman", "kilsə", "həcc", "imam", "мечет"], []),
        ("ekologiya", "Ekologiya", ["ekologiya", "ekoloji", "ətraf mühit", "tullantı", "ağac", "iqlim", "çirklən", "heyvan", "экологи"], []),
    ],
    "medeniyyet": [
        ("kino", "Kino və serial", ["film", "kino", "serial", "rejissor", "aktyor", "aktrisa", "oskar", "фильм", "кино", "сериал"], []),
        ("musiqi", "Musiqi", ["mahnı", "müğənni", "konsert", "musiqi", "klip", "eurovision", "albom", "bəstəkar", "песн", "концерт"], []),
        ("teatr", "Teatr və səhnə", ["teatr", "tamaşa", "opera", "balet", "səhnə", "dram", "premyera", "театр"], []),
        ("edebiyyat", "Kitab və ədəbiyyat", ["kitab", "yazıçı", "şair", "ədəbiyyat", "roman", "poeziya", "nəşr", "книг"], []),
        ("incesenet", "Muzey və incəsənət", ["muzey", "sərgi", "rəssam", "incəsənət", "heykəl", "xalça", "festival", "музе", "выставк"], []),
        ("sou", "Şou-biznes", ["aparıcı", "şou", "məşhur", "bloqer", "instagram", "efir", "звезд"], []),
    ],
    "heyat": [
        ("sehiyye", "Səhiyyə", ["xəstəxana", "həkim", "səhiyyə", "təbib", "əməliyyat", "klinika", "tibb", "dərman", "aptek", "hospital", "больниц", "врач"], []),
        ("xestelik", "Xəstəliklər", ["xəstəlik", "xərçəng", "virus", "qrip", "infeksiya", "diabet", "ürək", "epidemiya", "covid", "təzyiq", "insult",
                                     "onkolog", "рак$", "вирус", "грипп"], []),
        ("qida", "Qidalanma", ["qida", "pəhriz", "vitamin", "yemək", "arıqla", "çəki", "qəhvə", "çay$", "meyvə", "диет", "питани"], []),
        ("psixologiya", "Psixologiya", ["stress", "depressiya", "yuxu", "psixoloq", "psixoloji", "yorğunluq", "стресс", "сон$"], []),
        ("gozellik", "Gözəllik", ["gözəllik", "dəri", "saç", "kosmetika", "makiyaj", "moda", "красот"], []),
        ("burc", "Bürclər", ["bürc", "horoskop", "astroloq", "гороскоп"], []),
    ],
    "tehsil": [
        ("mekteb", "Məktəb", ["məktəb", "şagird", "müəllim", "sinif", "dərs", "школ", "учител"], []),
        ("universitet", "Ali təhsil", ["universitet", "tələbə", "magistr", "rektor", "ali təhsil", "doktorant", "akademiya", "вуз", "студент"], []),
        ("imtahan", "İmtahan və qəbul", ["imtahan", "dim$", "buraxılış", "qəbul", "test", "экзамен"], []),
        ("elm", "Elm və texnologiya", ["alim", "elm$", "elmi", "tədqiqat", "amea", "kəşf", "kosmos", "asteroid", "süni intellekt", "texnologiya", "akademik",
                                       "kainat", "nasa", "наук", "учен"], []),
    ],
    "sosial": [
        ("pensiya", "Pensiya", ["pensiya", "təqaüd", "пенси"], []),
        ("muavinet", "Müavinət və yardım", ["müavinət", "sosial yardım", "ünvanlı", "kompensasiya", "birdəfəlik", "пособи"], []),
        ("emek", "Əmək və maaş", ["əməkhaqqı", "əmək haqqı", "maaş", "iş yeri", "məşğulluq", "işsiz", "vakansiya", "əmək", "зарплат"], []),
        ("elillik", "Əlillik", ["əlil", "sağlamlıq imkanları məhdud", "инвалид"], []),
        ("sehid", "Şəhid ailələri və qazilər", ["şəhid", "qazi"], []),
    ],
    "prezident": [
        ("ilham-eliyev", "İlham Əliyev", ["ilham əliyev", "prezident", "dövlət başçı", "алиев"], ["birinci vitse", "birinci xanım"]),
        ("mehriban-eliyeva", "Mehriban Əliyeva", ["mehriban", "birinci vitse", "birinci xanım"], []),
        ("sefer", "Səfərlər", ["səfər", "ziyarət", "sammit", "визит"], []),
        ("ferman", "Fərman və sərəncamlar", ["fərman", "sərəncam", "təltif", "təyin", "указ", "распоряжени"], []),
        ("gorus", "Görüş və qəbullar", ["qəbul edib", "görüşüb", "görüş", "telefon danışığı", "məktub", "təbrik", "встреч"], []),
    ],
}
_SEC = {}


def _sec_compiled():
    if not _SEC:
        for cat, topics in SECTION_TOPICS.items():
            _SEC[cat] = [(slug_, [(norm(w.rstrip("$")), w.endswith("$")) for w in words], [norm(w) for w in nots]) for slug_, _label, words, nots in topics]
    return _SEC


def section_tags(category, title, summary):
    """Bölmənin alt bölmə etiketləri (SECTION_TOPICS). İdman və naməlum bölmə üçün []."""
    topics = _sec_compiled().get(category)
    if not topics:
        return []
    text = f" {norm(f'{title or ''} {summary or ''}')} "
    out = []
    for slug_, words, nots in topics:
        if any(f" {w}" in text for w in nots):
            continue
        if any((f" {w} " if whole else f" {w}") in text for w, whole in words if w):
            out.append(slug_)
    return out


def tag_rows(rows, root=None):
    """Sətirlərə «tp» yazır: idmanda komanda/transfer, başqa bölmələrdə alt bölmə (SECTION_TOPICS). Lüğət qurulmasa sətirlər olduğu
    kimi qalır (qırmızı xətt 1)."""
    try:
        lex = build(root)
    except Exception as e:
        print("  ! mövzu lüğəti:", type(e).__name__, e, flush=True)
        return rows
    for a in rows:
        if a.get("category") != "idman":
            sec = section_tags(a.get("category"), a.get("title"), a.get("summary"))
            if sec:
                a["tp"] = sec
            else:
                a.pop("tp", None)
            continue
        tp = tags(a.get("title"), a.get("summary"), lex)
        # Mətndə «transfer» sözü var, amma idman transferi deyil (petrol, bank): boş siyahı yazılır ki, sayt sözə baxıb onu
        # Transfer bölməsinə salmasın (qərar serverindir). Başqa etiketsiz sətirdə sahə yoxdur (bayt).
        if tp or _TRANSFER.search(f"{a.get('title') or ''} {a.get('summary') or ''}"):
            a["tp"] = tp
        else:
            a.pop("tp", None)
    return rows


# ------------------------------------------------------------------ yavaş dövrə: adların araşdırılması (Wikidata)
WD = "https://www.wikidata.org/w/api.php"
_KIND = re.compile(r"football club|soccer club|association football|futbol|basketball (?:team|club)|sports club|multi-sport club", re.I)


def _wd(params, fetch_json):
    return fetch_json(WD + "?" + urllib.parse.urlencode({**params, "format": "json"}))


def _find_qid(team, fetch_json):
    if team.get("wiki"):
        d = _wd({"action": "wbgetentities", "sites": "enwiki", "titles": team["wiki"], "props": "info"}, fetch_json)
        q = next((k for k in (d.get("entities") or {}) if k.startswith("Q")), None)
        if q:
            return q
    name = team["names"][0]
    d = _wd({"action": "wbsearchentities", "search": name, "language": "en", "type": "item", "limit": 7}, fetch_json)
    for hit in d.get("search") or []:
        if _KIND.search(hit.get("description") or ""):
            return hit.get("id")
    return None


def research(root=None, fetch_json=None, now=None, limit=RESEARCH_MAX, seconds=RESEARCH_SECONDS):
    """Yavaş addım: lüğətdə az/ru/tr adı olmayan komandaları Wikidata-da axtarır və data/movzu-adlar.json-a yazır.
    Tapılmayan komanda 7 gün sonra yenidən sınanır. Qaytarır: bu dövrədə araşdırılan komanda sayı."""
    root, now = pathlib.Path(root or ROOT), now or time.time()
    # Şəbəkə yalnız pipeline-da (pipeline.sh: MOVZU_ARASDIR=1): testlər və yerli işə salma Wikidata-ya getmir, data/-ya yazmır.
    if fetch_json is None and os.environ.get("MOVZU_ARASDIR") != "1":
        return 0
    if fetch_json is None:
        import updater
        fetch_json = lambda url: updater.fetch_json(url, timeout=15)
    path = root / NAMES_FILE
    store = _read(path, {}) or {}
    rows = store.setdefault("teams", {})
    todo = [(sid, t) for sid, t in sorted(club_teams(root).items())
            if sid not in rows or (not rows[sid].get("q") and now - rows[sid].get("at", 0) > 7 * 86400)]
    start, done = time.time(), 0
    for sid, team in todo[:limit]:
        if time.time() - start > seconds:
            break
        try:
            q = _find_qid(team, fetch_json)
            ad = set()
            if q:
                d = _wd({"action": "wbgetentities", "ids": q, "props": "labels|aliases", "languages": "az|ru|tr|en"}, fetch_json)
                e = (d.get("entities") or {}).get(q) or {}
                ad |= {x.get("value") for x in (e.get("labels") or {}).values()}
                ad |= {x.get("value") for xs in (e.get("aliases") or {}).values() for x in xs}
            rows[sid] = {"q": q, "ad": sorted(a for a in ad if a and len(a) <= 60), "at": int(now)}
            done += 1
        except Exception as e:
            print("  ! mövzu adları:", sid, type(e).__name__, flush=True)
            break
    if done:
        path.parent.mkdir(parents=True, exist_ok=True)
        tmp = path.with_suffix(".tmp")
        tmp.write_text(json.dumps(store, ensure_ascii=False, separators=(",", ":"), sort_keys=True), encoding="utf-8")
        tmp.replace(path)
    return done
