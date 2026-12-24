"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const Q = require("../.github/scripts/v2/qayda.cjs");
const M = require("../.github/scripts/v2/menbe.cjs");
const now = Date.parse("2026-12-15T10:00:00Z");
const row = (title, age=0) => ({ title, id:"tg-"+age, nov:"tg", m:"xeber", source:age?"A":"B", publishedAt:new Date(now-age).toISOString() });
const sitat = 'İlham Əliyev: "Tramp sülh inşaatçısıdır"';
const basqa = "Tramp Putinə qapı açdı, Cənubi Afrikanı kənarda qoydu - İlham Əliyev isə Mayamidədir...";
test("Yalnız şəxs adları üst-üstə düşəndə ayrı hadisənin vaxtı sitata keçmir",()=>{
  for (const [a,b] of [["🇦🇿🇦🇿🇦🇿 "+sitat,basqa],[sitat,basqa],[basqa,sitat],["Aydın Məmmədov: «Ronaldo klubu dəyişəcək»","Ronaldo yarışdan çəkildi, Aydın Məmmədov Fransaya getdi"]]) {
    assert.equal(Q.eyniBasliq(a,b),false);
    const fresh = row(a), old = row(b,600000);
    assert.equal(Q.ilkVaxt(fresh,now,now,[old]),now);
    assert.deepEqual(M.secSira([old,fresh],now),[fresh,old]);
  }
});
test("Sitatda natiqin adı, mənbə, durğu və yazılış dəyişəndə əvvəlki dərc vaxtı qalır",()=>{
  for (const t of ['İlham Əliyev: "İndi Prezident Tramp sülh qurucusudur"',"“Tramp sülh qurucusudur”","İ. Əliyev – Tramp sülh inşaatçısıdır!"]) {
    const fresh = row(sitat), old = row(t,360000);
    assert.equal(Q.eyniBasliq(sitat,t),true);
    assert.equal(Q.eyniBasliq(t,sitat),true);
    assert.equal(Q.ilkVaxt(fresh,now,now,[old,row(basqa,600000)]),now-360000);
    assert.deepEqual(M.secSira([fresh,old],now),[old]);
  }
});

test("Başlıqda təkrarlanan söz ayrı hadisənin vaxtını dəyişmir",()=>{
  const fresh=row("Bakıda sərgi açıldı, Bakıda festivala hazırlıq başladı");
  const old=row("Bakıda yollar bağlandı",600000);
  for (const [a,b] of [[fresh,old],[old,fresh]]) {
    assert.equal(Q.eyniBasliq(a.title,b.title),false);
    assert.equal(M.eyniHadise(a,b),false);
    assert.equal(Q.ilkVaxt(a,now,now,[b]),Date.parse(a.publishedAt));
    assert.deepEqual(M.secSira([a,b],now),[fresh,old]);
  }
  const same=row("Bakıda sərgi açıldı, festivala hazırlıq başladı",600000);
  assert.equal(Q.ilkVaxt(fresh,now,now,[same]),now-600000);
  assert.deepEqual(M.secSira([fresh,same],now),[same]);
});
