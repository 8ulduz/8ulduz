"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const { EventEmitter } = require("node:events");
const S = require("../.github/scripts/v2/sahne.cjs"), H = require("../.github/scripts/v2/hal.cjs");
const MD = require("../.github/scripts/v2/media.cjs"), K = require("../.github/scripts/video-kino.cjs");
const env = { KINO_VIDEO:"1", VIDEO_V2_MONTAJ:"1" };
const saat = 3600e3, bas = Date.parse("2026-12-16T05:00:00Z");
const post = {kanal:"kulis_az",post:"17629",ad:"Metronpaj",tamasa:true};
const id = "tg-kulis_az/17629";
const klip = {id,film:post.ad,_kataloq:"iz",_tgSahne:true};
test("Arxivdə əsərin dəqiq adı ilə yanaşı növü və ya buraxılış ili də kataloqa uyğun gəlməlidir",()=>{
  const siyahi=S.repertuar(K.siyahi());
  assert.deepEqual(S.eser("Səbuhi filmindən səhnə",siyahi),{ad:"Səbuhi",tamasa:false});
  assert.deepEqual(S.eser("“Arşın mal alan” (1945)",siyahi),{ad:"Arşın mal alan",tamasa:false});
  assert.deepEqual(S.eser("Atayevlər ailəsi teletamaşasından bir parça",siyahi),{ad:"Atayevlər ailəsi",tamasa:true});
  assert.deepEqual(S.eser("“Atayevlər ailəsi” (1978)",siyahi),{ad:"Atayevlər ailəsi",tamasa:true});
  for(const metn of ["“Atayevlər ailəsi” (1979)","Atayevlər ailəsi","Atayevlər ailəsi filmindən səhnə",
    "İki qonşu filmindən fraqment","Səbuhi filmindən və Sevil filmindən səhnələr",
    "Səbuhi filmindən danışan rejissorla müsahibə","Arşın mal alan filmindən səhnə"]) assert.equal(S.eser(metn,siyahi),null,metn);
});
function yer(t) {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"kino-ehtiyat-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  return dir;
}
function isci(t) {
  const isler=[];
  t.mock.method(require("node:child_process"),"fork",(_file,args)=>{
    const is=new EventEmitter();
    is.args=args;
    is.send=()=>{};
    isler.push(is);
    return is;
  });
  return isler;
}

test("Səhər və ikinci dərc üçün orijinal qabaqcadan alınır, vaxtı çatana qədər paylaşılmır",t=>{
  const dir=yer(t), isler=isci(t);
  for(const t0 of [bas,bas+6*saat]) {
    const state=H.bos();
    if(t0>bas) state.kino.push({id:"k1",film:"Ulduz",t:bas/1000});
    state.arxivSonra=t0+saat;
    const sec=vaxt=>S.namized(state,vaxt,dir,env,()=>{});
    assert.equal(sec(t0-20*60000-1),null);
    assert.equal(isler.length,0);
    assert.equal(sec(t0-20*60000),null);
    const is=isler.shift();
    assert.equal(is.args[1],"sec");
    fs.mkdirSync(path.join(dir,"sahne"),{recursive:true});
    fs.writeFileSync(path.join(dir,"sahne",require("../.github/scripts/video-menbe.cjs").FAYL),"test");
    is.emit("message",klip);
    is.emit("exit",0);
    t.after(()=>S.goturuldu(klip,state));
    assert.equal(state.kinoEhtiyat,id);
    assert.equal(sec(t0-1),null);
    assert.equal(isler.length,0);
    assert.equal(sec(t0+9*60000),klip);
    S.goturuldu(klip,state,t0+9*60000);
    assert.equal(state.kinoEhtiyat,undefined);
    assert.equal(sec(t0+10*60000),null);
    assert.equal(isler.length,0);
  }
});

test("İşçi başlamadıqda proses kilidi açılır, gecikmiş çıxış yeni axtarışı dayandırmır",t=>{
  const dir=yer(t), isler=isci(t), state=H.bos();
  t.mock.method(Date,"now",()=>bas);
  const sec=vaxt=>S.namized(state,vaxt,dir,env,()=>{});
  sec(bas);
  const ilk=isler.shift();
  ilk.emit("error",new Error("işçi başlamadı"));
  assert.equal(state.kinoSonra,bas+3*60000);
  sec(state.kinoSonra);
  const ikinci=isler.shift();
  assert.ok(ikinci);
  ilk.emit("exit",1);
  sec(bas+saat);
  assert.equal(isler.length,0);
  ikinci.emit("exit",0);
});

test("Xidmət yenilənəndə gözləyən post yeni işə ötürülür, imzalı ünvan və hazır fayl daşınmır",t=>{
  const dir=yer(t), isler=isci(t);
  const state=H.bos();
  const is=()=>S.namized(state,bas,dir,env,()=>{});
  is();
  const ilk=isler.shift();
  ilk.emit("message",{...klip,url:"https://example.invalid/temp"});
  ilk.emit("exit",0);
  assert.equal(state.kinoEhtiyat,id);
  assert.ok(!JSON.stringify(state).includes("temp"));
  assert.ok(state.kinoSonra>bas);
  S.goturuldu(klip); // köhnə prosesin yaddaşı boşalır
  is();
  const yeni=isler.shift();
  assert.equal(yeni.args[3],id);
  yeni.emit("exit",0);
  assert.equal(state.kinoEhtiyat,undefined);
  state.kinoEhtiyat="https://example.invalid/temp";
  is();
  assert.equal(isler.length,0);
});

test("Yalnız kataloqdakı gözləyən post təkrar yüklənir, dəyişmiş əsər və dərc qəbzi onu bağlayır",async t=>{
  const dir=yer(t), kat={...K.siyahi(),sehneler:[post]};
  let ad=post.ad, say=0;
  t.mock.method(MD,"probe",()=>({audio:true,width:720,height:720,duration:30}));
  const f=async url=>{
    if(url.startsWith("https://cdn-telegram.org/")) {
      say++;
      return {ok:true,arrayBuffer:async()=>Buffer.from("original")};
    }
    assert.equal(url,"https://t.me/s/kulis_az?before=17630");
    return {ok:true,text:async()=>'<div class="tgme_channel_info_header_title">Kulis.az</div>'+
      '<div class="tgme_channel_info_header_username">@kulis_az</div>'+
      '<div class="tgme_widget_message" data-post="kulis_az/17629"><video src="https://cdn-telegram.org/file/clip.mp4"></video>'+
      '<span class="message_video_duration">0:30</span><div class="tgme_widget_message_text">“'+ad+'” tamaşasından səhnə</div>'+
      '<time datetime="2026-10-10T00:00:00Z"></time></div>'};
  };
  const sec=(ehtiyat,kino=[])=>S.arxiv({state:{arxiv:{[id]:bas-10000}},dir,kat,f,now:bas,kino,ehtiyat});
  assert.equal(await sec(""),null);
  assert.equal(await sec("tg-kulis_az/17628"),null);
  assert.equal((await sec(id)).film,post.ad);
  assert.equal(await sec(id,[{id,film:post.ad,t:bas/1000-86400*8}]),null);
  ad="Qatarda";
  assert.equal(await sec(id),null);
  assert.equal(say,1);
});
