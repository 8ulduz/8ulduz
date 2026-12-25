"use strict";
// Telegramın veb səhifəsi böyük videonu vermir («Media is too big»). Post yenə
// təsdiqli kanalın səhifəsindən seçilir, burada yalnız onun faylı alınır.
// Açarlar yoxdursa, bu yol bağlıdır və heç nə dəyişmir.
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const LINK = /^https:\/\/t\.me\/([A-Za-z][A-Za-z0-9_]{3,31})\/([1-9]\d{0,9})$/;
const MAX_SAN = 300, VAXT = 60000;
const iz = file => require("node:crypto").createHash("sha256").update(fs.readFileSync(file)).digest("hex");
let sus = 0, novbe = Promise.resolve();
const hazir = (env, now = Date.now()) => /^[1-9]\d{0,11}$/.test(env?.TELEGRAM_API_ID || "") &&
  /^[a-f0-9]{32}$/i.test(env?.TELEGRAM_API_HASH || "") && !!env.TELEGRAM_BOT_TOKEN && now >= sus;
const uygun = p => !!p && !p.video && !p.fwd && p.dur > 0 && p.dur <= MAX_SAN && !!p.text && LINK.test(p.link || "");
function tesdiqli(u, x) {
  return x?._tgApi === true && x.nov === "tg" && !x.sahib && u === x.link && LINK.test(u) &&
    x.id === "tg-" + u.slice("https://t.me/".length);
}
function isle(arg, env, vaxt) {
  return new Promise(son => require("node:child_process").execFile("python3", [path.join(__dirname,"tg_fayl.py"),...arg],
    {env, timeout:vaxt, killSignal:"SIGKILL", encoding:"utf8"}, (e, out) => {
      try { son(JSON.parse(String(out).trim().split("\n").pop())); }
      catch { son({sebeb:e?.killed ? "Telegram: vaxt bitdi" : "Telegram: cavab yoxdur"}); }
    }));
}
// Bir giriş faylı var, ona görə yükləmələr növbə ilə gedir.
function hazirla(x, opts) {
  const is = novbe.then(() => al(x,opts));
  novbe = is.catch(() => {});
  return is;
}
async function al(x, { env, dir, qalan = () => VAXT, icra = isle, now = Date.now }) {
  if (!tesdiqli(x.url,x)) return {ok:false,sebeb:"Telegram postu tanınmır"};
  if (!hazir(env,now())) return {ok:false,sebeb:"Telegram fasilədədir"};
  const vaxt = Math.min(VAXT,qalan());
  if (vaxt <= 0) return {ok:false,sebeb:"6 dəqiqə həddi"};
  const [,kanal,nomre] = x.link.match(LINK), file = path.join(dir,"tg-api.mp4");
  fs.rmSync(file,{force:true});
  const r = await icra([kanal,nomre,file],{PATH:env.PATH,HOME:env.HOME,
    LD_LIBRARY_PATH:env.LD_LIBRARY_PATH,TELEGRAM_API_ID:env.TELEGRAM_API_ID,
    TELEGRAM_API_HASH:env.TELEGRAM_API_HASH,TELEGRAM_BOT_TOKEN:env.TELEGRAM_BOT_TOKEN,
    TELEGRAM_API_SESSIYA:path.join(env.RUNNER_TEMP || os.tmpdir(),"8u-tg-giris")},vaxt);
  if (r?.gozle > 0) sus = now() + Math.min(r.gozle,86400)*1000;
  if (!r?.ok || !fs.existsSync(file)) return {ok:false,sebeb:r?.sebeb || "Telegram faylı alınmadı"};
  return {ok:true,x:{...x,_tgApiHash:iz(file)}};
}
function gotur(x, dir, dest) {
  const file = path.join(dir,"tg-api.mp4");
  if (!tesdiqli(x.url,x) || !fs.existsSync(file) || iz(file) !== x._tgApiHash)
    return {ok:false,sebeb:"Telegram faylı uyğun gəlmir"};
  fs.renameSync(file,dest);
  return {ok:true};
}
module.exports = { hazir, uygun, tesdiqli, hazirla, gotur, _sifirla:() => { sus = 0; } };
