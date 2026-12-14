"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const { iz, eyni } = require("../.github/scripts/v2/goruntu-izi.cjs");

const izOf = frames => iz(__filename, { run: () => ({status:0, stdout:Buffer.concat(frames)}) });
test("V2 görüntü izi yığcamdır, vaxtı sürüşmüş ardıcıllıq tanınır, tərs ardıcıllıq keçmir", () => {
  const a = Array.from({length:60}, (_, i) => Buffer.from(Array.from({length:12}, (_, j) =>
    Math.round(120 + 33*Math.sin(0.03*i*i + 0.5*j*i)))));
  const b = a.slice(7).map(f => f.map(v => v+3));
  const x = izOf(a), y = JSON.parse(JSON.stringify(izOf(b)));
  assert.ok(x.length && Buffer.byteLength(x) < 1000);
  assert.ok(eyni(x, y) && eyni(y, x));
  const araliq = izOf(a.slice(7,-1).map((f,i) => f.map((v,k) => Math.round((v+a[i+8][k])/2))));
  assert.ok(eyni(x, araliq) && eyni(araliq, x));
  assert.equal(eyni(x, izOf(a.map(f => f.map(v => v+48)))), false);
  assert.equal(eyni(x, izOf(a.reverse())), false);
});
test("V2 sakit studiya, qısa kadr və ya oxunmayan iz təkrar sayılmır", () => {
  const f = Array.from({length:60}, (_, i) => Buffer.from(Array.from({length:12}, (_, j) => 90+j*5+(i+j)%2)));
  const x = izOf(f);
  assert.equal(eyni(x, x), false);
  assert.equal(izOf(f.slice(0,3)), "");
  for (const z of [null, {}, "v1.???", x.slice(0,-1), "v2." + x.slice(3)]) assert.equal(eyni(x, z), false);
  assert.equal(iz(__filename, {run: () => {throw new Error("timeout");}}), "");
  assert.equal(iz(__filename, {run: () => ({status:null, stdout:Buffer.alloc(720)})}), "");
});

// Eyni studiya və aparıcı, fərqli baş və ağız hərəkətləri. Səs yoxdur.
function studiya(ikinci) {
  const raw = Buffer.alloc(192*144*200);
  for (let i = 0; i < 200; i++) {
    const t = i/20, x = Math.round(96 + 12*Math.sin(ikinci ? 2.8*t+1 : 1.7*t+0.1*t*t));
    const y = Math.round(59 + 6*Math.sin(ikinci ? 1.5*t : 3.2*t));
    const mouth = Math.round(2+2*Math.cos(t*(ikinci ? 8 : 5)));
    for (let r = 0; r < 144; r++) for (let c = 0; c < 192; c++) {
      let p = 46 + (c%32) + (r%40);
      if (r > 89 && Math.abs(c-96) < 55) p = 26;
      if ((c-x)**2/625 + (r-y)**2/1225 < 1) {
        p = r < y-18 ? 25 : 195;
        if (Math.abs(Math.abs(c-x)-10)<4 && Math.abs(r-y+4)<3) p = 15;
        if (Math.abs(c-x)<9 && Math.abs(r-y-16)<=mouth) p = 30;
      }
      raw[i*192*144+r*192+c] = p;
    }
  }
  return raw;
}
const ffmpeg = spawnSync("ffmpeg", ["-version"], {timeout:3000, windowsHide:true}).status === 0;
test("V2 FFmpeg ilə kəsilmiş və təzədən kodlanan müsahibəni tanıyır, başqa danışığı saxlayır", { skip: !ffmpeg }, t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "v2-iz-"));
  t.after(() => fs.rmSync(dir, {recursive:true, force:true}));
  function hazirla(name, args, input) {
    const file = path.join(dir,name+".mp4");
    const r = spawnSync("ffmpeg", ["-v","error",...args,"-an","-c:v","libx264","-threads","2","-pix_fmt","yuv420p",file],
      {input,timeout:12000,windowsHide:true});
    assert.equal(r.status, 0, String(r.stderr));
    return file;
  }
  const raw = ["-f","rawvideo","-s","192x144","-pix_fmt","gray","-r","20","-i","pipe:0"];
  const ilk = hazirla("ilk",raw,studiya(false));
  const ferqli = hazirla("ferqli",raw,studiya(true));
  const yeni = hazirla("yeni",["-ss","1.35","-i",ilk,"-vf",
    "crop=172:130:10:6,scale=320:240,drawbox=78:202:172:9:white:t=fill","-crf","30"]);
  const a = iz(ilk), b = iz(yeni), c = iz(ferqli);
  assert.ok(a && b && c);
  assert.ok(eyni(a,b) && eyni(b,a));
  assert.equal(eyni(a,c),false);
});
