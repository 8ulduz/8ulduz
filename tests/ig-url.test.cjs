// Instagram ünvan yolu (ig-url.cjs, 2026-12-07): Meta faylı R2-dəki müvəqqəti imzalı ünvandan çəkir; fayl hər halda silinir;
// alınmasa köhnə rupload yolu işləyir.
const test = require("node:test");
const assert = require("node:assert");
const SV = require("../.github/scripts/sosial-video.cjs");
const IU = require("../.github/scripts/ig-url.cjs");

const ENV = { FB_PAGE_ID: "1470", FB_PAGE_TOKEN: "EAAuserTOKEN123456", IG_USER_ID: "1784", VIDEO_FACEBOOK: "0", VIDEO_IG_POLL_MS: "5000", VIDEO_IG_HISSELI: "0" };
const res = (status, body) => ({ ok: status < 400, status, json: async () => body, text: async () => JSON.stringify(body) });

function meta({ urlStatus = "FINISHED", ruploadOk = true } = {}) {
  let t = 0, n = 0;
  const calls = [], kont = {};
  const saat = { gozle: async ms => { t += ms; }, indi: () => t };
  const f = async (url, o = {}) => {
    const body = typeof o.body === "string" ? Object.fromEntries(new URLSearchParams(o.body)) : o.body;
    calls.push({ url, body });
    if (/content_publishing_limit/.test(url)) return res(200, { data: [{ quota_usage: 1, config: { quota_total: 100 } }] });
    if (/\/1784\/media\?fields=id,permalink/.test(url)) return res(200, { data: [{ id: "IG1", permalink: "https://www.instagram.com/reel/IG1/", caption: "", timestamp: new Date().toISOString() }] });
    if (/\/1784\/media$/.test(url)) { const id = String(700 + n++); kont[id] = body.video_url ? urlStatus : "IN_PROGRESS"; return res(200, { id, uri: `https://rupload.facebook.com/ig-api-upload/v27.0/${id}` }); }
    if (/media_publish$/.test(url)) return res(200, { id: "IG1" });
    const up = url.match(/ig-api-upload\/v27\.0\/(\d+)$/);
    if (up) { kont[up[1]] = ruploadOk ? "FINISHED" : "ERROR"; return res(200, { success: true }); }
    const st = url.match(/\/(\d+)\?fields=([a-z_,]+)&/);
    if (st) return res(200, { status_code: kont[st[1]], status: kont[st[1]] });
    return res(404, { error: { message: "gözlənilməz " + url } });
  };
  return { f, calls, saat };
}
const x = { id: "ab".padEnd(16, "0"), title: "Sınaq videosu", link: "https://8ulduz.az/x", text: "Sınaq.", duration: 30 };

test("ig url: Meta faylı imzalı ünvandan çəkir, rupload yoxdur, müvəqqəti fayl silinir", async () => {
  const m = meta(), logs = [], sil = [];
  const igUrl = async v => ({ url: "https://acc.r2.cloudflarestorage.com/8ulduz-video/ig-tmp/abc.mp4?X-Amz-Signature=1", sil: async () => { sil.push(v.length); return true; } });
  const ig = SV.networks(ENV, { ...m.saat, igUrl }).find(n => n.name === "instagram");
  const r = await ig.post(x, Buffer.alloc(1000), m.f, l => logs.push(l));
  assert.equal(r.ok, true, JSON.stringify(r) + logs.join("\n"));
  const k = m.calls.filter(c => /\/1784\/media$/.test(c.url));
  assert.equal(k.length, 1);
  assert.equal(k[0].body.media_type, "REELS");
  assert.match(k[0].body.video_url, /ig-tmp\/abc\.mp4/);
  assert.equal(k[0].body.upload_type, undefined);
  assert.equal(m.calls.filter(c => /ig-api-upload/.test(c.url)).length, 0);
  assert.deepEqual(sil, [1000]);
  assert.ok(logs.some(l => /Meta faylı özü çəkdi/.test(l)));
});

test("ig url: konteyner ERROR olsa fayl silinir və rupload yoluna keçilir", async () => {
  const m = meta({ urlStatus: "ERROR" }), logs = [];
  let silindi = 0;
  const ig = SV.networks({ ...ENV, VIDEO_IG_CEHD: "1" }, { ...m.saat, igUrl: async () => ({ url: "https://u/ig-tmp/a.mp4", sil: async () => { silindi++; return true; } }) }).find(n => n.name === "instagram");
  const r = await ig.post(x, Buffer.alloc(1000), m.f, l => logs.push(l));
  assert.equal(silindi, 1);
  assert.ok(logs.some(l => /ünvan yolu — konteyner ERROR .* rupload yoluna keçid/.test(l)), logs.join("\n"));
  assert.equal(m.calls.filter(c => /ig-api-upload/.test(c.url)).length, 1);
  assert.equal(r.ok, true, JSON.stringify(r) + logs.join("\n"));
});

