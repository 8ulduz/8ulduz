"use strict";
// Müvəqqəti sınaq: heç nə paylaşmır.
const fs=require("fs"),path=require("path"),os=require("os");
const MD=require("./media.cjs"),Y=require("./yoxla.cjs"),Son=require("./son-kadr.cjs");
(async()=>{
  for (const [id,title] of [["flash1news/116222","Qadın dronun düşmə anını videoya çəkib"],["sumqayit24_az/24976","Sumqayıtlı gənclərin “reportajı” işə yaradı"],["baku_es/77371","İlham baba, qoğalla çay yemişdim"],["Axaraz/144318","Argentina Prezidenti Xavyer Miley parlamentdə jestlər edib"],["globalinfo_az/52485","Mileydən siyasi rəqiblərinə istehzalı jest"],["vesti_az/102463","Rusiya Ukraynanın enerji infrastrukturuna zərbə endirdi"],["mediaaznews/218878","Xəbərin sınaq başlığı"]]) try {
    const h=await (await fetch("https://t.me/"+id+"?embed=1")).text();
    const u=/<video[^>]*src="([^"]+)"/.exec(h)?.[1];
    if (!u) { console.log("SINAQ",id,"video yoxdur"); continue; }
    const dir=fs.mkdtempSync(path.join(os.tmpdir(),"zs-")),file=path.join(dir,"in.mp4"),out=path.join(dir,"video.mp4");
    fs.writeFileSync(file,Buffer.from(await (await fetch(u.replace(/&amp;/g,"&"))).arrayBuffer()));
    const p=MD.probe(file); console.log("SINAQ",id,JSON.stringify(p));
    const kadrlar=MD.kadrlar(file,dir), env=process.env, log=()=>{};
    const j=await Y.sorgu(Y.PROMPT+title,kadrlar,{env,log:s=>console.log("SINAQ log",s)});
    console.log("SINAQ cavab",JSON.stringify({z:j?.zolaqlar,o:j?.ortuk,y:j?.yazilar,red:j?.red}));
    if (!j) continue;
    const s=Y.tehlukesizlikOxu(j); console.log("SINAQ xəta:",s.ortukXeta||"yox");
    const o={file,out,kadrlar,title,teze:true,ortuk:s.ortuk||[],yazilar:s.sehne||[],danisiq:s.danisiq||[],obyektler:s.obyektler||[],zolaqlar:s.zolaqlar||[],duration:p.duration};
    for (let i=0;i<3;i++) {
      const r=MD.render(o); console.log("SINAQ render",i,r.ok,r.sebeb||"",r.ic?.zolaq?"kəsildi":"","örtük",JSON.stringify(r.plakalar));
      if (!r.ok) break;
      let q=null;
      const e=await Son.yoxla(out,{env,log,opts:{},qaliq:x=>{q=x;},blokOrtulu:require("./zolaq.cjs").blokOrtulu(r.plakalar,r.cevirme),redaksiya:Son.ozYazimiz(title,"",0,p.duration),yenidenOlc:true});
      console.log("SINAQ son",i,e||"TƏMİZ",JSON.stringify(q));
      if (!q) break; if (i>=2 || !Son.duzelt(o,r.cevirme,q,i)) { console.log("SINAQ yekun",q.length&&q.every(e=>e.oz)?"KEÇDİ (yalnız bizim blok)":"RƏDD"); break; }
    }
  } catch(e) { console.log("SINAQ səhv",id,String(e.message).slice(0,200)); }
})();
