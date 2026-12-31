// «Dinlə» (sahib, 2026-11-07: «dinlə funksiyasını mükəmməl şəkildə işə sal»; «istifadə edən üçün çox rahat olsun»).
// Kartdakı «Dinlə» bu modulu yalnız basılanda yükləyir (adi açılışa bayt əlavə olunmur — qırmızı xətt 1).
// Basılan xəbər oxunur və bitəndə dayanır (sahib, 2026-11-08: «o bitəndə dayanmır … sonra digərinə keçir. bunu düzəlt»);
// növbəti xəbərə yalnız kilid ekranındakı «Növbəti» düyməsi ilə keçilir.
// Səs sırası: 1) xəbərin TAM mətni hazır təbii Azərbaycan səsi ilə (Edge Babək; .github/scripts/ses.py 8ulduz/ses reposuna
// yazır) — hər telefonda eyni, ekran kilidlənəndə də çalır; «Növbəti» əvvəl hazır səsli xəbərlərə keçir; 2) dinlə serveri
// (Azure və ya Edge Babək); 3) cihazın Azərbaycan səsi. Türk və başqa dil səsi Azərbaycan xəbərini oxumur: səs yoxdursa
// düymədə «Səs hazırlanır…» qalır və yenidən soruşulur.

export const AUDIO = "https://raw.githubusercontent.com/8ulduz/ses/main/";
const BABEK = 12;

const cleanOf = decode => s => decode(String(s || "")).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
// «- Video», «(FOTO)» kimi nişanlar oxunmur (sahib, 2026-11-10; ses.py spoken_title ilə eyni).
export const titleOf = (a, decode = s => s) => cleanOf(decode)(a?.title).replace(/\s*[(\[]\s*(?:foto|v[iİı]deo)(?:lar)?(?:\s*[,+/]\s*(?:foto|v[iİı]deo)(?:lar)?)*\s*[)\]]/gi, "").replace(/\s*(?:[-–—|:+]\s*)?(?:foto|v[iİı]deo)(?:lar)?(?:\s*[/+]\s*(?:foto|v[iİı]deo))?\s*$/i, "").replace(/^\s*(?:foto|v[iİı]deo)\s*[:|–—-]\s*/i, "").replace(/[.!?…]*$/, "");

// Oxunan mətn (sahib, 2026-11-24: «başlıqları oxumasın»; ses.py script_of ilə eyni): xəbərin mətni (body) və ya saytdakı
// xülasə; mətn başlıqla başlayırsa o hissə atılır. Mətn yoxdursa (və ya başlığın təkrarıdır) başlıq oxunur — səs boş qalmasın.
export function textOf(a, decode = s => s, body = "") {
  const title = titleOf(a, decode);
  let rest = body || cleanOf(decode)(a?.summary);
  if (title && rest.startsWith(title)) rest = rest.slice(title.length).replace(/^[\s.!?…:]+/, "");
  return rest.replace(/[^\p{L}\p{N}_]/gu, "").length >= 20 || !title ? rest : `${title}. ${rest}`.trim();
}

// Türk səsi «ə», «x», «q» hərflərini tanımır (hərf adı deyir və ya buraxır): ən yaxın türk səsinə çevrilir.
export function forTurkish(text) {
  return String(text).replace(/[əƏxXqQ]/g, c => ({ ə: "e", Ə: "E", x: "h", X: "H", q: "g", Q: "G" })[c]);
}

// Uzun mətn hissələrə bölünür: bəzi brauzerlər (Chrome) 15 saniyədən uzun ifadəni yarıda kəsir.
export function chunks(text, limit = 200) {
  const out = [];
  for (const sentence of String(text || "").match(/[^.!?…]+[.!?…]*\s*/gu) || []) {
    let part = "";
    for (const word of sentence.trim().split(/\s+/)) {
      if (part && part.length + word.length + 1 > limit) { out.push(part); part = ""; }
      part += (part ? " " : "") + word;
    }
    if (part) out.push(part);
  }
  return out;
}

