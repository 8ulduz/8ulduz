"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const V = require("../.github/scripts/video-xeber.cjs");
const VO = require("../.github/scripts/video-ortuk.cjs");
const file = "menbe.mp4";
function input() {
  const p = V.prepare(require("./fixtures/video-xeber.json"), {cats:[],footage:true});
  return {tl:V.timeline(p,null), clips:[{file,w:480,h:852,dur:40}], p, origAudio:file,
    assFile:"v.ass",logo:"l.png",out:"yoxlama.mp4",ortuk:{file}};
}
test("Köhnə montaj mənbəni bərpa edir, səhnə yazısını və üzü qoruyur, səs orijinaldan gəlir", () => {
  const o = input(), q = (tip,x0,y0) => ({tip,x0,y0,x1:x0+.125,y1:y0+.0625});
  o.ortuk.sil = [q("loqo",.125,.125),q("basliq",.25,.25),q("danisiq",.25,.5),q("sehne",.375,.375)];
  o.ortuk.danisiq = [q("su_nisani",.625,.625),q("kanal_adi",.75,.75),q("zolaq",.125,.875)];
  o.uz = {file,uzler:[q("uz",.5,.125)]};
  const args = V.ffmpegArgs({...o,berpa:s=>{
    assert.equal(s.file,file);
    assert.deepEqual(s.ortuk,[[.125,.125,.125,.0625],[.625,.625,.125,.0625],[.75,.75,.125,.0625]]);
    assert.deepEqual(s.danisiq,[]);
    assert.deepEqual(s.yazilar,[[.25,.25,.125,.0625],[.25,.5,.125,.0625],[.375,.375,.125,.0625],[.125,.875,.125,.0625],[.5,.125,.125,.0625]]);
    return "yeni.mp4";
  }});
  const giris = args.filter((v,i)=>args[i-1]==="-i");
  assert.equal(giris.at(-1),file);
  assert.ok(giris.slice(0,-2).length && giris.slice(0,-2).every(v=>v==="yeni.mp4"));
  const graph = args[args.indexOf("-filter_complex")+1];
  assert.doesNotMatch(graph,/delogo=|drawbox=|boxblur=lr=/);
  assert.match(graph,/ass=v.ass/);
  assert.throws(()=>V.ffmpegArgs({...o,berpa:()=>null}),/bərpa edilmədi/);
});

test("Son OCR qalıqlarını ilkin ölçüyə qaytarır, ikinci bərpa da orijinalda işləyir", async () => {
  const o=input(), ic={x:240,y:0,w:480,h:852,W0:960,H0:852};
  o.clips[0].ic=ic;
  o.ortuk.ortukSon=3;
  const yad=[{tip:"loqo",box:[200,250,300,400],t:4}];
  const saxla=[{tip:"sehne",box:[100,550,160,650],t:4}];
  const plan=V.cerceve(o.clips[0],null);
  const q=VO.menbeQutu(yad[0].box,plan);
  const calls=[], graphs=[];
  let checks=0;
  await V.bloklaMontaj(o.p,async temir=>{
    const args=V.ffmpegArgs({...o,temir,berpa:s=>{calls.push(s);return "yeni.mp4"}});
    graphs.push(args[args.indexOf("-filter_complex")+1]);
  },async()=>++checks===1 ? {yad,danisiq:saxla} : {ok:true});
  assert.deepEqual(calls.map(s=>s.file),[file,file]);
  assert.deepEqual(calls.map(s=>s.ortukSon),[3,undefined]);
  assert.deepEqual(calls[0].ortuk,[]);
  assert.equal(calls[1].ortuk.length,1);
  const expected=[.25+q.x0/2,q.y0,(q.x1-q.x0)/2,q.y1-q.y0];
  expected.forEach((v,i)=>assert.ok(Math.abs(v-calls[1].ortuk[0][i]) < 1e-9));
  assert.equal(calls[1].yazilar.length,1);
  assert.equal(checks,2);
  assert.equal(graphs[1],graphs[0]);
});
