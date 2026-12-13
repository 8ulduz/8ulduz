"use strict";
const { azMovzu } = require("./az-movzu.cjs");
const plan = {
  instagram: { min: 48, max: 64, az: 60, dunya: 15, maraqli: 15, sahib: 10 },
  facebook: { min: 30, max: 30, az: 70, dunya: 15, maraqli: 10, sahib: 5 },
  youtube: { min: 15, max: 15, az: 40, dunya: 20, maraqli: 20, sahib: 20 },
  tiktok: { min: 10, max: 10, az: 40, dunya: 20, maraqli: 30, sahib: 10 }
};
const novler = ["az","dunya","maraqli","sahib"];
const gun = t => Math.floor((t + 14400) / 86400);
function nov(x) {
  const tur = x.tur || x.kind || x.k;
  // Hesab siyahısında sahib işarəsi hesabın kim tərəfindən təklif olunduğunu bildirir.
  if (x.sahibId || x.sahibBot || ((x.sahib || x.sh) && tur !== "hesab")) return "sahib";
  if (tur === "hesab" && x.sahib) x = { ...x, sahib: false };
  if (x.qaynar || x.tecili || x.q || x.az || tur === "hava" || azMovzu(x)) return "az";
  if (tur === "dunya" || x.movzu === "xeber" || x.category === "dunya" && !["x","hesab","kino","maraqli"].includes(tur)) return "dunya";
  if (["x","hesab","kino","maraqli"].includes(tur)) return "maraqli";
  if (tur === "kanal" && (x.title || x.az === false)) return "dunya";
  return "az";
}
// Kəsrli yerlər ən böyük qalığa verilir. Bərabər qalıqda gündən-günə növbələşir
// (Facebook: dünya 4,5 və sahib 1,5). Cəm həmişə tam günlük hədəfdir.
function yerler(p, d, n = p.max) {
  const yer = Object.fromEntries(novler.map(k => [k, Math.floor(n * p[k] / 100)]));
  const sira = [...novler].sort((a,b) => n * p[b] % 100 - n * p[a] % 100 ||
    (d % 2 ? -1 : 1) * (novler.indexOf(a) - novler.indexOf(b)));
  const qalan = n - Object.values(yer).reduce((a,b) => a + b, 0);
  for (const k of sira.slice(0, qalan)) yer[k]++;
  return yer;
}
// Yalnız hələ istifadə olunmamış yerləri dəyiş. Əvvəlki paylaşımlar silinmir.
function sahibPayi(yer, say) {
  let artiq = say.sahib - yer.sahib;
  for (const k of ["maraqli", "dunya", "az"]) {
    if (artiq <= 0) break;
    const n = Math.min(artiq, Math.max(0, yer[k] - say[k]));
    yer[k] -= n;
    yer.sahib += n;
    artiq -= n;
  }
  return yer;
}
// Gündəlik pay Bakı vaxtına görədir. Platformanın sürüşən 24 saatlıq həddi ayrıca qalır.

// Meta üzrə gündəlik xəbər yerləri. Eyni video hər şəbəkədə yalnız həmin şəbəkə
// uğuru təsdiqləyəndən sonra bir dəfə sayılır. Hava digər 9 yeri tutmur.
const XEBER_HEDEF=10;
function xeberSay(net,state,now) {
  const d=gun(now/1000), ids=new Set();
  let hava=0;
  for(const [ts,e] of Object.entries(state.pn||{})){
    if(!e || e.sinaq || !e.n?.includes(net))continue;
    const at=e.tk?.[net]?.ok ? e.tk[net].t : Number(ts);
    if(gun(at)!==d)continue;
    if(e.tur==="hava"){hava=1;continue;}
    if(e.xeb===1 || (e.xeb==null && e.pay!=="sahib" && (["xeber","qaynar","dunya"].includes(e.tur)||e.tur==="kanal"&&e.az)))
      ids.add(String(e.videoId || e.i?.[net] || ts));
  }
  return {say:ids.size,hava,qalan:Math.max(0,XEBER_HEDEF-1-ids.size),cem:ids.size+hava};
}
function xeberYer(b,x) {
  if(!b.xeber || !x?.id)return "";
  const h=b.xeber;
  if(x.tur==="hava")return h.hava?"bu gün hava videosu artıq paylaşılıb":"";
  if(require("./video-tekrar.cjs").avtomatikXeber(x))
    return h.qalan ? "" : "gündəlik xəbər yerləri dolub, hava ayrıca sayılır";
  return b.p.max-b.n <= h.qalan+(1-h.hava) ? "qalan yerlər xəbər və hava üçündür" : "";
}

