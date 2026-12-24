const MD=require("./media.cjs"),{spawnSync}=require("node:child_process");
const a=JSON.parse(process.argv[2]);let son="";const t=Date.now();
const run=(c,g,o)=>{const q=Date.now(),r=spawnSync(c,g,o);if(/python/.test(c))son=JSON.stringify({kod:r.status,signal:r.signal,xeta:r.error&&(r.error.code||String(r.error)),san:Math.round((Date.now()-q)/100)/10,out:String(r.stdout||"").slice(0,60),err:String(r.stderr||"").slice(-420).replace(/\n/g," | ")});return r};
const r=MD.render({file:"/tmp/v.mp4",out:"/tmp/yol.mp4",title:"Sınaq videosu üçün başlıq yazısı",teze:a.teze,kadrlar:[],yazilar:[],danisiq:[],obyektler:[],zolaqlar:a.z,ortuk:[],silVaxt:Math.round(a.teze?Math.max(10,Math.min(45,185-95-1.2*a.d)):Math.max(20,Math.min(90,165-1.35*a.d)))},run);
console.log(r.ok?"HAZIR":"RƏDD: "+r.sebeb,r.ic?"kəsik":"",Math.round((Date.now()-t)/1000)+"s",son);
