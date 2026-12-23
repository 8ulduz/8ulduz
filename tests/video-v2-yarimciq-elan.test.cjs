"use strict";
// 22 dekabr canlı lentlərindən: yarımçıq elan başqa xəbəri köhnəltmir, həqiqi
// təkrar isə köhnə qalır. Açıq faylı olmayan yerli video jurnalda görünür.
const test=require("node:test"), assert=require("node:assert/strict");
const fs=require("node:fs"), os=require("node:os"), path=require("node:path");
const Q=require("../.github/scripts/v2/qayda.cjs");
const M=require("../.github/scripts/v2/menbe.cjs");
const now=Date.parse("2026-12-22T15:10:00Z");
const row=(title,age=0)=>({title,id:"tg-k/"+age,nov:"tg",m:"xeber",source:age?"A":"B",publishedAt:new Date(now-age).toISOString()});
const elan="⚡Prezident İlham Əliyev:";

test("Yalnız vəzifə və addan ibarət elan başqa xəbərin ilk dərci sayılmır",()=>{
  for (const t of ["Voleybol klubunun kapitanı Ayşən Əbdüləzimova bu gün Prezident İlham Əliyev tərəfindən təltif olunub",
    "🇦🇿 Prezident İlham Əliyev Şuşada yeni məktəbin açılışında iştirak edib"]) {
    const x=row(t), old=row(elan,600000);
    assert.equal(Q.ilkVaxt(x,now,now,[old]),now);
    assert.deepEqual(M.secSira([old,x],now),[x,old]);
  }
  // Hər ikisi yarımçıqdırsa fərq sübut olunmur, köhnə vaxt qalır.
  assert.equal(Q.ilkVaxt(row(elan),now,now,[row(elan,600000)]),now-600000);
});

test("Eyni hadisənin əvvəlki dərci köhnə qalır və səbəb olan məqalə qaytarılır",()=>{
  for (const [t,o] of [
    ["Sumqayıtda ürəyi dayanan kişi həkimlərin 17 dəqiqəlik müdaxiləsindən sonra həyata qaytarılıb.","🎥 Sumqayıtda ürəyi dayanan kişi 17 dəqiqə sonra həyata qaytarıldı"],
    ["🇦🇿 İlham Əliyev bir qrup idman mütəxəssisini təltif etdi","Prezident İlham Əliyev bir qrup idman mütəxəssisini təltif edib"]]) {
    const old=row(o,3600000);
    assert.deepEqual(Q.ilkDerc(row(t),now,now,[old]),{vaxt:now-3600000,menbe:old});
  }
  assert.deepEqual(Q.ilkDerc(row("Bakıda yeni körpü açılıb"),now,now,[]),{vaxt:now,menbe:null});
});

test("Telegramın açıq fayl vermədiyi təzə yerli video bir dəfə jurnala yazılır, namizəd olmur",async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),"8u-faylsiz-"));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  fs.mkdirSync(path.join(root,".github"));fs.mkdirSync(path.join(root,"data"));
  fs.writeFileSync(path.join(root,"data/news.json"),"[]");
  fs.writeFileSync(path.join(root,".github/video-kanal.json"),JSON.stringify({telegram:[{kanal:"shimalnews"}]}));
  const post=(n,text,ms)=>({post:"shimalnews/"+n,kanal:"shimalnews",text,at:now-ms,video:"",dur:207});
  const posts=new Map([["shimalnews",[
    post(1,"Şəkinin Aşağı Göynük kəndində artezian quyusunun nasosu dəyişdirilib",60000),
    post(2,"Bakıda yeni metro stansiyası açılıb",600000)]]]);
  const jurnal=[];
  const run=()=>M.topla({root,now,log:s=>jurnal.push(s),env:{VIDEO_V2_SAHIB_BUDAQ:"0",X_ISTI:"0"},tgLent:{tam:true,oxu:()=>posts}});
  assert.deepEqual((await run()).namized,[]);
  await run();
  const s=jurnal.filter(l=>l.startsWith("v2 faylsiz:"));
  assert.equal(s.length,1);
  assert.match(s[0],/tg-shimalnews\/1 — 207 s/);
});
