"use strict";
const test=require("node:test"), assert=require("node:assert/strict");
const fs=require("node:fs"), os=require("node:os"), path=require("node:path");
const MD=require("../.github/scripts/v2/media.cjs");
const url="https://cdn-telegram.org/a.mp4";
const yeni=()=>({id:"tg-test/1",nov:"tg",m:"xeber",title:"Bakıda sərgi açıldı",
  publishedAt:new Date(Date.now()-30000).toISOString()});
const cavab=status=>new Response("yeni",{status});
function yer(t) {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"v2-get-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  return path.join(dir,"in.mp4");
}
test("Kəsilmiş xəbər faylı sıfırdan oxunur, yarımçıq hissə qalmır",async t=>{
  const dest=yer(t);
  fs.writeFileSync(dest,"əvvəlki");
  let say=0;
  const r=await MD.endir(url,dest,async(u,opt)=>{
    assert.equal(u,url);
    assert.equal(opt.method || "GET","GET");
    if (++say===1) return {ok:true,body:(async function*(){
      yield Buffer.from("yarımçıq");
      throw new TypeError("axın",{cause:{code:"UND_ERR_SOCKET"}});
    })()};
    assert.equal(fs.readFileSync(dest,"utf8"),"əvvəlki");
    assert.deepEqual(fs.readdirSync(path.dirname(dest)),["in.mp4"]);
    return cavab(200);
  },yeni(),true);
  assert.equal(r.ok,true);
  assert.equal(say,2);
  assert.equal(fs.readFileSync(dest,"utf8"),"yeni");
});
test("Əlavə oxunuş bir dəfədir, ümumi 40 saniyəlik vaxtı uzatmır",async t=>{
  const dest=yer(t),son=new AbortController(),ms=[];
  t.mock.method(AbortSignal,"timeout",n=>{
    ms.push(n);
    return n===40000 ? son.signal : new AbortController().signal;
  });
  let say=0;
  const r=await MD.endir(url,dest,async(u,{signal})=>{
    if (++say===1) return cavab(503);
    son.abort();
    assert.equal(signal.aborted,true);
    return cavab(502);
  },yeni(),true);
  assert.equal(say,2);
  assert.deepEqual(ms,[40000,6000]);
  assert.deepEqual(r,{ok:false,sebeb:"fayl alınmadı (502)"});
  assert.ok(!fs.existsSync(dest));
});
test("İcazə, limit, ləğv, səhv fayl və ya az qalan vaxt ikinci sorğu yaratmır",async t=>{
  const dest=yer(t),x=yeni();
  for(const [f,v=x,xeber=true] of [
    ...[403,404,429,501].map(status=>[()=>cavab(status)]),
    [()=>new Response("",{status:503,headers:{"Retry-After":"1"}})],
    [()=>new Response("")],
    [()=>{throw new TypeError("tls",{cause:{code:"CERT_HAS_EXPIRED"}})}],
    [()=>{throw new DOMException("ləğv","AbortError")}],
    [()=>cavab(500),x,false],
    ...[{_derc:Date.now()-271000},{sahib:true},{kino:true},{_capraz:true},
      {tesdiqli:true},{m:"hava"},{title:"Londonda sərgi açıldı"},{publishedAt:""}]
      .map(o=>[()=>cavab(503),{...x,...o}])
  ]) {
    let say=0;
    const r=await MD.endir(url,dest,async()=>{say++;return f()},v,xeber);
    assert.equal(say,1);
    assert.equal(r.ok,false);
  }
});
