const Z=require("./zolaq.cjs"), MD=require("./media.cjs");
const Zq=Z.qur;
Z.qur=(l,o)=>({ic:{x:0,y:0,w:o.width,h:2*Math.floor(.615*o.height/2),W0:o.width,H0:o.height,pay:65,zolaq:true},silinen:[]});
const t=Date.now();
const r=MD.render({file:"/tmp/4.mp4",out:"/tmp/k4.mp4",title:"Sumqayıtlı gənclərin “reportajı” işə yaradı",teze:true,kadrlar:[],yazilar:[],danisiq:[],obyektler:[],zolaqlar:[[0,.619,1,.131]],ortuk:[[.359,.508,.279,.024]],silVaxt:20});
console.log(JSON.stringify({ok:r.ok,sebeb:r.sebeb,ic:r.ic,san:(Date.now()-t)/1000}));
