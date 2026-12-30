"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const M = require("../.github/scripts/metn.cjs");
const id = "aa0123456789abcd", summary = "Bakının 23 küçəsində nəqliyyatın hərəkəti çətinləşib.";
const row = { id, summary, title: "Paytaxt yollarında sıxlıq var", source: "Report", imageUrl: "https://report.az/1.jpg" };
const ok = () => false;
const synth = lines => lines.map(job => ({ audio: "AAA=", cues: [[0, job[0]]], lips: [[10, "a"]] }));
const opts = { sahib: rows => rows.map(ok), ses: synth };

test("studiya: tam cümlə, 80 söz, siyahı nömrəsi və yarımçıq mətn", () => {
  assert.deepEqual(M.oxunus(summary + " 1. Bakı yolu; 2."), [summary]);
  assert.deepEqual(M.oxunus(summary + " Son xəbərə görə…"), [summary]);
  assert.deepEqual(M.oxunus(summary + " Bakı " + "yol ".repeat(80) + "açıldı."), [summary]);
  assert.deepEqual(M.oxunus("Bizi izləyin."), []);
});

test("studiya: yalnız açıq xəbər, mətn xülasədən əvvəl, bir oxunuş, yeni mətn və silinmə", t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "studiya-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const run = (o = {}, rows = [row], qadagan = ok) => M.studiya(dir, {rows, qadagan}, Date.now()+30000, {...opts, ...o});
  const files = () => fs.readdirSync(path.join(dir, "studiya"));
  const data = () => JSON.parse(fs.readFileSync(path.join(dir, "aa.json")))[id];
  const full = summary + " Bu barədə məlumat verilib.";
  M.yazFayl(dir, id, { m: full });
  run({sahib: () => null});
  run({sahib: () => [true]});
  run({}, [{...row, lang:"ru"}]);
  run({}, [{...row, category:"prezident"}]);
  run({ses: () => [null]});
  assert.deepEqual(files(), []);
  run({ses: lines => { assert.deepEqual(lines, [[summary, "Bu barədə məlumat verilib."]]); return synth(lines); }});
  assert.deepEqual(files(), [data().efir]);
  run({ses: () => assert.fail("təkrar oxunub")});
  M.yazFayl(dir, id, { m: "Yollar yenidən açılıb." });
  run();
  assert.deepEqual(files(), [data().efir]);
  run({}, [row], () => true);
  assert.deepEqual(files(), []);
  assert.equal(data().efir, undefined);
  assert.equal(data().m, "Yollar yenidən açılıb.");
});

test("studiya: X videosu üçün xülasə, dəyişəndə köhnə səs yoxdur", t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "studiya-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const a = {...row, source:"8ULDUZ", imageUrl:null, xv:{u:"https://video.twimg.com/a.mp4"}};
  const run = () => M.studiya(dir, {rows:[a], qadagan:ok}, Date.now()+30000, opts);
  run();
  const data = () => JSON.parse(fs.readFileSync(path.join(dir,"aa.json")))[id];
  assert.equal(data().x, summary);
  a.summary = "Yarımçıq…";
  run();
  assert.equal(data(), undefined);
});

test("studiya: yalnız hazır oxunuşa düymə, X videosu yalnız öz hostundan", async t => {
  const {clipUrl} = await import("../assets/studiya.js");
  assert.equal(clipUrl({xv:{u:"https://video.twimg.com/a.mp4?tag=3"}}),"https://video.twimg.com/a.mp4?tag=3");
  assert.equal(clipUrl({xv:{u:"https://video.twimg.com.example.org/a.mp4"}}),"");
  const { start } = await import("../assets/metn.js");
  const {document,fetch} = globalThis;
  t.after(()=>Object.assign(globalThis,{document,fetch}));
  globalThis.document = {querySelector:()=>null};
  async function check(efir, qadagan=ok) {
    const state = {};
    globalThis.fetch = async () => ({ok:true, json:async()=>({[id]:{m:summary,efir}})});
    globalThis.document.createElement = () => ({value:""});
    start(state,()=>{},qadagan);
    state.mt(row);
    await new Promise(setImmediate);
    return state.mt(row);
  }
  const file = id+"-1798554747964.json";
  assert.match(await check(file),/data-efir/);
  assert.doesNotMatch(await check(file,()=>true),/data-efir/);
  assert.doesNotMatch(await check("../"+file),/data-efir/);
  assert.doesNotMatch(await check("bb"+file.slice(2)),/data-efir/);
});

test("studiya: poza səs vaxtına bağlıdır, fasilədə ağız bağlanır, görüntüyə işarə fərqlənir", async () => {
  const {pose} = await import("../assets/aparici.js");
  const t={lips:[[1120,"a"]],cues:[[0,"Görüntüdə bu yol görünür."]]};
  assert.deepEqual(pose(1.12,t),pose(1.12,t));
  assert.ok(pose(1.12,t)[0][0] > pose(1.4,t)[0][0]);
  assert.ok(pose(1.12,t)[2][0] < pose(1.12,{...t,cues:[[0,"Qəza olub."]]})[2][0]);
});

