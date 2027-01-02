"use strict";
// Telegramın veb səhifəsi böyük videonu vermir («Media is too big»). Post yenə
// təsdiqli kanalın səhifəsindən seçilir, burada yalnız onun faylı alınır.
// Açarlar yoxdursa, bu yol bağlıdır və heç nə dəyişmir.
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const LINK = /^https:\/\/t\.me\/([A-Za-z][A-Za-z0-9_]{3,31})\/([1-9]\d{0,9})$/;
const MAX_SAN = 300, VAXT = 60000, TG_FAYL_MS = 95000;
// Sosial video işində media.cjs yoxdur. Böyük videonu yaddaşa yığma.
function iz(file) {
  const h=require("node:crypto").createHash("sha256");
  const fd=fs.openSync(file,"r");
  try {
    const buf=Buffer.allocUnsafe(1024*1024);
    let n;
    while ((n=fs.readSync(fd,buf,0,buf.length,null))>0) h.update(buf.subarray(0,n));
  } finally { fs.closeSync(fd); }
  return h.digest("hex");
}
let sus = 0, novbe = Promise.resolve(), fayllar = 0, sor = null;
const hazir = (env, now = Date.now()) => /^[1-9]\d{0,11}$/.test(env?.TELEGRAM_API_ID || "") &&
  /^[a-f0-9]{32}$/i.test(env?.TELEGRAM_API_HASH || "") && !!env.TELEGRAM_BOT_TOKEN && now >= sus;