// Səs seçimi: Azərbaycan xəbəri yalnız Azərbaycan səsi ilə (təbii/onlayn önə). Türk səsi Azərbaycan mətnini oxumur.
// Xəbər başqa dildədirsə (sahib, 2026-11-08: «dinlə düyməsi dillər üzrə dəyişmir») o dilin səsi: ingilis xəbəri ingilis səsi ilə.
const LOCALE = { en: "en-US", ru: "ru-RU", tr: "tr-TR" };
export const langOf = a => a?.lang || "az";
export function pickVoice(voices, want = "az") {
  const score = v => (/natural|online|neural/i.test(v.name) ? 4 : 0) + (v.localService ? 0 : 1) +
    (want === "az" && /bab[eə]k/i.test(v.name) ? 2 : 0);
  const best = re => voices.filter(v => re.test(v.lang || "")).sort((x, y) => score(y) - score(x) || String(x.name).localeCompare(String(y.name)))[0];
  if (want !== "az" && /^[a-z]{2,3}$/.test(want)) { const own = best(new RegExp(`^${want}(?:[-_]|$)`, "i")); return own ? { voice: own, lang: own.lang || LOCALE[want] || want, az: false, own: true } : null; }
  const az = best(/^az(?:[-_]|$)/i);
  return az ? { voice: az, lang: "az-AZ", az: true } : null;
}

// Barmaq «Dinlə»yə toxunan an (app.js INTENT bu modulu məhz o anda yükləyir; ilk açılışda bu fayl yoxdur) səs serverinə bağlantı açılır:
// klikdəki səs sorğusu DNS + TLS-i gözləmir. Ünvan config.js-dəndir (tests/fixtures/ucuncu-terefler.json: «klik»).
export function preconnect(server = globalThis.SITE_CONFIG?.sesServer, doc = globalThis.document) {
  try {
    const l = doc.createElement("link");
    l.rel = "preconnect"; l.href = new URL(server).origin;
    doc.head.append(l);
    return l.href;
  } catch { return ""; }
}
preconnect();
const WAIT = "Səs hazırlanır…";
const SAYS = { az: " xəbər verir. ", en: " reports. ", ru: " сообщает. ", tr: " bildiriyor. " };
const SILENT = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=";

