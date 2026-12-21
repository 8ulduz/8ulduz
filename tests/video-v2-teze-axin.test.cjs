"use strict";
const test=require("node:test"), assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),os=require("node:os");
const M=require("../.github/scripts/v2/montaj.cjs");
const B=require("../.github/scripts/v2/boru.cjs");
const MD=require("../.github/scripts/v2/media.cjs");
const H=require("../.github/scripts/v2/hal.cjs");
const now=Date.now(), title="Bakıda yeni metro stansiyası istifadəyə verildi";
const x={id:"tg-a/1",nov:"tg",m:"xeber",title,text:title,publishedAt:new Date(now-30000).toISOString()};
function folder(t) {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"az-axin-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  return dir;
}
test("Xəbər işçisi böyük orijinalı axınla yazır, yarımçıq və həddən böyük faylla əvəz etmir",async t=>{
  const dir=folder(t),dest=path.join(dir,"in.mp4"),url="https://cdn-telegram.org/a.mp4";
  const get=M.xeberVaxti(x,()=>now,undefined,undefined,true).opts.endir;
  const chunk=Buffer.alloc(1e6,1);
  const response=(n,stop=false)=>async()=>({ok:true,body:(async function*(){
    for(let i=0;i<n;i++) yield chunk;
    if(stop) throw Error("connection");
  })()});
  assert.equal((await get(url,dest,response(41),x)).bayt,41e6);
  assert.equal((await get(url,dest,response(97),x)).ok,false);
  assert.equal((await get(url,dest,response(2,true),x)).ok,false);
  assert.equal((await MD.endir(url,dest,response(41),x)).ok,false);
  assert.deepEqual(fs.readdirSync(dir),["in.mp4"]);
  assert.equal(fs.statSync(dest).size,41e6);
});
test("İlk sorğu vaxtı bitdikdə də yazı qorunur, qalan nişan yenidən ölçülür və son montaj yoxlanır",async t=>{
  const dir=folder(t),prompts=[],boxes=[],checks=[];
  const logo={tip:"loqo",box_2d:[0,0,120,100]};
  const yazi={tip:"danisiq",box_2d:[100,0,140,200]};
  const cavab={red:"",azXeber:true,basliq:title,goruntu:"video",ortuk:[logo],yazilar:[yazi]};
  const r=await B.emal({...x},{env:{},log(){},now,state:H.bos(),canli:true,dir,hesabat:{red:[]},
    VE:{blokSebebi:()=>"",istisnaVar:()=>false},opts:{now,xeber:true,hazirla:true,endir:async()=>({ok:true}),
      hash:()=>"a".repeat(64),probe:()=>({duration:15,audio:false}),kadrlar:()=>["kadr"],hereket:()=>false,
      sorgu:async p=>{
        prompts.push(p);
        if(prompts.length===1) return null;
        if(prompts.length===2) return cavab;
        if(prompts.length===4) return {uygun:true,olduguKimi:true,hadise:true,duzelis:title};
        return {...cavab,ortuk:[{...logo,box_2d:[0,0,80,100]}]};
      },
      render:o=>{boxes.push(o.ortuk.length);fs.writeFileSync(o.out,"test");return {ok:true,cevirme:{sx:1080,sy:1920,dx:0,dy:0}};},
      sonYoxla:async(_,opt)=>{
        checks.push(opt.yenidenOlc);
        if(checks.length===1) {opt.qaliq([{...logo,box_2d:[10,800,90,950]}]);return "nişan qaldı";}
        return "";
      }
    }});
  assert.ok(r.ok,r.sebeb);
  assert.match(prompts[2],/\[100,0,140,200\]/);
  assert.deepEqual(boxes,[1,2]);
  assert.deepEqual(checks,[true,false]);
});
