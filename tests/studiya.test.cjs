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
