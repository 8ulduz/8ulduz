"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const TT = require("../.github/scripts/tiktok.cjs");

const now = Date.parse("2026-12-31T08:00:00Z"), sec = now / 1000;
const env = { TIKTOK_CLIENT_KEY:"test", TIKTOK_CLIENT_SECRET:"test-key", TIKTOK_MODE:"inbox",
  TIKTOK_POLL_MS:"0", TIKTOK_POLLS:"2", VIDEO_ISTISNA_BUDAQ:"0" };
const cavab = (data, status=200) => new Response(JSON.stringify({data}), {status});
const qebz = (id,s) => ({t:sec-100, p:id, v:"inbox", s});
const catdi = "SEND_TO_USER_INBOX";
function qur(posted={}, v2=true) {
  const state = {posted, auth:TT.seal({access:"test",scope:"video.upload",accessUntil:sec+36000},env.TIKTOK_CLIENT_SECRET)};
  const st = {state, sorgular:[], init:0, put:0, putStatus:201, saxla:[], status:()=>cavab({status:catdi})};
  const f = async (url, o) => {
    if (url.endsWith("/status/fetch/")) {
      const id=JSON.parse(o.body).publish_id;
      st.sorgular.push(id);
      return st.status(id);
    }
    if (url.endsWith("/inbox/video/init/")) return cavab({publish_id:"p"+(++st.init),upload_url:"https://upload.invalid/"});
    if (url==="https://upload.invalid/") { st.put++; return {status:st.putStatus}; }
    throw Error("naməlum sorğu");
  };
  st.run=(s, videos=[])=>TT.run({env,state,videos,now:now+s*1000,fetch:f,log(){},
    save:()=>st.saxla.push(structuredClone(state.posted)),v2Icaze:v2?()=>true:null});
  return st;
}
function video(t) {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"qebz-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const file=path.join(dir,"video.mp4");
  fs.writeFileSync(file,"0000ftypvideo-8ulduz.az");
  return [{file,meta:{id:"bir",own:true,title:"Bakıda yeni park açıldı",rezT:sec,sahib:true,sahibBot:1}}];
}

test("Son PUT qeyri-müəyyəndirsə yalnız mövcud qəbz soruşulur, eyni material təkrar yüklənmir",async t=>{
  const videos=video(t);
  for (const code of [408,409,416,429,500,502,503,504]) {
    const st=qur();
    st.putStatus=code;
    const r=await st.run(0,videos);
    assert.deepEqual(r.failed,[["bir","upload_unknown"]]);
    assert.equal(st.saxla.at(-1).bir.s,"upload_unknown");
    assert.equal(st.state.posted.bir.rezT,sec);
    assert.equal(Object.keys(st.state.posted).filter(k=>/^[th]:/.test(k)).length,2);
    await st.run(31,videos);
    assert.equal(st.state.posted.bir.s,catdi);
    assert.deepEqual(st.sorgular,["p1"]);
    assert.equal(st.init,1);
    assert.equal(st.put,1);
  }
});

test("İkinci sorğu yarımçıq qalanda ilk etibarlı emal mərhələsi saxlanır",async t=>{
  const st=qur(), videos=video(t);
  st.status=()=>st.sorgular.length===1 ? cavab({status:"PROCESSING_UPLOAD"}) : cavab({status:catdi},503);
  const r=await st.run(0,videos);
  assert.equal(r.statusXeta,true);
  assert.equal(st.state.posted.bir.s,"PROCESSING_UPLOAD");
  st.status=()=>cavab({status:catdi});
  await st.run(31,videos);
  assert.equal(st.state.posted.bir.s,catdi);
  assert.equal(st.init,1);
  assert.equal(st.put,1);
});

test("Açıq rədd edilmiş son hissə yalnız bir dəfə yenidən göndərilə bilər",async t=>{
  const videos=video(t), st=qur();
  st.putStatus=400;
  for (const s of [0,61,122]) await st.run(s,videos);
  assert.equal(st.state.posted.bir.s,"upload_failed");
  assert.equal(st.put,2);
  assert.equal(st.init,2);
  assert.deepEqual(st.sorgular,[]);
});

test("Yarımçıq, naməlum və geriyə dəyişən cavab qəbzi itirmir, köhnə naməlum status yenidən soruşulur",async()=>{
  for (const status of [null,{},["FAILED"],"upload_failed","NAMESIZ","PROCESSING_UPLOAD"]) {
    const st=qur({a:qebz("a",catdi), b:qebz("b","KOHNE_NAMELUM")});
    st.status=id=>cavab({status:id==="a"?status:catdi});
    assert.equal((await st.run(0)).statusXeta,true);
    assert.equal(st.state.posted.a.s,catdi);
    assert.equal(st.state.posted.a.statusXeta,true);
    assert.equal(st.state.posted.b.s,catdi);
    st.status=()=>cavab({status:"PUBLISH_COMPLETE"});
    await st.run(61);
    assert.equal(st.state.posted.a.s,"PUBLISH_COMPLETE");
    assert.equal(st.state.posted.a.statusXeta,undefined);
    assert.equal(st.init,0);
  }
});

test("Beş emal qəbzi növbəti dövrədə digər qəbzləri saxlamır, eyni vaxtda ən çox iki oxunuş gedir",async()=>{
  for (const v2 of [true,false]) {
    const posted={q:qebz("q",catdi)};
    for (let i=0;i<5;i++) posted[i]=qebz(String(i),"PROCESSING_UPLOAD");
    const st=qur(posted,v2);
    let aktiv=0,max=0;
    st.status=async id=>{
      max=Math.max(max,++aktiv);
      await new Promise(resolve=>setImmediate(resolve));
      aktiv--;
      if (id==="0") throw Error("vaxt bitdi");
      return cavab({status:id==="q"?"PUBLISH_COMPLETE":"PROCESSING_UPLOAD"});
    };
    await st.run(0);
    assert.equal(st.sorgular.length,5);
    assert.equal(max,2);
    await st.run(61);
    assert.equal(st.sorgular[5],"q");
    assert.equal(st.state.posted.q.s,"PUBLISH_COMPLETE");
    assert.equal(st.init,0);
  }
});
