"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const {execFileSync, spawnSync} = require("node:child_process");
const {berpa} = require("../.github/scripts/video-berpa.cjs");
const ortuk = [[108/360, 70/640, 144/360, 28/640]];
const varmi = (cmd, args) => spawnSync(cmd, args, {stdio:"ignore"}).status === 0;
const real = varmi("ffmpeg", ["-version"]) && varmi("ffprobe", ["-version"]) &&
  varmi("python3", ["-c", "import numpy, cv2"]);

test("bərpa üçün mənbə tapılmayanda yarımçıq fayl qaytarılmır", () => {
  const r = berpa({file:path.join(__dirname, "yoxdur.mp4"), ortuk});
  assert.equal(r.ok, false);
  assert.equal(r.file, undefined);
  assert.match(r.sebeb, /bərpa/);
});

test("vaxtlı örtükdə dirək və ağ fon bərpa olunur, sonrakı kadrlar və səs saxlanır",
  {skip: real ? false : "FFmpeg, ffprobe, OpenCV və NumPy tələb olunur"}, t => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "video-berpa-"));
    t.after(() => fs.rmSync(dir, {recursive:true, force:true}));
    const file = path.join(dir, "menbe.mp4");
    const ff = (...args) => execFileSync("ffmpeg", ["-nostdin","-v","error",...args],
      {stdio:["ignore","pipe","pipe"], timeout:15000});
    // Narıncı düzbucaqlı bütün klipdə qalır ki, vaxt həddi də ölçülsün.
    ff("-f","lavfi","-i","color=white:s=360x640:r=30:d=0.6," +
      "drawbox=x=174:y=0:w=8:h=640:c=black:t=fill,drawbox=x=108:y=70:w=144:h=28:c=orange:t=fill",
      "-f","lavfi","-i","sine=frequency=440:duration=0.6","-c:v","libx264","-crf","12","-c:a","aac",file);
    const r = berpa({file, ortuk, ortukSon:0.3, dir});
    assert.equal(r.ok, true, r.sebeb);
    assert.notEqual(r.file, file);
    const rgb = ff("-i",r.file,"-an","-vf","crop=360:2:0:84","-fps_mode","passthrough",
      "-pix_fmt","rgb24","-f","rawvideo","pipe:1");
    const stride = 360*2*3;
    assert.equal(rgb.length, 18*stride);
    const piksel = (i,x) => [...rgb.subarray(i*stride+x*3, i*stride+x*3+3)];
    for (let i=0; i<9; i++) {
      assert.ok(piksel(i,178).every(v=>v<40), "qara dirək, kadr "+i);
      for (const x of [148,226])
        assert.ok(piksel(i,x).every(v=>v>220), "ağ fon, kadr "+i);
    }
    for (let i=9; i<18; i++) for (const x of [148,178,226]) {
      const [red,green,blue] = piksel(i,x);
      assert.ok(red>225 && green>135 && green<195 && blue<35, "narıncı sahə, kadr "+i);
    }
    const ses = f => ff("-i",f,"-map","0:a:0","-c:a","copy","-f","adts","pipe:1");
    const original = ses(file);
    assert.ok(original.length>0);
    assert.deepEqual(ses(r.file),original);
    r.temizle();
    assert.deepEqual(fs.readdirSync(dir), ["menbe.mp4"]);
  });

test("Köhnə və yeni altyazılar silinmir, təkcə danışıq sahəsi videonu yenidən kodlamır", () => {
  const Y = require("../.github/scripts/v2/yoxla.cjs");
  const Son = require("../.github/scripts/v2/son-kadr.cjs");
  const line = [.13,.323,.74,.05];
  const x = Y.tehlukesizlikOxu({yazilar:[{tip:"danisiq",qutu:line}]});
  assert.deepEqual(x.danisiq,[line]);
  assert.deepEqual(x.ortuk,[]);
  const video = berpa({file:"orijinal.mp4",danisiq:x.danisiq},()=>assert.fail("qorunan altyazı"));
  assert.equal(video.file,"orijinal.mp4");
  const map = {sx:1080,sy:1920,dx:0,dy:0};
  const o={ortuk:[],danisiq:x.danisiq,yazilar:[]};
  for (const tip of ["basliq","danisiq","zolaq","sehne","namelum"]) {
    assert.equal(Son.duzelt(o,map,[{tip,qutu:[.3,.1,.2,.1]}],0),false);
  }
  assert.equal(Son.duzelt(o,map,[{tip:"loqo",qutu:line}],0),false);
  assert.deepEqual(o.ortuk,[]);
  assert.deepEqual(o.danisiq,[line]);
});

// 24 dekabr: dünya videosunun yolu «ağır» cavabını tanımırdı. Səbəb «naməlum
// xəta» yazılırdı və eyni video 24 saat ərzində təkrar-təkrar hazırlanırdı.
test("silinməyən iri yazı hər iki montaj yolunda eyni səbəblə dayanır, çıxış faylı olmasa da", t => {
  const {AGIR} = require("../.github/scripts/video-berpa.cjs");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),"8u-agir-"));
  t.after(() => fs.rmSync(dir,{recursive:true,force:true}));
  const file = path.join(dir,"v.mp4"); fs.writeFileSync(file,"x");
  const cagir = r => berpa({file,sil:[[.1,.1,.2,.1]],dir},()=>r);
  assert.deepEqual(cagir({status:0,stdout:"AGIR\n"}),{ok:false,sebeb:AGIR});
  assert.match(AGIR,/təmiz silinmir$/);
  assert.match(cagir({status:null,stdout:"",error:{code:"ETIMEDOUT"}}).sebeb,/^kadr bərpası/);
  assert.equal(cagir({status:1,stdout:""}).sebeb,"mənbə nişanının kadrlar üzrə bərpası alınmadı");
  assert.deepEqual(fs.readdirSync(dir),["v.mp4"]);
});
