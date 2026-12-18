"use strict";
// Mənbənin ID-si növbədə qalır. Yalnız xüsusi əmrə görə çatdırılma qeydi ayrıca açılır.
const crypto = require("node:crypto");
const hesablar = Object.freeze(["facebook","instagram","telegram","tiktok","youtube"]);
const idRx = /^(?:\d{5,25}|(?:web|tgfile)-[a-f0-9]{32}|tg-[a-z][a-z0-9_]{3,31}-\d{1,10}|ig-[A-Za-z0-9_-]{5,40})$/;
function forma(item) {
  const b = item?.berpa;
  if (!b || b.v !== 1 || !Number.isSafeInteger(b.msg) || b.msg <= 0 ||
      typeof item.id !== "string" || !idRx.test(item.id) || typeof item.gelib !== "string" ||
      !Number.isFinite(Date.parse(item.gelib)) || new Date(item.gelib).toISOString() !== item.gelib ||
      typeof b.imza !== "string" || !/^[a-f0-9]{64}$/.test(b.imza) ||
      !Array.isArray(b.nets) || !b.nets.length || b.nets.length > hesablar.length ||
      Object.keys(b).some(k=>!["v","msg","nets","imza"].includes(k))) return null;
  const nets = [...b.nets];
  if (!nets.every((n,i)=>hesablar.includes(n) && (!i || nets[i-1]<n))) return null;
  return {v:1,msg:b.msg,nets,imza:b.imza};
}
function iz(env, fields) {
  const owner = String(env?.SAHIB_TELEGRAM || "").trim();
  if (!/^[1-9]\d{0,19}$/.test(owner) || !env.TELEGRAM_BOT_TOKEN) return "";
  return crypto.createHmac("sha256",env.TELEGRAM_BOT_TOKEN)
    .update(JSON.stringify(["sahib-yeniden-v1",owner,...fields])).digest("hex");
}
function hazirla(item, msg, nets, env) {
  const imza = iz(env,["emr",item.id,msg,nets,item.gelib]);
  return forma({...item,berpa:{v:1,msg,nets,imza}});
}
function yoxla(item, env = process.env) {
  const b = forma(item);
  if (!b) return null;
  const signed = hazirla(item,b.msg,b.nets,env);
  return signed && crypto.timingSafeEqual(Buffer.from(b.imza,"hex"),Buffer.from(signed.imza,"hex")) ? b : null;
}
// Telegram eyni yeniləməni gecikmiş şəkildə qaytarsa, hətta saat dəyişsə də
// həmin sahib və mesaj ikinci dəfə yeni çatdırılma nömrəsi yaratmır.
function acar(item, env = process.env) {
  const b = yoxla(item,env);
  return b ? "berpa-" + iz(env,["mesaj",b.msg]).slice(0,32) : "";
}
// Repozitoriyadakı birdəfəlik əmrin icazəsi yalnız etibarlı konfiqurasiyadan
// oxunur. İctimai növbədəki sətir bu icazəni yarada və genişləndirə bilməz.
function operator(x, env, ilkin = false, now = Date.now()) {
  const id = x._ilkinId || x.id, t = Date.parse(x.gelib);
  if (x._budaq || !/^\d{5,25}$/.test(id) || !Number.isFinite(t) || t > now || now-t >= 86400e3 ||
      new Date(t).toISOString() !== x.gelib || !/^https:\/\/x\.com\/\w+\/status\/\d+$/.test(x.link) ||
      !x.link.endsWith("/"+id) || !/^https:\/\/video\.twimg\.com\/[^\s?#]+\.mp4(?:\?[^\s#]*)?$/.test(x.url)) return null;
  try {
    const fayl = env.VIDEO_TEHLUKESIZLIK || require("node:path").join(__dirname,"..","video-tehlukesizlik.json");
    const list = JSON.parse(require("node:fs").readFileSync(fayl,"utf8")).sahib;
    const emr = list.find(y=>y.id===id && y.link===x.link && y.berpa?.vaxt===x.gelib && y.berpa.url===x.url);
    if (!emr || !/^[a-f0-9]{64}$/.test(emr.sha256) || ((!ilkin || x.hash) && x.hash!==emr.sha256)) return null;
    const nets = emr.berpa.nets;
    if (!Array.isArray(nets) || !nets.length || !nets.every((n,i)=>hesablar.includes(n) && (!i || nets[i-1]<n))) return null;
    const acar = crypto.createHash("sha256")
      .update(JSON.stringify(["sahib-berpa",id,x.gelib,x.link,x.url,emr.sha256,nets])).digest("hex").slice(0,32);
    return {id:"berpa-"+acar,berpa:{v:1,operator:1,nets,sha256:emr.sha256},emr};
  } catch { return null; }
}
module.exports = { operator, hesablar, forma, hazirla, yoxla, acar };
