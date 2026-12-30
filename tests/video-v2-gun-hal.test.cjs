"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const H = require("../.github/scripts/v2/hal.cjs");
const R = require("../.github/scripts/v2/ritm.cjs");
const env = { GITHUB_ACTIONS:"true", GITHUB_TOKEN:"test", GITHUB_RUN_ID:"22" };
const gun = Date.parse("2026-12-15T20:00:00Z"); // Bakıda gecə yarısı

// 80 daha təzə video əlavə et, yalnız uzaq jurnalın yığcam qeydlərindən bərpa et.
async function berpa(state, now) {
  for (let i = 0; i < 80; i++)
    H.qeydPost(state,{id:"video-"+i,sahib:true},now-(80-i)*1000,["youtube"]);
  let content = Buffer.from('{"posted":[]}').toString("base64");
  const f = async (url,opt) => {
    if (opt.method === "PUT") content = JSON.parse(opt.body).content;
    return { ok:true, status:200, json:async () => ({sha:"test",content}) };
  };
  assert.ok((await H.hazir(state,env,f,now)).ok);
  const yeni = H.bos();
  assert.ok(await H.uzaqAl(yeni,env,f));
  return { yeni, f };
}

test("gecikmiş qəbz və cavabı itən cəhd ilk rezervdən 24 saat keçəndə də jurnalda qalır", async () => {
  const state = H.bos(), now = gun + 86400e3 - 60000, t = (gun-120000)/1000;
  state.posted.push(
    { id:"kohne", t, pay:"az", nets:["facebook"] },
    { id:"gec", t, pay:"az", nets:["facebook"], vaxt:{ facebook:gun+1000 } },
    { id:"bitdi", t, pay:"diger", nets:["facebook"], bitdi:gun+2000 },
    { id:"namelum", t, pay:"az", nets:[], cehdVaxt:{ facebook:gun+3000 } }
  );
  const { yeni } = await berpa(state,now);
  assert.deepEqual(yeni.posted.slice(0,3).map(p => p.id),["gec","bitdi","namelum"]);
  assert.equal(yeni.posted.length,83);
  assert.equal(yeni.posted[1].bitdi,gun+2000);
  assert.equal(yeni.posted[2].cehdVaxt.facebook,gun+3000);
  const fb = R.hesab(yeni,"facebook",now);
  assert.equal(fb.say,0);
  assert.equal(fb.rezerv,0);
  assert.equal(fb.reels,3);
  assert.deepEqual(fb,R.hesab(state,"facebook",now));
});

test("gecə yarısını keçən rezerv bərpadan sonra yalnız ayrılmış hesabı tutur", async () => {
  const state = H.bos(), now = gun+90000;
  H.qeydOnceden(state,{id:"rezerv",_rezerv:["facebook"]},gun-60000);
  const { yeni } = await berpa(state,now);
  assert.equal(R.hesab(yeni,"facebook",now).rezerv,1);
  assert.equal(R.hesab(yeni,"instagram",now).rezerv,0);
});

test("sahibin yığcam jurnaldakı təkrar cəhdi bir yeri tutur, köhnə növbə onu təkrar aça bilmir", async () => {
  const state = H.bos(), now = gun+90000, x = {id:"sahib",sahib:true};
  for (let i = 0; i < 29; i++)
    H.qeydPost(state,{id:"fb-"+i,sahib:true},gun-(i<3?(i+1)*900000:(30-i)*1800000),["facebook"]);
  H.qeydPost(state,x,gun-120000,[]);
  const p = state.posted.at(-1);
  p.cehdVaxt = { facebook:gun-60000 };
  p.sahibCehd = 1;
  const g = { id:x.id, rezT:p.t, cehd:1, tekrar:["facebook"] };
  const { yeni, f } = await berpa(state,now);
  assert.equal(R.hesab(yeni,"facebook",now).yer,false);
  assert.deepEqual((await H.sahibCehd(yeni,g,x,{env,f,now})).yalniz,["facebook"]);
  const son = H.bos();
  assert.ok(await H.uzaqAl(son,env,f));
  const sahib = son.posted.find(p => p.id === x.id);
  assert.equal(sahib.sahibCehd,2);
  assert.equal(sahib.cehdVaxt.facebook,now);
  assert.equal(R.hesab(son,"facebook",now).say,3);
  assert.equal(R.hesab(son,"facebook",now).reels,30);
  assert.equal(R.hesab(son,"facebook",now).rezerv,1);
  assert.equal((await H.sahibCehd(son,g,x,{env,f,now})).dayan,true);
});

