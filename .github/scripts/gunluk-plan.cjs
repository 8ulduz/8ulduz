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
  if (x.sahib || x.sahibId || x.sahibBot || x.sh) return "sahib";
  const tur = x.tur || x.kind || x.k;
  if (x.qaynar || x.tecili || x.q || x.az || tur === "hava" || azMovzu(x)) return "az";
  if (tur === "dunya" || x.movzu === "xeber" || x.category === "dunya" && !["x","hesab","kino","maraqli"].includes(tur)) return "dunya";
  if (["x","hesab","kino","maraqli"].includes(tur)) return "maraqli";
  return "az";
}
// Gündəlik pay Bakı vaxtına görədir. Platformanın sürüşən 24 saatlıq həddi ayrıca qalır.
function bolgu(net, state, now) {
  const p = plan[net], sec = Math.floor(now / 1000), d = gun(sec), deq = Math.floor((sec + 14400) % 86400 / 60);
  const say = { az: 0, dunya: 0, maraqli: 0, sahib: 0 };
  let n = 0;
  const meta = net === "instagram" || net === "facebook";
  for (const [key, e] of Object.entries((meta ? state.pn : state.posted) || {})) {
    if (!e || gun(meta ? Number(key) : e.t) !== d) continue;
    if (meta ? !e.n?.includes(net) : /^[th]:/.test(key) || e.d || (net === "youtube" ? !e.v : /^(FAILED|upload_failed)/.test(e.s))) continue;
    say[novler.includes(e.pay) ? e.pay : nov(e)]++;
    n++;
  }
  const kecen = Math.max(0, Math.min(960, deq - 480));
  const geri = n < Math.floor(kecen * p.min / 960);
  const bal = k => (n + 1) * p[k] / 100 - say[k];
  return { p, say, n, deq, geri, bal };
}
// Sahibin payı həm ehtiyat, həm də həddir. Qaynar xəbər də bu yerləri tutmur.
function youtubeYer(b, x, hedd = b.p.max) {
  if (b.p !== plan.youtube) return "";
  const yer = Math.round(b.p.max * b.p.sahib / 100);
  if (nov(x) === "sahib") return b.say.sahib >= yer ? "sahibin gündəlik video payı dolub" : "";
  return b.n - b.say.sahib >= Math.min(hedd, b.p.max) - yer ? "qalan yerlər sahibin videoları üçündür" : "";
}
function saxla(b, x) {
  if (b.n >= b.p.max) return "Bakı günü üzrə video həddi dolub";
  const limit = youtubeYer(b, x);
  if (limit) return limit;
  if (x.tecili || x.qaynar) return "";
  if (b.deq < 480) return "Bakı vaxtı ilə 08:00-dan əvvəl";
  const k = nov(x);
  if (b.p === plan.youtube && k === "sahib") return "";
  // Əsas xəbər paya görə gecikmir. Geri qalanda və günün son saatında boş yer itmir.
  // Instagram seçimində pay artıq nəzərə alınıb. Təsdiqlənmiş ehtiyat videonu ikinci dəfə kəsmə.
  if ((b.p === plan.facebook && x.sahibTecili && k === "sahib") || b.p === plan.instagram || k === "az" || b.geri || b.deq >= 1380) return "";
  return b.bal(k) <= 0 ? "gündəlik bölgüdə başqa məzmuna üstünlük verilir" : "";
}
function sirala(list, b) {
  const bal = x => x.m.sinaq ? 1000 : x.m.tecili || x.m.qaynar ? 500 : b.bal(nov(x.m));
  return list.sort((a,c) => bal(c) - bal(a));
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
module.exports = { youtubeYer, plan, gun, nov, bolgu, saxla, sirala, telegram, tgYer };
