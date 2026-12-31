"use strict";
const test=require("node:test"), assert=require("node:assert/strict");
const T=require("../.github/scripts/tixac.cjs"), P=require("../.github/scripts/tixac-paylas.cjs");
const now=Date.parse("2026-12-31T04:25:00Z"), min=60000;
function scenario(mode="normal") {
  let night=0,live=0;
  const ticks=[],quietCache={},logs=[];
  async function fetchFn(url) {
    const u=new URL(url), depart=u.searchParams.get("depart_at");
    const stops=u.pathname.split("/").at(-1).split(";").map(p=>p.split(",").map(Number));
    const name=T.WATCH[0];
    if (depart) {
      night++;ticks.push(depart);
      if (mode==="fail") throw Error(url);
      if (mode==="snap") stops[1][0]+=.012;
    } else live++;
    const pt=[[49.8,40.4],[49.81,40.4],[49.82,40.4]];
    if (mode==="shape" && depart) pt[1][1]+=.001;
    const duration=depart ? 900 : mode==="quick" ? 885 : mode==="long" ? 5550 : 4500;
    const step={name,geometry:{coordinates:pt},duration:depart?600:1800,duration_typical:1680};
    const leg={steps:[step],annotation:{distance:[700,700],congestion:["heavy","severe"]}};
    if (!depart && mode==="split") {
      leg.steps=[pt.slice(0,2),pt.slice(1)].map(coordinates=>({...step,geometry:{coordinates},duration:900,duration_typical:840}));
    }
    if (depart && mode==="straight") {
      step.geometry.coordinates=[pt[0],pt[2]];
      leg.annotation={distance:[1400],congestion:["low"]};
    }
    if (depart && mode==="reverse") pt.reverse();
    if (depart && mode==="parallel") for (const p of pt) p[1]+=.00004;
    if (depart && mode==="length") leg.annotation.distance[0]+=8;
    if (!depart && mode==="arrival") leg.steps.push({name,geometry:{coordinates:[pt[2],pt[2]]},
      maneuver:{type:"arrive"},duration:0,distance:0});
    if (!depart && mode==="missing") step.duration=0;
    const r={duration,duration_typical:4380,distance:1400,legs:[leg]};
    return {ok:true,json:async()=>({code:"Ok",waypoints:stops.map(location=>({location})),routes:[r]})};
  }
  const run=(time=now,prev={})=>T.run({now:time,prev,token:"dummy_test_key",fetchFn,quietCache,log:l=>logs.push(l)});
  return {run,stats:()=>({night,live}),quietCache,ticks,logs};
}
test("Tıxaclı saatın adi vaxtı və sakit saatın vaxtı ayrı hesablanır, fərq 60 dəqiqəyə çata bilir",async()=>{
  const s=scenario(), d=await s.run();
  assert.deepEqual(s.stats(),{night:35,live:35});
  assert.ok(s.ticks.every(t=>t==="2027-01-06T23:30:00Z"));
  const route=d.routes[0], street=d.streets[0];
  assert.equal(route.delayMin,60);
  assert.equal(route.extra,2);
  assert.equal(street.delayMin,20);
  assert.equal(street.extra,2);
  assert.equal(street.travelSec,1800);
  assert.equal(d.watchTravel[street.name].delayMin,20);
  assert.ok(d.events.some(e=>e.text.includes("03:30") && e.text.includes("20 dəq")));
  const snap=T.snapshot(d,now);
  assert.equal(snap.dir,"in");
  assert.deepEqual(snap.times.simal,[4500,4380,900]);
  assert.equal(d.used,70);
  assert.equal(d.quietUsed,35);
  assert.doesNotMatch(JSON.stringify([d,s.logs,s.quietCache]),/dummy_test_key/);
  const post={t:now,main:street,others:[]};
  assert.match(P.metn(post,"facebook"),/03:30.*20 dəq/);
  assert.match(P.kartHtml(post,d),/\+20 dəq/);
  assert.doesNotMatch(P.metn({...post,main:{...street,quietSec:null}},"telegram"),/20 dəq|2 dəq/);
});
test("Küçə həndəsəsi, üç nöqtə və istiqamət düzgün tutuşdurulur",async()=>{
  const a=await scenario("shape").run();
  assert.equal(a.streets[0].delayMin,null);
  assert.equal(a.routes[0].delayMin,60);
  const b=await scenario("snap").run();
  assert.equal(b.routes[0].delayMin,null);
  assert.equal(b.routes[0].travelSec,4500);
  assert.equal(b.streets[0].quietSec,null);
  const c=await scenario("quick").run();
  assert.equal(c.routes[0].delayMin,0);
  const d=await scenario("long").run();
  assert.equal(d.routes[0].delayMin,78);
});
test("Əvvəlki addım izli proqnoz əlavə sorğusuz işləyir",async()=>{
  const s=scenario(), d=await s.run();
  const parts=[[[49.8,40.4],[49.81,40.4],[49.82,40.4]]];
  const old=require("node:crypto").createHash("sha256").update(JSON.stringify([T.WATCH[0],parts])).digest("hex").slice(0,24);
  for (const ref of Object.values(s.quietCache.records)) {
    assert.equal(ref.parts[old],undefined);
    ref.parts={[old]:[600,1400]};
  }
  const next=await s.run(now+6*min,d);
  assert.equal(next.watchTravel[T.WATCH[0]].delayMin,20);
  assert.deepEqual(s.stats(),{night:35,live:70});
});
test("Eyni küçənin fərqli addımlara bölünməsi, ara nöqtəsi və sıfır metrlik çatma vaxtı dəyişmir",async()=>{
  for (const mode of ["split","straight","arrival"]) {
    const s=scenario(mode),d=await s.run(),r=d.watchTravel[T.WATCH[0]];
    assert.equal(r.travelSec,1800,mode);
    assert.equal(r.normalSec,1680,mode);
    assert.equal(r.quietSec,600,mode);
    assert.equal(r.partM,1400,mode);
    assert.equal(r.delayMin,20,mode);
    const next=await s.run(now+6*min,d);
    assert.equal(next.streets[0].delayMin,20,mode);
    assert.deepEqual(s.stats(),{night:35,live:70});
  }
});
test("Əks istiqamət, paralel yol, fərqli məsafə və çatışmayan vaxt müqayisədən çıxır",async()=>{
  for (const mode of ["reverse","parallel","length","missing"]) {
    const d=await scenario(mode).run();
    assert.equal(d.watchTravel[T.WATCH[0]].delayMin,null,mode);
    assert.equal(d.streets[0].delayMin,null,mode);
    assert.equal(d.routes[0].delayMin,60,mode);
  }
});
test("03:30 bazası eyni gündə yenidən alınmır, istiqamət və gün dəyişəndə yenilənir",async()=>{
  const s=scenario(),a=await s.run(),b=await s.run(now+6*min,a);
  assert.equal(b.routes[0].delayMin,60);
  assert.deepEqual(s.stats(),{night:35,live:70});
  assert.equal(b.used,105);
  const c=await s.run(now+9*3600e3,b);
  assert.equal(c.routes[0].way,"Tbilisi prospekti → 20 Yanvar → Bakı–Sumqayıt yolu");
  assert.equal(c.routes.find(r=>r.id==="azadliq").way,"Azadlıq prospekti → cənub");
  assert.equal(c.quietUsed,70);
  assert.equal(c.used,175);
  assert.deepEqual(s.stats(),{night:70,live:105});
  const d=await s.run(now+86400e3,c);
  assert.equal(d.used,70);
  assert.equal(d.quietUsed,35);
});
test("Gecə sorğusu alınmasa canlı ölçü və gündəlik limit qorunur, boş cavab sıfır dəqiqə sayılmır",async()=>{
  const s=scenario("fail"), a=await s.run(),b=await s.run(now+6*min,a);
  assert.deepEqual(s.stats(),{night:35,live:70});
  assert.equal(b.routes.length,35);
  assert.equal(b.routes[0].delayMin,null);
  assert.equal(b.routes[0].extra,2);
  assert.equal(b.streets[0].travelSec,1800);
  assert.doesNotMatch(JSON.stringify(s.logs),/dummy_test_key/);
  const c=await s.run(now+21*min,b);
  assert.equal(c.quietUsed,42);
  const d=await s.run(now+27*min,{...c,quietUsed:84});
  assert.deepEqual(s.stats(),{night:42,live:140});
  const capped=await s.run(now+33*min,{...d,used:T.DAILY_CAP-35,quietUsed:42});
  assert.equal(capped.used,T.DAILY_CAP);
  assert.deepEqual(s.stats(),{night:42,live:175});
  assert.ok((78*35+84)*31<90000);
});
