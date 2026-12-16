"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const { EventEmitter } = require("node:events");
const v = name => require("../.github/scripts/v2/"+name+".cjs");
const W = v("hava"), H = v("hal"), B = v("boru"), R = v("ritm");
const fx = require("./fixtures/video-hava.json");
const now = Date.parse("2026-11-24T16:45:00Z"), start = now-15*60e3;
const day = 86400e3, tomorrow = "2026-11-25";

async function ssenari(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),"hava-sira-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const state = H.bos(), env = {HAVA_VIDEO:"1",VIDEO_V2_CANLI:"1",VIDEO_V2_MONTAJ:"1",
    VIDEO_SAHIB_BASLA:"2026-11-01T00:00:00Z",TELEGRAM_BOT_TOKEN:"test-only",KINO_VIDEO:"0"};
  const p = await v("oz-proqnoz").plan({now:start,env,fetch:async()=>Response.json(fx.response)});
  const children = [], sent = [], bot = [], logs = [];
  const log = s => logs.push(s);
  const queue = W.buraxilis({fork:(file,[folder],opt)=>{
    assert.equal(opt.env.TELEGRAM_BOT_TOKEN,undefined);
    fs.mkdirSync(folder,{recursive:true});
    const out = path.join(folder,"video.mp4");
    fs.writeFileSync(out,"yerli hava sınağı");
    const c = new EventEmitter();
    const sec = {...p,nov:"hava",m:"hava",_az:true,duration:50,hash:v("media").hash(out),
      text:require("../.github/scripts/video-hava.cjs").storyFields(p).text};
    children.push({out,sec,finish(overrides={}) {
      c.emit("message",{...sec,...overrides});
      c.emit("exit",0);
    }});
    return c;
  }});
  const run = n => queue({state,dir,env,now:n,log});
  const boru = async (n,havaNovbe=queue)=> B.boru({state,dir,env,now:n,log,havaNovbe,
    fetch:async()=>{throw Error("şəbəkə yoxdur");},topla:async()=>({namized:[],rss:[]}),
    tesdiq:async()=>{bot.push(true);return null;},
    paylas:async(file,sec,{yalniz})=>{
      sent.push({file,sec,yalniz});
      return yalniz.filter(net=>net!=="tiktok").map(net=>({net}));
    }});
  return {state,env,run,boru,children,sent,bot,logs};
}

test("Bakı vaxtı 20:30-da yalnız bir montaj başlayır, 20:45-dən əvvəl yayımlanmır",async t=>{
  const {run,children,env,state} = await ssenari(t);
  assert.equal(W.basla(env,now),now);
  assert.equal(W.sabah(now),tomorrow);
  run(start-1);
  assert.equal(children.length,0);
  run(start);
  run(start+120e3);
  assert.equal(children.length,1);
  children[0].finish();
  assert.equal(run(now-1),null);
  const result = run(now);
  assert.equal(result.sec.proqnoz,tomorrow);
  assert.equal(result.ilk,now);
  assert.equal(W.ozumuz(result.sec),true);
  assert.equal(W.ozumuz({...result.sec}),false);
  assert.equal(W.ozumuz(children[0].sec),false);
  state.posted.push({proqnoz:tomorrow,nets:["instagram"]});
  assert.equal(run(now+1),null);
  run(start+day);
  assert.equal(children.length,2);
  children[1].finish(); // Ötən günün cavabı qəbul edilməməlidir.
  assert.ok(!run(now+day));
});

test("Əvəzlənmiş fayl, yanlış imza və kənar video ünvanı yenidən montaja göndərilir",async t=>{
  const {run,children} = await ssenari(t);
  run(start);
  children[0].finish({hash:"yanlış"});
  run(start+60e3);
  children[1].finish({url:"https://example.org/source.mp4"});
  run(start+120e3);
  children[2].finish();
  fs.writeFileSync(children[2].out,"başqa kadr");
  assert.ok(!run(now));
  assert.equal(children.length,4);
});

test("8ulduz proqnozu təsdiqsiz bir dəfə gedir, yerli xəbər sayılır və sahibə yol verir",async t=>{
  const {run,boru,children,sent,bot,state,logs} = await ssenari(t);
  run(start);
  children[0].finish();
  const real = run(now);
  await boru(now,()=>({...real,sec:{...real.sec}}));
  assert.equal(sent.length,0);
  const owner = t.mock.method(v("montaj"),"sahibGedir",()=>true);
  await boru(now);
  assert.equal(sent.length,0);
  owner.mock.restore();
  const r = await boru(now);
  assert.equal(r.secildi,"hava-"+tomorrow,logs.join("\n"));
  assert.equal(sent.length,1);
  assert.equal(W.tutulub(state,tomorrow,now),true);
  for (const net of ["instagram","facebook","youtube"]) {
    assert.ok(sent[0].yalniz.includes(net));
    assert.equal(R.hesab(state,net,now).az,1);
  }
  await boru(now+60e3);
  assert.equal(sent.length,1);
  assert.deepEqual(bot,[]);
});
