"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const H = require("../.github/scripts/v2/hal.cjs");

const env = { GITHUB_ACTIONS:"true", GITHUB_TOKEN:"test", GITHUB_RUN_ID:"12" };
const now = Date.now(), sec = Math.floor(now / 1000);
const cavab = (status, j = {}) => ({ok:status >= 200 && status < 300, status, json:async () => j});
const oxu = (hal, sha = "ilk") => cavab(200,{sha,content:Buffer.from(JSON.stringify(hal)).toString("base64")});
const halOf = opt => JSON.parse(Buffer.from(JSON.parse(opt.body).content, "base64"));

for (const xeta of [409, 503, "timeout"]) test("təsdiqlənməmiş kilid növbəti dövrəni buraxmır — " + xeta, async () => {
  const state = H.bos();
  let say = 0, kes = true;
  const f = async (_,opt) => {
    if (opt.method !== "PUT") return oxu(H.bos());
    say++;
    if (!kes) return cavab(200);
    if (xeta === "timeout") throw Error("timeout");
    return cavab(xeta);
  };
  for (let i=0; i<2; i++) {
    assert.equal((await H.hazir(state,env,f,now+i)).ok,false);
    assert.equal(state.kilid,null);
  }
  assert.ok(say >= 2);
  kes = false;
  assert.equal((await H.hazir(state,env,f,now+2)).ok,true);
  const yazildi = say;
  assert.equal((await H.hazir(state,env,f,now+3)).ok,true);
  assert.equal(say,yazildi);
});

test("404 ilk qurulumda yeni fayl yaradır, tarixçə olduqda boş jurnal yazmır", async () => {
  let writes=0;
  const f = async (_,opt) => {
    if (opt.method !== "PUT") return cavab(404);
    writes++;
    assert.equal(JSON.parse(opt.body).sha,undefined);
    return cavab(201);
  };
  const yeni = H.bos();
  assert.equal((await H.hazir(yeni,env,f,now)).ok,true);
  assert.equal(writes,1);
  for (const extra of [
    {kilid:{run:env.GITHUB_RUN_ID,t:now}},
    {posted:[{id:"bir", t:sec, nets:["facebook"], proses:true}]},
    {posted:[{id:"iki", t:sec, nets:[]}]},
    {hash:["hash"]}, {sahibBitdi:["bitib"]}, {gozle:[{id:"uc"}]}
  ]) {
    const state = {...H.bos(),...extra}, evvel=structuredClone(state);
    assert.equal((await H.hazir(state,env,f,now+1)).ok,false);
    assert.equal((await H.rezerv(state,{id:"yeni"},{env,fetch:f,now})).ok,false);
    assert.deepEqual(state,evvel);
  }
  assert.equal(writes,1);
});

test("409 zamanı başqa işin yazdığı yeni qəbzin üzərinə köhnə vəziyyət yazılmır", async () => {
  const state=H.bos();
  let sha="ilk", hal=H.bos(), kes=true;
  const f = async (_,opt) => {
    if (opt.method !== "PUT") return oxu(hal,sha);
    if (kes) {
      kes=false;
      sha="yeni";
      hal.posted.push({id:"sahib",t:sec,nets:["instagram"],proses:true});
    }
    if (JSON.parse(opt.body).sha !== sha) return cavab(409);
    hal=halOf(opt);
    return cavab(200);
  };
  assert.equal((await H.hazir(state,env,f,now)).ok,false);
  assert.equal(state.kilid,null);
  assert.equal((await H.hazir(state,env,f,now+1)).ok,true);
  for (const h of [state,hal]) assert.deepEqual(h.posted[0].nets,["instagram"]);
});

test("uzaq jurnal dolu olduqda təzə yerli qəbz pəncərədən çıxmır", async () => {
  const state=H.bos(), hal=H.bos();
  H.qeydPost(state,{id:"tezedi"},now,["youtube"]);
  for(let i=0;i<80;i++) hal.posted.push({id:"kohne"+i,t:sec-500+i,nets:["facebook"]});
  let son;
  const f = async (_,opt) => {
    if (opt.method !== "PUT") return oxu(hal);
    son=halOf(opt);
    return cavab(200);
  };
  assert.equal((await H.hazir(state,env,f,now)).ok,true);
  assert.equal(son.posted.length,80);
  assert.deepEqual(son.posted.at(-1).nets,["youtube"]);
});
