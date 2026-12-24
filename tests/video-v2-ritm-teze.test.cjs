"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const Q = require("../.github/scripts/v2/qayda.cjs");
const R = require("../.github/scripts/v2/ritm.cjs");
const H = require("../.github/scripts/v2/hal.cjs");

const bas = Date.parse("2026-12-15T09:00:00+04:00"), deq = 60000;
const meta = ["facebook", "instagram"];
function hal() {
  const s = H.bos();
  H.qeydPost(s, { id:"ilk", nov:"tg", _az:true }, bas - 70*deq, meta);
  for (let i=0; i<Q.HEDD.youtube; i++)
    H.qeydPost(s, { id:"el"+i, sahib:true }, bas - (i+1)*deq, ["youtube"]);
  return s;
}

test("YouTube doludursa, təzə AZ və hava ilk 7,5 dəqiqədə də seçimdən rezervə qədər hər iki Meta hesabına çatır", async () => {
  for (const ms of [0, 4*deq, 7.5*deq-1, 7.5*deq]) {
    const now = bas + ms;
    for (const [nov, m, title] of [["tg","xeber","Bakıda tunel açıldı"], ["ig","hava","Sabah yağış yağacaq"]]) {
      const s = hal(), x = { id:"yeni", nov, m, title, publishedAt:new Date(now - deq).toISOString() };
      const p = R.plan(s,now,{});
      assert.deepEqual(p.az, [...meta,"tiktok"]);
      assert.deepEqual(Q.secimHovuzu([x],now,[],s,p).list, [x]);
      assert.ok(Q.avtomatik(x));
      assert.deepEqual((await H.rezerv(s,x,{env:{},now})).yalniz, p.az);
      // Növbəti təzə xəbər 15 dəqiqəni gözləmir, digər material gözləyir.
      assert.deepEqual(R.plan(s,now,{}).az.slice(0,2), meta);
      assert.equal(R.plan(s,now,{}).hesablar.facebook.yer, false);
    }
  }
});

test("Yumşaq üstünlük götürülsə də altı xəbər, hesab fasiləsi və tək qaralama məhdudiyyətləri qalır", () => {
  const s = hal();
  for (let i=1; i<Q.AZ_SAY; i++)
    H.qeydPost(s, { id:"az"+i, nov:"tg", _az:true }, bas - (70+i)*deq, ["facebook"]);
  assert.deepEqual(R.plan(s,bas,{TIKTOK:"0"}).az, ["instagram"]);
  s.fasileSon = { instagram:bas+deq };
  const p = R.plan(s,bas,{});
  assert.equal(p.hesablar.tiktok.yer, true);
  assert.deepEqual(p.az, []);
  assert.equal(p.xeberYer, false);
  assert.ok(p.diger.includes("facebook"));
});
