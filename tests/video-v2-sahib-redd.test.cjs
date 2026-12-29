"use strict";
// 2026-12-26: sahibin iki videosu rədd edilmişdi. X videosunda (anindanet) yuxarı
// soldakı dar «anında» nişanı silinmirdi, Facebook videosunun tək sözlük
// «Adrenalin» başlığı isə dil yoxlamasından keçmirdi. Növbədəki əvvəlki
// tapşırığın təkrar mesajı da hansı videoya aid olduğunu göstərmirdi.
const test=require("node:test"), assert=require("node:assert/strict");
const fs=require("node:fs"), os=require("node:os"), path=require("node:path");
const Z=require("../.github/scripts/v2/zolaq.cjs"), MD=require("../.github/scripts/v2/media.cjs");
const Q=require("../.github/scripts/v2/qayda.cjs");

test("Sahibin videosunda silinməyən dar kənar nişanı ehtiyat kəsimdə kəsilir",()=>{
  const nisan=[[0,0.039,0.294,0.128]], o={width:640,height:360,kesik:true,son:true};
  assert.equal(Z.qur(nisan,o).ic,null,"adi yolda dar nişan kəsilmir");
  const r=Z.qur(nisan,{...o,darKenar:true});
  assert.ok(r.ic?.zolaq,"ehtiyat kəsim alınır");
  assert.ok(r.ic.y>=0.167*360,"kəsim nişanın altından keçir: "+r.ic.y);
  assert.ok(r.ic.h>=0.75*360,"səhnənin çoxu qalır");
  assert.deepEqual(r.silinen,[]);
  // Aşağı kənardakı dar nişan da kəsilir.
  const alt=Z.qur([[0.7,0.85,0.25,0.1]],{...o,darKenar:true}).ic;
  assert.ok(alt?.zolaq && alt.y===0 && alt.h<=0.85*360);
  // Ortadakı kiçik yazı və ilk keçid dəyişmir.
  assert.equal(Z.qur([[.1,.7,.2,.05]],{...o,darKenar:true}).ic,null);
  assert.equal(Z.qur(nisan,{width:640,height:360,darKenar:true}).ic,null);
  // Danışıq altyazısı kəsilmir.
  assert.equal(Z.qur(nisan,{...o,darKenar:true,danisiq:[[.1,.02,.5,.1]]}).ic,null);
});

test("Sahibin videosu kənar nişan silinməyəndə kəsilib yenidən yığılır",t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"v2-sahib-kenar-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const file=path.join(dir,"in.mp4"), out=path.join(dir,"out.mp4");
  fs.writeFileSync(file,"test");
  const cagiris=[];
  const run=(cmd,args,opts)=>{
    if(cmd==="ffprobe") return {status:0,stdout:JSON.stringify({streams:[{codec_type:"video",width:640,height:360,avg_frame_rate:"25/1"}],format:{duration:95}})};
    const j=opts?.input ? JSON.parse(opts.input) : null;
    cagiris.push({cmd,pencere:j?.pencere || null});
    if (cagiris.length===1) return {status:0,stdout:"AGIR\n"};
    fs.writeFileSync(out,"hazir");
    return {status:0,stdout:"OK 100\n"};
  };
  const esas={file,out,title:"Sumqayıtda həkimlər xəstəni həyata qaytardı",ortuk:[[0,0.039,0.294,0.128]],zolaqlar:[],yazilar:[]};
  const r=MD.render({...esas,sahib:true},run);
  assert.equal(r.ok,true,r.sebeb+" "+JSON.stringify(cagiris));
  assert.ok(r.ic?.zolaq && r.ic.y>=60,"kəsilmiş çəkiliş: "+JSON.stringify(r.ic));
  assert.equal(cagiris.length,2);
  // Kəsimdən sonra kənar loqo pəncərədən kənarda qalır, silinəcək nişan qalmır.
  assert.equal(cagiris[1].cmd,"ffmpeg");
  // Sahibin videosu deyilsə, dar nişan üçün ehtiyat kəsim yoxdur.
  cagiris.length=0;
  const b=MD.render({...esas,sahib:false},run);
  assert.equal(b.ok,false);
  assert.equal(cagiris.length,1);
});

