"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const {spawnSync} = require("node:child_process");
const Y = require("../.github/scripts/v2/yoxla.cjs"), MD = require("../.github/scripts/v2/media.cjs");

test("Eyni nişan müxtəlif kadrlarda bir dəfə örtülür, 13 ayrı nişana icazə yoxdur",()=>{
  const ni = i => ({tip:"loqo",box_2d:[0,i,20,20+i]});
  const r = Y.tehlukesizlikOxu({ortuk:Array(20).fill(ni(0))});
  assert.equal(r.ortukXeta,"");
  assert.deepEqual(r.ortuk,[[0,0,.02,.02]]);
  const cox = Array.from({length:13},(_,i)=>ni(i*25));
  assert.match(Y.tehlukesizlikOxu({ortuk:cox}).ortukXeta,/sayı/);
});

test("İlk kadr sorğusu sərhədləri tam ədədlərlə tələb edir, model səhvi yerli yoxlamadan keçmir",async()=>{
  let say=0;
  const f=async(url,o)=>{
    if(url.includes("models?"))return Response.json({models:[
      {name:"gemini-3-flash-lite",supportedGenerationMethods:["generateContent"]}]});
    say++;
    const schema = JSON.parse(o.body).generationConfig.responseSchema;
    for(const ad of ["red","azXeber","goruntu","ortuk","yazilar","obyektler"]) assert.ok(schema.required.includes(ad));
    for (const ad of ["ortuk","yazilar"]) {
      const forma=schema.properties[ad].items;
      assert.ok(forma.required.includes("box_2d"));
      const box=forma.properties.box_2d;
      assert.equal(+box.minItems,4);
      assert.equal(+box.maxItems,4);
      assert.deepEqual(box.items,{type:"INTEGER",minimum:0,maximum:1000});
    }
    const text=JSON.stringify({red:"",goruntu:"video",azXeber:true,
      ortuk:[{tip:"loqo",box_2d:[100,300,200,150]}],yazilar:[]});
    return Response.json({candidates:[{content:{parts:[{text}]}}]});
  };
  const j=await Y.sorgu(Y.PROMPT+"Bakıda körpü açıldı",[__filename],{env:{GEMINI_API_KEY:"test",GEMINI_KES:"0"},fetch:f});
  assert.equal(say,1);
  assert.match(Y.tehlukesizlikOxu(j).ortukXeta,/koordinat/);
});

test("Sağ və alt sərhədi paylaşan yazı kəsişmir, 1/1000 örtüşmə isə bloklanır",()=>{
  for (const yazilar of [[100,300,300,420],[300,100,420,300]]) {
    const yoxla = box => Y.tehlukesizlikOxu({
      ortuk:[{tip:"loqo",box_2d:[100,100,300,300]}],yazilar:[{box_2d:box}]
    });
    const r = yoxla(yazilar);
    assert.equal(r.ortukXeta,"");
    assert.deepEqual(r.ortuk,[[.1,.1,.2,.2]]);
    const kesik = yoxla(yazilar.map((v,i)=>i<2 && v===300 ? 299 : v));
    assert.match(kesik.ortukXeta,/kəsişir/);
    assert.deepEqual(kesik.ortuk,[]);
  }
});

test("Tam və kəsr pikselə düşən dörd sərhəddə yalnız yazıdan kənardakı piksellər örtülür",()=>{
  for (const en of [1000,1024]) {
    const son = en===1000 ? 300 : 307, ilk = en===1000 ? 300 : 308;
    const saga = MD.menbePikseli([.1,.1,.2,.2],en,en,[[.3,.1,.1,.2],[.1,.3,.2,.1]]);
    const sola = MD.menbePikseli([.3,.3,.2,.2],en,en,[[.1,.3,.2,.2],[.3,.1,.2,.2]]);
    assert.deepEqual([saga.r,saga.b],[son,son]);
    assert.deepEqual([sola.l,sola.t],[ilk,ilk]);
  }
});

