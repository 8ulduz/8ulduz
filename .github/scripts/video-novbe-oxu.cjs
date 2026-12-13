"use strict";
const {zipFayl,yukle} = require("./video-paket-oxu.cjs");
const A = require("./video-axin.cjs");

// Qısa müddətli seçim qeydi. Telegram nömrəsi, link, mənbə mətni və xam xətalar buraya düşmür.
const sahələr = new Set(["t","n","s","p","run","nets","baxis","bizim","qati","addim","texniki","tr","tk"]);
function sade(e) {
  const out={};
  for (const k of sahələr) if (["number","string","boolean"].includes(typeof e[k])) out[k]=e[k];
  if(e.gec)out.gec=true;
  if(e.trSebeb)out.trSebeb=true;
  out.izah=e.izah || A.sebebOf(e.sebeb || e.gec);
  return out;
}
const idOk=id=>/^(?:\d+|(?:tg|ig)-[\w.-]+)$/.test(id);
function nusxe(state,run,t=Date.now()) {
  const sq=Object.fromEntries(Object.entries(state.sq||{}).filter(([id,e])=>idOk(id)&&e).map(([id,e])=>[id,sade(e)]));
  return {run:String(run),t,sq};
}
function birlesdir(sq, d) {
  for (const {p,v} of d.state||[]) {
    if(Array.isArray(p)&&p.length===1&&p[0]==="sq"&&v&&typeof v==="object"){
      birlesdir(sq,{run:d.run,state:Object.entries(v).map(([id,x])=>({p:["sq",id],v:x}))});continue;
    }
    if(!Array.isArray(p)||p[0]!=="sq"||!idOk(p[1])||![2,3].includes(p.length))continue;
    const e=sq[p[1]] ||= {};
    if (p.length===2 && v && typeof v==="object") {
      birlesdir(sq,{run:d.run,state:Object.entries(v).map(([k,x])=>({p:[...p,k],v:x}))});
      continue;
    }
    const k=p[2];
    if(!sahələr.has(k)&&!["izah","gec","sebeb","trSebeb"].includes(k))continue;
    if(e.s && k!=="nets")continue;
    if(Number(e.run)>Number(d.run) && k!=="s" && k!=="nets")continue;
    if(k==="nets" && v)e.nets=[...new Set([e.nets,v].filter(Boolean).join("+").split("+"))].join("+");
    else if(["string","number","boolean"].includes(typeof v)) e[k]=v;
    if(e.s)e.p=0;
  }
}
// Bot yalnız sahib müraciət etdikdə oxuyur. İmzalanmış endirməyə GitHub açarı ötürülmür.
async function oxu(ctx,yerli) {
  const env=ctx.env, repo=env.GITHUB_REPOSITORY;
  if(!env.GH_TOKEN || repo!=="8ulduz/8ulduz" || env.GITHUB_REF!=="refs/heads/main")return null;
  const now=ctx.now();
  if(ctx.sonOxu && now-ctx.sonOxu<12000 && ctx.oxunan)return ctx.oxunan;
  const signal=AbortSignal.timeout(7000);
  const f=(url,o={})=>ctx.fetch(url,{...o,signal});
  const base="https://api.github.com/repos/"+repo+"/actions/";
  async function get(p) {
    const r=await f(base+p,{headers:{authorization:"Bearer "+env.GH_TOKEN,accept:"application/vnd.github+json"}});
    if(!r.ok)throw Error("GitHub "+r.status);
    return r.json();
  }
  async function siyahi(name) {
    const q=await get("artifacts?name="+name+"&per_page=20");
    return q.artifacts.filter(a=>a.name===name && !a.expired && a.workflow_run?.head_branch==="main" &&
      a.workflow_run.head_repository_id===a.workflow_run.repository_id && a.size_in_bytes<2000000 && /^\d+$/.test(a.id))
      .sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at));
  }
  async function fayl(a,name) {
    const zip=await yukle(env,f,base+"artifacts/"+a.id+"/zip");
    const d=JSON.parse(zipFayl(zip,name));
    if(!d || String(d.run)!==String(a.workflow_run.id))throw Error("iş nömrəsi fərqlidir");
    return d;
  }
  const [[son],list]=await Promise.all([siyahi("video-novbe"),siyahi("video-durum")]);
  const sq=structuredClone(yerli);
  if(!son)return null;
  const snap=await fayl(son,"novbe.json");
  for(const [id,e] of Object.entries(snap.sq)) {
    if(!idOk(id)||sq[id]?.s||(!e.s && Number(sq[id]?.t)>Number(e.t)))continue;
    sq[id]={...e,...(sq[id]?.t===e.t && sq[id]?.sebeb ? {sebeb:sq[id].sebeb}:{})};
  }
  // Son seçimin yaddaşa yazılması ilə paralel bitən işləri də götür.
  const ds=list.filter(a=>Date.parse(a.created_at)>=snap.t-120000).slice(0,8).reverse();
  let natamam=false;
  const results=await Promise.allSettled(ds.map(a=>fayl(a,"ferq.json")));
  for(const d of results) {
    if(d.status==="fulfilled")birlesdir(sq,d.value);else natamam=true;
  }
  await Promise.all(Object.values(sq).filter(e=>!e.s&&!e.baxis&&/^\d+$/.test(e.run) && (e.p>0 || (!e.addim && e.n && now/1000-e.t<86400))).sort((a,b)=>Number(b.p>0)-Number(a.p>0)||b.t-a.t).slice(0,5).map(async e=>{
    try {
      const {jobs}=await get("runs/"+e.run+"/jobs?per_page=25");
      e.canli=A.isHali(jobs);
      if(!e.p){
        if(e.canli?.includes("tamamlanmadı")) e.izah=e.canli.split(".")[0]+".";
        return;
      }
      if(!e.canli && jobs?.length && jobs.every(j=>j.status==="completed"))e.canli="İş bitib. Yekun nəticə növbəyə yazılır.";
    } catch {natamam=true;}
  }));
  ctx.sonOxu=now;
  return ctx.oxunan={sq,t:snap.t,natamam};
}
module.exports={oxu,birlesdir,nusxe};
if(require.main===module) {
  const fs=require("node:fs");
  const state=JSON.parse(fs.readFileSync(".sosial-video/state.json","utf8"));
  fs.writeFileSync("novbe.json",JSON.stringify(nusxe(state,process.env.GITHUB_RUN_ID)));
}
