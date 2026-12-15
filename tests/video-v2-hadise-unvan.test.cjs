"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const Q = require("../.github/scripts/v2/qayda.cjs");
const M = require("../.github/scripts/v2/menbe.cjs");
const H = require("../.github/scripts/v2/hal.cjs");
const now = Date.parse("2026-12-15T10:00:00Z");
const row = (title,age=0) => ({id:"tg-"+age, title, nov:"tg", m:"xeber", hash:"file-"+age,
  publishedAt:new Date(now-age).toISOString()});
const history = x => {
  const state=H.bos();
  H.qeydPost(state,x,Date.parse(x.publishedAt),["instagram"]);
  return state;
};
function ayridir(a,b) {
  const old=row(a,600000), fresh=row(b);
  assert.equal(Q.ferqliHadise(a,b),true);
  assert.equal(Q.ferqliHadise(b,a),true);
  assert.equal(Q.eyniBasliq(a,b),false);
  assert.deepEqual(M.secSira([old,fresh],now),[fresh,old]);
  assert.equal(Q.ilkVaxt(fresh,now,now,[old]),now);
  assert.match(Q.tekrar({...fresh,hash:old.hash},history(old),now),/eyni media hash/);
}
test("Eyni şəhərdə xəbər başlığı oxşar olsa da dəqiq küçələr və prospektlər ayrılır",()=>{
  for (const [a,b] of [["Xətai prospektində","Azadlıq prospektində"],["Nizami küçəsində","Füzuli küçəsində"],
    ["28 May küçəsində","Səməd Vurğun küçəsində"]]) {
    const title=street=>"Bakıda "+street+" avtomobil qəzası baş verib";
    ayridir(title(a),title(b));
    assert.equal(Q.tekrar(row(title(b)),history(row(title(a),600000)),now),"");
  }
});
test("Kəsişmə, ünvanı dəqiqləşməyən xəbər və eyni küçənin başqa yazılışı istisna açmır",()=>{
  const old=row("Bakıda Nizami küçəsində avtomobil qəzası baş verib",600000);
  for (const ad of ["NİZAMİ KÜÇƏSİNDƏ","Nizami küçəsinin yaxınlığında","həmin küçədə",
    "Nizami küçəsi ilə Füzuli küçəsinin kəsişməsində","Füzuli küçəsinin kəsişməsində"]) {
    const fresh=row("Bakıda "+ad+" avtomobil qəzası baş verib");
    assert.equal(Q.ferqliHadise(old.title,fresh.title),false,ad);
    assert.equal(Q.ilkVaxt(fresh,now,now,[old]),Date.parse(old.publishedAt),ad);
    assert.deepEqual(M.secSira([old,fresh],now),[old],ad);
    assert.match(Q.tekrar(fresh,history(old),now),/eyni hadisə/);
  }
});
test("Rəsmi ziyafət və məzar ziyarəti ayrı tədbirlərdir, prezident mövzusu üzrə fasilə qalır",()=>{
  const bas = "Prezident İlham Əliyev və birinci xanım Mehriban Əliyeva ";
  const a = bas+"rəsmi şam yeməyində iştirak ediblər";
  const b = bas+"Ümummilli Lider Heydər Əliyevin məzarını ziyarət ediblər";
  ayridir(a,b);
  assert.match(Q.tekrar(row(b),history(row(a,600000)),now),/5 başqa Azərbaycan xəbəri/);
  for (const text of [a+" - FOTO",bas+"rəsmi şam yeməyinə qatılıblar",
    bas+"rəsmi görüşdə iştirak ediblər",b+" və rəsmi şam yeməyində iştirak ediblər"]) {
    assert.equal(Q.ferqliHadise(a,text),false);
    assert.equal(Q.ilkVaxt(row(text),now,now,[row(a,600000)]),now-600000);
  }
});
