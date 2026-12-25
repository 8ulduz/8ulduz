const [kok,file,out,nov]=process.argv.slice(2);const path=require("path");
const MD=require(path.resolve(kok,".github/scripts/v2/media.cjs"));MD.olcu=s=>console.log("  OLCU",s);
const t=Date.now();
const r=MD.render({file,out:path.resolve(out),title:"Bakıda avtobus dayanacağa çırpıldı, xəsarət alan var",teze:true,ortuk:nov==="sil"?[[.05,.05,.42,.06]]:[],yazilar:[],zolaqlar:[],silVaxt:23});
console.log(kok,nov,((Date.now()-t)/1000).toFixed(1)+" s",r.ok,r.sebeb||"");
