"use strict";
const test=require("node:test"), assert=require("node:assert/strict");
const Y=require("../.github/scripts/v2/yoxla.cjs");
const menbe="Açılış bugün yapıldı. Toplam 24 proje için anlaşma imzalandı.";
const nitq="The talks lasted 3 days.";
const q={basliq:"",duzelt:true,menbe,nitq,tercume:false,vaxtlar:""};
const duzelis="Tərəflər 24 layihə üzrə razılaşma imzaladı";
async function sec(cavab,m=q) {
  const j=await Y.sorgu(Y.YOXLA+JSON.stringify(m),[],{gemini:async parts=>{
    const text=parts.at(-1).text;
    const data=JSON.parse(text.slice(text.lastIndexOf("\n")+1));
    assert.deepEqual(data.cumleler.map(c=>c.sira),[1,2,3]);
    assert.equal(data.cumleler[1].metn,"Toplam 24 proje için anlaşma imzalandı.");
    return JSON.stringify(cavab);
  }});
  return Y.basliqSec("",Y.basliqOxu(j),m.menbe,m.nitq);
}
test("Mətnin düzəlişi yalnız seçilən mənbə cümləsindəki rəqəmlərlə keçir",async()=>{
  const j={duzelis,sira:2,uygun:true,altyazi:[]};
  assert.equal(await sec(j),duzelis);
  for(const d of [{sira:0},{sira:1},{sira:3},{sira:4},{sira:"2"},{sira:2.1},
    {duzelis:duzelis.replace("24","42")},{uygun:false},{eded:true},{duzelis:"Tramp oturub danışır"}])
    assert.equal(await sec({...j,...d}),"");
  const nitqden="Danışıqlar 3 gün davam etdi";
  assert.equal(await sec({...j,sira:3,duzelis:nitqden}),nitqden);
});
test("Mənbə mətni olmayan video üçün mənbə uydurulmur",async()=>{
  const j=await Y.sorgu(Y.YOXLA+JSON.stringify({...q,menbe:"",nitq:""}),[],{gemini:async parts=>{
    assert.ok(parts.at(-1).text.startsWith(Y.YOXLA));
    return JSON.stringify({uygun:false,duzelis,esas:"24 layihə"});
  }});
  assert.equal(Y.basliqSec("",Y.basliqOxu(j),"",""),"");
});
test("Mənbə cümləsi və təsdiq modelin cavabında məcburidir",async()=>{
  const config=[];
  const f=async(url,init)=>{
    if (url.includes("models?"))return Response.json({models:[{name:"gemini-3-flash-lite",supportedGenerationMethods:["generateContent"]}]});
    const cfg=JSON.parse(init.body).generationConfig;
    config.push(cfg.responseSchema);
    const text=JSON.stringify({uygun:true,sira:2,duzelis,altyazi:[]});
    return Response.json({candidates:[{content:{parts:[{text}]}}]});
  };
  const j=await Y.sorgu(Y.YOXLA+JSON.stringify(q),[__filename],{env:{GEMINI_API_KEY:"test"},fetch:f});
  assert.ok(config[0].required.includes("sira") && config[0].required.includes("uygun"));
  assert.equal(Y.basliqSec("",Y.basliqOxu(j),menbe,nitq),duzelis);
});
test("Təzə xəbərə ayrılan kodlaşdırma axınları görüntü və səs parametrlərini dəyişmir",()=>{
  const M=require("../.github/scripts/v2/media.cjs");
  const o={file:"in.mp4",out:"out.mp4",width:720,height:1280,duration:30};
  const a=M.renderArgs(o), b=M.renderArgs({...o,teze:true});
  const i=b.lastIndexOf("-threads:v")+1;
  assert.equal(b[i],String(Math.min(4,require("node:os").availableParallelism())));
  b[i]="2";
  assert.deepEqual(b,a);
});
