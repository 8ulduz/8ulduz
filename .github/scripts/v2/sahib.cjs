"use strict";
// Botun göndərdiyi keçidi yalnız təsdiqli kanal və dəqiq post üzrə açırıq.
const fs = require("node:fs"), path = require("node:path");
const M = require("./menbe.cjs");
const Q = require("./qayda.cjs");
const Y = require("../sahib-yeniden.cjs");
const {operator}=Y;
async function kanal(x, { env, f, VK = require("../video-kanal.cjs") }) {
  if (x._berpa && !Q.berpa(x,env,true)) return null;
  x = Q.menbe(x);
  const y = VK.elIle(x.link), list = VK.menbeler();
  if (!y?.platforma) return null;
  const end = AbortSignal.timeout(25000);
  const read = (url, init = {}) => f(url, { ...init, signal: init.signal ? AbortSignal.any([end,init.signal]) : end });
  if (y.platforma === "telegram") {
    const resmi = list.telegram.find(a => a.kanal.toLowerCase() === y.kanal.toLowerCase());
    const m = resmi || (x._sahibImzali && x.sahibBot && x.sahib && {kanal:y.kanal});
    if (!m || x.id !== "tg-" + m.kanal.toLowerCase() + "-" + y.post) return null;
    const html = await VK.oxu("https://t.me/s/" + m.kanal + "?before=" + (Number(y.post)+1),read);
    if (!html) return null;
    const info = VK.tgKanal(html);
    if (resmi ? !VK.bizimdir(info,m) : !info.kanal || info.kanal.toLowerCase()!==m.kanal.toLowerCase()) return null;
    const p = info.postlar.find(z => z.post.toLowerCase() === m.kanal.toLowerCase()+"/"+y.post);
    if (!p || p.fwd) return null;
    if (!resmi && (VK.muxalifet(m.kanal) || VK.muxalifetMetn([info.ad,p.text].join(" ")))) return null;
    return M.tgAday(p,m);
  }
  if (x.id !== "ig-" + y.kod || !env.FB_PAGE_TOKEN) return null;
  // Sahib eyni videonu göndəribsə bu dövrədə artıq oxunmuş
  // təsdiqli hesabı yenidən soruşub Meta sorğu həddini doldurma.
  const hesablar = list.instagram.filter(m => !x.hesab || x.hesab.toLowerCase() === m.hesab.toLowerCase());
  if (!hesablar.length) return null;
  for (const m of hesablar) {
    const media = M.igKecPost(m,x._avtoId,y.kod);
    if (media) return media;
  }
  const ig = await VK.igHesab(env,read);
  if (!ig) return null;
  for (const m of hesablar) {
    if (end.aborted) break;
    const r = await VK.igMedia(m.hesab,{ig,env,fetch:read});
    if (r.limit) break;
    const media = r.media?.find(v => VK.elIle(v.permalink)?.kod === y.kod);
    if (media) return M.igAday(media,m,"ig");
  }
  return null;
}
async function hazirla(x, opts) {
  if (x._berpa && !Q.berpa(x,opts.env,true)) return {ok:false,sebeb:"yenidən paylaşma əmri təsdiqlənmədi",qati:true};
  if (x.tur === "tgfile") {
    const file = path.join(opts.dir, "telegram.mp4");
    const q = await (opts.al || require("../sahib-bot.cjs").telegramVideoAl)(Q.menbe(x), {env:opts.env,fetch:opts.f,file});
    if (!q.ok) return q;
    // Şəxsi faylın izahı həmin faylın şifrəli paketindən gəlir.
    const text = String(q.caption || "").replace(/(?:https?:\/\/|www\.|t\.me\/)\S+|\S*@\S+/giu," ")
      .replace(/\s+/g," ").trim().slice(0,600);
    const { tgenc, ...sec } = x;
    return {ok:true,x:{...sec, text, _tgBasliq:text, _tgHash:q.hash}};
  }
  if (x._yeniBasliq) {
    // Önbaxışdan sonra Telegram və Instagram fayl ünvanı köhnələ bilər.
    const y = require("../video-kanal.cjs").elIle(x.link);
    const id = y?.platforma === "telegram" ? "tg-"+y.kanal.toLowerCase()+"-"+y.post : y?.kod ? "ig-"+y.kod : "";
    const m = id && await kanal({...x,id},opts).catch(()=>null);
    return {ok:true,x:m?.url && M.urlOlur(m.url) ? {...x,url:m.url} : x};
  }
  if (x.tur==="aciq") return require("./aciq.cjs").al(x,opts);
  const media = await kanal(x,opts).catch(()=>null);
  if (!media?.url && x._sahibImzali && /^ig-/.test(Q.menbe(x).id))
    return require("./aciq.cjs").al(x,opts);
  if (!media?.url || !M.urlOlur(media.url)) return {ok:false,sebeb:"kanal videosunun ünvanı alınmadı"};
  return {ok:true,x:{...x, url:media.url, title:media.title, text:media.text, sayt:media.sayt,
    source:media.source, publishedAt:media.publishedAt, kanal:media.kanal}};
}
function gotur(x,dir,dest) {
  if (x._aciqHash) {
    const file=path.join(dir,"aciq.mp4");
    if(!x._sahibImzali || !x.sahib || !x.sahibBot || !fs.existsSync(file) ||
        require("./media.cjs").hash(file)!==x._aciqHash) return {ok:false,sebeb:"Keçidin faylı dəyişib"};
    fs.renameSync(file,dest);
    return {ok:true};
  }
  const file = path.join(dir,"telegram.mp4");
  if (!x.sahib || !fs.existsSync(file) || require("./media.cjs").hash(file) !== x._tgHash)
    return {ok:false,sebeb:"Telegram faylı uyğun gəlmir"};
  fs.renameSync(file,dest);
  return {ok:true};
}
function fayldir(x) {
  return x?.sahib && x.tur === "tgfile" && /^tgfile-[a-f0-9]{32}$/.test(Q.menbe(x).id) &&
    /^[a-f0-9]{64}$/.test(x._tgHash) && x.hash === x._tgHash;
}
// Birbaşa göstəriş redaksiya seçimindən üstündür. Sahib kimi etiketlənmə
// təkbaşına kifayət etmir. Keçiddən əvvəlki icazə yalnız konkret fayla aiddir.
function faylEmri(x, env, ilkin = false) {
  if (!x?.sahib || !x.sahibBot || x.nov !== "sahib") return false;
  if (x._berpa) return x._berpa.operator && Q.berpa(x,env,ilkin) ? operator(x,env,ilkin)?.emr : false;
  try {
    const fayl = env?.VIDEO_TEHLUKESIZLIK || require("../video-eman.cjs").FAYL;
    const list = JSON.parse(fs.readFileSync(fayl,"utf8")).sahib;
    return Array.isArray(list) && list.find(y => !y.berpa && y.id === x.id && y.link === x.link &&
      /^[a-f0-9]{64}$/.test(y.sha256) && (ilkin && !x.hash || x.hash === y.sha256));
  } catch { return false; }
}
function birbasa(x, env, ilkin = false) {
  if (!x?.sahib || !x.sahibBot || x.nov !== "sahib") return false;
  return x._sahibImzali === true || Boolean(faylEmri(x,env,ilkin));
}
const redaksiya = red => ["ai","siyasi","qan"].includes(red);
// Əvvəlki redaksiya hökmü avtomatik namizədlər üçün qalır. Faylın
// silinmə siyahısı, ayrıca qoyulmuş bloklar və vizual təhlükəsizlik yoxlanır.
function yoxlama(x, state, env, ilkin = false) {
  const icaze = birbasa(x,env,ilkin);
  const e = state.emn?.[x.id];
  if (!icaze || !redaksiya(e?.red)) return {icaze, emn:state.emn};
  const emn = {...state.emn};
  delete emn[x.id];
  return {icaze, emn};
}
module.exports = { operator, faylEmri, birbasa, redaksiya, yoxlama, kanal, hazirla, gotur, fayldir };