test("başqa videolar saatın 4 yerini tutubsa, gecə yarısından sonra da sahibin təkrarı açılmır", async () => {
  const state = H.bos(), now = gun+90000, x = {id:"sahib",sahib:true};
  for (let i = 0; i < 4; i++)
    H.qeydPost(state,{id:"fb-"+i,sahib:true},gun-(i+1)*600000,["facebook"]);
  H.qeydPost(state,x,gun-120000,["instagram"]);
  const g = { id:x.id, rezT:state.posted.at(-1).t, cehd:0, tekrar:["facebook"] };
  const { yeni, f } = await berpa(state,now);
  assert.equal(await H.sahibCehd(yeni,g,x,{env,f,now}),null);
  assert.equal(yeni.posted.find(p => p.id === x.id).sahibCehd,undefined);
});

test("köhnə jurnalda Instagram qəbzi Facebook paylaşımını növbəti Bakı gününə keçirmir", async t => {
  t.mock.method(Date,"now",() => gun+1000);
  const state = H.bos(), x = {id:"gec"};
  H.qeydPost(state,x,gun-120000,["facebook"]);
  state.posted[0].bitdi = gun-10000;
  await H.qebz(state,x,{})("instagram");
  assert.deepEqual(state.posted[0].vaxt,{ facebook:gun-10000, instagram:gun+1000 });
});

test("Facebook fasiləsi və uzun videonun növü bərpa olunur, Instagram və sahibin digər hesabları açıqdır",async()=>{
  const state=H.bos(), now=gun+3*3600e3, x={id:"uzun",sahib:true,duration:120};
  state.fasileSon={facebook:now+180000};
  H.qeydPost(state,x,gun,["youtube"]);
  H.qeydPost(state,{...x,id:"tam"},gun+1000,["facebook"]);
  const g={id:x.id,rezT:gun/1000,cehd:0,tekrar:["facebook"]};
  const {yeni,f}=await berpa(state,now);
  H.birlesdir(yeni,{fasileSon:{facebook:now-1}});
  assert.equal(yeni.fasileSon.facebook,now+180000);
  assert.equal(R.hesab(yeni,"facebook",now).reels,0);
  assert.ok(!R.plan(yeni,now,{},x).sahib.includes("facebook"));
  assert.ok(R.plan(yeni,now,{},x).sahib.includes("instagram"));
  assert.equal(await H.sahibCehd(yeni,g,x,{env,f,now}),null);
  const r=await H.sahibCehd(yeni,g,x,{env,f,now:now+180000});
  assert.deepEqual(r.yalniz,["facebook"]);
});

test("rezerv yazısının cavabı gecikəndə jurnalda rezerv görünürsə paylaşım davam edir", async () => {
  const state = H.bos(), now = Date.parse("2026-12-30T16:04:00Z");
  let content = Buffer.from(JSON.stringify(H.bos())).toString("base64");
  let put = 0;
  const f = async (url, opt = {}) => {
    if (opt.method === "PUT") {
      put++;
      content = JSON.parse(opt.body).content;
      throw new Error("cavab gecikdi");
    }
    return { ok:true, status:200, json:async () => ({ sha:"s"+put, content }) };
  };
  const r = await H.rezerv(state, { id:"tg-kulis_az/17982", pay:"az", az:true, m:"xeber", _az:true, title:"mahnı" },
    { env:{ ...env, VIDEO_META_REDAKSIYA:"1", VIDEO_AZ_BOLGU:"minimum" }, fetch:f, now, run:"22" });
  assert.equal(r.ok, true);
  assert.ok(r.yalniz.length);
  assert.equal(put, 1);
});
