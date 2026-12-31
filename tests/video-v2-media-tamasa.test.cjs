"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const MD = require("../.github/scripts/v2/media.cjs");
const url = "https://cdn2.cdn-telegram.org/file/post.mp4";
const MiB = 1024 * 1024, limit = 96 * MiB;
const secim = {tamasaArxivi:true};
const yukle = (dest, fetch) => MD.endir(url,dest,fetch,undefined,false,secim);
function yer(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),"v2-tamasa-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  return path.join(dir,"sahne.mp4");
}
function saxlanib(dest) {
  assert.equal(fs.readFileSync(dest,"utf8"),"əvvəlki");
  assert.deepEqual(fs.readdirSync(path.dirname(dest)),["sahne.mp4"]);
}

test("Yalnız Telegram tamaşa arxivi üçün 96 MiB orijinal hissə-hissə diskə yazılır",async t=>{
  const dest=yer(t), chunk=Buffer.alloc(MiB,1);
  let say=0;
  const r=await yukle(dest,async(u,{signal,redirect})=>{
    say++;
    assert.equal(u,url);
    assert.equal(redirect,"error");
    assert.equal(signal.aborted,false);
    return {ok:true,headers:new Headers({"content-length":String(limit)}),body:(async function*(){
      for(let i=0;i<96;i++) yield chunk;
    })()};
  });
  assert.equal(say,1);
  assert.deepEqual(r,{ok:true,bayt:limit});
  assert.equal(fs.statSync(dest).size,limit);
  assert.deepEqual(fs.readdirSync(path.dirname(dest)),["sahne.mp4"]);
});

test("Əlavə hədd başqa ünvana, xəbərə, şəxsi videoya və yaddaşa alınan fayla keçmir",async t=>{
  const dest=yer(t);
  let say=0;
  const f=async()=>{say++;return {ok:true}};
  for(const [u,x,xeber] of [
    ["https://video.twimg.com/file/post.mp4"],["https://cdn-telegram.org/test.mp4"],
    ["https://cdn-telegram.org.example.org/file/post.mp4"],[url,{sahib:true}],[url,undefined,true]
  ]) assert.equal((await MD.endir(u,dest,f,x,xeber,secim)).ok,false);
  assert.equal(say,0);
  const headers=new Headers({"content-length":String(MD.MAX_BAYT+1)});
  const axin=async()=>({ok:true,headers,body:(async function*(){yield Buffer.from("test")})()});
  assert.equal((await MD.endir(url,dest,axin,{tamasaArxivi:true})).sebeb,"fayl böyükdür");
  assert.equal((await yukle(dest,async()=>({ok:true,headers}))).sebeb,"fayl böyükdür");
  assert.equal(fs.existsSync(dest),false);
});

test("Hədd, yarımçıq cavab və axın xətası əvvəlki səhnəni əvəz etmir",async t=>{
  const dest=yer(t);
  fs.writeFileSync(dest,"əvvəlki");
  let baglandi=false;
  const boyuk=await yukle(dest,async()=>({ok:true,headers:new Headers({"content-length":String(limit+1)}),
    body:{async cancel(){baglandi=true},async *[Symbol.asyncIterator](){}}}));
  assert.equal(boyuk.sebeb,"fayl böyükdür");
  assert.equal(baglandi,true);
  const chunk=Buffer.alloc(MiB,1);
  const cases=[
    [()=>({ok:true,redirected:true}),"fayl natamamdır"],
    [()=>new Response("test",{status:206}),"fayl natamamdır"],
    [()=>new Response("test",{headers:{"content-range":"bytes 0-3/100"}}),"fayl natamamdır"],
    [()=>new Response("test",{headers:{"content-encoding":"identity","content-length":"10"}}),"fayl natamamdır"],
    [()=>new Response("test",{headers:{"content-length":"9"}}),"fayl natamamdır"],
    [()=>new Response(""),"fayl boşdur"],
    [()=>({ok:true,body:(async function*(){yield chunk;throw Error("məxfi ünvan")})()}),"fayl alınmadı (axın)"],
    [()=>({ok:true,body:(async function*(){for(let i=0;i<96;i++) yield chunk;yield Buffer.from("x")})()}),"fayl böyükdür"]
  ];
  for(const [f,sebeb] of cases) {
    assert.deepEqual(await yukle(dest,async()=>f()),{ok:false,sebeb});
    saxlanib(dest);
  }
});

test("Vaxtı bitən arxiv axını son baytdan sonra da faylı dəyişmir, yeni sorğu açmır",async t=>{
  const dest=yer(t), son=new AbortController(), vaxt=[];
  fs.writeFileSync(dest,"əvvəlki");
  t.mock.method(AbortSignal,"timeout",n=>{vaxt.push(n);return son.signal});
  let say=0;
  const r=await yukle(dest,async()=>{
    say++;
    return {ok:true,body:(async function*(){yield Buffer.from("test");son.abort()})()};
  });
  assert.deepEqual(vaxt,[40000]);
  assert.equal(say,1);
  assert.deepEqual(r,{ok:false,sebeb:"fayl alınmadı (axın)"});
  saxlanib(dest);
});