test("ig url: R2 açarı yoxdursa (null) birbaşa rupload", async () => {
  const m = meta(), logs = [];
  const ig = SV.networks(ENV, { ...m.saat, igUrl: async () => null }).find(n => n.name === "instagram");
  const r = await ig.post(x, Buffer.alloc(1000), m.f, l => logs.push(l));
  assert.equal(r.ok, true);
  assert.ok(!logs.some(l => /ünvan yolu/.test(l)));
  assert.equal(m.calls.filter(c => /\/1784\/media$/.test(c.url))[0].body.upload_type, "resumable");
});

test("ig url: hazirla — R2-yə ig-tmp/<32 hex>.mp4 yazır, imzalı GET ünvanı verir, sil() DELETE göndərir; açarsız null", async () => {
  assert.equal(await IU.hazirla(Buffer.alloc(5), { env: {} }), null);
  const env = { R2_ENDPOINT: "https://acc.r2.cloudflarestorage.com", R2_ACCESS_KEY_ID: "AK", R2_SECRET_ACCESS_KEY: "SK" };
  assert.equal(await IU.hazirla(Buffer.alloc(5), { env: { ...env, VIDEO_IG_URL: "0" } }), null);
  const calls = [];
  const f = async (url, o = {}) => { calls.push({ url, method: o.method || "GET" }); return { ok: true, status: 200, text: async () => "<ListBucketResult></ListBucketResult>" }; };
  const t = await IU.hazirla(Buffer.alloc(5), { env, f, rnd: Buffer.alloc(16, 0xab) });
  assert.match(t.name, /^ig-tmp\/(ab){16}\.mp4$/);
  assert.match(t.url, /^https:\/\/acc\.r2\.cloudflarestorage\.com\/8ulduz-video\/ig-tmp\/(ab){16}\.mp4\?X-Amz-Algorithm=AWS4-HMAC-SHA256&.*X-Amz-Expires=3600&X-Amz-SignedHeaders=host&X-Amz-Signature=[0-9a-f]{64}$/);
  assert.ok(calls.some(c => c.method === "PUT" && c.url.endsWith(t.name)));
  assert.equal(await t.sil(), true);
  assert.ok(calls.some(c => c.method === "DELETE" && c.url.endsWith(t.name)));
});

test("ig url: presign botocore ilə eyni imzanı verir", () => {
  const cfg = { key: "AKIDEXAMPLE", secret: "wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY", endpoint: "https://abc123.r2.cloudflarestorage.com", bucket: "8ulduz-video" };
  const u = IU.presign(cfg, "ig-tmp/00ff.mp4", { expires: 3600, now: Date.UTC(2026, 11, 7, 18, 44, 37) });
  assert.ok(u.endsWith("X-Amz-Signature=fd73fa72819ea68c35605753fc2866a3abb6b5adb8d57d42ba5c8ae0ec54d0e4"), u);
});

test("ig url: temizle 6 saatdan köhnə ig-tmp qalıqlarını silir, təzəyə toxunmur", async () => {
  const now = Date.UTC(2026, 11, 7, 18), calls = [];
  const xml = `<ListBucketResult><Contents><Key>ig-tmp/kohne.mp4</Key><LastModified>2026-12-07T10:00:00.000Z</LastModified></Contents><Contents><Key>ig-tmp/teze.mp4</Key><LastModified>2026-12-07T17:30:00.000Z</LastModified></Contents></ListBucketResult>`;
  const f = async (url, o = {}) => { calls.push({ url, method: o.method || "GET" }); return { ok: true, status: 200, text: async () => xml }; };
  const n = await IU.temizle({ key: "a", secret: "b", endpoint: "https://acc.r2.cloudflarestorage.com", bucket: "8ulduz-video" }, { f, now });
  assert.equal(n, 1);
  assert.deepEqual(calls.filter(c => c.method === "DELETE").map(c => c.url.split("/").pop()), ["kohne.mp4"]);
});

