"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {spawnSync,execFileSync}=require("node:child_process");
const B=require("../.github/scripts/video-baxis.cjs"),V=require("../.github/scripts/video-tekrar.cjs");
const env={TELEGRAM_BOT_TOKEN:"123:test",SAHIB_TELEGRAM:"1234",GITHUB_RUN_ID:"49139071450"};
function fixture(t){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"onizleme-"));
 t.after(()=>fs.rmSync(dir,{force:true,recursive:true}));
 const m={id:"test",duration:3,width:1080,height:1920,kind:"x"};
 fs.writeFileSync(path.join(dir,"video.json"),JSON.stringify(m));
 fs.writeFileSync(path.join(dir,"xeber.json"),JSON.stringify({id:m.id,title:"Önizləmə",tur:"x",movzu:"maraqli"}));
 fs.writeFileSync(path.join(dir,"video.mp4"),"test");
 return dir;
}
const result={ok:true,result:{message_id:2,chat:{type:"private",id:1234},video:{file_id:"id",duration:3}}};
const wait=async()=>{},log=()=>{};
test("Telegram mətn, başqa çat və yarımçıq klip üçün təsdiq almır",async t=>{
 const dir=fixture(t),calls=[];
 for(const extra of [{video:null},{chat:{id:234,type:"private"}},{video:{duration:15,file_id:"x"}}]){
  assert.equal(B.catdi({ok:true,result:{...result.result,...extra}},1234,3),false);
 }
 await assert.rejects(B.goster(dir,{env,wait,log,encode:()=>({file:"kiçik.mp4"}),send:async q=>{
  calls.push(q);return {ok:true,result:{message_id:5,text:q.caption}};
 }}),/qəbul etmədi/);
 assert.equal(calls.length,3);
 assert.ok(calls.every(x=>!x.caption.includes("github.com")&&x.file.endsWith(".mp4")));
});
test("Böyük video yığcam göndərilir, təsdiq tam paketə bağlıdır",async t=>{
 const dir=fixture(t),file=path.join(dir,"video.mp4"),sent=[];
 fs.truncateSync(file,B.MAX+1);
 const iz=V.paketIz(file,env.GITHUB_RUN_ID);
 await B.goster(dir,{env,wait,log,encode:()=>({file:"test-small.mp4",width:720,height:1280}),send:async q=>{
   sent.push(q);return result;
 }});
 assert.equal(sent.length,1);
 assert.equal(sent[0].file,"test-small.mp4");
 assert.ok(sent[0].caption.endsWith("."+iz+"."+sent[0].caption.split(".").at(-1)));
 assert.equal(V.paketIz(file,env.GITHUB_RUN_ID),iz);
});
test("Telegram ilk cəhddə imtina edirsə yenidən video gəlir, başqa cavab paylaşılmır",async t=>{
 const dir=fixture(t),sent=[];
 assert.ok(await B.goster(dir,{env,wait,log,encode:()=>({file:"kiçik.mp4"}),send:async q=>{
   sent.push(q.file);return sent.length===1?{ok:false,error_code:413}:result;
 }}));
 assert.deepEqual(sent,[path.join(dir,"video.mp4"),"kiçik.mp4"]);
});
test("Tam uzunluq, AAC səs yolu və 720×1280 şəxsi baxış", {skip:spawnSync("ffmpeg",["-version"]).status!==0},t=>{
 const dir=fixture(t),file=path.join(dir,"video.mp4");
 execFileSync("ffmpeg",["-v","error","-y","-f","lavfi","-i","testsrc2=size=180x320:rate=10:duration=3","-f","lavfi","-i","anullsrc=r=44100:cl=stereo","-t","3","-c:v","libx264","-c:a","aac",file]);
 const p=B.yoxla(dir,env.GITHUB_RUN_ID);
 p.m.acodec="aac";
 const out=B.kicilt(p,path.join(dir,"test.mp4"));
 assert.equal(out.width,720);assert.equal(out.height,1280);
});
