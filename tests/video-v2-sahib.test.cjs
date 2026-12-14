"use strict";
const test=require("node:test"), assert=require("node:assert/strict"), path=require("node:path"), fs=require("node:fs");
const Q=require("../.github/scripts/v2/qayda.cjs"),M=require("../.github/scripts/v2/menbe.cjs"),S=require("../.github/scripts/v2/sahib.cjs");
const VK=require("../.github/scripts/video-kanal.cjs");
const now=Date.parse("2026-12-14T18:30:00Z"), start="2026-12-14T18:18:21Z";
const data=items=>Response.json({content:Buffer.from(JSON.stringify(items)).toString("base64")});
const env={VIDEO_SAHIB_BASLA:start};
const url="https://video.twimg.com/demo.mp4";
const tmp=t=>{const dir=fs.mkdtempSync(path.join(require("node:os").tmpdir(),"v2-bot-"));t.after(()=>fs.rmSync(dir,{force:true,recursive:true}));fs.mkdirSync(path.join(dir,"data"));return dir};

test("Telegram əmri avtomatik lentdəki eyni videonu üstələyir, arxiv özü gəlmir",async t=>{
  const root=tmp(t), old="2026-12-11T12:00:00Z";
  const x={id:"1234567",u:url,t:new Date(now-15000).toISOString(),gelib:start,oncelik:now-5000};
  fs.writeFileSync(path.join(root,"data","reels.json"),JSON.stringify({items:[x]}));
  const it={items:[x,{...x,id:"old",gelib:old,oncelik:0},{...x,id:"again",gelib:old,oncelik:0}],tekrar:[{id:"again",tekrar:start}]};
  const res=await M.topla({root,now,env,fetch:async()=>data(it)});
  assert.deepEqual(res.namized.map(x=>x.id),["1234567","again"]);
  assert.ok(res.namized.every(x=>x.sahib));
  assert.equal(res.namized[0].tecili,true);
  assert.equal(Q.secimHovuzu(res.namized.reverse(),now).list[0].id,"1234567");
});
test("mətbəx və sammit sözləri iki ayrı videonu bağlamır, tam uyğun başlıq tutulur",async t=>{
  const root=tmp(t);
  const title="Gəncədə mətbəxdə baş verən yanğından sonra qalan dağıntılar";
  fs.writeFileSync(path.join(root,"data","video.json"),JSON.stringify({items:[title,"G20 sammitində liderlərin ailə fotosu"].map(title=>({title,channel:"8ulduz",url:"https://example.org/clip"}))}));
  for (const a of ["Yüzilin icadı ola biləcək mətbəx aləti ilə tərəvəzlərin doğranması","G20 sammitinə gələn Sergey Lavrovun qeyri-adi geyim tərzi maraq doğurub"]) {
    assert.equal(await M.evvelPaylasilib({title:a},{root,env:{}}),null);
  }
  assert.equal((await M.evvelPaylasilib({title},{root,env:{}})).haradan,"video.json");
  assert.equal(Q.deqiqBasliq("Sahibin göndərdiyi video","Sahibin göndərdiyi video"),false);
});
test("kanal keçidində yalnız istənən postun faylına və sahib kimliyinə icazə var",async()=>{
  const tg=M.sahibAday({tur:"kanal",id:"tg-sinaq-7",link:"https://t.me/sinaq/7"});
  const ig=M.sahibAday({tur:"kanal",id:"ig-abcd",a:"sinaq",link:"https://www.instagram.com/reel/abcd/"});
  const mock={...VK,menbeler:()=>({telegram:[{kanal:"sinaq"}],instagram:[{hesab:"sinaq"}]}),
    oxu:async()=>"ok",tgKanal:()=>({postlar:[{post:"sinaq/7",video:"https://cdn4.telesco.pe/file/video",text:"sınaq"}]}),bizimdir:()=>true,
    igHesab:async()=>"1",igMedia:async()=>({media:[{id:"ig1",permalink:ig.link,media_type:"VIDEO",media_url:"https://cdninstagram.com/media"}]})};
  const opts={VK:mock,env:{FB_PAGE_TOKEN:"test"}};
  for(const x of [tg,ig]) {
    const r=await S.hazirla(x,opts);
    assert.ok(r.ok && r.x.sahib && M.urlOlur(r.x.url)); assert.equal(r.x.id,x.id);
    assert.equal((await S.hazirla({...x,id:x.id+"0"},opts)).ok,false);
  }
});