const uygun = p => !!p && !p.video && !p.fwd && p.dur > 0 && p.dur <= MAX_SAN && !!p.text && LINK.test(p.link || "");
function tesdiqli(u, x) {
  return x?._tgApi === true && x.nov === "tg" && !x.sahib && u === x.link && LINK.test(u) &&
    x.id === "tg-" + u.slice("https://t.me/".length);
}
function isle(arg, env, vaxt, signal) {
  return new Promise(son => {
    const proses = require("node:child_process").execFile("python3", [path.join(__dirname,"tg_fayl.py"),...arg],
      {env, timeout:vaxt, killSignal:"SIGKILL", encoding:"utf8"}, (e, out) => {
        signal?.removeEventListener("abort",dayan);
        try { son(JSON.parse(String(out).trim().split("\n").pop())); }
        catch { son({sebeb:e?.killed ? "Telegram: vaxt bitdi" : "Telegram: cavab yoxdur"}); }
      });
    // Sessiyanı yalnız proses tam bağlananda növbəti işə ver.
    const dayan = () => proses.kill("SIGTERM");
    signal?.addEventListener("abort",dayan,{once:true});
  });
}
function muhit(env) {
  return {PATH:env.PATH,HOME:env.HOME,LD_LIBRARY_PATH:env.LD_LIBRARY_PATH,
    TELEGRAM_API_ID:env.TELEGRAM_API_ID,TELEGRAM_API_HASH:env.TELEGRAM_API_HASH,
    TELEGRAM_BOT_TOKEN:env.TELEGRAM_BOT_TOKEN,
    TELEGRAM_API_SESSIYA:path.join(env.RUNNER_TEMP || os.tmpdir(),"8u-tg-giris")};
}
// Bir giriş faylı var, ona görə yükləmələr növbə ilə gedir.
function hazirla(x, opts) {
  fayllar++;
  sor?.abort();
  const is = novbe.then(() => al(x,opts)).finally(()=>{fayllar--;});
  novbe = is.catch(() => {});
  return is;
}
// Arxiv sorğusu xəbərin və qəbz yoxlamasının arxasında işləyir.
// Yeni xəbər gəldikdə eyni bot sessiyasını iki proses açmır.
async function arxiv(x, opts) {
  if (fayllar || sor || !hazir(opts.env)) return {ok:false};
  const q = sor = new AbortController();
  const is = novbe.then(async()=>{
    if (q.signal.aborted || fayllar) return {ok:false};
    const r=await al(x,{...opts,signal:q.signal});
    return q.signal.aborted ? {ok:false} : r;
  }).catch(()=>({ok:false})).finally(()=>{if (sor===q) sor=null;});
  novbe=is;
  return is;
}
async function al(x, { env, dir, qalan = () => VAXT, icra = isle, now = Date.now, signal }) {
  if (!tesdiqli(x.url,x)) return {ok:false,sebeb:"Telegram postu tanınmır"};
  if (!hazir(env,now())) return {ok:false,sebeb:"Telegram fasilədədir"};
  // Təzə xəbər üçün kifayət qədər vaxt varsa, iri girişə əlavə vaxt ver.
  // Arxiv üçün vaxtı ayrıca işçi məhdudlaşdırır, xəbər onu dayandıra bilir.
  const qal=qalan();
  const vaxt=signal ? Math.min(qal,TG_FAYL_MS) : Math.min(qal,Math.max(VAXT,Math.min(120000,qal-180000)));
  if (vaxt <= 0) return {ok:false,sebeb:"10 dəqiqə həddi"};
  const [,kanal,nomre] = x.link.match(LINK), file = path.join(dir,"tg-api.mp4");
  fs.rmSync(file,{force:true});
  const r = await icra([kanal,nomre,file],muhit(env),vaxt,signal);
  if (r?.gozle > 0) sus = now() + Math.min(r.gozle,86400)*1000;
  if (!r?.ok || !fs.existsSync(file)) {
    fs.rmSync(file,{force:true});
    return {ok:false,sebeb:r?.sebeb || "Telegram faylı alınmadı"};
  }
  // Elanın vaxtını sonrakı nüsxə və ya API cavabı ilə uzatma.
  if ((signal || r.at!=null) && (!Number.isSafeInteger(r.at) || r.at!==(x._tgApiAt ?? Date.parse(x.publishedAt)))) {
    fs.rmSync(file,{force:true});
    return {ok:false,sebeb:"Telegram postunun ilkin vaxtı uyğun gəlmir"};
  }
  return {ok:true,x:{...x,_tgApiHash:iz(file)}};
}
// Böyük fayl /s səhifəsində görünməyəndə yalnız öz kanalımızın konkret
// postunu oxu. Montaj növbəsi varsa bu yoxlama başqa dövrəyə qalır.
async function qebz(id,{env,icra=isle,now=Date.now}={}) {
  const saat=typeof now==="function" ? now : ()=>now;
  if (typeof id!=="string" && !Number.isSafeInteger(id)) return null;
  id=String(id);
  // tg_fayl.py eyni açıq kanalı müstəqil yoxlayır. Köhnə yükləyici
  // yalnız oxuma modulunu götürür, dərc modulunu tələb etmir.
  const kanal="@sekkizulduz_az";
  const chat=String(env?.TELEGRAM_CHAT || kanal).trim().toLowerCase();
  if (!/^[1-9]\d{0,9}$/.test(id) || Number(id)>2147483647 || fayllar || sor || !hazir(env,saat()) ||
      (chat!==kanal && !/^-100\d{6,}$/.test(chat))) return null;
  const q=new AbortController();
  sor=q;
  const is=novbe.then(async()=>{
    if (q.signal.aborted || fayllar) return null;
    const r=await icra(["--qebz",id],muhit(env),5000,q.signal);
    if (r?.gozle>0) sus=saat()+Math.min(r.gozle,86400)*1000;
    if (q.signal.aborted || r?.ok!==true || r.kanal!==kanal || (chat!==kanal && chat!==r.chat) ||
        r.id!==id || r.video!==true || r.fwd!==false || !Number.isSafeInteger(r.t) || !(r.t>0 && r.t<=saat()) ||
        typeof r.text!=="string" || !r.text.trim() || r.text.length>4096) return null;
    return {id,t:r.t,text:r.text};
  }).catch(()=>null).finally(()=>{sor=null;});
  novbe=is;
  return is;
}
function gotur(x, dir, dest) {
  const file = path.join(dir,"tg-api.mp4");
  if (!tesdiqli(x.url,x) || !fs.existsSync(file) || iz(file) !== x._tgApiHash)
    return {ok:false,sebeb:"Telegram faylı uyğun gəlmir"};
  fs.renameSync(file,dest);
  return {ok:true};
}
module.exports = { TG_FAYL_MS, hazir, uygun, tesdiqli, arxiv, hazirla, gotur, qebz, _sifirla:() => { sus = 0; } };
