"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const MD = require("../.github/scripts/v2/media.cjs");

test("Təzə xəbər montajında yalnız başlıq fonu yığcamlaşır, şəffaflıq və yazılar qalır", t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),"8u-teze-"));
  t.after(() => fs.rmSync(dir,{recursive:true,force:true}));
  const file = path.join(dir,"in.mp4"), out = path.join(dir,"out.mp4");
  fs.writeFileSync(file,"mənbə");
  const run = (cmd,args) => {
    if (cmd === "ffprobe") return {status:0,stdout:JSON.stringify({
      format:{duration:22},streams:[{codec_type:"video",width:1080,height:1920}]
    })};
    assert.equal(cmd,"ffmpeg");
    fs.writeFileSync(out,"montaj");
    return {status:0};
  };
  function montaj(teze,subs) {
    const r = MD.render({file,out,teze,subs,title:"Bakıda sürət qatarı fəaliyyətə başladı"},run);
    assert.ok(r.ok,r.sebeb);
    const ass = fs.readFileSync(path.join(dir,"alt.ass"),"utf8").split("\n");
    const fon = ass.filter(s=>s.includes("\\blur24"));
    const isiq = fon.reduce((k,s)=>k*parseInt(s.match(/\\1a&H([0-9A-F]+)&/i)[1],16)/255,1);
    return {args:r.args, say:fon.length, isiq, qalan:ass.filter(s=>!fon.includes(s))};
  }
  for (const subs of ["",MD.assYaz([{b:1,s:4,m:"Sınaq keçirildi"}],path.join(dir,"sub.ass"))]) {
    const a=montaj(false,subs), b=montaj(true,subs);
    assert.equal(a.say,9);
    assert.equal(b.say,4);
    assert.ok(Math.abs(a.isiq-b.isiq)<1/255);
    assert.equal(a.args[a.args.indexOf("-preset")+1],"veryfast");
    assert.equal(b.args[b.args.indexOf("-preset")+1],"superfast");
    assert.equal(b.args[b.args.indexOf("-crf")+1],"28");
    const temiz = args => args.filter((v,i)=>args[i-1]!=="-crf" && v!=="-crf").map((v,i,all)=>all[i-1]==="-preset"?"preset":v);
    assert.deepEqual(temiz(a.args), temiz(b.args));
    assert.deepEqual(a.qalan,b.qalan);
  }
});