test("studiya: hər iki qol işləyir, sümük uzunluğu sabitdir, əl ekrana girmir", async () => {
  const {pose}=await import("../assets/aparici.js");
  const {arms,joints}=await import("../assets/jest.js");
  const t={lips:[[6700,"a"]],cues:[[0,summary],[3676,"Bu barədə məlumat verilib."]]};
  const build=arms(), length=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
  const xs=[],ys=[];
  let previous;
  for(let i=0;i<180;i++){
    const frame=pose(i/25,t);
    for(const side of [-1,1]){
      const {shoulder,elbow,wrist}=joints(side,frame);
      assert.ok(Math.abs(length(shoulder,elbow)-268)<1e-6);
      assert.ok(Math.abs(length(elbow,wrist)-210)<1e-6);
      if(side>0) xs.push(wrist[0]);
      else ys.push(wrist[1]);
    }
    const {vertices,indices}=build(frame);
    if(!i) assert.ok(Math.max(...indices)<vertices.length/7);
    for(let j=0;j<vertices.length;j+=7){
      const x=(vertices[j]+90)/1100;
      assert.ok(x>=0 && x<=1 && .0855+x*.2578<.3442);
    }
    const hand=joints(1,frame).wrist;
    if(previous) assert.ok(length(hand,previous)<55);
    previous=hand;
  }
  assert.ok(Math.max(...xs)-Math.min(...xs)>350);
  assert.ok(Math.max(...ys)-Math.min(...ys)>140);
  assert.ok(pose(1.6,t)[0][3]>.25 && pose(1.6,t)[4][0]>.19);
  assert.ok(Math.abs(pose(3.6,t)[0][3])<.03);
});

test("studiya: uzun oxunuşda jest davam edir, faciə xəbərində təmkinlidir", async () => {
  const {pose}=await import("../assets/aparici.js");
  const {joints}=await import("../assets/jest.js");
  const t={lips:[[12800,"a"]],cues:[[0,summary]]};
  const calm={...t,cues:[[0,"Ağır qəza olub."]]};
  const wrist=(sec,side,news)=>joints(side,pose(sec,news)).wrist;
  assert.ok(wrist(1.7,1,t)[0]-wrist(1.7,1,calm)[0]>260);
  assert.ok(wrist(6.94,-1,calm)[1]-wrist(6.94,-1,t)[1]>60);
  assert.ok(wrist(9.44,1,t)[0]-wrist(8.1,1,t)[0]>60);
});

test("studiya: eyni mətndə səsin vurğusu dəyişəndə jestin vaxtı da dəyişir", async () => {
  const {stresses,score}=await import("../assets/nitq.js");
  const {pose}=await import("../assets/aparici.js");
  const timing={cues:[[0,"Bu yolda hərəkət bərpa olunub."]],lips:[[520,"a"],[712,"m"],[934,"ə"],[3700,"u"]]};
  function reading(at){
    const samples=new Float32Array(4000);
    samples.fill(.6,at+35,at+105);
    const levels=stresses(samples,1000,timing.lips);
    assert.equal(levels[1],0);
    return score(timing,levels);
  }
  const a=reading(520),b=reading(934);
  assert.equal(a.beats[0].at,520);
  assert.equal(b.beats[0].at,934);
  assert.ok(pose(.49,timing,a)[3][1]>pose(.49,timing,b)[3][1]);
  const expected=pose(1.65,timing,a);
  pose(3.5,timing,a);
  assert.deepEqual(pose(1.65,timing,a),expected);
  assert.ok(pose(1.65,timing,score(timing)).flat().every(Number.isFinite));
});

test("studiya: baxış, baş, dirsək və bilək jestə eyni anda çatmır", async () => {
  const {score}=await import("../assets/nitq.js");
  const {pose}=await import("../assets/aparici.js");
  const t={cues:[[0,summary]],lips:[[840,"i"],[1250,"ü"],[3590,"a"]]};
  const plan=score(t);
  const frames=Array.from({length:180},(_,i)=>pose(i/50,t,plan));
  const first=f=>frames.findIndex(f);
  const eyes=first(p=>p[4][3]>.6), head=first(p=>p[0][3]>.15);
  const elbow=first(p=>p[2][2]>.87), wrist=first(p=>p[2][3]>.83);
  assert.ok(eyes>=0 && eyes<head && head<elbow && elbow<wrist);
  const peak=f=>frames.map(f).indexOf(Math.max(...frames.map(f)));
  const lift=peak(p=>p[3][1]), palm=peak(p=>p[3][3]), bend=peak(p=>p[3][5]);
  assert.ok(lift<palm && palm<=bend && (bend-lift)*20>=100);
  const veryShort={lips:[[30,"i"]],cues:[[0,"İki."]]};
  assert.equal(score(veryShort).phrases[0].point,false);
});

test("çəkiliş: ekrana işarə səsə düşür, neytral hissə seçilir, qısa video təkrarlanmır", async () => {
  const {section}=await import("../assets/cekilis.js");
  const plan={frames:new Array(1250),point:4};
  const motion={phrases:[{point:true,pivot:1200}]};
  assert.equal(section(plan,motion,7),2);
  assert.equal(section(plan,{phrases:[]},40),5.7);
  assert.equal(section({...plan,point:0},motion,39),0);
  assert.equal(section(plan,motion,50),0);
  assert.throws(()=>section(plan,motion,51),/Qısa/);
});

test("çəkiliş: sükut, qapalı dodaq, geniş və yuvarlaq saitlər", async () => {
  const {articulation}=await import("../assets/nitq.js");
  assert.deepEqual(articulation(0,[]),[0,0]);
  assert.equal(articulation(0,[[0,"m"],[30,"a"]])[0],0);
  assert.equal(articulation(0,[[0,"a"]])[0],1);
  assert.equal(articulation(0,[[0,"ü"]])[1],1);
  assert.deepEqual(articulation(300,[[0,"ü"]]),[0,0]);
});
