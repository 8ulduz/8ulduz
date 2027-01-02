"use strict";
// V2-nin öz vəziyyəti. Köhnə .sosial-video/state.json-a toxunmur.
const fs = require("fs"), path = require("path");
const R = require("./ritm.cjs");
const Nezaret = require("./nezaret.cjs");
const SAXLA_SAN = 14 * 86400;
function bos() { return { v: 1, goren: {}, posted: [], hash: [], emn: {}, kino: [], tutulub: null, kilid: null, seri: 0, rejim: "quru", sahibBitdi: [] }; }
function oxu(file) {
  try {
    const j = JSON.parse(fs.readFileSync(file, "utf8"));
    const state = { ...bos(), ...j, goren: j.goren || {}, emn: j.emn || {}, posted: Array.isArray(j.posted) ? j.posted : [], hash: Array.isArray(j.hash) ? j.hash : [], kino: Array.isArray(j.kino) ? j.kino : [], sahibBitdi: Array.isArray(j.sahibBitdi) ? j.sahibBitdi : [] };
    kinoQebzleriniBerpa(state);
    return state;
  } catch { return bos(); }
}
function yaz(file, state) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  // Nəzarətçinin son cavabı yalnız cari işçiyə aiddir.
  fs.writeFileSync(tmp, JSON.stringify({...state,nezaretFasile:undefined}));
  fs.renameSync(tmp, file);
}
function gor(state, id, now) {
  const k = String(id || "");
  if (!k) return now;
  if (!Number.isFinite(Number(state.goren[k]))) state.goren[k] = now;
  return Number(state.goren[k]);
}
function temize(state, now) {
  const sec = Math.floor(now / 1000);
  for (const k of state.kino || []) sahneQebzi(state,k?.id);
  state.posted = (state.posted || []).filter(p => p && sec - Number(p.t) < SAXLA_SAN);
  state.kino = (state.kino || []).filter(p => p && sec - Number(p.t) < SAXLA_SAN);
  for (const [id, t] of Object.entries(state.goren || {})) if (sec - Math.floor(Number(t) / 1000) > 2 * 86400) delete state.goren[id];
  if (state.menbeQaliq) state.menbeQaliq = state.menbeQaliq.filter(a => now-a.vaxt <= require("./qayda.cjs").TEZE_DEQ*60000);
  const emn = Object.entries(state.emn || {});
  if (emn.length > 2000) state.emn = Object.fromEntries(emn.slice(-2000));
  state.hash = [...new Set(state.hash || [])].slice(-5000);
}
// İki iş eyni şeyi götürməsin. Kilid 10 dəqiqəyə köhnəlir (iş düşsə, növbəti açılsın).
function tut(state, x, now, run) {
  const k = state.tutulub;
  if (k && String(k.id) === String(x.id) && String(k.run || "") !== String(run || "") && now - Number(k.t) < 10 * 60e3) return `başqa iş tutur (${k.run || "?"})`;
  state.tutulub = { id: String(x.id), run: String(run || ""), t: now };
  return "";
}
function burax(state, id) { if (state.tutulub && String(state.tutulub.id) === String(id)) state.tutulub = null; }
const KILID_MS = 15 * 60 * 1000;
const HAL_YOL = ".github/video-v2-hal.json";
// Köhnə jurnalda hər hesabın vaxtı ayrıca yazılmırdı. Digər hesabın
// gecikmiş qəbzi bitdi-ni dəyişəndə əvvəlki paylaşımın günü dəyişməsin.
function qebzVaxtiniSaxla(p) {
  for (const net of p.nets || []) (p.vaxt ||= {})[net] ??= p.bitdi || p.t * 1000;
}
function qeydPost(state, x, now, nets, yeniRezerv = false) {
  const t = Math.floor(now / 1000);
  const id = String(x.id);
  const Q = require("./qayda.cjs");
  const varOlan = !yeniRezerv && (state.posted || []).findLast(p => p && String(p.id) === id && t - Number(p.t) < Q.TEKRAR_DEQ * 60 &&
    !(x.sahib && x._yeniden && p.proses == null && p.t * 1000 < x._yeniden));
  const xususiyyet = require("./movzu.cjs").qeyd(x);
  if (x.yerliXeber===true && require("./yerli-xeber.cjs").adi(x)) {
    xususiyyet.yerliXeber=true;
    if (Number.isSafeInteger(x.xeberSon)) xususiyyet.xeberSon=x.xeberSon;
  }
  if (["ses","yazi"].includes(x.tercumeNovu)) xususiyyet.tercumeNovu=x.tercumeNovu;
  if (x.tercumeNovu==="yazi" && ["vaxt","səs","söz","son","sintez"].includes(x.sesSebeb)) xususiyyet.sesSebeb=x.sesSebeb;
  if (x._rezerv && x.kino && !x.sahib && x.temizIz) xususiyyet.kinoIz=x.temizIz;
  if (x.kino && !x.sahib && typeof x.tamasa==="boolean") xususiyyet.tamasa=x.tamasa;
  if (x._rezerv && !x.sahib && !x.proqnoz && R.payOf(x)==="az" && x.temizIz) xususiyyet.caprazIz=x.temizIz;
  if (x._rezerv && x._capraz) xususiyyet.capraz=true;
  if (x._rezerv && x._rezIz) xususiyyet.rezIz=x._rezIz;
  if (x._rezerv && x.title) xususiyyet.qebzIz=require("./qebz-izle.cjs").izler(x);
  if (x.proqnoz && Q.azSayilir(x)) xususiyyet.proqnoz = x.proqnoz;
  if (R.fbSehife(x)) xususiyyet.fbSehife = true;
  if (x._berpa) {
    xususiyyet.berpaAsli=x._ilkinId;
    xususiyyet.berpaNets=[...x._berpa.nets];
  }
  if (varOlan) {
    qebzVaxtiniSaxla(varOlan);
    Object.assign(varOlan,xususiyyet);
    if (varOlan.tercumeNovu==="ses") delete varOlan.sesSebeb;
    if (nets?.length) varOlan.pay = R.payOf(x);
    varOlan.nets = [...new Set([...(varOlan.nets || []), ...(nets || [])])];
    if (!varOlan.hash && x.hash) varOlan.hash = String(x.hash);
    if (!varOlan.title && x.title) varOlan.title = String(x.title).slice(0, 180);
    if (!varOlan.hadise) varOlan.hadise = Q.hadisə(x);
  } else {
    state.posted.push({ id, t, ...xususiyyet, kino: Boolean(x.kino), proses: !nets?.length && Boolean(x._rezerv), ...(x._rezerv ? {hedefler:x._rezerv} : {}), pay: R.payOf(x), title: String(x.title || "").slice(0, 180), hash: String(x.hash || ""), hadise: Q.hadisə(x), nov: x.nov || "", az: Q.azSayilir(x), nets: nets || [] });
  }
  if (x.hash && !(state.hash || []).includes(String(x.hash))) state.hash.push(String(x.hash));
  if (nets?.length) kinoQebzi(state,x,now,nets);
  burax(state, x.id);
  temize(state, now);
}
const ictimaiHesab = n => ["facebook","instagram","youtube"].includes(n);
// Tam qeydlər 14 gündən, uzaq kino siyahısı 12 klipdən sonra qısalır.
// Arxiv postu birdəfəlikdir. Yalnız açıq post açarı və media izi qalır.
function sahneQebzi(state,id,hash) {
  if (typeof id!=="string" || !/^tg-[a-zA-Z0-9_]{1,64}\/[1-9]\d{0,9}$/.test(id)) return;
  const iz=state.sahneIz ||= {};
  if (!iz[id]) iz[id]=typeof hash==="string" && /^[a-f0-9]{64}$/i.test(hash) ? hash : "";
}
function kinoQebzi(state,x,now,nets) {
  if (!x?.kino || !x.id || x.sahib || x.pay==="sahib" || x.nov==="sahib" || x.botTesdiq) return;
  // TikTok qaralaması ictimai dərc sayılmır. Fasilə ilk dərc qəbzindən başlayır.
  if (!nets.some(ictimaiHesab) || !Number.isFinite(now) || now<=0) return;
  const id = String(x.id), film = String(x.film || x.title || "").slice(0,120);
  sahneQebzi(state,id,x.hash);
  let qeyd = state.kino.find(k => k?.id===id);
  if (!qeyd) {
    qeyd = {id,t:Math.floor(now/1000),film};
    state.kino.push(qeyd);
  }
  if (!qeyd.film && film) qeyd.film=film;
  if (qeyd.tamasa==null && typeof x.tamasa==="boolean") qeyd.tamasa=x.tamasa;
}
// Köhnə keşdə və ya yarımçıq qalmış yazıda kino siyahısı natamam ola
// bilər. Yalnız ictimai qəbzdən bərpa et, rezerv və cavabsız cəhddən yox.
function kinoQebzleriniBerpa(state) {
  for (const k of state.kino) sahneQebzi(state,k.id);
  for (const p of state.posted) {
    if (!p?.kino || !Array.isArray(p.nets)) continue;
    const vaxt = p.nets.filter(ictimaiHesab).map(n=>p.vaxt?.[n] || p.bitdi || p.t*1000);
    if (vaxt.length) kinoQebzi(state,p,Math.min(...vaxt),p.nets);
  }
}
function qeydOnceden(state, x, now) {
  qeydPost(state, x, now, []);
}
// Göndəriş bitmədən asılı qalan rezerv qəbz yazmır və növbəti xəbəri
// saatlarla gözlədir. Müddət bitəndə proses bağlanır. Cavabı bilinməyən
// hesab yenidən göndərilmir.
function kohneProses(state, now = Date.now()) {
  const Q = require("./qayda.cjs");
  const baglanan = [];
  for (const p of state.posted || []) {
    if (!p?.proses) continue;
    const hedd = p.pay === "sahib" || p.nov === "sahib" ? Q.PROSES_SAHIB_MS : Q.PROSES_XEBER_MS;
    if (now - Number(p.t) * 1000 < hedd) continue;
    p.proses = false;
    p.bitdi = p.bitdi || now;
    for (const n of p.hedefler || []) {
      if ((p.nets || []).includes(n) || p.derceCatmadi?.[n]) continue;
      // Saatlıq yer cəhdin öz vaxtıdır. Bağlanma anı köhnə rezervi
      // cari saata daşıyıb təzə xəbəri saxlamasın.
      (p.cehdVaxt ||= {})[n] = p.cehdVaxt?.[n] || Number(p.t) * 1000;
    }
    baglanan.push(String(p.id));
  }
  return baglanan;
}
function kohneCehd(state, now = Date.now()) {
  const Q = require("./qayda.cjs");
  let deyisen = false;
  for (const p of [...(state.posted || []), ...(state.evvel || [])]) {
    if (!p || p.proses || p.nets?.length || !p.cehdVaxt) continue;
    // İmzalı növbədə sonrakı cəhd ilk rezervdən saatlarla gec ola bilər.
    // Həmin vaxtı dəyişmək dəqiq rəddi öz cəhdindən ayırar.
    if (p.pay==="sahib" && Number.isSafeInteger(p.sahibCehd) && p.sahibCehd>0) continue;
    const hedd = p.pay === "sahib" || p.nov === "sahib" ? Q.PROSES_SAHIB_MS : Q.PROSES_XEBER_MS;
    const esas = Number(p.t) * 1000;
    if (!Number.isFinite(esas)) continue;
    for (const [n, t] of Object.entries(p.cehdVaxt)) {
      if (Number(t) - esas > hedd) { p.cehdVaxt[n] = esas; deyisen = true; }
    }
  }
  return deyisen;
}
async function prosesBagla(state, env, f, now = Date.now()) {
  const baglanan = kohneProses(state, now);
  const duzelis = kohneCehd(state, now);
  if ((baglanan.length || duzelis) && env?.GITHUB_ACTIONS === "true")
    await ardicil(state, () => uzaqYaz(env, f, state)).catch(() => null);
  return baglanan;
}
function birlesdir(local, remote) {
  if (!remote || typeof remote !== "object") return local;
  for (const [id,hash] of Object.entries(remote.sahneIz || {})) sahneQebzi(local,id,hash);
  // Tam sətirlərdən daha uzun yaşayan media tarixçəsi demon dəyişəndə də qalır.
  if (Array.isArray(remote.hash)) local.hash = [...new Set([...remote.hash.filter(h=>typeof h==="string" && h), ...(local.hash || [])])].slice(-5000);
  const goren = new Map(local.posted.map(p => [p.id + "|" + p.t, p]));
  for (const p of [...(remote.evvel || []), ...(remote.posted || [])]) {
    if (!p?.id) continue;
    const old = goren.get(p.id + "|" + p.t);
    if (old) {
      const nets = [...new Set([...(old.nets || []), ...(p.nets || [])])];
      const vaxt = { ...p.vaxt, ...old.vaxt };
      const metaId = { ...p.metaId, ...old.metaId };
      const dercId = { ...p.dercId, ...old.dercId };
      const yoxlama = { ...old.qebzYoxla };
      for (const [net, qeyd] of Object.entries(p.qebzYoxla || {}))
        if (qeyd?.t > (yoxlama[net]?.t || 0)) yoxlama[net] = qeyd;
      const cehdVaxt = { ...old.cehdVaxt };
      for (const [net, t] of Object.entries(p.cehdVaxt || {})) cehdVaxt[net] = Math.max(cehdVaxt[net] || 0,t);
      const derceCatmadi = { ...old.derceCatmadi };
      for (const [net,t] of Object.entries(p.derceCatmadi || {})) derceCatmadi[net] = Math.max(derceCatmadi[net] || 0,t);
      const cehd = Math.max(old.sahibCehd || 0, p.sahibCehd || 0);
      if (p.bitdi > (old.bitdi || 0) || (p.havaQalan && p.bitdi === old.bitdi && old.proses && !p.proses)) Object.assign(old, p);
      if (p.proqnoz) old.proqnoz ||= p.proqnoz;
      if (p.caprazIz) old.caprazIz ||= p.caprazIz;
      if (p.yerliXeber===true) {
        old.yerliXeber=true;
        if (Number.isSafeInteger(p.xeberSon)) old.xeberSon=Math.min(old.xeberSon || Infinity,p.xeberSon);
      }
      if (old.kino && old.tamasa==null && typeof p.tamasa==="boolean") old.tamasa=p.tamasa;
      if (p.botTesdiq) old.botTesdiq = true;
      if (cehd) old.sahibCehd = cehd;
      if (Object.keys(vaxt).length) old.vaxt = vaxt;
      if (Object.keys(metaId).length) old.metaId = metaId;
      if (Object.keys(dercId).length) old.dercId = dercId;
      if (Object.keys(yoxlama).length) old.qebzYoxla = yoxlama;
      if (p.qebzIz) old.qebzIz ||= p.qebzIz;
      if (Object.keys(cehdVaxt).length) old.cehdVaxt = cehdVaxt;
      // Uzaq nüsxədəki gec bağlanma vaxtı düzəlişi geri qaytarmasın.
      kohneCehd({ posted: [old] });
      if (Object.keys(derceCatmadi).length) old.derceCatmadi = derceCatmadi;
      old.nets = nets;
      continue;
    }
    goren.set(p.id + "|" + p.t, p);
    local.posted.push(p);
    if (p.hash && !(local.hash || []).includes(String(p.hash))) local.hash.push(String(p.hash));
  }
  for (const k of remote.kino || []) {
    const varOlan = local.kino.find(p => p.id === k.id);
    if (!varOlan) local.kino.push(k);
    else if (varOlan.tamasa == null && typeof k.tamasa === "boolean") varOlan.tamasa = k.tamasa;
  }
  kinoQebzleriniBerpa(local);
  // Köhnə uzaq qeydlər sonda əlavə olunsa da, 80-lik pəncərədən təzə yerli qəbz düşməsin.
  local.posted.sort((a, b) => a.t - b.t);
  local.kino.sort((a, b) => a.t - b.t);
  if (Number.isSafeInteger(remote.basketbolSon) && remote.basketbolSon>(local.basketbolSon||0)) local.basketbolSon=remote.basketbolSon;
  if (remote.igBaxisHal?.t>(local.igBaxisHal?.t||0)) local.igBaxisHal=remote.igBaxisHal;
  if (remote.igBaxis?.t>(local.igBaxis?.t||0)) local.igBaxis=remote.igBaxis;
  // Qəbz yazılanda jurnaldan eyni kilidin JSON nüsxəsi gəlir.
  // Yalnız başqa iş və ya başqa vaxt yerli təsdiqi qüvvədən salır.
  if (remote.kilid && (remote.kilid.run !== local.kilid?.run || remote.kilid.t !== local.kilid?.t))
    local.kilid = remote.kilid;
  for (const net of ["facebook","instagram","telegram","youtube"]) {
    const son = remote.fasileSon?.[net];
    if (Number.isSafeInteger(son) && son > (local.fasileSon?.[net] || 0))
      (local.fasileSon ||= {})[net] = son;
  }
  local.sahibBitdi = [...new Set([...(local.sahibBitdi || []), ...(remote.sahibBitdi || [])].map(String))];
  return local;
}
function kilidYoxla(state, run, now) {
  const k = state?.kilid;
  if (!k || String(k.run) === String(run || "")) return "";
  if (now - Number(k.t) < KILID_MS) return `başqa demon işləyir (${k.run})`;
  return "";
}
async function runBitib(env, f, runId) {
  const token = tokenOf(env);
  if (!token || !runId || runId === "yerli" || typeof f !== "function") return false;
  const repo = env.VIDEO_V2_REPO || "8ulduz/8ulduz";
  const r = await f(`https://api.github.com/repos/${repo}/actions/runs/${encodeURIComponent(runId)}`, {
    headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "user-agent": "8ulduz-video-v2" },
    signal: AbortSignal.timeout(8000),
  }).catch(() => null);
  if (!r?.ok || !r.json) return false;
  const j = await r.json().catch(() => null);
  // Naməlum cavab əvvəlki işçinin dayandığını sübut etmir.
  return j?.status === "completed" && (j.id == null || String(j.id) === String(runId));
}
function kilidTut(state, run, now) {
  state.kilid = { run: String(run || "yerli"), t: now };
}
function slim(state) {
  // Son 80 tam qeyddən əvvəlki 24 saatlıq hesabı da saxla. Gecikən
  // qəbz və sahibin təkrar cəhdi ilk rezervdən sonra gələ bilər.
  const son = Math.max(state.kilid?.t || 0, (state.posted.at(-1)?.t || 0) * 1000);
  const evvel = state.posted.slice(0,-80).filter(p => {
    if (!p.nets?.length && !p.proses && !p.cehdVaxt && !p.havaQalan && p.pay !== "sahib") return false;
    const vaxt = Math.max(p.t * 1000, p.bitdi || 0, ...Object.values(p.vaxt || {}), ...Object.values(p.cehdVaxt || {}));
    return son - vaxt < 86400e3;
  }).map(({id,_avtoId,berpaAsli,berpaNets,botTesdiq,t,title,bolme,menbe,hash,nov,pay,nets,az,kino,tamasa,proqnoz,havaQalan,qalan,capraz,caprazIz,fbSehife,hadiseId,coxMuhum,ikinci,vaxt,metaId,hadise,bitdi,cehdVaxt,derceCatmadi,sahibCehd,proses,hedefler,yerliXeber,xeberSon,qebzIz,qebzYoxla,dercId,rezIz}) =>
    ({id,_avtoId,berpaAsli,berpaNets,botTesdiq,t:Number(t),title,bolme,menbe,hash,nov,pay,nets:nets || [],az,kino,tamasa,proqnoz,fbSehife,hadiseId,coxMuhum,ikinci,vaxt,metaId,hadise:hadise?.slice(0,180),
      bitdi,cehdVaxt,derceCatmadi,sahibCehd,proses,havaQalan,qalan,capraz,caprazIz,qebzIz,qebzYoxla,dercId,rezIz,yerliXeber,xeberSon,hedefler:proses || havaQalan || capraz ? hedefler : undefined}));
  const Y=require("./yerli-xeber.cjs");
  const vaxt=state.posted.reduce((t,p)=>Math.max(t,p.vaxt?.instagram || 0,p.vaxt?.facebook || 0),son);
  const yerli12={t:vaxt,instagram:Y.hesab(state.posted,vaxt),facebook:Y.hesab(state.posted,vaxt,"facebook")};
  return { v: 1, evvel, yerli12, sahneIz:state.sahneIz, basketbolSon:state.basketbolSon, igBaxis:state.igBaxis, igBaxisHal:state.igBaxisHal, montaj:state.montaj, tiktok:state.tiktok, fasileSon:state.fasileSon, kilid: state.kilid || null, kino: (state.kino || []).slice(-12), posted: (state.posted || []).slice(-80), hash: [...new Set(state.hash || [])].slice(-500), sahibBitdi: (state.sahibBitdi || []).slice(-200) };
}
function tokenOf(env) { return String(env.VIDEO_V2_GH_TOKEN || env.GITHUB_TOKEN || "").trim(); }
async function uzaqOxu(env, f = globalThis.fetch, versiya = {}) {
  const token = tokenOf(env);
  if (!token || typeof f !== "function") return null;
  const repo = env.VIDEO_V2_REPO || "8ulduz/8ulduz";
  const r = await f(`https://api.github.com/repos/${repo}/contents/${HAL_YOL}?ref=video-v2-durum`, {
    headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "user-agent": "8ulduz-video-v2" },
    signal: AbortSignal.timeout(8000),
  }).catch(() => null);
  if (!r || r.status===408 || (r.status>=500 && r.status<600)) versiya.oxuYeniden=true;
  if (r?.status === 404) return { yox: true };
  if (!r?.ok) return null;
  const j = await r.json().catch(() => null);
  try {
    const hal = JSON.parse(Buffer.from(String(j?.content || "").replace(/\n/g, ""), "base64").toString("utf8"));
    if (!Array.isArray(hal?.posted) || !hal.posted.every(p => p?.id && Number.isFinite(Number(p.t)))) return null;
    if (hal.posted.some(p => (p.nets != null && !Array.isArray(p.nets)) ||
        (p.hedefler != null && !Array.isArray(p.hedefler)))) return null;
    if (hal.evvel != null && (!Array.isArray(hal.evvel) || !hal.evvel.every(p => p?.id && Number.isFinite(p.t) && Array.isArray(p.nets)))) return null;
    if (hal.kilid && (!hal.kilid.run || !Number.isFinite(Number(hal.kilid.t)))) return null;
    if (["kino","sahibBitdi"].some(k => hal[k] != null && !Array.isArray(hal[k]))) return null;
    return { hal, sha: j.sha };
  } catch { return null; }
}
async function uzaqYaz(env, f = globalThis.fetch, state, versiya, yoxla) {
  const token = tokenOf(env);
  if (!token) return { ok: false, status: 0, sebeb: "açar yoxdur" };
  const repo = env.VIDEO_V2_REPO || "8ulduz/8ulduz";
  // Qəbz ayrıca gələndə də əvvəl son vəziyyəti birləşdir.
  if (!versiya) {
    versiya = {};
    if (!await uzaqAl(state, env, f, versiya)) return { ok: false, status: 0 };
  }
  // Yalnız birləşdirdiyimiz versiyanın üzərinə yazırıq. 409-dan sonra yeni SHA
  // götürüb köhnə məzmunu göndərsək, digər işin təzə qəbzləri itə bilər.
  const body = JSON.stringify({ branch: "video-v2-durum", message: "Video v2 halı",
    sha: versiya.sha, content: Buffer.from(JSON.stringify(slim(state))).toString("base64") });
  for (let cehd = 0; cehd < 3; cehd++) {
    const r = await require("./kecid.cjs").budaqYaz(repo, () => {
      const sebeb = yoxla?.();
      if (sebeb) return {dayan:true,sebeb};
      return f(`https://api.github.com/repos/${repo}/contents/${HAL_YOL}`, {
        method: "PUT", headers: { authorization: `Bearer ${token}`, "content-type": "application/json", "user-agent": "8ulduz-video-v2" },
        signal: AbortSignal.timeout(20000), body,
      });
    }).catch(() => null);
    if (r?.dayan) return r;
    if (!r) return { ok: false, status: 0 };
    if (r.status !== 409 || cehd === 2) return { ok: r.status === 200 || r.status === 201, status: r.status };
  }
}
// Təkcə PUT deyil, jurnalı oxumaqdan yerli təsdiqə qədər bütün əməliyyat ardıcıldır.
// Paralel qəbz öz yerli qeydini dərhal edir, yazı növbəsi çatanda ən yeni halı göndərir.
const yazilar = new WeakMap();
function ardicil(state, emel) {
  const is = (yazilar.get(state) || Promise.resolve()).then(emel);
  yazilar.set(state, is.catch(() => {}));
  return is;
}
async function uzaqAl(state, env, f, versiya = {}) {
  const remote = await uzaqOxu(env, f, versiya).catch(() => null);
  if (remote?.yox) {
    const tarixce = state.kilid || ["posted","hash","kino","sahibBitdi","gozle"].some(k => state[k]?.length);
    if (tarixce && env.GITHUB_ACTIONS === "true") return null;
  } else if (!remote?.hal && env.GITHUB_ACTIONS === "true") return null;
  if (remote?.hal) {
    versiya.sha = remote.sha;
    versiya.hal = remote.hal;
    birlesdir(state, remote.hal);
  }
  return state;
}
async function kilidCanli(state, env, f, now, run) {
  const k = kilidYoxla(state, run, now);
  if (!k) return "";
  if (await runBitib(env, f, state.kilid?.run)) { state.kilid = null; return ""; }
  return k;
}
const tesdiqliKilid = new WeakMap();
function ozKilid(state, env, now) {
  const k = state.kilid;
  return k && k === tesdiqliKilid.get(state) && String(k.run) === String(env.GITHUB_RUN_ID || "yerli") &&
    now >= k.t && now - k.t < 60000;
}
function hazir(state, env, f, now) {
  // Seçim təsdiqli dəqiqə ərzində qəbzlərin PUT növbəsini gözləmir.
  // Hər dərc əvvəlki kimi uzaq jurnalda, ardıcıl rezervdən keçir.
  if (ozKilid(state,env,now)) return Promise.resolve({ok:true});
  return ardicil(state, () => kilidHazir(state, env, f, now));
}
async function kilidHazir(state, env, f, now) {
  const run = env.GITHUB_RUN_ID || "yerli";
  if (ozKilid(state,env,now)) return { ok: true };
  const namized = structuredClone(state), versiya = {};
  if (!await uzaqAl(namized, env, f, versiya)) return { ok: false, sebeb: "göndəriş jurnalı oxunmadı" };
  const k = await kilidCanli(namized, env, f, now, run);
  if (k) return { ok: false, sebeb: k };
  kilidTut(namized, run, now);
  if (env.GITHUB_ACTIONS === "true") {
    const w = await uzaqYaz(env, f, namized, versiya).catch(() => null);
    if (!w?.ok) return { ok: false, sebeb: `kilid yazılmadı (${w?.status || "?"})` };
  }
  birlesdir(state, namized);
  tesdiqliKilid.set(state, state.kilid);
  return { ok: true };
}
function dercNomresi(p,net,id) {
  if (typeof id!=="string") return;
  if ((net==="instagram" || net==="facebook") && /^[1-9]\d{0,24}$/.test(id))
    (p.metaId ||= {})[net]=id;
  // metaId.telegram başqa məqsədlə, ilkin faylı oxumaq üçün istifadə olunur.
  if ((net==="telegram" && /^[1-9]\d{0,9}$/.test(id)) || (net==="youtube" && /^[\w-]{11}$/.test(id)))
    (p.dercId ||= {})[net]=id;
}
function qebz(state, x, env, f, qaralama) {
  return async (net, mediaId) => {
    if (!["instagram","facebook","youtube","tiktok"].includes(net) && !(x.sahib && net === "telegram")) return;
    // Meta üçün əlavə rezerv ilkin TikTok qaralamasının ünvanını dəyişmir.
    const p = state.posted.findLast(p => p.id === String(x.id) && (net!=="tiktok" || !p.capraz));
    if (!p || p.nets.includes(net) || (qaralama && (net !== "tiktok" || p.t !== qaralama.rezT))) return;
    qebzVaxtiniSaxla(p);
    p.nets.push(net);
    p.bitdi = Date.now();
    (p.vaxt ||= {})[net] = qaralama?.vaxt || p.bitdi;
    // Yalnız platformanın açıq dərc nömrəsi. Keçid və yükləmə açarı saxlanmır.
    dercNomresi(p,net,mediaId);
    kinoQebzi(state,x,p.bitdi,[net]);
    if (env.GITHUB_ACTIONS === "true") await ardicil(state, () => uzaqYaz(env, f, state)).catch(() => null);
  };
}
// Siyahılar arxa planda oxunur. Yalnız nəticə yazılan vaxt jurnalın
// növbəsinə gir. Başqa rezervə, köhnə işçiyə və ya iki hesaba qəbz köçürmə.
function qebzleriYaz(state, env, f, net, yoxla) {
  return ardicil(state,async()=>{
    const yer=structuredClone(state), v={};
    if (env.GITHUB_ACTIONS==="true") {
      if (!await uzaqAl(yer,env,f,v) || !v.sha ||
          String(v.hal?.kilid?.run)!==String(env.GITHUB_RUN_ID) || !env.GITHUB_RUN_ID) return null;
    }
    const cavab=yoxla(yer,v.hal,(p,id,vaxt)=>{
      qebzVaxtiniSaxla(p);
      p.nets.push(net);
      (p.vaxt ||= {})[net]=vaxt;
      dercNomresi(p,net,id);
      if (p.kino && p.pay!=="sahib") kinoQebzi(yer,p,vaxt,[net]);
    });
    if (!cavab.say) return cavab;
    if (env.GITHUB_ACTIONS==="true" && !(await uzaqYaz(env,f,yer,v))?.ok) return null;
    birlesdir(state,yer);
    return cavab;
  });
}
// Uzaq jurnalı oxuyanda və ya PUT növbəsində gözləyəndə yeni hüquq
// siqnalı gələ bilər. Kilid altında yoxlanmayan hesaba cəhd yazmırıq.
function kinoYoxla(state,x,hesablar,now,yoxla) {
  if (!x.kino) return yoxla;
  return () => {
    const t = Math.max(now,state.nezaretFasile?.t || 0);
    return yoxla?.() || Nezaret.sebeb(state,x,t) ||
      (hesablar.some(n=>Nezaret.kinoBagli(state,n,t)) ? "kino üzrə aktiv blok" : "");
  };
}
// Növbədə köhnə keş bərpa olunsa belə, hər ictimai cəhd yalnız bir dəfə başlayır.
// Cavab itəndə cəhdi geri açmırıq. Qaralamada bunun əvəzinə TikTok-un publish_id-si var.
function sahibCehd(state, g, x, { env, f, now, yoxla }) {
  return ardicil(state, async () => {
    const yer = structuredClone(state), v = {}, run = env.GITHUB_RUN_ID || "yerli";
    if (!await uzaqAl(yer, env, f, v)) return null;
    const tap = hal => hal?.posted.findLast(p => p.id === g.id) || hal?.evvel?.findLast(p => p.id === g.id);
    const p = tap(yer), son = env.GITHUB_ACTIONS === "true" ? tap(v.hal) : p;
    const uygundur = q => q?.pay === "sahib" && q.t === g.rezT && (!q.hash || q.hash === x.hash) && Array.isArray(q.nets);
    if (!x.sahib || !uygundur(p) || !uygundur(son) || !Number.isSafeInteger(g.cehd) || (p.sahibCehd || 0) !== g.cehd ||
      (son.sahibCehd || 0) !== g.cehd) {
      birlesdir(state, yer);
      return { dayan:true };
    }
    const Q = require("./qayda.cjs");
    // Yerli dəqiq rədd cavabı hələ uzağa yazılmamış ola bilər. Ən son
    // birləşmiş cəhdin vaxtı rədd qeydi ilə eyni deyilsə bu hesabı açma.
    // Köhnə yığcam formatda rezervin izi saxlanmırdı. Orada yer
    // tutan cəhdin davamını yalnız eyni nəsil imzalı növbə təsdiqləyir.
    // Yeni rezerv, nəticəsi araşdırılan cəhd və ya başqa nəslin rəddi
    // bu uyğunluqdan istifadə edə bilməz.
    const yigcam = g.cehd>0 && !p.rezIz && !p.qebzIz && !p.hedefler &&
      v.hal?.evvel?.some(q=>q.id===p.id && q.t===p.t && q.sahibCehd===g.cehd);
    const qalan = g.tekrar.filter(n => !p.nets.includes(n) &&
      (n==="tiktok" || !p.cehdVaxt?.[n] || Q.dercsiz(p,n) ||
       (yigcam && !p.qebzYoxla?.[n] && !p.derceCatmadi?.[n] && son.cehdVaxt?.[n]===p.cehdVaxt[n])));
    if (!qalan.length) { birlesdir(state,yer); return { yalniz:[] }; }
    // Təkrar yalnız dərc sorğusu getməyən hesablar üçündür. Eyni yerin
    // əvvəlki rezervini iki dəfə sayma, digər qəbzləri isə olduğu kimi saxla.
    const plan = R.plan({...yer,nezaretFasile:state.nezaretFasile,posted:yer.posted.map(q => q === p ? {...q,cehdVaxt:{}} : q)},now,env,x);
    const yalniz = qalan.filter(n => plan.sahib.includes(n));
    if (!yalniz.length) return null;
    yoxla = kinoYoxla(state,x,yalniz,now,yoxla);
    if (await kilidCanli(yer, env, f, now, run)) return null;
    if (yoxla?.()) return null;
    for (const n of yalniz) if (n !== "tiktok") (p.cehdVaxt ||= {})[n] = now;
    kilidTut(yer, run, now);
    p.sahibCehd = g.cehd + 1;
    if (env.GITHUB_ACTIONS === "true") {
      if (!v.sha || !(await uzaqYaz(env, f, yer, v, yoxla).catch(() => null))?.ok) return null;
    }
    birlesdir(state, yer);
    return { yalniz, saxla:qalan.filter(n => !yalniz.includes(n)) };
  });
}
async function bitir(state, x, now, nets, env, f, qeyriMueyyen = [], tekrar = []) {
  qeydPost(state, x, now, nets);
  const p = state.posted.findLast(p => p.id === String(x.id) && now/1000 - p.t < 2700);
  if (p) {
    p.proses = false;
    p.bitdi = env.GITHUB_ACTIONS === "true" ? Date.now() : now;
    for (const n of nets) (p.vaxt ||= {})[n] ??= p.bitdi;
    for (const n of qeyriMueyyen) (p.cehdVaxt ||= {})[n] = p.bitdi;
    // Yalnız dərc sorğusuna çatmayan və ya həddə görə ümumiyyətlə
    // seçilməyən hesabı burax. Cavabı itən sorğu yenidən getmir.
    if (p.proqnoz && p.hedefler && require("./hava.cjs").ozumuz(x)) {
      p.havaQalan = R.hedefler(env,x).filter(n=>!p.nets.includes(n) && !Object.hasOwn(p.cehdVaxt||{},n) &&
        (!p.hedefler.includes(n) || tekrar.includes(n)));
    }
    // Bir Meta hesabına çıxan xəbər o birinə də getməlidir. Yer dolu
    // olsa və ya 10 dəqiqə keçsə də qalan hesab gözləyir.
    if (p.pay === "az" && p.nets?.some(n => n === "facebook" || n === "instagram")) {
      p.qalan = ["facebook","instagram"].filter(n => !p.nets.includes(n) && !p.cehdVaxt?.[n]);
      if (!p.qalan.length) delete p.qalan;
    }
  }
  if (env.GITHUB_ACTIONS === "true") await ardicil(state, () => uzaqYaz(env, f, state)).catch(() => null);
}
async function rezerv(state, x, opts) {
  let r=await ardicil(state, () => rezervYaz(state, x, opts));
  // Təkcə PUT-dan əvvəlki GET kəsiləndə montajı saxla. Fasilə yazı
  // növbəsindən kənardadır. Hər oxunuşda son qəbzlər və kilid yoxlanır.
  if (!r.oxuYeniden || !opts?.saat || !x.yerliXeber || !Number.isSafeInteger(x.xeberSon)) return r;
  for (const ms of [1000,3000]) {
    if (opts.saat()+ms>=x.xeberSon) break;
    await new Promise(resolve=>setTimeout(resolve,ms));
    const sebeb=opts.yoxla?.();
    if (sebeb) return {ok:false,sebeb};
    const now=opts.saat();
    if (now>=x.xeberSon) return {ok:false,sebeb:"10 dəqiqə həddi"};
    r=await ardicil(state, () => rezervYaz(state,x,{...opts,now}));
    if (r.ok) return {...r,rezervVaxt:now};
    if (!r.oxuYeniden) break;
  }
  return r;
}
async function rezervYaz(state, x, { env = process.env, fetch: f = globalThis.fetch, now = Date.now(), run, kinoQalan, yoxla } = {}) {
  const Y=require("./yerli-xeber.cjs");
  if (env.VIDEO_YERLI_XEBER==="1" && Y.adi(x) && (!x.yerliXeber || x._yerli!==true ||
      Y.kohneMovzu(x) || Y.mekan(x)===false || !Number.isSafeInteger(x.xeberSon) || now>=x.xeberSon))
    return {ok:false,sebeb:"təzə yerli hadisə təsdiqlənmədi"};
  const namized = structuredClone(state), versiya = {};
  if (!await uzaqAl(namized, env, f, versiya)) return { ok: false, sebeb: "göndəriş jurnalı oxunmadı",
    ...(versiya.oxuYeniden ? {oxuYeniden:true} : {}) };
  // Seçimdən bəri başqa montaj son yeri tuta bilər. Uzaq jurnalı
  // birləşdirdikdən sonra, eyni kilid altında hədəfləri yenidən hesabla.
  namized.nezaretFasile = state.nezaretFasile;
  const pay = R.plan(namized,now,env,x);
  let yalniz = pay[R.payOf(x)];
  if (!yalniz.length) return { ok:false, sebeb:"paylaşım həddi və ya 60/40 bölgüsündə uyğun yer yoxdur" };
  const is = run || env.GITHUB_RUN_ID || "yerli";
  const Q = require("./qayda.cjs");
  const W = require("./hava.cjs"), hava = W.ozumuz(x);
  let tarixce = namized;
  if (x.proqnoz && !x.sahib) {
    if (!hava || x.id!=="hava-"+W.sabah(now) || x.proqnoz!==W.sabah(now) || !W.vaxt(env,now) ||
        !x.hash || x.hash!==x.temizIz || R.payOf(x)!=="az")
      return {ok:false,sebeb:"sabahın hava proqnozu təsdiqlənmədi"};
    const qalan = W.qalan(namized,x.proqnoz,now,env,x);
    yalniz = yalniz.filter(n=>qalan.includes(n));
    if (!yalniz.some(n=>n!=="tiktok"))
      return {ok:false,sebeb:"sabahın hava proqnozu üçün açıq hesab yoxdur"};
    // Kvota bütün qəbzlər üzərindən hesablandı. Yalnız dublikat
    // müqayisəsində bu buraxılışın eyni imzalı əvvəlki cəhdini çıxar.
    const posted = namized.posted.filter(p=>p.proqnoz!==x.proqnoz);
    if (posted.length!==namized.posted.length)
      tarixce = {...namized,posted,hash:namized.hash.filter(h=>h!==x.hash)};
  }
  if (kinoQalan) {
    // Yalnız bu montajın ilk rezervinə daxil olmayan tək Meta hesabı.
    // Qəbz və ya cavabı naməlum cəhd, hətta köhnə keşlə də yenilənmir.
    const {net,rezT}=kinoQalan;
    const tap=s=>s?.posted?.findLast(p=>p.id===String(x.id));
    const p=tap(namized), son=env.GITHUB_ACTIONS==="true" ? tap(versiya.hal) : p;
    const uygun=a=>a?.kino && a.pay==="diger" && !a.proses && a.t===rezT && a.hash===x.hash &&
      a.kinoIz===x.temizIz && a.hedefler?.length && !a.hedefler.includes(net) && !a.cehdVaxt?.[net] &&
      !a.nets.includes(net) && a.nets.some(n=>n==="facebook" || n==="instagram");
    if (!x.kino || x.sahib || x.tesdiqli || x._berpa || !Q.avtomatik(x) || !x.hash || !x.temizIz ||
        !["facebook","instagram"].includes(net) || !yalniz.includes(net) ||
        !uygun(p) || !uygun(son) || now<rezT*1000 || now-rezT*1000>=1800000 ||
        Q.gunBasi(now)!==Q.gunBasi(rezT*1000)) return {ok:false,sebeb:"səhnənin digər hesabı uyğun deyil"};
    yalniz=[net];
    tarixce={...namized,posted:namized.posted.filter(q=>q!==p),hash:namized.hash.filter(h=>h!==x.hash)};
    (p.cehdVaxt ||= {})[net]=now;
  } else if (x.kino && !x.sahib) {
    const iz=namized.sahneIz || {};
    if (Object.hasOwn(iz,x.id) || (x.hash && Object.values(iz).includes(x.hash)))
      return {ok:false,sebeb:"kino: arxiv səhnəsi artıq dərc edilib"};
    const sebeb = Q.kinoYeri(namized,now,x.film || x.title,require("../video-kino.cjs").options(env).filmGun,x.id);
    if (sebeb || !R.kinoYeri(pay,now)) return {ok:false,sebeb:sebeb || "kino üçün Meta növbəsi gözlənilir"};
  }
  const te = Q.tekrar(x, tarixce, now, {env}) || require("./movzu.cjs").novbe(x,tarixce,now);
  if (te) return { ok: false, sebeb: te };
  if (x._catib?.length) yalniz = yalniz.filter(n=>!x._catib.includes(n));
  if (x._capraz) {
    // Təkcə seçimin köhnə siyahısına etibar etmə. Birinci göndəriş
    // hələ cavab gözləyə və ya qəbz uzaq jurnalda görünə bilər.
    const Cpr = require("./capraz.cjs");
    const rows = namized.posted.filter(p=>p.id===String(x.id));
    const ilk = rows.find(p=>p.pay==="az" && p.nets?.some(n=>["facebook","instagram","youtube"].includes(n)));
    if (!ilk || x.sahib || x.proqnoz || R.payOf(x)!=="az" ||
        rows.some(p=>p.t>=Math.floor(now/1000) || (p.hash && p.hash!==x.hash) || (p.caprazIz && p.caprazIz!==x.temizIz)))
      return {ok:false,sebeb:"qalan hesabın əvvəlki dərci və ya faylı təsdiqlənmədi"};
    const qalan = Cpr.qalan(ilk,now,namized);
    yalniz = yalniz.filter(n => qalan.includes(n) && x._caprazNet?.includes(n) &&
      (env.VIDEO_YERLI_XEBER!=="1" || Y.catdirilaBiler(rows,n,now)));
  }
  if (!yalniz.length) return { ok:false, sebeb:"eyni video həmin hesaba yenidən verilib" };
  yoxla = kinoYoxla(state,x,yalniz,now,yoxla);
  const k = await kilidCanli(namized, env, f, now, is);
  if (k) return { ok: false, sebeb: k };
  const sebeb = yoxla?.();
  if (sebeb) return {ok:false,sebeb};
  kilidTut(namized, is, now);
  // Qalan hesabın öz rezervi olmalıdır. Əks halda əvvəlki 45 dəqiqənin
  // qəbzinə birləşir, həm təkrar sorğu, həm də boş görünən yer yaranır.
  const rezIz = !kinoQalan && env.GITHUB_ACTIONS==="true" ? require("node:crypto").randomUUID() : "";
  if (!kinoQalan) qeydPost(namized, { ...x, _rezerv:yalniz, _rezIz:rezIz }, now, [], hava || x._capraz);
  if (env.GITHUB_ACTIONS === "true") {
    let w = await uzaqYaz(env, f, namized, versiya, yoxla).catch(() => null);
    if (w?.dayan) return {ok:false,sebeb:w.sebeb};
    if (!w?.ok && rezIz && w?.status!==409) {
      // Cavab gecikəndə yazı düşmüş ola bilər. Jurnal bir az sonra görünə bilər.
      for (let oxu = 0; oxu < 3 && !w?.ok; oxu++) {
        if (oxu) await new Promise(r => setTimeout(r, 400));
        const yox = bos();
        if (!await uzaqAl(yox, env, f)) continue;
        if (String(yox.kilid?.run)!==String(is) || yox.kilid?.t!==now) continue;
        const p = yox.posted.findLast(p => p.rezIz===rezIz && p.id===String(x.id) && p.t===Math.floor(now/1000) &&
          p.proses && !p.nets?.length && p.hedefler?.length===yalniz.length &&
          yalniz.every(n => p.hedefler.includes(n) && !p.cehdVaxt?.[n]));
        if (p) w = { ok: true, status: w?.status || 0 };
      }
    }
    if (!w?.ok) return { ok: false, sebeb: `vəziyyət yazılmadı (${w?.status || "?"}), paylaşılmır` };
  }
  // Gözləyərkən başqa videoya gəlmiş qəbzlər və növbədəki dəyişikliklər qalır.
  birlesdir(state, namized);
  tesdiqliKilid.set(state, state.kilid);
  burax(state, x.id);
  temize(state, now);
  if (env.VIDEO_V2_HAL) { try { yaz(env.VIDEO_V2_HAL, state); } catch { /* yerli fayl ikinci nüsxədir */ } }
  return { ok:true, yalniz };
}
function azadSiyasi(state) {
  const Q = require("./qayda.cjs");
  const acilan = [];
  for (const [id, e] of Object.entries(state.emn || {})) {
    if (!e || !/^(tg|ig)-/.test(id)) continue;
    const siyasi = e.red === "siyasi" || /xarici mənbədən/i.test(e.sebeb || "");
    if (!siyasi || Q.siyasiHucum(e.sebeb)) continue;
    acilan.push(`${id}: ${String(e.sebeb || e.red || "").slice(0, 120)}`);
    delete state.emn[id];
  }
  return acilan;
}
function qeydEmn(state, id, sebeb, red, now) {
  const k = String(id || "");
  const kohne = state.emn[k];
  // Daha sərt hökm əvvəlki redaksiya rəddinin arxasında qalmamalıdır.
  if (!k || (kohne && !(["usaq","cilpaq"].includes(red) &&
      ["ai","qan","siyasi"].includes(kohne.red)))) return;
  state.emn[k] = { t: Math.floor(now / 1000), sebeb: String(sebeb || "").slice(0, 200), red: String(red || "") };
}
module.exports = { qebz, qebzleriYaz, sahibCehd, bitir, bos, oxu, yaz, gor, temize, tut, burax, qeydPost, qeydOnceden, kohneProses, kohneCehd, prosesBagla, qeydEmn, azadSiyasi, birlesdir, kilidYoxla, kilidTut, hazir, rezerv, uzaqAl, runBitib, KILID_MS, HAL_YOL };
