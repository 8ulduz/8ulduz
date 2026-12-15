"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const { spawnSync } = require("node:child_process");
const MD = require("../.github/scripts/v2/media.cjs");
const Son = require("../.github/scripts/v2/son-kadr.cjs");

test("başlıq piksel yoxlaması hər üç nişanı və ayrıca ağ hərfləri tələb edir", () => {
  const rgb = Buffer.alloc(460 * 110 * 3);
  const ag = [255,255,255], narinci = [237,153,22], qara = [0,0,0];
  function boya(x,y,w,h,reng) {
    for (let j = y; j < y+h; j++) for (let i = x; i < x+w; i++) rgb.set(reng, 3*(j*460+i));
  }
  boya(30,6,12,20,ag); boya(46,6,58,20,narinci); boya(110,6,25,20,ag);
  boya(146,6,70,20,narinci);
  assert.equal(Son.blokVar(rgb), false, "tək loqo və nişan");
  boya(30,46,330,20,ag);
  assert.equal(Son.blokVar(rgb), false, "ağ zolaq başlıq deyil");
  for (let x=38; x<350; x+=15) boya(x,46,5,20,qara);
  assert.equal(Son.blokVar(rgb), true);
  for (const [x,w] of [[30,15],[45,64],[109,28],[146,72]]) {
    const old = Buffer.from(rgb);
    boya(x,6,w,22,qara);
    assert.equal(Son.blokVar(rgb), false, "nişanın hissəsi itib, x="+x);
    old.copy(rgb);
  }
});

const ffmpegVar = ["ffmpeg","ffprobe"].every(cmd => spawnSync(cmd,["-version"]).status === 0);
test("FFmpeg bütün JPEG-ləri bir çağırışda yoxlayır, bircə yazısız kadr da videonu saxlayır", {skip:!ffmpegVar}, async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),"8u-son-kadr-"));
  t.after(() => fs.rmSync(dir,{recursive:true,force:true}));
  const file = path.join(dir,"in.mp4"), out = path.join(dir,"out.mp4");
  function ffmpeg(...args) {
    const r = spawnSync("ffmpeg",["-nostdin","-v","error",...args],{timeout:30000});
    assert.equal(r.status,0,String(r.stderr || r.error));
  }
  ffmpeg("-f","lavfi","-i","color=c=0x384557:s=480x270:r=15:d=0.5","-c:v","libx264",file);
  const r = MD.render({file,out,title:"Bakıda körpü açıldı"});
  assert.equal(r.ok,true,r.sebeb);
  const alti = MD.kadrlar(out,path.join(dir,"son-kadr"));
  assert.equal(alti.length,6);
  assert.equal(Son.bloklarVar(alti),true);
  assert.ok(Math.abs(MD.probe(out).duration - MD.probe(file).duration) < 0.05);
  let sebeb = "";
  assert.equal(Son.bloklarVar(alti, () => ({status:null,signal:"SIGKILL"}), s=>{sebeb=s;}),false);
  assert.match(sebeb,/FFmpeg SIGKILL/);
  function jpeg(name, vf) {
    const jpg = path.join(dir,name+".jpg");
    ffmpeg("-i",out,"-vf",vf,"-frames:v","1",jpg);
    return jpg;
  }
  const tam = jpeg("tam","scale=1080:1920"), kicik = jpeg("kicik","scale=270:480");
  const kadrlar = [tam,jpeg("kadr","scale=512:-2"),kicik];
  let say = 0;
  assert.equal(Son.bloklarVar(kadrlar, (...args) => { say++; return spawnSync(...args); }), true);
  assert.equal(say,1);
  const yoxla = k => Son.yoxla(out,{opts:{kadrlar:()=>k,sorgu:async()=>({yad:false,blok:true})}});
  assert.equal(await yoxla(kadrlar),"");
  const basliqsiz = jpeg("basliqsiz","drawbox=x=50:y=1440:w=870:h=161:color=black:t=fill,scale=512:-2");
  const xett = jpeg("xett","drawbox=x=40:y=1380:w=880:h=223:color=black:t=fill,scale=512:-2");
  for (const i of alti.keys()) {
    const k = alti.slice();
    k[i] = i % 2 ? basliqsiz : xett;
    assert.match(await yoxla(k),/ağ başlıq/);
  }
  fs.writeFileSync(kicik,"korlanmış jpeg");
  assert.notEqual(await yoxla(kadrlar),"");
});
