"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const Q = require("../.github/scripts/v2/qayda.cjs"), H = require("../.github/scripts/v2/hal.cjs");
const M = require("../.github/scripts/v2/montaj.cjs");
const now = Date.parse("2026-12-14T12:00:00Z");
const xeber = { id:"az", nov:"tg", title:"Bakıda yeni tunel açıldı", publishedAt:new Date(now-65000).toISOString() };
const sahib = { id:"el", sahib:true, nov:"sahib" };
test("altı xəbər, dörd digər, sahib ayrıca, saat və Bakı günü dəyişir", () => {
  const s=H.bos();
  for(let i=0;i<6;i++) H.qeydPost(s,{...xeber,id:i+1},now,["facebook","instagram"]);
  H.qeydPost(s,sahib,now,["youtube"]);
  H.qeydOnceden(s,{...xeber,id:99},now);
  assert.deepEqual(Q.bolgu(s,now),{az:6,tesdiq:0,xeberYer:false,tesdiqYer:true});
  assert.equal(Q.secimHovuzu([xeber],now,[],s).list.length,0);
  assert.equal(Q.secimHovuzu([xeber,sahib],now,[],s).list[0].id,"el");
  assert.equal(Q.bolgu(s,now+86400000).az,0);
  for(let i=1;i<=4;i++) H.qeydPost(s,{id:"d"+i,nov:"hesab",tesdiqli:true},now,["instagram"]);
  assert.equal(Q.bolgu(s,now).xeberYer,true);
});
test("vaxt mənbədə ilk dərcdən başlayır, vaxtı naməlum və gecikən xəbər özbaşına çıxmır", () => {
  const rss=[{title:xeber.title,publishedAt:new Date(now-301000).toISOString()}];
  assert.equal(Q.secimHovuzu([xeber],now,rss).list.length,0);
  assert.equal(Q.secimHovuzu([{...xeber,publishedAt:""}],now).list.length,0);
  assert.equal(Q.avtomatik({...xeber,m:"maraqli"}),false);
  assert.equal(Q.avtomatik({...xeber,m:"hava"}),true);
  assert.equal(Q.avtomatik({...xeber,kino:true,film:"Qayınana",dil:"ru"}),false);
  assert.equal(Q.avtomatik({...xeber,kino:true,film:"Qayınana",dil:"az"}),true);
});
test("cavablar tərs ardıcıllıqla gələndə və yenidən başlayanda artıq çatmış şəbəkələr itmir", async () => {
  const s=H.bos();
  H.qeydOnceden(s,xeber,now);
  const qeyd=H.qebz(s,xeber,{},null);
  await Promise.all(["instagram","youtube","instagram"].map(qeyd));
  const recovered=H.birlesdir(H.bos(),JSON.parse(JSON.stringify(s)));
  H.birlesdir(recovered,{posted:[{...s.posted[0],nets:["facebook"]}]});
  assert.deepEqual(recovered.posted[0].nets.sort(),["facebook","instagram","youtube"]);
  assert.equal(Q.bolgu(recovered,now).az,1);
});
test("adi montaj sıxılanda sahib və xəbər gözləmir, eyni iş təkrar başlamır", t => {
  const fs=require("node:fs"), dir=fs.mkdtempSync(require("node:path").join(require("node:os").tmpdir(),"v2-plan-"));
  t.after(()=>fs.rmSync(dir,{force:true,recursive:true}));
  const rows=[],ctx={state:H.bos(),now,dir,env:{},log:()=>{},baslat:()=>{
    const c=new (require("node:events").EventEmitter)();
    c.send=m=>rows.push(m.x.id);
    return c;
  }};
  const b={id:"d",m:"maraqli"};
  M.hazirla([b],ctx);
  M.hazirla([b,sahib,xeber],ctx);
  M.hazirla([sahib,xeber],ctx);
  assert.deepEqual(rows,["d","el","az"]);
});
test("TikTok gözləsə də Instagram işləyir. Eyni hesabda növbə və son vaxt qorunur",async()=>{
  const C=require("../.github/scripts/v2/catdir.cjs");
  let finish;
  const slow = C.hesab("tiktok",{},()=>new Promise(done=>{finish=done;}));
  const events=[];
  const gec=C.hesab("tiktok",{xeberSon:Date.now()-1},()=>events.push("gec"));
  const novbe=C.hesab("tiktok",{},()=>events.push("novbe"));
  await C.hesab("instagram",{},()=>events.push("ig"));
  assert.deepEqual(events,["ig"]);
  finish();
  await Promise.all([slow,gec,novbe]);
  assert.deepEqual(events,["ig","novbe"]);
});
test("montaj dəyişsə də göndərilən nüsxə dəyişmir",async t=>{
  const fs=require("node:fs"), path=require("node:path"), C=require("../.github/scripts/v2/catdir.cjs");
  const dir=fs.mkdtempSync(path.join(require("node:os").tmpdir(),"v2-copy-"));
  t.after(()=>fs.rmSync(dir,{force:true,recursive:true}));
  const f=path.join(dir,"video.mp4");
  fs.writeFileSync(f,"ilk");
  let oxu;
  C.basla(f,async file=>{oxu=fs.readFileSync(file,"utf8");},()=>{});
  fs.writeFileSync(f,"son");
  await C.bitir();
  assert.equal(oxu,"ilk");
  assert.deepEqual(fs.readdirSync(dir),["video.mp4"]);
});
