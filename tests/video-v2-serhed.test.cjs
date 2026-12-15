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

function filtr(en,loqo,yazilar) {
  const args=MD.renderArgs({file:"in",out:"out",width:en,height:en,ortuk:[loqo],yazilar});
  return args[args.indexOf("-filter_complex")+1].split(",")[0].replace(/^\[0:v\]/,"");
}

test("Tam və kəsr pikselə düşən dörd sərhəddə yalnız yazıdan kənardakı piksellər örtülür",()=>{
  for (const en of [1000,1024]) {
    const son = en===1000 ? 300 : 307, ilk = en===1000 ? 300 : 308;
    const saga = filtr(en,[.1,.1,.2,.2],[[.3,.1,.1,.2],[.1,.3,.2,.1]]);
    const sola = filtr(en,[.3,.3,.2,.2],[[.1,.3,.2,.2],[.3,.1,.2,.2]]);
    const yer = s => s.match(/x=(\d+):y=(\d+):w=(\d+):h=(\d+)/).slice(1).map(Number);
    const [x,y,w,h] = yer(saga);
    assert.equal(x+w,son);
    assert.equal(y+h,son);
    assert.deepEqual(yer(sola).slice(0,2),[ilk,ilk]);
  }
});

test("FFmpeg sərhəddəki yazı pikselini saxlayır, bitişik nişanı gizlədir",
  {skip:spawnSync("ffmpeg",["-version"]).status!==0},()=>{
  for (const en of [100,128]) {
    const sil=filtr(en,[0,0,.3,.3],[[.3,0,.2,.3],[0,.3,.3,.2]]);
    const r=spawnSync("ffmpeg",["-nostdin","-v","error","-f","lavfi","-i","color=white:s="+en+"x"+en,
      "-vf",sil,"-frames:v","1","-pix_fmt","gray","-f","rawvideo","pipe:1"],{timeout:8000});
    assert.equal(r.status,0,String(r.stderr));
    const k=Math.floor(.3*en);
    for (let i=0;i<k;i++) {
      assert.ok(r.stdout[i*en+k]>200 && r.stdout[k*en+i]>200);
      assert.ok(r.stdout[i*en+k-1]<100 && r.stdout[(k-1)*en+i]<100);
    }
  }
});

test("Qorunan iki yazı arasında bütöv piksel yoxdursa, sıfır enli örtük yaradılmır",t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"serhed-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const r=MD.render({out:path.join(dir,"out.mp4"),width:100,height:100,title:"Sərhəd",duration:5,
    ortuk:[[.301,.2,.001,.1]],yazilar:[[.1,.2,.201,.1],[.302,.2,.1,.1]]},()=>assert.fail("FFmpeg çağırılmamalıdır"));
  assert.equal(r.ok,false);
  assert.match(r.sebeb,/piksel yoxdur/);
});