// Ayrıca pəncərə yoxdur (sahib, 2026-11-08: «əlavə pəncərəyə nə ehtiyac var? təkrar basanda dayansın»): vəziyyət kartın öz
// düyməsindədir — onState({ id, playing, msg }) ilə sayt «Dinlə» ↔ «■ Dayan» yazır. Xəbər bitəndə növbətiyə özü keçir;
// kilid ekranında fasilə/növbəti (Media Session).
export function createPlayer({ list, decode = s => s, onState = () => {}, synth = globalThis.speechSynthesis, Utterance = globalThis.SpeechSynthesisUtterance,
  nav = globalThis.navigator, fetchFn = globalThis.fetch, AudioCtor = globalThis.Audio, worker = globalThis.SITE_CONFIG?.sesWorker, server = globalThis.SITE_CONFIG?.sesServer }) {
  let cur = null, last = null, parts = [], i = 0, gen = 0, choice = null, playing = false, mode = "", aud = null, waitTimer = 0;
  const files = new Map();  // id -> Promise<blob url | "">
  const emit = msg => onState({ id: cur?.id, playing, msg });
  const voices = () => new Promise(res => {
    const now = synth?.getVoices?.() || [];
    if (now.length) return res(now);
    let done = false; const end = () => { if (!done) { done = true; res(synth?.getVoices?.() || []); } };
    synth?.addEventListener?.("voiceschanged", end, { once: true }); setTimeout(end, 1500);
  });
  // Hazır səslərin siyahısı (index.json): bir sorğu, dəqiqədə bir təzələnir (yeni xəbərin səsi 1–2 dəqiqəyə hazır olur); siyahıda olmayan xəbər üçün sorğu getmir.
  let voiced = null, voicedAt = 0, index = null, serverRate;
  const loadVoiced = async () => {
    if (voiced && Date.now() - voicedAt < 6e4) return voiced;
    try {
      const r = await fetchFn(`${AUDIO}index.json?t=${Math.floor(Date.now() / 6e4)}`, { signal: AbortSignal.timeout(8000) });
      const j = r.ok && await r.json();
      if (Array.isArray(j?.ids)) { index = j; voiced = new Set(j.ids); voicedAt = Date.now(); }
    } catch {}
    return voiced || new Set();
  };
  // Birinci səs gözləmir. Köhnə Babək faylı ilə yeni fayl eyni müddətdə
  // dövriyyədə ola bilər. Algieba və yeni temp ikinci dəfə dəyişdirilmir.
  const tempo = (a, mine, streamed) => {
    aud.onplaying = async () => {
      if (!mine() || !fetchFn) return;
      aud.onplaying = null;
      const ids = await loadVoiced();
      if (!mine() || !index || index.g?.includes(a.id)) return;
      let rate = index.brPrev?.[a.id] ?? index.br;
      const short = index.q?.includes(a.id);
      if (streamed && (!ids.has(a.id) || short)) {
        // Köhnə canlı işçinin sağlamlıq cavabında temp başlığı yox idi.
        if (!serverRate) try {
          const r = await fetchFn(new URL("/saglam", server).href, { signal: AbortSignal.timeout(3000) });
          if (r.ok && /^ok (?:azure )?edge$/.test((await r.text()).trim()))
            serverRate = r.headers.get("X-Babek-Rate") || "+15%";
        } catch {}
        // «q» xülasəsi əvəzinə işçi tam mətn sintez edə bilər. Hər iki
        // ehtimalda köhnə temp olduğuna əmin deyilsə, sürətə toxunmuruq.
        if (short && serverRate !== rate) return;
        rate = serverRate;
      }
      if (mine() && rate === "+15%") {
        aud.preservesPitch = true;
        aud.playbackRate = (100 + BABEK) / 115;
      }
    };
  };
  // Səs hazır olmayanda boş cavabı saxlamırıq. Növbəti dövrədə fayl gələ bilər.
  const audioFor = id => {
    if (files.has(id)) return files.get(id);
    const pending = (async () => {
      if (!fetchFn || !AudioCtor || !/^[0-9a-f]{16}$/.test(String(id || "")) || !(await loadVoiced()).has(id)) return "";
      try {
        const r = await fetchFn(`${AUDIO}${id}.mp3?m=${Math.floor(Date.now() / 6e4)}`, { signal: AbortSignal.timeout(20000) });
        if (!r.ok) return "";
        return URL.createObjectURL(new Blob([await r.arrayBuffer()], { type: "audio/mpeg" }));
      } catch { return ""; }
    })();
    files.set(id, pending);
    pending.then(u => { if (!u && files.get(id) === pending) files.delete(id); });
    return pending;
  };
  // Hazır səs yoxdursa xəbərin TAM mətni mətn serverindən (.github/ses-worker/worker.js) — basılan anda, cihazın səsi ilə.
  // Azərbaycan xəbərində server mətni oxunuş qaydaları ilə də verir («say»: rəqəm, tarix, qısaltma sözlə, başlıqsız).
  // Server yoxdursa və ya cavab vermirsə saytdakı xülasə oxunur (xülasə də yoxdursa başlıq). Başlıq oxunmur (2026-11-24).
  const fullText = async a => {
    const lead = a?.source ? a.source + (SAYS[langOf(a)] || ". ") : "";
    if (worker && String(a?.sourceUrl).startsWith("https://")) try {
      const e = encodeURIComponent, r = await fetchFn(`${worker}?u=${e(a.sourceUrl)}&l=${langOf(a)}&t=${e(titleOf(a, decode))}`, { signal: AbortSignal.timeout(7000) });
      const j = r.ok ? await r.json() : {}, t = String(j.text || "");
      if (t.length > 200) return lead + (j.say ? String(j.say) : textOf(a, decode, t));
    } catch {}
    return lead + textOf(a, decode);
  };
  const sameLang = a => list().filter(x => langOf(x) === langOf(a));
  // Növbəti: əvvəl hazır tam səsi olan xəbər (maşında dinləyən ardıcıl təbii səs eşitsin), sonra qalanlar.
  const after = a => { const all = sameLang(a), at = all.findIndex(x => x.id === a?.id), rest = all.slice(at + 1); return rest.find(x => voiced?.has(x.id)) || rest[0]; };
  function speak(id) {
    if (id !== gen) return;
    if (i >= parts.length) { stop(); return; }   // xəbər bitdi: dayanır
    const u = new Utterance(parts[i]);
    u.voice = choice.voice; u.lang = choice.lang; u.rate = 1;
    u.onend = () => { if (id === gen) { i++; speak(id); } };
    u.onerror = e => { if (id === gen && !/cancel|interrupt/.test(e?.error || "")) { playing = false; emit("Səsli oxuma dayandı"); } };
    synth.speak(u);
  }
  function media(a) {
    try {
      if (!nav?.mediaSession) return;
      nav.mediaSession.metadata = new globalThis.MediaMetadata({ title: decode(a.title || ""), artist: "8ULDUZ" });
      nav.mediaSession.setActionHandler("nexttrack", () => next());
      nav.mediaSession.setActionHandler("pause", toggle); nav.mediaSession.setActionHandler("play", toggle);
      nav.mediaSession.setActionHandler("stop", stop);
    } catch {}
  }
  function halt() { gen++; clearTimeout(waitTimer); waitTimer = 0; synth?.cancel?.(); if (aud) { aud.onplaying = aud.onended = aud.onerror = null; aud.pause(); aud.playbackRate = 1; } mode = mode === "file" ? "" : mode; }
  const later = fn => { clearTimeout(waitTimer); waitTimer = setTimeout(fn, 1e4); };
  // Telefon (xüsusən iPhone) səsi yalnız toxunuşla başladır: element toxunuş anında açılır və bütün xəbərlər üçün o işlədilir.
  const unlock = () => { if (aud || !AudioCtor) return; try { aud = new AudioCtor(); aud.src = SILENT; aud.play()?.catch?.(() => {}); } catch { aud = null; } };
  // iPhone/iPad cihazın səsini (speechSynthesis) də yalnız toxunuşun içində başladır, play() isə speak()-ə səslərin siyahısını və mətni
  // gözlədikdən sonra (7 s-ə qədər) çatır — toxunuşdan kənarda. Toxunuş anında bir dəfə səssiz boş cümlə deyilir (assistant.js unlockAudio
  // kimi), sonrakı speak() qəbul olunur. Yalnız Apple toxunuş cihazında: başqa brauzerlərdə buna ehtiyac yoxdur. Real iPhone-da yoxlanmayıb.
  const apple = /iPhone|iPad|iPod/.test(nav?.userAgent || "") || (/Mac/.test(nav?.platform || "") && nav?.maxTouchPoints > 1);
  let primed = !apple;
  const prime = () => { if (primed || !synth || !Utterance) return; primed = true; try { const u = new Utterance(" "); u.volume = 0; synth.speak(u); } catch {} };
  async function play(a, tries = 0) {
    unlock(); halt(); prime(); const id = gen; cur = a; mode = ""; parts = []; i = 0;
    playing = true; emit(tries > 0 ? WAIT : undefined);  // düymə dərhal «■ Bitir» olur; gözləmədə «Səs hazırlanır…» qalır
    // «dinle» serveri (Cloudflare, .github/ses-worker): hazır tam səs və ya Babək səsi (Azure, alınmasa Edge), basılan anda.
    // Səs hələ hazır deyilsə (server 503): cihazda Azərbaycan səsi varsa (kompüterdə Edge: Babək) gözləmədən o oxuyur;
    // yoxdursa düymə «Səs hazırlanır…» yazısını saxlayır (sahib, 2026-11-08: «səs hazırlanır yazır qayıdır dinləyə»),
    // 10 saniyədən bir yenidən soruşur. Türk səsi işə düşmür. Ünvan toxunuş anında verilir (iPhone).
    // Babək serveri və hazır səslər yalnız Azərbaycan dilindədir: başqa dildə xəbəri cihazın o dildəki səsi oxuyur.
    const az = langOf(a) === "az";
    if (az && aud && server && tries >= 0 && String(a?.sourceUrl).startsWith("https://")) {
      // Brauzerin yazdığı şəkildə (URL.href): başlıqdakı «'» currentSrc-də %27 olur, bərabərlik pozulanda səs bitəndə düymə dayanmır, 503-də ehtiyat səs işə düşmürdü.
      const e = encodeURIComponent, src = new URL(`${server}?u=${e(a.sourceUrl)}&id=${e(a.id || "")}&t=${e(decode(a.title || ""))}&s=${e(a.source || "")}&br=${BABEK}`, globalThis.location?.href).href;
      mode = "file"; aud.preload = "auto"; aud.src = src; media(a);
      const mine = () => id === gen && aud.currentSrc === src;
      tempo(a, mine, true);
      aud.onended = () => { if (mine()) stop(); };   // xəbər bitdi: dayanır, növbətiyə keçmir
      aud.onerror = () => {
        if (!mine()) return;
        // Səs elementi xətanın səbəbini demir. İlk xətada server bir dəfə soruşulur: 503 = səs hazırlanır (gözlənilir), 200 = artıq hazırdır
        // (dərhal yenidən), qalan hər şey (internet yoxdur, server çatmır, 4xx/5xx) = gözləmədən hazır fayl və ya cihazın səsi. Əvvəl hər
        // xəta 4 dəqiqəlik «Səs hazırlanır…» dövrəsinə girirdi (audit 2026-11-29). Sonrakı cəhdlərdə soruşulmur: gözləmə artıq 503-dəndir.
        const state = tries > 0 || !fetchFn ? Promise.resolve(503) : fetchFn(src, { signal: AbortSignal.timeout(4000) }).then(r => { r.body?.cancel?.().catch?.(() => {}); return r.status; }, () => 0);
        Promise.all([voices(), state]).then(([vs, st]) => {
          if (id !== gen) return;
          if (st === 200) play(a, tries + 1);
          else if (st !== 503 || pickVoice(vs)?.az) play(a, -1);
          else if (tries >= 24) { playing = false; emit(WAIT); }
          else {
            emit(WAIT);
            later(() => { if (id === gen) play(a, tries + 1); });
            // İşçi hələ 503 verərkən hazır fayl ayrıca yayımlana bilər.
            if (tries > 0) audioFor(a.id).then(url => { if (url && mine()) play(a, -1); });
          }
        });
      };
      aud.play()?.catch?.(() => { if (id === gen && aud.currentSrc === src && !aud.error) { playing = false; emit("Başlatmaq üçün yenidən basın"); } });
      return;
    }
    const url = az && aud ? await audioFor(a.id) : "";
    if (id !== gen) return;
    if (url) {
      mode = "file"; aud.src = url;
      // Yalnız bu faylın hadisəsi sayılır: toxunuşdakı səssiz klipin gecikən «bitdi» siqnalı xəbəri bitmiş saymasın.
      const mine = () => id === gen && aud.currentSrc === url;
      tempo(a, mine, false);
      aud.onended = () => { if (mine()) stop(); };
      aud.onerror = () => { if (mine()) { URL.revokeObjectURL(url); files.set(a.id, Promise.resolve("")); play(a, -1); } };  // fayl xarabdırsa cihazın səsi
      media(a);
      try { await aud.play(); } catch { if (id === gen) { playing = false; emit("Başlatmaq üçün yenidən basın"); } }
    } else {
      if (!synth || !Utterance) { playing = false; emit("Bu brauzerdə səsli oxuma yoxdur"); return; }
      const [vs, text] = await Promise.all([voices(), fullText(a)]);
      choice = pickVoice(vs, langOf(a));
      if (id !== gen) return;
      if (!choice) {
        if (az) {
          playing = tries < 24; emit(WAIT);
          if (tries < 24) later(() => { if (id === gen) play(a, tries >= 0 ? tries + 1 : 1); });
          return;
        }
        playing = false; emit("Cihazda bu dilin səsi yoxdur"); return;
      }
      mode = "tts"; parts = chunks(text); media(a);
      speak(id);
    }
  }
  function toggle() {
    if (!cur) return;
    if (mode === "file") { if (playing) aud.pause(); else aud.play().catch(() => {}); playing = !playing; }
    else if (playing) { synth.pause(); playing = false; }
    else if (synth?.paused) { synth.resume(); playing = true; }
    else { play(cur); return; }
    emit();
  }
  function next() {
    const b = after(cur || last);   // xəbər bitəndən sonra (cur boşdur) «növbəti» siyahının başına qayıtmır: son oxunandan davam
    if (b) play(b); else stop();
  }
  function stop() {
    halt(); aud?.pause?.(); playing = false; emit(); last = cur || last; cur = null;
    for (const p of files.values()) p.then(u => u && URL.revokeObjectURL(u));
    files.clear();
  }
  globalThis.addEventListener?.("pagehide", stop);
  return { play, stop, toggle, next, get playing() { return playing; }, get mode() { return mode; }, get id() { return cur?.id; } };
}
