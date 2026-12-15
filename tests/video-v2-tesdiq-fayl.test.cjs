"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os"), crypto = require("node:crypto");
const { al } = require("../.github/scripts/v2/tesdiq-fayl.cjs");
const env = {TELEGRAM_BOT_TOKEN:"33:private_test"};
const video = Buffer.from("0000ftypisom-8ulduz.az");
const data = {file_id:"test_file",file_unique_id:"test_unique",file_size:video.length,
  duration:20,title:"Şəxsi video",date:1780000000};
const meta = fields => Response.json({ok:true,result:{...data,file_path:"videos/file_27.mp4",...fields}});
const dirOf = t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),"v2-tesdiq-fayl-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  return path.join(dir,"video.mp4");
};
function qapali(r) {
  assert.equal(r.ok,false);
  assert.equal(typeof r.qati,"boolean");
  for (const s of [env.TELEGRAM_BOT_TOKEN,data.file_id,data.file_unique_id,data.title,"api.telegram.org"])
    assert.ok(!JSON.stringify(r).includes(s));
}

test("təsdiq edilmiş Telegram faylı dəyişmədən, yalnız iki Telegram sorğusu ilə alınır",async t=>{
  const file = dirOf(t), calls = [];
  const f = async (url,o) => {
    calls.push([url,o.redirect,o.method || "GET",o.body]);
    if (calls.length === 1) return meta();
    return new Response(new ReadableStream({start(c){c.enqueue(video.subarray(0,2));c.enqueue(video.subarray(2));c.close();}}));
  };
  const r = await al(data,{env,f,file});
  assert.deepEqual(calls,[
    ["https://api.telegram.org/bot33:private_test/getFile","error","POST",JSON.stringify({file_id:data.file_id})],
    ["https://api.telegram.org/file/bot33:private_test/videos/file_27.mp4","error","GET",undefined]
  ]);
  assert.deepEqual(r,{ok:true,hash:crypto.createHash("sha256").update(video).digest("hex")});
  assert.deepEqual(fs.readFileSync(file),video);
  assert.equal(fs.statSync(file).mode & 0o777,0o600);
});
test("imzalı fayl nömrəsi, ölçü və Telegram yolu uyğun gəlməyəndə endirmə başlamır",async t=>{
  const file = dirOf(t);
  let say = 0;
  for (const duzelt of [{file_id:""},{file_unique_id:null},{file_size:-1},{file_size:20*1024*1024+1}]) {
    const r=await al({...data,...duzelt},{env,file,f:async()=>{say++;}});
    qapali(r); assert.ok(r.qati);
  }
  assert.equal(say,0);
  for (const fields of [{file_id:"digər"},{file_unique_id:"digər"},{file_unique_id:undefined},
    {file_size:video.length-1},{file_size:20*1024*1024+1},...["../video.mp4","https://example.invalid/v.mp4",
      "/videos/file.mp4","videos/%2e%2e/test.mp4","videos/test.mp4?x","videos/test.jpg"].map(file_path=>({file_path}))]) {
    say=0;
    const r = await al(data,{env,file,f:async()=>{say++;return meta(fields);}});
    qapali(r); assert.ok(r.qati); assert.equal(say,1);
  }
  assert.ok(!fs.existsSync(file));
});
test("mesajda ölçü yoxdursa yalnız getFile ölçüsü ilə tam fayl qəbul olunur",async t=>{
  const file=dirOf(t), melumat={...data,file_size:0};
  const yukle = size=>al(melumat,{env,file,f:async u=>u.endsWith("/getFile")
    ? meta({file_size:size}) : new Response(video)});
  qapali(await yukle(undefined));
  assert.ok(!fs.existsSync(file));
  assert.ok((await yukle(video.length)).ok);
  assert.deepEqual(fs.readFileSync(file),video);
});
test("yönləndirmə, həddən artıq axın, natamam və ya səhv video köhnə faylı dəyişmir",async t=>{
  const file = dirOf(t);
  fs.writeFileSync(file,"köhnə");
  for (const cavab of [
    ()=>Response.redirect("https://example.invalid/a.mp4"),
    ()=>new Response(video,{status:206}),
    ()=>new Response(video,{headers:{"content-length":String(21*1024*1024)}}),
    ()=>new Response(video.subarray(1)),()=>new Response(Buffer.concat([video,video])),
    ()=>new Response(Buffer.alloc(video.length)),
  ]) {
    const r = await al(data,{env,file,f:async u=>u.endsWith("/getFile")?meta():cavab()});
    qapali(r);
    assert.equal(fs.readFileSync(file,"utf8"),"köhnə");
    assert.deepEqual(fs.readdirSync(path.dirname(file)),["video.mp4"]);
  }
});
test("Telegram-ın daimi və müvəqqəti xətaları ayrılır, şəxsi məlumat cavaba düşmür",async t=>{
  const file = dirOf(t);
  for (const [f,qati] of [
    [async()=>Response.json({ok:false,description:"file is too big"},{status:400}),true],
    [async()=>Response.redirect("https://example.invalid/a.mp4"),true],
    [async()=>Response.json({ok:false},{status:503}),false],
    [async u=>{throw Error(u+" "+data.title);},false]
  ]) {
    const r = await al(data,{env,f,file});
    qapali(r);assert.equal(r.qati,qati);
  }
  assert.ok(!fs.existsSync(file));
});
