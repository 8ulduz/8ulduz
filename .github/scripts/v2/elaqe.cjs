"use strict";
// Diaqnostika paylaşım etmir, heç bir hesabın tokenini və ya məzmununu çap etmir.
async function kanal(env,f) {
  const chat = env.TELEGRAM_CHAT || require("./kanal.cjs").KANAL;
  const sorgu = async (method, params={}) => {
    const r = await f(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}?${new URLSearchParams(params)}`,
      {redirect:"error",signal:AbortSignal.timeout(15000)});
    const j = await r.json();
    if (!r.ok || !j.ok || !j.result) throw Error();
    return j.result;
  };
  const bot = await sorgu("getMe");
  const c = await sorgu("getChat",{chat_id:chat});
  if (c.type !== "channel" || String(c.id) === env.SAHIB_TELEGRAM) throw Error();
  const m = await sorgu("getChatMember",{chat_id:c.id,user_id:bot.id});
  return m.status === "creator" || m.status === "administrator" && m.can_post_messages === true;
}
async function youtube(env,f) {
  const Y = require("../youtube.cjs");
  const {access,scope} = await Y.token(f,env);
  if (!access || !/\/auth\/(?:youtube(?:\.upload|\.force-ssl)?|youtubepartner)(?:\s|$)/.test(scope)) return false;
  if (/\/auth\/youtube(?:\.readonly|\.force-ssl)?(?:\s|$)/.test(scope))
    return Boolean((await Y.channel(f,access,false)).id);
  return true;
}
async function yoxla(env, f = globalThis.fetch, log = console.log) {
  const meta = require("../sosial-video.cjs").networks(env);
  const muted = ()=>{};
  const isler = [["Telegram kanalına yazma icazəsi",kanal],["YouTube yükləmə icazəsi",youtube],
    ...["facebook","instagram"].map(ad=>[ad+" hesabını oxuma",async ()=>{
      const n = meta.find(s=>s.name===ad);
      if (!n || !(await n.prepare(f,muted))) return false;
      return Array.isArray(await n.sonlar(f));
    }])];
  const cavablar = await Promise.all(isler.map(async ([ad,bax])=>{
    let ok = false;
    try { ok = await bax(env,f); } catch { /* həssas məlumat ola bilər */ }
    log(ad + (ok ? " OK" : " alınmadı"));
    return ok;
  }));
  return cavablar.every(Boolean);
}
if (require.main === module) yoxla(process.env).then(ok=>{ if(!ok) process.exitCode=1; }).catch(()=>{ process.exitCode=1; });
module.exports = { kanal, youtube, yoxla };
