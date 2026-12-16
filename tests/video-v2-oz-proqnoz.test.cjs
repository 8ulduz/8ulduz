"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const P = require("../.github/scripts/v2/oz-proqnoz.cjs");
const H = require("../.github/scripts/video-hava.cjs");
const fx = require("./fixtures/video-hava.json");
const now = Date.parse(fx.now);
const config = (data = fx.response) => ({now,env:{VIDEO_SES:"0"},fetch:async()=>Response.json(data)});

test("Öz hava videomuz saytın şəhərləri üçün bir sorğudan sabahın rəqəmlərini götürür", async () => {
  let calls = 0;
  const p = await P.plan({now,env:{},fetch:async(url,init)=>{
    calls++;
    const u = new URL(url);
    assert.equal(u.hostname,"api.open-meteo.com");
    assert.equal(u.searchParams.get("latitude").split(",").length,9);
    assert.equal(u.searchParams.get("timezone"),"Asia/Baku");
    assert.equal(u.searchParams.get("wind_speed_unit"),"ms");
    assert.equal(init.redirect,"error");
    assert.ok(init.signal instanceof AbortSignal);
    return Response.json(fx.response);
  }});
  assert.equal(calls,1);
  assert.deepEqual(p,await P.plan(config()));
  assert.equal(p.gun,"2026-11-24");
  assert.equal(p.proqnoz,"2026-11-25");
  assert.equal(p.id,"hava-2026-11-25");
  assert.equal(p.source,"8ULDUZ");
  assert.equal(p.sourceUrl,H.LINK);
  assert.equal(p.own,true);
  assert.equal(p.baki.tmin,7);
  assert.equal(p.baki.tmax,14);
  assert.equal(p.baki.gust,22);
  assert.equal(p.bolgeler.flat().length,8);
  assert.equal(H.yoxla(p),"");
  assert.equal(p.klipler,undefined);
  assert.equal(p.url,undefined);
});

test("Bakı gecəyarısı il dəyişdikdə gün və sabah yenidən hesablanır", async () => {
  const data = structuredClone(fx.response);
  for (const city of data) city.daily.time = ["2026-12-30","2026-12-31","2027-01-01"];
  const midnight = Date.parse("2026-12-30T20:00:00Z");
  const before = await P.plan({...config(data),now:midnight-1});
  const after = await P.plan({...config(data),now:midnight});
  assert.equal(before.id,"hava-2026-12-31");
  assert.equal(after.id,"hava-2027-01-01");
  assert.equal(after.gun,"2026-12-31");
  assert.match(after.title,/1 yanvar/);
});

test("Köhnə tarix, boş ölçü, yanlış şəhər və vahidlər proqnoz kimi istifadə olunmur", async () => {
  for (const change of [
    c => c.daily.time.pop(),
    c => c.daily.time.push("2026-11-25"),
    c => c.daily.temperature_2m_min[2] = "",
    c => c.daily.temperature_2m_min[2] = 21,
    c => c.daily.weather_code[2] = 0.3,
    c => c.latitude = 38,
    c => c.utc_offset_seconds = 0,
    c => c.daily_units.temperature_2m_min = "°F"
  ]) {
    const data = structuredClone(fx.response);
    change(data[0]);
    await assert.rejects(P.plan(config(data)),/Bakı proqnozu/);
  }
  await assert.rejects(P.plan({...config(),now:now+86400e3}),/Bakı proqnozu/);
  const data = structuredClone(fx.response);
  data[1].daily.temperature_2m_max[2] = null;
  const p = await P.plan(config(data));
  assert.doesNotMatch(p.text,/Sumqayıt/);
  assert.ok(p.bolgeler.flat().length > 0);
});

test("Open-Meteo açarı nə planla, nə də xəta ilə qaytarılır", async () => {
  const env = {OPEN_METEO_API_KEY:"test-private"};
  assert.doesNotMatch(JSON.stringify(await P.plan({...config(),env})),/test-private/);
  await assert.rejects(P.plan({now,env,fetch:async url=>{ throw Error(url); }}),
    {message:"Open-Meteo cavabı alınmadı"});
});

test("Montaj səs mətnini, başlığı və ölçünü təsdiqləmədən yayım üçün fayl qaytarmır", async t => {
  const meta = {};
  t.mock.method(H,"render",async p=>({...H.storyFields(p),...meta}));
  const opts = {...config(),dir:os.tmpdir()};
  meta.voice=true;
  meta.oxunan=["Yanlış proqnoz"];
  await assert.rejects(P.hazirla(opts),/proqnoza uyğun/);
  meta.voice=false;
  meta.title="Başqa xəbər";
  await assert.rejects(P.hazirla(opts),/proqnoza uyğun/);
  delete meta.title;
  meta.width=720;
  await assert.rejects(P.hazirla(opts),/formatı/);
});

// FFmpeg quraşdırılmış maşında VIDEO_HAVA_TEST=1 ilə həqiqi montaj sınağı.
if (process.env.VIDEO_HAVA_TEST === "1") test("8ulduz hava kartları yerli MP4 faylına yığılır", async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),"8u-oz-hava-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const {out,sec} = await P.hazirla({...config(),dir});
  assert.equal(out,path.join(dir,"video.mp4"));
  const meta = JSON.parse(fs.readFileSync(path.join(dir,"video.json"),"utf8"));
  assert.equal(meta.width,1080);
  assert.equal(meta.height,1920);
  assert.equal(meta.voice,false);
  assert.equal(meta.goruntu,undefined);
  assert.equal(sec.duration,meta.duration);
  assert.match(sec.hash,/^[0-9a-f]{64}$/);
  assert.deepEqual([sec.tur,sec.m,sec.nov,sec._az],["hava","hava","hava",true]);
  assert.equal(sec.summary,(await P.plan(config())).text);
  assert.match(sec.text,/Open-Meteo\.com.*CC BY 4\.0/);
  assert.doesNotMatch(sec.text,/https?:/);
});
