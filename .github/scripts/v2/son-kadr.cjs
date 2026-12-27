"use strict";
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const { randomUUID } = require("node:crypto");
const { spawnSync } = require("node:child_process");
const MD = require("./media.cjs"), Y = require("./yoxla.cjs"), Z = require("./zolaq.cjs");

// 540×960-a gətirilmiş kadrda y=690…799. Loqo y=696-da başlayır,
// gediş xətti y=807-dədir və ağ başlıq üçün sübut sayılmır.
const EN = 460, H = 110, BAYT = EN * H * 3;
function blokVar(rgb) {
  if (rgb.length !== BAYT) return false;
  let sekkiz = 0, ulduz = 0, az = 0, nisan = 0, ag = 0, setir = 0;
  for (let y = 6; y < H; y++) {
    let kecid = 0, evvelAg = false;
    for (let x = 28; x < EN; x++) {
      const i = (y * EN + x) * 3, r = rgb[i], g = rgb[i + 1], b = rgb[i + 2];
      const beyaz = Math.min(r,g,b) > 180 && Math.max(r,g,b) - Math.min(r,g,b) < 60;
      if (y < 28) {
        const narinci = r > 150 && g > 80 && r - g > 20 && g - b > 35;
        if (x >= 30 && x < 45 && beyaz) sekkiz++;
        if (x >= 45 && x < 109 && narinci) ulduz++;
        if (x >= 109 && x < 137 && beyaz) az++;
        if (x >= 146 && x < 218 && narinci) nisan++;
      } else if (y >= 33) {
        // Ağ səth və ya düz xətt hərflərin arasındakı boşluqları vermir.
        if (beyaz) { ag++; if (!evvelAg) kecid++; }
        evvelAg = beyaz;
      }
    }
    if (kecid >= 3) setir++;
  }
  return sekkiz >= 40 && ulduz >= 105 && az >= 40 && nisan >= 600 && ag >= 130 && setir >= 5;
}

// Bütün JPEG-lər bir prosesdə açılır. Fayl adları FFmpeg-ə ötürülmür,
// giriş yalnız məhdud ölçülü JPEG baytlarıdır. Oxunmayan kadr da rəddir.
function bloklarVar(kadrlar, run = spawnSync, xeta = () => {}) {
  if (!kadrlar.length || kadrlar.length > 6) return false;
  const data = [];
  for (const f of kadrlar) {
    const st = fs.statSync(f);
    if (!st.isFile() || st.size < 4 || st.size > 4 * 1024 * 1024) return false;
    const jpg = fs.readFileSync(f);
    if (jpg.readUInt16BE(0) !== 0xffd8 || jpg.readUInt16BE(jpg.length-2) !== 0xffd9) return false;
    data.push(jpg);
  }
  const n = data.length, uzunluq = n * BAYT;
  // Böyük JPEG-ləri stdin-ə yazarkən eyni anda RGB çıxışını gözləmək bəzi
  // mühitlərdə ilişir. Anonim faylın deskriptorunu birbaşa stdin kimi ver.
  const yol = path.join(os.tmpdir(), `8u-kadr-${randomUUID()}.mjpeg`);
  const fd = fs.openSync(yol, "wx+", 0o600);
  let r;
  try {
    fs.unlinkSync(yol);
    let pos = 0;
    for (const jpg of data) {
      // Mövqeyi açıq göstəririk ki, oxu göstəricisi 0-da qalsın.
      if (fs.writeSync(fd, jpg, 0, jpg.length, pos) !== jpg.length) return false;
      pos += jpg.length;
    }
    r = run("ffmpeg", ["-nostdin","-v","error","-xerror","-filter_threads","1","-f","mjpeg","-threads:v","1","-i","pipe:0",
      "-vf",`scale=540:960,crop=${EN}:${H}:0:690`,"-frames:v",String(n),"-vsync","0","-threads:v","1","-f","rawvideo","-pix_fmt","rgb24","pipe:1"],
      { stdio:[fd,"pipe","pipe"], timeout:15000, killSignal:"SIGKILL", maxBuffer:uzunluq + 65536 });
  } finally { fs.closeSync(fd); }
  if (r.status !== 0 || r.stdout?.length !== uzunluq) {
    xeta(`son kadrlar açıla bilmədi (FFmpeg ${r.error?.code || r.signal || r.status}, ${r.stdout?.length || 0}/${uzunluq} bayt)`);
    return false;
  }
  return data.every((_, i) => blokVar(r.stdout.subarray(i * BAYT, (i+1) * BAYT)));
}

