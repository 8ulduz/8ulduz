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
  assert.match(s,/if \(k === "sahib"\) job\.ad = tapshiriqAdi\(x\);/);
  assert.match(s,/adla\(job,"Son yoxlamada videoda mənbə nişanı qalıb\./);
  assert.match(s,/adla\(job,"Göndərdiyin videonu 10 cəhddə hazırlaya bilmədim\./);
  assert.match(s,/x\?\._tgBasliq \|\| x\?\.title \|\| x\?\.text/);
});
