"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const P = require("../.github/scripts/v2/paylas.cjs");
const V = require("../.github/scripts/sosial-video.cjs");
const Son = require("../.github/scripts/v2/son-kadr.cjs");
const hesablar = ["facebook","instagram"];
const dovr = () => new Promise(r => setImmediate(r));

function gonder(id, qebz, log) {
  const x = {id,nov:"tg",_az:true,title:"Bakıda körpü istifadəyə verildi",
    url:"https://video.twimg.com/video.mp4",duration:10,xeberSon:Date.now()+120000};
  Son.qeyd(x,__filename);
  return P.paylas(__filename,x,{env:{VIDEO_V2_CANLI:"1"},state:{},yalniz:hesablar,
    qebz,log,fetch:async()=>{ throw Error("oflayn"); }});
}

test("Meta dərc növbəsi cavabı gözləyir, qəbzin uzaq jurnala yazılmasını gözləmir",async t=>{
  let cavabVer, yaz, ilkBitdi=false, ikinciBitdi=false;
  const cavab=new Promise(r=>{cavabVer=r;}), jurnal=new Promise(r=>{yaz=r;});
  const dercler=[], qebzler=[], log=[];
  t.mock.method(V,"networks",()=>hesablar.map(name=>({
    name,prepare:async()=>true,
    post:async (m,buf,f,l,son,opt)=>{
      const derc=async()=>{
        if (await son()) return {ok:false};
        dercler.push(name+"-"+m.id);
        if (m.id==="1") await cavab;
        return {ok:true,id:m.id};
      };
      return opt.dercSira ? opt.dercSira(derc) : derc();
    },
  })));
  const qeyd=async (net,id)=>{
    qebzler.push(net+"-"+id);
    if (id==="1") await jurnal;
    if (net==="instagram") throw Error("gizli məlumat");
  };
  const bir=gonder("1",qeyd,s=>log.push(s)).then(r=>{ilkBitdi=true;return r;});
  const iki=gonder("2",qeyd,s=>log.push(s)).then(r=>{ikinciBitdi=true;return r;});
  try {
    await dovr();
    assert.deepEqual([...dercler].sort(),["facebook-1","instagram-1"]);
    assert.deepEqual(qebzler,[]);
    cavabVer();
    await dovr();
    assert.deepEqual([...qebzler].sort(),["facebook-1","facebook-2","instagram-1","instagram-2"]);
    assert.equal(ikinciBitdi,true);
    assert.equal(ilkBitdi,false);
  } finally {
    cavabVer();
    yaz();
    await Promise.all([bir,iki]);
  }
  for (const r of [await bir,await iki]) {
    assert.deepEqual(r.map(p=>p.net).sort(),hesablar);
    assert.deepEqual(r.tekrar,[]);
    assert.deepEqual(r.qeyriMueyyen,[]);
  }
  assert.equal(log.filter(s=>s.includes("instagram — qəbz saxlanılmadı")).length,2);
  assert.ok(!log.join(" ").includes("gizli məlumat"));
});
