"use strict";
// Sahib, 2026-12-24: videonun sonunda yalnız kanalın loqosu görünən hissə kəsilir.
const test=require("node:test"), assert=require("node:assert/strict");
const {tap,basla,N,FPS}=require("../.github/scripts/v2/son-kart.cjs");
const kadr=f=>{const b=Buffer.alloc(N*N*3);for(let y=0;y<N;y++)for(let x=0;x<N;x++)b.set(f(x,y),(y*N+x)*3);return b;};
const cekilis=k=>kadr((x,y)=>[(x*7+k*5)%256,(y*9+k*3)%256,((x+y)*5+k)%256]);
const loqo=(l,t,r,b,fon=[0,90,155])=>kadr((x,y)=>x>=l && x<r && y>=t && y<b && (x+y)%3 ? [255,255,255] : fon);
const film=(n,...son)=>Buffer.concat([...Array.from({length:n},(_,k)=>cekilis(k)),...son.flat()]);
const defe=(n,b)=>Array(n).fill(b);
const K=loqo(24,14,40,40);

test("Düz fonda ortada loqo ilə bitən hissə kəskin keçiddən başlayır",()=>{
  assert.equal(tap(film(60,defe(30,K))),60);
  assert.equal(tap(film(60,defe(9,K))),60);
});
test("Çəkiliş, uzun qrafika, çoxsətirli məlumat, kənardakı nişan və boş kadr kəsilmir",()=>{
  assert.equal(tap(film(90)),-1);
  assert.equal(tap(film(60,defe(4,K))),-1);
  assert.equal(tap(film(10,defe(90,K))),-1);
  assert.equal(tap(Buffer.concat(defe(90,K))),-1);
  assert.equal(tap(film(60,defe(30,loqo(6,8,58,56)))),-1);
  assert.equal(tap(film(60,defe(30,loqo(46,6,58,14)))),-1);
  assert.equal(tap(film(60,defe(30,loqo(0,0,0,0,[0,0,0])))),-1);
  // Loqo hələ hərəkətdədirsə, son kadr sabit kart deyil.
  assert.equal(tap(film(60,Array.from({length:30},(_,k)=>loqo(8+k%20,14,24+k%20,40)))),-1);
});
test("Kart videonun çoxunu tutursa və ya fayl oxunmursa, orijinal qalır",()=>{
  const run=b=>()=>({status:0,stdout:b});
  assert.equal(basla("a.mp4",40,run(film(70,defe(30,K)))),30+70/FPS);
  assert.equal(basla("a.mp4",10,run(film(40,defe(60,K)))),0);
  assert.equal(basla("a.mp4",40,()=>({status:1,stdout:Buffer.alloc(0)})),0);
  assert.equal(basla("a.mp4",40,()=>({status:null,error:Error("x")})),0);
});
test("Sahibin faylı, bərpa və səhnə kəsilmir",()=>{
  const src=require("node:fs").readFileSync(require("node:path").join(__dirname,"../.github/scripts/v2/boru.cjs"),"utf8");
  assert.match(src,/if \(!sec\.sahib && !sec\._berpa && !sec\._kataloq && sec\.m !== "kino" && \(opts\.sonKart \|\| !opts\.probe\)\)/);
});
