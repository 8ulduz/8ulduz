"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { isDeepStrictEqual } = require("node:util");
const H = require("../video-hava.cjs");
const Q = require("./qayda.cjs");
const media = require("./media.cjs");
const { loadApp } = require("../topics.cjs");

// Eyni Bakı günü üçün təkrar cəhdi yayım xidməti planlaşdırır.
// Doqquz şəhər bir sorğudadır. Açar olan ünvan xətaya və plana düşmür.
async function melumat(list, env, f) {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 6000);
  try {
    const response = await f(H.url(list, env.OPEN_METEO_API_KEY), {
      signal:ac.signal, redirect:"error", cache:"no-store"
    });
    if (!response?.ok || response.redirected) throw Error();
    return await response.json();
  } catch {
    throw Error(ac.signal.aborted ? "Hava məlumatının vaxtı bitdi" : "Open-Meteo cavabı alınmadı");
  } finally {
    clearTimeout(timer);
  }
}

// Yalnız saytın şəhərləri, ölçü vahidləri və hava adları. Rəqəmlər
// birbaşa modeldən gəlir, mətn üçün ayrıca xidmət çağırılmır.
async function plan({now = Date.now(), env = process.env, fetch: f = globalThis.fetch} = {}) {
  const gun = Q.baku(now).day, day = Q.baku(now + 86400e3).day;
  const app = loadApp(path.resolve(__dirname, "../../.."));
  const list = H.cities(app), raw = await melumat(list,env,f);
  let rows;
  try {
    // Ədədi sıfıra çevrilə bilən boş sətir və yanlış tarix qəbul olunmur.
    const data = raw.map(o => {
      const t = o?.daily?.time;
      if (!Array.isArray(t) || t.indexOf(gun) < 0 || t.indexOf(day) !== t.indexOf(gun)+1 ||
          t.lastIndexOf(day) !== t.indexOf(day) || (o.utc_offset_seconds != null && o.utc_offset_seconds !== 14400)) return null;
      const i = t.indexOf(day);
      if (!Number.isInteger(o.daily.weather_code?.[i]) ||
          Object.keys(H.DAILY).some(k => o.daily[k]?.[i] != null && !Number.isFinite(o.daily[k][i]))) return null;
      return o;
    });
    rows = H.parse(data,list,day).rows;
  } catch {
    throw Error("Sabah üçün Bakı proqnozu təsdiqlənmədi");
  }
  const p = H.plan(rows,day,{now,label:c=>app.wxCode(c)[0]});
  if (!p.bolgeler.length || H.yoxla(p,rows)) throw Error("Hava proqnozunun rəqəmləri təsdiqlənmədi");
  const row = H.policyRow(p);
  if (app.policyViolation(row)) throw Error("Hava mətni saytın qaydasından keçmədi");
  return {...p,...row,own:true,gun,proqnoz:day};
}

// Mövcud 8ulduz hava kartları və diktor. Kənar xəbər və ya arxiv klipi əlavə olunmur.
async function hazirla({now = Date.now(), env = process.env, fetch, dir, log = () => {}}) {
  const p = await plan({now,env,fetch});
  const expected = H.storyFields(p);
  const out = path.resolve(dir, "video.mp4");
  // H.render yekun faylın video və səs göstəricilərini ffprobe ilə oxuyur.
  const meta = await H.render(p,out,{voice:env.VIDEO_SES !== "0",log});
  if (H.yoxla(p) || ["id","title","text","own","kind","lang","publishedAt","url"].some(k => meta[k] !== expected[k]) ||
      meta.goruntu || meta.klip || (meta.voice && !isDeepStrictEqual(meta.oxunan,H.prepare(p).say))) {
    throw Error("Hazır hava videosu təsdiqlənmiş proqnoza uyğun gəlmir");
  }
  if (meta.width !== 1080 || meta.height !== 1920 || meta.vcodec !== "h264" || meta.acodec !== "aac" ||
      meta.pix !== "yuv420p" || !(meta.duration >= 3 && meta.duration <= 180) ||
      meta.bytes !== fs.statSync(out).size || meta.bytes <= 0 || meta.bytes > media.MAX_BAYT) {
    throw Error("Hava videosunun formatı, müddəti və ya ölçüsü uyğun deyil");
  }
  // Meta-nın iki kanalı summary mətninə özləri kredit artırır.
  return {out,sec:{...p,nov:"hava",m:"hava",_az:true,text:meta.text,
    duration:meta.duration,hash:media.hash(out)}};
}
module.exports = { plan, hazirla };
