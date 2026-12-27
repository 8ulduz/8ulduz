"use strict";
const test = require("node:test"), a = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const cp = require("node:child_process"), {EventEmitter} = require("node:events");
const Son = require("../.github/scripts/v2/son-kadr.cjs");
const {hash} = require("../.github/scripts/v2/media.cjs");
const izler = [{tip:"su_nisani",box_2d:[204,210,235,750]}];
const env = {VIDEO_V2_MONTAJ:"1",TELEGRAM_BOT_TOKEN:"test",GEMINI_API_KEY:"test"};
function numune(t) {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"v2-onbaxis-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const file=path.join(dir,"in.mp4"), out=path.join(dir,"out.mp4");
  fs.writeFileSync(file,"ilkin");
  return {file,out,dir,iz:hash(file)};
}
function isler(t) {
  const jobs=[];
  t.mock.method(cp,"fork",(script,args,opt)=>{
    const child=new EventEmitter();
    child.send=data=>jobs.push({script,opt,data,child,bitir(r,code=0) {
      child.emit("message",r);
      child.emit("exit",code);
    }});
    return child;
  });
  return jobs;
}
test("Bərpa ayrıca gedir, yeni fayl yoxlanır, işçiyə hesab və model açarları ötürülmür",async t=>{
  const {file,out,iz}=numune(t), jobs=isler(t), sira=[];
  const opts={sonYoxla:async f=>{sira.push(fs.readFileSync(f,"utf8"));return "";}};
  const is=Son.onbaxis(file,out,iz,izler,{env,opts});
  a.equal(jobs.length,1);
  const j=jobs[0];
  a.equal(j.script,require.resolve("../.github/scripts/v2/son-kadr.cjs"));
  a.deepEqual(j.opt.execArgv,[]);
  a.ok(j.opt.timeout>0);
  a.deepEqual(Object.keys(j.data).sort(),["file","iz","ortuk","out","yazilar"]);
  a.doesNotMatch(Object.keys(j.opt.env).join(","),/TOKEN|KEY|PASSWORD|SECRET/);
  await new Promise(r=>setImmediate(r));
  sira.push("xəbər");
  fs.writeFileSync(out,"bərpa");
  j.bitir(hash(out));
  a.equal(await is,true);
  a.deepEqual(sira,["xəbər","bərpa"]);
  a.equal(hash(file),iz);
});
test("Yarımçıq bərpa və dəyişmiş giriş və ya çıxış əvvəlki faylla paylaşım açmır",async t=>{
  const {file,out,iz}=numune(t), jobs=isler(t);
  fs.writeFileSync(out,"əvvəlki");
  const yoxla=sonYoxla=>Son.onbaxis(file,out,iz,izler,{env,opts:{sonYoxla}});
  a.equal(await Son.onbaxis(file,out,"yanlış",izler,{env,opts:{}}),false);
  a.equal(jobs.length,0);
  const xeta=yoxla(a.fail);
  jobs[0].bitir(hash(out),1);
  a.equal(await xeta,false);
  const qirildi=yoxla(a.fail);
  jobs[1].child.emit("error",Error("IPC"));
  jobs[1].child.emit("error",Error("IPC bağlandı"));
  a.equal(await qirildi,false);
  for (const f of [out,file]) {
    const is=yoxla(async()=>{fs.writeFileSync(f,"dəyişib");return "";});
    jobs.at(-1).bitir(hash(out));
    a.equal(await is,false);
  }
});
test("İki köhnə paketin son kadrları qarışmır və xətadan sonra qovluqlar boşalır",async t=>{
  const {file,dir}=numune(t), jobs=isler(t);
  const sorgu=async (_,k)=>{a.equal(fs.readFileSync(k[0],"utf8"),"bir");return {yad:false,blok:true};};
  const yoxla=()=>Son.yoxla(file,{opts:{sorgu},env});
  const ilk=yoxla(), sonra=yoxla();
  a.notEqual(jobs[0].data.dir,jobs[1].data.dir);
  for (const j of jobs) a.equal(path.dirname(j.data.dir),dir);
  jobs[1].bitir(null);
  a.match(await sonra,/kadrlar oxunmadı/);
  const kadrlar=Array.from({length:6},(_,i)=>path.join(jobs[0].data.dir,"k"+i+".jpg"));
  for (const k of kadrlar) fs.writeFileSync(k,"bir");
  jobs[0].bitir({kadrlar,gorunur:true});
  a.equal(await ilk,"");
  a.deepEqual(fs.readdirSync(dir),["in.mp4"]);
});
test("Real işçi video olmayan girişi qəbul etmir",async t=>{
  const {file,out,iz}=numune(t);
  a.equal(await Son.onbaxis(file,out,iz,izler,{env,opts:{sonYoxla:a.fail}}),false);
  a.equal(fs.existsSync(out),false);
});