// Təsdiq həmin montajın baytlarına aiddir. Köhnə iki bayraq kifayət etmir.
const VERSIYA = "loqo-12";
function qeyd(x,file) {
  Object.assign(x,{ortukYoxlanib:true,blokYoxlanib:true,yoxlamaVersiyasi:VERSIYA,temizIz:MD.hash(file)});
}
function temiz(x,file) {
  return x?.ortukYoxlanib === true && x.blokYoxlanib === true &&
    x.yoxlamaVersiyasi === VERSIYA && !!x.temizIz && x.temizIz === MD.hash(file);
}
// Son 9:16 kadrda tapılan izləri orijinalın ölçüsünə geri çevir.
// Fon, boş zolaq və brend ayrıca giriş deyil. Hər düzəliş orijinalda
// tətbiq olunur, loqo və tərcüməmiz bundan sonra bir dəfə əlavə edilir.
function duzelt(o, xerite, qaliq, cehd) {
  const yeni = [], basliq = [];
  const {sx,sy,dx,dy} = xerite || {};
  // Saxlanan siyahının içindəki loqo silinir, danışıq altyazısı isə qorunur.
  const sozler = (o.danisiq || []).filter(p=>!(o.mezmun || []).some(m=>m.join()===p.join()));
  const siyahi = (o.siyahi || []).filter(p=>(o.mezmun || []).some(m=>m.join()===p.join()));
  function elave(b) {
    if (!b) return;
    const [x,y,w,h]=b, d=.006*(cehd+1);
    const l=Math.max(0,x-d), t=Math.max(0,y-d);
    const q=[l,t,Math.min(1,x+w+d)-l,Math.min(1,y+h+d)-t];
    const uygun=a=>a[2]>0 && a[3]>0 && a[2]*a[3]<=.5 &&
      ![...o.yazilar,...sozler].some(p=>Y.kesisir(a,p)) && !siyahi.some(m=>Z.ortulur(m,[a])>Z.LOQO_PAY);
    const a=uygun(q)?q:uygun(b)?b:null;
    if (a && !yeni.some(p=>p.every((v,i)=>v===a[i]))) yeni.push(a);
  }
  if ([sx,sy,dx,dy].every(Number.isFinite) && sx>0 && sy>0) {
    for (const e of qaliq) {
      const b=Y.sahe(e);
      const lovhe = Y.menbeBasligi(e.tip) && Array.isArray(o.zolaqlar);
      if (!b || !(lovhe || Y.nisan(e.tip))) continue;
      const [x,y,w,h]=b;
      const [sol,ust,sag,alt]=xerite.sahe || [0,0,1080,1920];
      const l=Math.max(0,(Math.max(sol,1080*x)-dx)/sx), t=Math.max(0,(Math.max(ust,1920*y)-dy)/sy);
      const r=Math.min(1,(Math.min(sag,1080*(x+w))-dx)/sx), a=Math.min(1,(Math.min(alt,1920*(y+h))-dy)/sy);
      if (!(l<r && t<a)) continue;
      const q=[l,t,r-l,a-t];
      if (!lovhe) elave(q);
      // Yazını ilk baxış da, hazır videonun yoxlaması da mənbənin başlığı
      // sayır. Deməli, o, danışıq altyazısı deyil və bütöv silinir.
      else if ((o.saxlanan || []).some(p=>Math.max(Z.ortulur(p,[q]),Z.ortulur(q,[p]))>.5)) {
        const altyazi=o.saxlanan.filter(p=>Math.max(Z.ortulur(p,[q]),Z.ortulur(q,[p]))>.5);
        o.saxlanan=o.saxlanan.filter(p=>!altyazi.includes(p));
        o.danisiq=o.danisiq.filter(p=>!altyazi.includes(p));
        basliq.push(...altyazi);
      }
      // Danışıq altyazısı başlıq kimi göstərilibsə, onu örtmə.
      else if (q[2]*q[3]<=.45 && !(o.danisiq || []).some(p=>Z.ortulur(p,[q])>.5)) basliq.push(q);
    }
  }
  if (basliq.length) {
    // Həmin yerdə silinmə artıq olub və iz qalıbsa, növbəti cəhd daha güclüdür.
    if (basliq.some(b=>Z.ortulur(b,o.zolaqlar)>.3)) o.zolaqGuc=cehd+1;
    o.zolaqlar=Z.birlesdir([...o.zolaqlar,...basliq]);
    if (!yeni.length) return true;
  }
  // Əvvəlki cavabdan yazı və ya altyazı gəlsə, onu silmə.
  if (!qaliq.length) for (const b of o.ortuk) elave(b);
  if (!yeni.length) return false;
  o.ortuk=[...o.ortuk.filter(([x,y,w,h])=>!yeni.some(([l,t,a,b])=>
    l<=x && t<=y && l+a>=x+w && t+b>=y+h)),...yeni];
  return true;
}
// İmzalı önbaxışın bərpası və altı kadrın çıxarılması demonun xəbər
// dövrəsini saxlamır. İşçiyə nə botun, nə də modelin açarları verilir.
function ayriIs(data) {
  const env=Object.fromEntries(["PATH","HOME","LANG","TMPDIR","TEMP","TMP","SystemRoot","LD_LIBRARY_PATH","VIDEO_SIL_QOVLUQ"]
    .filter(k=>process.env[k]).map(k=>[k,process.env[k]]));
  return new Promise(resolve=>{
    let child, netice, xeta=false;
    const dayan=()=>{
      if (xeta) return;
      xeta=true;
      try { if (child?.pid && !child.killed) child.kill("SIGKILL"); } catch { /* artıq çıxıb */ }
      resolve(null);
    };
    try {
      child=require("node:child_process").fork(__filename,[],{
        env,execArgv:[],stdio:["ignore","ignore","ignore","ipc"],windowsHide:true,
        timeout:data.out ? 300000 : 165000,killSignal:"SIGKILL"
      });
      child.once("message",x=>{ netice=x; });
      child.on("error",dayan);
      child.once("exit",code=>resolve(code===0 && !xeta ? netice : null));
      if (process.platform==="linux" && child.pid>1) {
        try { os.setPriority(child.pid,10); } catch { /* Vaxt hədləri qüvvədədir. */ }
      }
      child.send(data,err=>{ if (err) dayan(); });
    } catch { dayan(); }
  });
}
// Giriş və çıxışın yoxlanması da ayrıca prosesdədir. Xətada əvvəlki
// montajın faylı hazır nəticə kimi qaytarılmır.
function berpaEt({file,out,iz,ortuk,yazilar}) {
  if (MD.hash(file)!==iz) return null;
  const p=MD.probe(file);
  if (!p || p.width!==1080 || p.height!==1920 || !(p.duration>0 && p.duration<=181)) return null;
  const r=require("../video-berpa.cjs").berpa({file,ortuk,yazilar,dir:path.dirname(out)});
  if (!r.ok || r.file===file) return null;
  try {
    const ff=spawnSync("ffmpeg",[
      "-nostdin","-v","error","-y","-threads","2","-i",r.file,"-map","0:v:0","-map","0:a:0?",
      "-threads:v","2","-c:v","libx264","-preset","veryfast","-pix_fmt","yuv420p",
      "-c:a","copy","-movflags","+faststart",out
    ],{timeout:120000,killSignal:"SIGKILL"});
    if (ff.status!==0) return null;
  } finally { r.temizle(); }
  const q=MD.probe(out);
  if (!q || q.audio!==p.audio || Math.abs(q.duration-p.duration)>.15 || MD.hash(file)!==iz) return null;
  return MD.hash(out);
}
function kadrYoxla({file,dir,anlar},opts={},env={}) {
  const kadrlar=(opts.kadrlar || MD.kadrlar)(file,dir,spawnSync,true,anlar);
  if (kadrlar.length<3 || ((!opts.kadrlar || env.GITHUB_ACTIONS==="true") && kadrlar.length!==6)) return null;
  let sebeb="";
  const gorunur=opts.bloklarVar ? opts.bloklarVar(kadrlar) : bloklarVar(kadrlar,spawnSync,s=>{sebeb=s;});
  return {kadrlar,gorunur,sebeb};
}
if (require.main===module && process.send) process.once("message",data=>{
  const r=data.out ? berpaEt(data) : kadrYoxla(data);
  process.send(r,()=>process.disconnect());
});
// Köhnə önbaxışda yeni şəxsi əmr veriləndə orijinal montaj artıq
// brendlidir. İmzalanmış girişi saxla. Yalnız tapılan dar sahələri
// təmizlə, səsi köçür, nə kəsim, nə də ikinci başlıq əlavə et.
async function onbaxis(file, out, iz, izler, ctx) {
  if (!izler.length || MD.hash(file)!==iz) return false;
  const o={yazilar:[[.01,.71,.85,.14]],ortuk:[],danisiq:[]};
  const m={sx:1080,sy:1920,dx:0,dy:0};
  for (let i=0;i<2;i++) {
    if (!duzelt(o,m,izler,i)) return false;
    const boxes=o.ortuk;
    if (boxes.reduce((s,b)=>s+b[2]*b[3],0)>.22) return false;
    const hash=await ayriIs({file,out,iz,ortuk:boxes,yazilar:o.yazilar});
    if (!hash || MD.hash(file)!==iz || MD.hash(out)!==hash) return false;
    izler=null;
    const sebeb=await (ctx.opts.sonYoxla || yoxla)(out,{...ctx,qaliq:q=>{izler=q;}});
    if (!sebeb && !izler && MD.hash(out)===hash && MD.hash(file)===iz) return true;
    if (!izler) return false;
  }
  return false;
}
// Mənbəni tapmaqla iş bitmir. Montajdan çıxan faylın özündə yoxla.
// Keşdə əvvəlki versiyadan qalan təsdiqli montaj da bu yoxlamadan keçməlidir.
function ozYazimiz(title,subs,subAlt,duration,anlar) {
  const yazimiz={basliq:String(title || "").slice(0,160)};
  if (!subs || !Number.isFinite(subAlt) || !(duration>0) || !fs.existsSync(subs)) return yazimiz;
  // Ekrana həqiqətən yazılan replikaları, bölünmələrini və vaxtını götür.
  const setirler = fs.readFileSync(subs,"utf8").split(/\r?\n/).filter(s=>s.startsWith("Dialogue:")).map(s=>s.split(","));
  const san = s => s.split(":").reduce((n,x)=>n*60+Number(x),0);
  yazimiz.tercumeAltFaiz = Math.round(100*subAlt/1920);
  yazimiz.kadrlarda = MD.anlar(duration,true,anlar).map(t=>setirler.filter(a=>a.length>=10 &&
    san(a[1])<=Number(t)+.05 && san(a[2])>Number(t)-.05)
    .map(a=>a.slice(9).join(",").replace(/\\N/g," ")).join(" ").slice(0,280));
  return yazimiz;
}
async function yoxla(file, { env, log, f, opts, menbe, qaliq, tercume, redaksiya, yenidenOlc, blokOrtulu, anlar, mezmun }) {
  if (mezmun?.length) redaksiya={...redaksiya,mezmun};
  let dir;
  try {
    // Montajçıda öz vaxt həddini qoruyan kadrlar() var. Demon isə
    // köhnə paketləri ayrıca qovluqda və ayrıca prosesdə yoxlayır.
    if (env?.VIDEO_V2_MONTAJ==="1" && !opts.kadrlar && !opts.bloklarVar)
      dir=fs.mkdtempSync(path.join(path.dirname(file),"son-kadr-"));
    const yerli=dir ? await ayriIs({file,dir,anlar}) :
      kadrYoxla({file,dir:path.join(path.dirname(file),"son-kadr"),anlar},opts,env);
    if (!yerli) return "son kadrlar oxunmadı";
    const {kadrlar,gorunur,sebeb}=yerli;
    if (!gorunur) return sebeb || "8ulduz.az loqosu, sayt nişanı və ya ağ başlıq bütün kadrlarda görünmür";
    const cavab = await (opts.sorgu || Y.sorgu)(Y.ORTUK_YOXLA, kadrlar, { env, fetch:f, log, gemini:opts.gemini, tercume, redaksiya });
    if (Y.temizSon(cavab)) return "";
    if (cavab?.yad === true || (Array.isArray(cavab?.qaliq) && cavab.qaliq.length)) {
      const iz=e=>e && (Y.nisan(e.tip) || Y.menbeBasligi(e.tip)) && Y.sahe(e);
      let izler=Array.isArray(cavab.qaliq) ? cavab.qaliq.slice(0,12) : [];
      // Sahibin saxladığı böyük yazı qalıq deyil. İçindəki loqo isə yenə silinir.
      const saxla=e=>mezmun?.length && Y.menbeBasligi(e?.tip) && Y.sahe(e) && Z.ortulur(Y.sahe(e),mezmun)>.5;
      const say=izler.length;
      izler=izler.filter(e=>!saxla(e));
      if (say && !izler.length && cavab.blok===true) return "";
      // Bütün izlər bizim blokun öz yerindədirsə, model bizim yazını göstərib.
      // Blokun arxasında çəkiliş görünürsə, ora bir dəfə örtülür ki, altında
      // mənbə yazısı qalmadığı dəqiq olsun.
      const bizim=e=>iz(e) && Z.ozYeri(Y.sahe(e));
      if (cavab.blok===true && izler.length && izler.every(bizim)) {
        if (blokOrtulu!==false) return "";
        const [x,y,w,h]=Z.OZ;
        qaliq?.([{tip:"basliq",box_2d:[y,x,y+h,x+w].map(v=>Math.round(v*1000)),oz:true}]);
        return "8ulduz.az blokunun arxası təmizlənir";
      }
      izler=izler.filter(e=>!bizim(e));
      // İlk yoxlama nişan gördü, lakin koordinat vermədi. Əlavə ölçü
      // rəddi ləğv etmir. Yalnız yenidən montaj və yeni yoxlama kömək edə bilər.
      if (yenidenOlc && cavab.yad===true && !izler.some(iz)) {
        const prompt=Y.ORTUK_YOXLA+"\nƏvvəlki baxışda yad nişan şübhəsi var. Görünürsə yalnız həmin loqonun, kanal adının, su nişanının və ya mənbə başlığının dəqiq yerini qaliq sahəsində göstər. Müəyyən edilmirsə boş saxla.";
        const olcu=await (opts.sorgu || Y.sorgu)(prompt,kadrlar,{env,fetch:f,log,gemini:opts.gemini,tercume,redaksiya});
        if (olcu?.yad===true && Array.isArray(olcu.qaliq)) {
          const hamisi=olcu.qaliq.slice(0,12);
          // İkinci baxış yalnız saxlanan siyahını göstəribsə, yad iz yoxdur.
          if (hamisi.length && olcu.blok===true && hamisi.every(saxla)) return "";
          izler=hamisi.filter(e=>iz(e) && !saxla(e));
        }
      }
      qaliq?.(izler);
      return "mənbənin loqosu və ya yazısı montajda qalıb";
    }
    if (cavab?.yad === false) return "8ulduz.az başlığı və aşağı blok təsdiqlənmədi";
    // Xidmət cavabsız qalanda yalnız əvvəlcədən baxılmış, yad qrafikası
    // olmayan konkret orijinal və altı yoxlanmış son kadr sübut ola bilər.
    // Modelin mənfi və ya natamam hökmü bu yolla keçmir.
    if (cavab == null && kadrlar.length === 6 && menbe && env?.GITHUB_ACTIONS !== "true") {
      const emr = require("./sahib.cjs").faylEmri(menbe.sec,env);
      if (emr?.saheler?.temiz === true && Array.isArray(emr.saheler.ortuk) && !emr.saheler.ortuk.length &&
          emr.basliq && menbe.sec.title === emr.basliq && MD.hash(menbe.file) === emr.sha256) return "";
    }
    if (cavab != null) return "Kadr cavabı natamamdır";
  } catch (e) { return Y.kadrXetasi(e); }
  finally { if (dir) fs.rmSync(dir,{recursive:true,force:true}); }
  return "mənbə örtüyü yoxlanmadı";
}
module.exports = { ozYazimiz, onbaxis, duzelt, qeyd, temiz, VERSIYA, yoxla, blokVar, bloklarVar };
