"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const A=require("../.github/scripts/video-axin.cjs"),D=require("../.github/scripts/video-dunya.cjs"),
 S=require("../.github/scripts/sosial-video.cjs"),N=require("../.github/scripts/video-novbe-oxu.cjs"),
 V=require("../.github/scripts/video-xeber.cjs"),B=require("../.github/scripts/sahib-bot.cjs"),
 O=require("../.github/scripts/video-ortuk.cjs"),R=require("../.github/scripts/video-durum.cjs");
const id="2131788201690038502",run="49128669701", t=Date.parse("2026-12-13T16:11:21Z");
const item={id,bot:1,dur:60.4,a:"test"};
function bitir(ctx,hal,err){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"axin-"));
 ctx.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 fs.writeFileSync(path.join(dir,"xeber.json"),JSON.stringify({sahibId:id,id:"ev"}));
 if(err)fs.writeFileSync(path.join(dir,"montaj-xeta.txt"),err);
 const state={sq:{[id]:{p:t/1000-120,t:t/1000-120,run}}},evvel=structuredClone(state);
 const opt={env:{GITHUB_RUN_ID:run,...hal},log:()=>{},now:t};
 assert.ok(S.sahibIsBitdi(dir,state,opt));
 assert.equal(S.sahibIsBitdi(dir,state,opt),false);
 const sq=N.nusxe(evvel,run,t).sq;
 N.birlesdir(sq,{run,state:R.ferqOps(evvel,state)});
 return sq[id];
}
test("Seçim, bot, montaj və son yoxlama eyni hədd və yazı qaydasından istifadə edir",()=>{
 assert.equal(B.MAX_S,V.SAHIB_MAX_S); assert.equal(V.MAX_S,A.MAX_S);
 assert.equal(O.yalnizLoqo,A.yalnizLoqo);
 for(const tag of [{sehne:true},{danisiq:true},{}]){
 const b={x0:0,y0:.1,x1:.1,y1:.2,tip:"loqo",...tag};
 const p=O.qutularOf({ortukler:[b]});assert.equal(A.yalnizLoqo({sil:p}).sil.length,Object.keys(tag).length?0:1);
 }
});
test("Montajın vaxtı bitəndə botun dediyi anda seçim avtomatik açılır",ctx=>{
 const e=bitir(ctx,{HAL_montaj:"failure"},"ffmpeg: vaxt bitdi, son kadr 400");
 assert.match(A.novbeHal(e,t),/Montaj.*vaxtı bitdi.*5 dəq.*20:16/);
 const pick=ms=>D.sahibNovbe({sq:{[id]:e}},ms,{items:[item]}).item;
 assert.equal(pick(t+299999),null);assert.equal(pick(t+300000).id,id);
 assert.equal(A.ara({...e,n:2}),15);assert.equal(A.ara({...e,n:3}),360);
});
test("Telegram-a çatmamış önizləmə təsdiq gözləmir, çatmış video ikinci dəfə seçilmir",ctx=>{
 for(const key of ["paket","baxis"]){
 const e=bitir(ctx,{HAL_baxis_lazim:"1",["HAL_"+key]:"failure"});
 assert.equal(e.p,0);assert.ok(!e.baxis);assert.equal(e.addim,key);
 assert.equal(A.tekrarVaxt(e),t+300000);
 }
 const ok=bitir(ctx,{HAL_baxis_lazim:"1",HAL_baxis:"success"});
 assert.equal(ok.baxis,run);assert.equal(ok.p,0);
 assert.match(A.novbeHal(ok,t),/Təsdiq yazın/);assert.match(A.novbeHal(ok,t,[run]),/Təsdiq alınıb/);
 assert.equal(D.sahibNovbe({sq:{[id]:ok}},t+600000,{items:[item]}).item,null);
});
test("İşin həqiqi mərhələsi göstərilir, köhnə cavab uğuru və yeni işi dəyişmir",()=>{
 assert.match(A.isHali([{steps:[{status:"in_progress",name:"Video hazırla"}]}]),/Montaj davam/);
 const sq={[id]:{run,p:500}};
 const d={run:"12",state:[{p:["sq",id,"p"],v:0}]};
 N.birlesdir(sq,d);assert.equal(sq[id].p,500);
 N.birlesdir(sq,{run,state:[{p:["sq",id],v:{s:1,nets:"ig"}}]});
 N.birlesdir(sq,{run,state:[{p:["sq",id,"s"],v:0}]});
 assert.equal(sq[id].s,1);assert.equal(sq[id].p,0);assert.equal(sq[id].nets,"ig");
 const n=N.nusxe({sq:{[id]:{sebeb:"gizli",chat:321,link:"gizli"}}},run);
 assert.doesNotMatch(JSON.stringify(n),/gizli|chat|link/);
});
