"use strict";
// Mənbənin öz ölçüsündə işləyir. Aralıq fayl montaj qovluğundan çıxmır.
const fs=require("node:fs"), path=require("node:path"), os=require("node:os");
const {spawnSync}=require("node:child_process");
const AGIR="iri mənbə yazısı hərəkətli çəkilişdə təmiz silinmir";
function berpa({file,ortuk=[],sil=[],guc=0,danisiq=[],yazilar=[],ortukSon,dir,trim},run=spawnSync) {
  if (Array.isArray(ortuk) && !ortuk.length && Array.isArray(sil) && !sil.length) return {ok:true,file,temizle(){}};
  const qutu=b=>Array.isArray(b) && b.length===4 && b.every(v=>Number.isFinite(v)&&v>=0) &&
    b[2]>0 && b[3]>0 && b[0]+b[2]<=1.000001 && b[1]+b[3]<=1.000001;
  const xeta={ok:false,sebeb:"mənbə nişanının kadrlar üzrə bərpası alınmadı"};
  if (![ortuk,sil,danisiq,yazilar].every(a=>Array.isArray(a)&&a.every(qutu)) ||
      ortuk.some(b=>b[2]*b[3]>.5) ||
      !file || !fs.existsSync(file)) return xeta;
  const tmp=fs.mkdtempSync(path.join(dir||os.tmpdir(),"berpa-"));
  const temizle=()=>fs.rmSync(tmp,{recursive:true,force:true});
  const out=path.join(tmp,"video.mkv");
  try {
    const r=run("python3",[path.join(__dirname,"video-berpa.py"),path.resolve(file),path.resolve(out)],
      {input:JSON.stringify({ortuk,zolaqlar:sil,guc,yazilar:[...yazilar,...danisiq],ortukSon,trim}),encoding:"utf8",timeout:135000,killSignal:"SIGKILL"});
    // Belə cavabda çıxış faylı olmaya bilər, ona görə fayldan əvvəl yoxla.
    if (r.status===0 && /^AGIR/.test(r.stdout||"")) xeta.sebeb=AGIR;
    else if (r.status===0 && fs.statSync(out).size>0 && /^OK [1-9]\d*/.test(r.stdout||""))
      return {ok:true,file:out,temizle};
    if (/cv2|numpy/.test(r.stderr||"")) xeta.sebeb="kadr bərpa modulu qurulmadı";
    if (r.error?.code==="ETIMEDOUT") xeta.sebeb="kadr bərpası vaxtında bitmədi";
  } catch { /* yarımçıq nüsxə istifadəyə getməz */ }
  temizle();
  return xeta;
}
// Ölçülmüş mənbə yazısı danışıq altyazısıdırsa, bütöv qalır. Bunu montajdan
// əvvəl bilmək lazımdır, çünki öz tərcüməmizin yeri ondan asılıdır. Ölçü
// alınmasa null qayıdır və ilk baxışın nəticəsi qüvvədə qalır.
function olc({file,zolaqlar,trim,duration},run=spawnSync) {
  if (!zolaqlar?.length || !file || !fs.existsSync(file)) return null;
  try {
    const r=run("python3",[path.join(__dirname,"video-berpa.py"),"--olc",path.resolve(file)],
      {input:JSON.stringify({zolaqlar,trim,duration}),encoding:"utf8",timeout:45000,killSignal:"SIGKILL"});
    const j=r.status===0 && JSON.parse(r.stdout);
    return Array.isArray(j) && j.length===zolaqlar.length ? j : null;
  } catch { return null; }
}
module.exports={berpa,olc,AGIR};