test("Təzə xəbər 120 saniyə qalanda 85-ci saniyədə hazır olan ilk Instagram konteyneri ilə bir dəfə gedir",async()=>{
  const m=meta(),fon=[];
  let ac,derc=0;
  const silinir=new Promise(r=>{ac=r;});
  const igUrl=async()=>({url:"https://u/ig-tmp/a.mp4",sil:()=>silinir});
  const ig=SV.networks(ENV,{...m.saat,igUrl}).find(n=>n.name==="instagram");
  const f=async (url,o)=>{
    const r=await m.f(url,o);
    if(url.includes("fields=status_code") && m.saat.indi()<85000) return res(200,{status_code:"IN_PROGRESS"});
    return r;
  };
  const r=await ig.post(x,Buffer.alloc(80),f,()=>{},async()=>{derc++;return "";},
    {sonVaxt:120000,dercSira:fn=>fn(),fon:p=>fon.push(p)});
  assert.equal(r.ok,true);
  assert.equal(m.saat.indi(),85000);
  assert.equal(derc,1);
  assert.equal(m.calls.filter(c=>c.url.endsWith("/media")).length,1);
  assert.equal(m.calls.filter(c=>c.url.endsWith("/media_publish")).length,1);
  assert.equal(m.calls.filter(c=>c.url.includes("ig-api-upload")).length,0);
  assert.equal(fon.length,1);
  ac(true);await Promise.all(fon);
});
test("Emal gecikəndə, növbədə vaxt keçəndə və son yer tutulanda yeni konteyner və dərc yoxdur",async()=>{
  for(const hal of ["emal","sira","hedd"]){
    const m=meta({urlStatus:hal==="emal"?"IN_PROGRESS":"FINISHED"});
    let limit=0,derc=0,silindi=0;
    const igUrl=async()=>({url:"https://u/ig-tmp/a.mp4",sil:async()=>{silindi++;return true;}});
    const ig=SV.networks(ENV,{...m.saat,igUrl}).find(n=>n.name==="instagram");
    const f=async(url,o)=>{
      if(url.includes("content_publishing_limit") && ++limit===2 && hal==="hedd")
        return res(200,{data:[{quota_usage:100,config:{quota_total:100}}]});
      return m.f(url,o);
    };
    const r=await ig.post(x,Buffer.alloc(80),f,()=>{},async()=>{derc++;return "";},{
      sonVaxt:30000,dercSira:async fn=>{if(hal==="sira")await m.saat.gozle(30000);return fn();}
    });
    assert.match(r.skip,hal==="hedd"?/hədd dolub/:/10 dəqiqə/);
    assert.deepEqual([derc,silindi],[0,1]);
    assert.ok(m.saat.indi()<=30000);
    assert.equal(m.calls.filter(c=>c.url.endsWith("/media")).length,1);
    assert.equal(m.calls.filter(c=>c.url.endsWith("/media_publish")).length,0);
  }
});
test("Köhnə obyektlərin siyahısı ləngiyəndə yeni fayl dərhal yazılır",async()=>{
  const env={R2_ENDPOINT:"https://acc.r2.cloudflarestorage.com",R2_ACCESS_KEY_ID:"AK",R2_SECRET_ACCESS_KEY:"SK"};
  const fon=[],metod=[];
  let ac;
  const siyahi=new Promise(r=>{ac=r;});
  const f=async(url,o)=>{
    metod.push(o.method||"GET");
    if(!o.method) await siyahi;
    return res(200,{});
  };
  const is=IU.hazirla(Buffer.alloc(5),{env,f,fon:p=>fon.push(p)});
  await new Promise(r=>setImmediate(r));
  ac();
  assert.deepEqual(metod,["GET","PUT"]);
  assert.equal(fon.length,1);
  await Promise.all(fon);
  assert.ok((await is).url);
});

test("Instagram son beş saniyədə hazır olan xəbəri yalnız vaxtında və bir dəfə dərc edir",async()=>{
  for(const url of [true,false]) for(const gec of [false,true]){
    const m=meta();
    const igUrl=async()=>url ? {url:"https://u/ig-tmp/a.mp4",sil:async()=>true} : null;
    const ig=SV.networks(ENV,{...m.saat,igUrl}).find(n=>n.name==="instagram");
    const f=async(u,o)=>{
      const r=await m.f(u,o);
      if(u.includes("fields=status_code") && m.saat.indi()<27000)
        return res(200,{status_code:"IN_PROGRESS"});
      return r;
    };
    const r=await ig.post(x,Buffer.alloc(80),f,()=>{},async()=>"",{
      sonVaxt:30000,dercSira:async fn=>{ if(gec) await m.saat.gozle(1500); return fn(); }
    });
    if(gec) assert.match(r.skip,/10 dəqiqə/);
    else assert.equal(r.ok,true);
    assert.equal(m.calls.filter(c=>c.url.endsWith("/media")).length,1);
    assert.equal(m.calls.filter(c=>c.url.endsWith("/media_publish")).length,gec?0:1);
    assert.equal(m.saat.indi(),gec?30000:28500);
  }
});