function bolgu(net, state, now) {
  const p = plan[net], sec = Math.floor(now / 1000), d = gun(sec), deq = Math.floor((sec + 14400) % 86400 / 60);
  const say = { az: 0, dunya: 0, maraqli: 0, sahib: 0 };
  let n = 0;
  const meta = net === "instagram" || net === "facebook";
  for (const [key, e] of Object.entries((meta ? state.pn : state.posted) || {})) {
    if (!e || e.sinaq || gun(meta ? Number(key) : e.t) !== d) continue;
    if (meta ? !e.n?.includes(net) : /^[th]:/.test(key) || e.d || (net === "youtube" ? !e.v : /^(FAILED|upload_failed)/.test(e.s))) continue;
    say[novler.includes(e.pay) ? e.pay : nov(e)]++;
    n++;
  }
  const kecen = Math.max(0, Math.min(960, deq - 480));
  const geri = n < Math.floor(kecen * p.min / 960);
  const yer = sahibPayi(yerler(p, d), say);
  const minYer = sahibPayi(yerler(p, d, p.min), say);
  const bal = k => say[k] >= yer[k] ? -Infinity : (n + 1) * p[k] / 100 - say[k];
  const sira = novler.filter(k => say[k] < yer[k]).sort((a,b) =>
    Number(say[b] < minYer[b]) - Number(say[a] < minYer[a]) || bal(b) - bal(a));
  return { p, say, n, deq, geri, bal, yer, sira, ...(meta?{xeber:xeberSay(net,state,now)}:{}) };
}
// Sahibin ilkin payı ehtiyatdır. Qaynar xəbər də bu yerləri tutmur.
function youtubeYer(b, x, hedd = b.p.max) {
  if (b.p !== plan.youtube) return "";
  const yer = Math.round(b.p.max * b.p.sahib / 100);
  if (nov(x) === "sahib") return b.n >= Math.min(hedd, b.p.max) ? "gündəlik video həddi dolub" : "";
  return b.n - b.say.sahib >= Math.min(hedd, b.p.max) - yer ? "qalan yerlər sahibin videoları üçündür" : "";
}
function saxla(b, x) {
  if (b.n >= b.p.max) return "Bakı günü üzrə video həddi dolub";
  const limit = xeberYer(b,x) || youtubeYer(b, x);
  if (limit) return limit;
  const k = nov(x);
  if (k === "sahib") return "";
  if (b.xeber && require("./video-tekrar.cjs").avtomatikXeber(x) && (x.tur==="hava" || b.deq>=480 || x.tecili || x.qaynar))return "";
  if (b.say[k] >= b.yer[k]) return k + " üzrə gündəlik video payı dolub";
  if (!x.tecili && !x.qaynar && b.deq < 480) return "Bakı vaxtı ilə 08:00-dan əvvəl";
  return "";
}
function sirala(list, b) {
  const bal = x => x.m.sinaq ? 1000 : saxla(b, x.m) ? -Infinity :
    nov(x.m) === "sahib" ? 900 : x.m.tecili || x.m.qaynar ? 500 : -b.sira.indexOf(nov(x.m));
  return list.sort((a,c) => bal(c) - bal(a));
}
// Bir işə bir video gəlir. Fasiləyə düşən çatışmayan rubrikanı itirmə,
// eyni rubrika üçün paralel gözləyən işlər yaratma.
function tekrarYer(b, state, net, m, now, gozle) {
  if (m.sinaq || saxla(b,m) || !(gozle > 0) || b.deq + Math.ceil(gozle) + 2 >= 1440) return false;
  const k = nov(m);
  if (b.bal(k) <= 0 && !b.geri) return false;
  return !Object.values(state.sg || {}).some(e => e?.net === net && e.pay === k && !e.gonderildi &&
    e.planT + (e.gecikme + 5) * 60 > now / 1000);
}
// Telegram kanalında günə beş yer. Geri qalan günlərdə üç videoya çatmaq üçün ara qısalır.
function tgYer(l, x, sec) {
  const min = Math.floor((sec + 14400) % 86400 / 60) - 480;
  const buGun = l.filter(o => gun(o.t) === gun(sec) && !o.xeta);
  if (min < 0 || buGun.length >= 5 || l.some(o => o.id === String(x.id))) return false;
  const geri = buGun.length < Math.floor(min * 3 / 960);
  return (geri || buGun.length <= Math.floor(min / 192)) && buGun.every(o => sec - o.t >= (geri ? 60 : 120) * 60);
}
async function telegram({ env, x, video, f, saat, son, log }) {
  if (!env.TELEGRAM_BOT_TOKEN || !env.GH_TOKEN || !x.id || x.dayan || x.sinaq || x.tur === "kino" ||
      !video.length || video.length > 49e6 || nov(x) !== "az") return;
  if (require("./video-tekrar.cjs").texnologiya(x)) return;
  const app = require("./topics.cjs").loadApp(require("node:path").resolve("."));
  if (app.policyViolation(x)) { log("telegram: mənbə qaydasına görə paylaşılmır"); return; }
  const chat = env.TELEGRAM_CHAT || "@sekkizulduz_az";
  if (!/^(@[\w]+|-100\d+)$/.test(chat)) return;
  const K = require("./video-kilid.cjs"), id = String(x.id);
  const sec = Math.floor(saat() / 1000);
  const vaxt = () => son == null ? 30000 : Math.min(30000, son - saat());
  if (vaxt() < 5000) return;
  // Paralel işlərdə eyni yer üçün yalnız bir SHA yazısı keçir. Qeyri-müəyyən cavabda yenidən göndərmə.
  async function qeyd(status) {
    for (let n = 0; n < 3; n++) {
      const { d, sha } = await K.oxu(env, f);
      if (!sha) return false;
      const l = (d.tg || []).filter(o => sec - o.t < 86400);
      if (!status) {
        if (!tgYer(l, x, sec)) return false;
        l.push({ id, t: sec });
      } else {
        const row = l.find(o => o.t === sec && o.id === id);
        if (!row) return false;
        Object.assign(row, status);
      }
      if (await K.yaz(env, f, { ...d, tg: l }, sha, "Telegram video növbəsi")) return true;
    }
    return false;
  }
  if (!await qeyd()) return;
  const data = new FormData();
  data.append("chat_id", chat);
  data.append("caption", String(x.title || "").slice(0, 850) + "\n\n8ulduz.az");
  data.append("supports_streaming", "true");
  data.append("video", new Blob([video], { type: "video/mp4" }), "video.mp4");
  const ms = vaxt();
  if (ms < 1000) { await qeyd({ xeta: true }); return; }
  const r = await f(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendVideo`,
    { method: "POST", body: data, redirect: "error", signal: AbortSignal.timeout(ms) });
  const j = await r.json();
  if (j.ok && j.result?.message_id) {
    await qeyd({ msg: j.result.message_id });
    log("telegram: video paylaşıldı " + j.result.message_id);
  } else {
    if (j.ok === false) await qeyd({ xeta: true });
    log("::warning::telegram: video təsdiqlənmədi " + r.status);
  }
}
module.exports = { XEBER_HEDEF,xeberSay,xeberYer,tekrarYer, youtubeYer, plan, gun, nov, bolgu, saxla, sirala, telegram, tgYer };