test("Bərpa maskası sərhəddəki yazı pikselini saxlayır, bitişik nişanı silir",
  {skip:spawnSync("python3",["-c","import numpy, cv2"],{stdio:"ignore"}).status!==0},()=>{
  const src=path.join(__dirname,"../.github/scripts/video-berpa.py");
  const code = [
    "import runpy, sys, numpy as np",
    "restore=runpy.run_path(sys.argv[1])['Restore']",
    "for en in (100,128):",
    "    opts=dict(ortuk=[[0,0,.3,.3]],danisiq=[],yazilar=[[.3,0,.2,.3],[0,.3,.3,.2]])",
    "    _, mask=restore(en,en,opts).entry(np.zeros((en,en,3),np.uint8),0)",
    "    k=int(.3*en)",
    "    assert not mask[:k,k].any() and not mask[k,:k].any()",
    "    assert mask[:k,k-1].all() and mask[k-1,:k].all()"
  ].join("\n");
  const r=spawnSync("python3",["-c",code,src],{stdio:["ignore","pipe","pipe"],timeout:8000});
  assert.equal(r.status,0,String(r.stderr));
});

test("Qorunan iki yazı arasında bütöv piksel yoxdursa, sıfır enli örtük yaradılmır",t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"serhed-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const file=path.join(dir,"in.mp4");
  fs.writeFileSync(file,"sınaq");
  const r=MD.render({file,out:path.join(dir,"out.mp4"),title:"Sərhəd",
    ortuk:[[.301,.2,.001,.1]],yazilar:[[.1,.2,.201,.1],[.302,.2,.1,.1]]},cmd=>{
      assert.equal(cmd,"ffprobe");
      return {status:0,stdout:JSON.stringify({format:{duration:5},streams:[{codec_type:"video",width:100,height:100}]})};
    });
  assert.equal(r.ok,false);
  assert.match(r.sebeb,/piksel yoxdur/);
});

test("Fayl yoxdur, dəyişib, ölçü oxunmur və ya bərpa xətası var — köhnə montaj yolu açılmır", t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"berpa-giris-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const file=path.join(dir,"in.mp4"),out=path.join(dir,"out.mp4");
  const opts={file,out,title:"Sərhəd",width:1080,height:1920,duration:5,ortuk:[[0,0,.2,.05]]};
  assert.equal(MD.render(opts,()=>assert.fail("fayl yoxdur")).ok,false);
  for(const hal of ["xəta","ölçüsüz","müddətsiz","əvəzlə","sil","bərpa"]) {
    fs.writeFileSync(file,"test");
    const calls=[];
    const r=MD.render(opts,cmd=>{
      calls.push(cmd);
      if (cmd==="python3" || hal==="xəta") return {status:1};
      assert.equal(cmd,"ffprobe");
      if (hal==="sil") fs.unlinkSync(file);
      if (hal==="əvəzlə") fs.writeFileSync(file,"başqa test");
      return {status:0,stdout:JSON.stringify({format:{duration:hal==="müddətsiz"?0:5},
        streams:[{codec_type:"video",width:hal==="ölçüsüz"?0:1080,height:1920}]})};
    });
    assert.equal(r.ok,false,hal);
    assert.deepEqual(calls,hal==="bərpa"?["ffprobe","python3"]:["ffprobe"]);
    assert.equal(fs.existsSync(out),false);
  }
  // Örtüksüz faylı FFmpeg birbaşa oxuyur. Bu arada əvəz edilsə,
  // uğurlu FFmpeg statusu belə yoxlanmış mənbəni sübut etmir.
  const r=MD.render({...opts,ortuk:[]},cmd=>{
    if (cmd==="ffprobe") return {status:0,stdout:JSON.stringify({format:{duration:5},
      streams:[{codec_type:"video",width:1080,height:1920}]})};
    assert.equal(cmd,"ffmpeg");
    fs.writeFileSync(file,"dəyişib");
    fs.writeFileSync(out,"nəticə");
    return {status:0};
  });
  assert.equal(r.ok,false);
  assert.match(r.sebeb,/orijinal video/);
});
