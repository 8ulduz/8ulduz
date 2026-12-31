"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const {EventEmitter} = require("node:events");
const script = name => require("../.github/scripts/"+name+".cjs");
const S=script("v2/sahne"), H=script("v2/hal"), M=script("v2/montaj"), MD=script("v2/media");
const now=Date.parse("2026-12-31T08:00:00Z"), min=60000, env={KINO_VIDEO:"1",VIDEO_V2_MONTAJ:"1"};
const id="tg-kulis_az/12", film="Qatarda";
const kat={...script("video-kino").siyahi(),sehneler:[],eserler:{tamasalar:[{ad:film}],filmler:[]}};
const kanal='<div class="tgme_channel_info_header_title">Kulis.az</div><div class="tgme_channel_info_header_username">@kulis_az</div>';
const html=(post,ad=film,dur="0:32")=>kanal+
  '<div class="tgme_widget_message" data-post="kulis_az/'+post+'"><video src="https://cdn-telegram.org/file/'+post+'.mp4"></video>'+
  '<span class="message_video_duration">'+dur+'</span><div class="tgme_widget_message_text">“'+ad+'” tamaşasından səhnə</div>'+
  '<time datetime="2026-10-10T00:00:00Z"></time></div>';
const cavab=text=>({ok:true,text:async()=>text,arrayBuffer:async()=>Buffer.from("video")});
const row=(post="12",ad=film)=>({post,kanal:"kulis_az",ad,tamasa:true});
const dir=t=>{
  const d=fs.mkdtempSync(path.join(os.tmpdir(),"sahne-axin-"));
  t.after(()=>fs.rmSync(d,{recursive:true,force:true}));
  return d;
};
const isci=t=>{
  const isler=[];
  t.mock.method(require("node:child_process"),"fork",(_file,args,opts)=>{
    const c=new EventEmitter();
    c.send=()=>{};
    isler.push({c,args,opts});
    return c;
  });
  return isler;
};
test("Tamaşa axtarışı növbəti səhifədə də davam edir, şəbəkə xətası nömrəni itirmir",async()=>{
  let state={evvel:{kulis_az:1}};
  const urls=[];
  const tara=async result=>{
    const sual=[];
    const say=await S.tara({state,kat,now,f:async url=>{
      sual.push(url);
      if (url.includes("?q=Qatarda")) { urls.push(url); return result; }
      return cavab(kanal);
    }});
    assert.ok(sual.length<=9);
    state=JSON.parse(JSON.stringify(state));
    assert.doesNotMatch(JSON.stringify(state),/https:/);
    return say;
  };
  assert.equal(await tara(cavab(html("99"))),1);
  assert.equal(await tara({ok:false}),0);
  assert.equal(await tara(cavab(html("12"))),1);
  assert.equal(await tara(cavab(kanal)),0);
  assert.equal(await tara(cavab(html("100"))),1);
  assert.deepEqual(urls.map(u=>new URL(u).searchParams.get("before")),[null,"99","99","12",null]);
  assert.ok(state.tapilan[id].tamasa);
});
test("Səhnə tükənəndə əlavə repertuar adları axtarılır, tarama da əvvəlki yerdən irəliləyir",async()=>{
  const state={evvel:{kulis_az:100},tamasaAxtar:true}, urls=[];
  const eserler={tamasalar:["Qatarda","Alov","Bağışla","Astana"].map(ad=>({ad})),filmler:[{ad:"Ulduz"},{ad:"Sevil"}]};
  await S.tara({state,kat:{...kat,eserler},now,f:async u=>{
    const s=new URL(u).searchParams;
    urls.push(s.get("q"));
    return cavab(s.has("before") ? html(Number(s.get("before"))-1) : kanal);
  }});
  assert.equal(state.evvel.kulis_az,98);
  assert.equal(urls.length,9);
  assert.ok(["Qatarda","Alov","Bağışla","Ulduz","Sevil"].every(ad=>urls.includes(ad)));
});
test("Repertuardakı əsər eyni növ namizədlərdən əvvəl yoxlanır, son üç günün əsəri açılmır",async t=>{
  const d=dir(t);
  const tapilan={[id]:{...row(),uzun:true},"tg-kulis_az/13":row("13","Başqa əsər")};
  const sec=kino=>S.arxiv({state:{tapilan},kat,now,kino,dir:d,f:async u=>
    cavab(u.endsWith("before=14") ? html("13","Başqa əsər") : html("12"))});
  t.mock.method(MD,"probe",()=>({width:720,height:720,audio:true,duration:32}));
  assert.equal((await sec([])).id,id);
  assert.equal((await sec([{id:"evvel",film,t:now/1000-86400}])).id,"tg-kulis_az/13");
});
test("Arxiv boş olanda yeni tamaşa axtarışı film fasiləsini gözləmir, yeni nəticə seçimi oyadır",t=>{
  const isler=isci(t), state=H.bos(), d=dir(t);
  const sec=t=>S.namized(state,t,d,{...env,TELEGRAM_API_HASH:"test",R2_BUCKET:"test"},()=>{});
  sec(now);
  const ilk=isler.shift();
  assert.equal(ilk.opts.env.TELEGRAM_API_HASH,undefined);
  assert.equal(ilk.opts.env.R2_BUCKET,undefined);
  ilk.c.emit("message",{uygun:0,tamasa:0});
  ilk.c.emit("exit",0);
  assert.equal(state.arxivSonra,now+10*min);
  sec(now+10*min);
  const tara=isler.shift();
  assert.equal(tara.args[1],"tara");
  ilk.c.emit("message",{uygun:5,tamasa:1});
  assert.equal(state.montaj.arxiv.uygun,undefined);
  tara.c.emit("message",{yeni:2});
  tara.c.emit("exit",0);
  sec(now+10*min+1000);
  assert.equal(isler[0].args[1],"sec");
  isler[0].c.emit("exit",0);
});
test("Bir səhnənin texniki xətası digərlərini saxlamır, yalnız bir əlavə cəhd var",t=>{
  const d=dir(t), isler=isci(t), state=H.bos();
  state.montaj={arxiv:{uygun:4}};
  const x={kino:true,film,id,_kataloq:"iz",_tgSahne:true};
  const baslat=()=>{
    const c=new EventEmitter();
    c.send=()=>c.emit("message",{kod:"xidmet",sebeb:"danışıq xidməti cavab vermədi"});
    return c;
  };
  const hazirla=vaxt=>M.hazirla([x],{state,env,dir:d,log:()=>{},now:vaxt,baslat});
  const sec=vaxt=>S.namized(state,vaxt,d,env,()=>{});
  hazirla(now);
  assert.equal(state.kinoSonra,now);
  assert.equal(state.kinoTexniki[id],now+15*min);
  sec(now);
  const ilk=isler.shift();
  assert.equal(ilk.args[3],"");
  ilk.c.emit("exit",0);
  sec(now+15*min-1);
  assert.equal(isler.length,0);
  sec(now+15*min);
  assert.equal(isler[0].args[3],id);
  isler[0].c.emit("exit",0);
  hazirla(now+15*min);
  assert.equal(state.cehd[id],2);
  assert.equal(state.kinoTexniki[id],undefined);
  assert.deepEqual(state.kino,[]);
});
test("İşçi dəyişəndə köhnə boş arxiv 10 dəqiqədən sonra oyanır, növbəti yoxlamanı təkrarlamır",t=>{
  const isler=isci(t), d=dir(t);
  const state={...H.bos(),kinoSonra:now+30*min,arxivSonra:now+60*min,montaj:{arxiv:{uygun:0,t:now}}};
  const sec=vaxt=>S.namized(state,vaxt,d,env,()=>{});
  sec(now+10*min-1);
  assert.equal(isler.length,0);
  sec(now+10*min);
  assert.equal(isler[0].args[1],"tara");
  isler[0].c.emit("message",{yeni:0,davamEt:true});
  isler[0].c.emit("exit",0);
  sec(now+10*min+1);
  assert.equal(isler.length,1);
  assert.equal(state.arxivSonra,now+20*min);
  assert.equal(state.kinoSonra,now+30*min);
});
test("Dil rəddi, sonradan gələn blok, daha yeni qərar və dərc cəhdi təkrar iş açmır",t=>{
  const d=dir(t), isler=isci(t);
  for (const hal of ["dil","redd","qebz","blok","yeni"]) {
    const state={...H.bos(),kinoSonra:now+30*min,arxivSonra:now+60*min,cehd:{[id]:1}};
    S.yeniden(state,now,id,{xeta:hal==="dil" ? "dil" : "xidmet",qati:hal==="redd"});
    if (hal==="qebz") state.posted.push({id,t:now/1000,nets:[]});
    if (hal==="blok") state.emn[id]={red:"qan"};
    if (hal==="yeni") state.baxildi={[id]:now+86400e3};
    state.kinoSonra=now+30*min;
    S.namized(state,now+15*min,d,env,()=>{});
    assert.equal(state.kinoTexniki?.[id],undefined);
    assert.equal(isler.length,0);
  }
});
test("Yarımçıq media ölçüsü bir dəfə təkrar edilir, səssiz klip və ikinci xəta sutkalıq bağlanır",async t=>{
  const d=dir(t);
  let say=0, mode;
  t.mock.method(MD,"probe",()=>{
    say++;
    return mode==="ses" ? {audio:false,width:720,height:720,duration:32} : null;
  });
  for (mode of ["texniki","ses"]) {
    say=0;
    const state={tapilan:{[id]:row()}};
    const sec=vaxt=>S.arxiv({state,kat,kino:[],dir:d,now:vaxt,f:async()=>cavab(html("12"))});
    for (const n of [0,10,15,30,60]) assert.equal(await sec(now+n*min),null);
    assert.equal(say,mode==="texniki" ? 2 : 1);
  }
});