test("Tək sözlük azərbaycanca və beynəlxalq başlıq qəbul edilir",()=>{
  const sahib={sahib:true};
  for (const s of ["Adrenalin","Bakı","Futbol","Şok","Çempion","Anında"]) {
    assert.equal(Q.azBasliq(s,sahib),true,s);
    assert.equal(Q.menaliBasliq(s,sahib),true,s);
    assert.equal(Q.yazi({title:s,sahib:1}),s,s);
  }
  for (const s of ["Yuri Nikulin","Best goals","Привет мир","asdfgh","https://x.com/a","","Video","Goals","Live","News"]) {
    assert.equal(Q.menaliBasliq(s,sahib),false,s);
  }
  // Avtomatik xəbərdə tək söz əvvəlki kimi başlıq sayılmır.
  for (const s of ["Adrenalin","Başlıq","Ulduz"]) {
    assert.equal(Q.menaliBasliq(s),false,s);
    assert.equal(Q.yazi({title:s}),"",s);
  }
});

test("Sahibin təkrar mesajı hansı tapşırığa aid olduğunu göstərir",()=>{
  const s=fs.readFileSync(path.join(__dirname,"../.github/scripts/v2/montaj.cjs"),"utf8");
  assert.match(s,/if \(k === "sahib"\) \{ job\.ad = tapshiriqAdi\(x\); job\.link = x\.link \|\| x\.sourceUrl \|\| ""; \}/);
  assert.match(s,/adla\(job,"Son yoxlamada videoda mənbə nişanı qalıb\./);
  assert.match(s,/adla\(job,"Göndərdiyin videonu 10 cəhddə hazırlaya bilmədim\./);
  assert.match(s,/x\?\._tgBasliq \|\| x\?\.title \|\| x\?\.text/);
});

test("Aninda videosunun üç sahəsində ortadakı yalançı zolaq yuxarı kənar kəsimini ləğv etmir",()=>{
  const zolaqlar=[[0,0.018,0.294,0.114],[0.329,0.556,0.347,0.166]], ortuk=[[0.421,0.232,0.16,0.276]];
  const o={width:640,height:360,kesik:true,son:true,darKenar:true};
  const r=Z.qur([...zolaqlar,...ortuk],o);
  assert.ok(r.ic?.zolaq,"ehtiyat kəsim alınır: "+JSON.stringify(r));
  assert.equal(r.ic.x,0);
  assert.ok(r.ic.y>=0.13*360 && r.ic.y<=0.16*360,"kəsim yuxarı nişanın altından keçir: "+r.ic.y);
  assert.ok(r.ic.h>=0.8*360,"aşağı hissə kəsilmir: "+r.ic.h);
  // Ölçülmüş qutu («anında» loqosu ilə birlikdə) da yuxarıdan kəsilir.
  const q=Z.qur([[0,0.0162,0.3026,0.1753]],o).ic;
  assert.ok(q?.zolaq && q.y>=0.19*360 && q.h>=0.75*360,JSON.stringify(q));
  // Aşağı kənara çatan dar nişan əvvəlki kimi kəsilir, adi son yol dəyişmir.
  const alt=Z.qur([[0.7,0.85,0.25,0.1]],o).ic;
  assert.ok(alt?.zolaq && alt.y===0 && alt.h<=0.85*360);
  assert.equal(Z.qur([...zolaqlar,...ortuk],{...o,darKenar:false}).ic?.y,0);
});

async function sahibEmal(t,{sahib=true,olcu}) {
  const B=require("../.github/scripts/v2/boru.cjs"), H=require("../.github/scripts/v2/hal.cjs");
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"v2-sahib-kenar-boru-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const now=Date.now(), title="Sumqayıtda həkimlər ürəyi 17 dəqiqə dayanan xəstəni həyata qaytardı";
  const sec={id:"2345678912",nov:sahib?"sahib":"xeber",sahib,sahibBot:sahib?1:undefined,m:"maraqli",url:"https://video.twimg.com/aninda.mp4",
    link:"https://x.com/anindanet/status/2345678912",title,text:title,gelib:new Date(now-2e3).toISOString(),publishedAt:new Date(now-6e4).toISOString()};
  const zolaqlar=[[0,0.018,0.294,0.114],[0.329,0.556,0.347,0.166]], ortuk=[[0.421,0.232,0.16,0.276]];
  const calls=[];
  const opts={hazirla:true,
    endir:async(url,is)=>{fs.copyFileSync("/workspace/botfix-gb1/vid/aninda.mp4",is);return {ok:true};},
    probe:()=>({duration:95,audio:true,width:640,height:360}),hash:()=>"a".repeat(64),goruntuIzi:()=>null,
    kadrlar:()=>["kadr"],yaz:()=>({audio:true,dil:"az",dil_p:0.99,soz:0,hisseler:[]}),
    sorgu:async()=>({uygun:true,ok:true,red:"",basliq:title,tesvir:title,kino:false,zolaqlar,ortuk:ortuk.map(qutu=>({qutu,tip:"loqo"})),yazilar:[],danisiq:[],sehne:[],siyahi:[]}),
    olc:()=>olcu,
    render:o=>{calls.push({zolaqlar:o.zolaqlar,ortuk:o.ortuk,kesik:!!o.kesik,darKenar:!!o.darKenar});
      if (calls.length===1) return {ok:false,sebeb:"iri mənbə yazısı hərəkətli çəkilişdə təmiz silinmir"};
      fs.writeFileSync(o.out,"hazir");return {ok:true};},
    sonYoxla:async()=>"",
  };
  const env={VIDEO_V2_CANLI:"1",VIDEO_SAHIB_BASLA:"2026-12-14T00:00:00Z",TIKTOK:"0"};
  const r=await B.emal({...sec},{env,log(){},now,f:async()=>{throw Error("offlayn");},state:H.bos(),dir,VE:require("../.github/scripts/video-eman.cjs"),opts,canli:true,hesabat:{red:[]}});
  return {r,calls};
}

test("Sahibin videosu təmiz silinməyəndə yazısız ortadakı sahələr çıxarılır, ölçülmüş qutu ilə kənar kəsim edilir",async t=>{
  if (!fs.existsSync("/workspace/botfix-gb1/vid/aninda.mp4")) return t.skip("sınaq videosu yoxdur");
  const olcu=[{metn:3,kadr:30,pay:0.97,san:29.69,qutu:[0,0.0162,0.3026,0.1753],setir:2,sira:false,fon:false,lovhe:false},null,null];
  const {r,calls}=await sahibEmal(t,{olcu});
  assert.equal(calls.length,2,JSON.stringify({calls,sebeb:r.sebeb}));
  assert.deepEqual(calls[1].zolaqlar,[[0,0.0162,0.3026,0.1753]]);
  assert.deepEqual(calls[1].ortuk,[]);
  assert.equal(calls[1].kesik,true);
  assert.equal(calls[1].darKenar,true);
  assert.equal(r.ok,true,r.sebeb);
  // Ölçü yoxdursa yalnız kənardakı sahə qalır.
  const b=await sahibEmal(t,{olcu:null});
  assert.equal(b.calls.length,2,JSON.stringify({calls:b.calls,sebeb:b.r.sebeb}));
  assert.deepEqual(b.calls[1].zolaqlar,[[0,0.018,0.294,0.114]]);
  assert.deepEqual(b.calls[1].ortuk,[]);
});

test("Tapşırıq adı 120 işarədən kəsiləndə sondakı boşluq qalmır",()=>{
  const src=fs.readFileSync(path.join(__dirname,"../.github/scripts/v2/montaj.cjs"),"utf8");
  const m=/function tapshiriqAdi\(x\) \{[\s\S]*?\n\}/.exec(src);
  assert.ok(m);
  const tapshiriqAdi=new Function(m[0]+"; return tapshiriqAdi;")();
  const uzun="a".repeat(119)+" Allah rəhmət eləsin";
  const ad=tapshiriqAdi({title:uzun});
  assert.ok(ad.length<=120);
  assert.equal(ad,ad.trim());
  assert.equal(tapshiriqAdi({title:"  Qısa   başlıq "}),"Qısa başlıq");
});
