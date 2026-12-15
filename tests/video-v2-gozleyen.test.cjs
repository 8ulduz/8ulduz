"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const T = require("../.github/scripts/v2/tesdiq.cjs");
const MV = require("../.github/scripts/v2/movzu.cjs");
const now = Date.parse("2026-12-15T11:00:00Z");
const gozle = x => ({id:x.id, ...T.izler(x), t:now-240000, until:now+600000});
const title = "Bakıda yeni piyada keçidi istifadəyə verilib";

test("təsdiq gözləyən montajın Telegram və Instagram nömrələri sahibin keçidi ilə tutuşdurulur", () => {
  for (const [id, _avtoId] of [["tg-xeber-51","tg-Xeber/51"],["ig-ABcDE","ig-12345"]]) {
    const owner = {id,_avtoId,sahib:true};
    const g = gozle({id:_avtoId});
    assert.equal(T.eyni(g,owner),true);
    assert.equal(T.eyni(gozle(owner),{id:_avtoId}),true);
    assert.equal(T.eyni(gozle(owner),{id:"başqa",_avtoId}),true);
    assert.equal(T.eyni(g,{id:"başqa"}),false);
  }
  assert.equal(T.eyni({id:"123"}, {id:123}),true);
  assert.equal(T.eyni({},{}),false);
});

test("başqa kanalda kodlanmış video və ya eyni danışıq ikinci dəfə bota getmir", () => {
  const iz = n => "v1." + Buffer.from(Array.from({length:360},(_,i) => (i*7)%250+n)).toString("base64url");
  const soz = "Bu gün səhər rayonumuzda mebel sexində yanğın başlayıb və yanğınsöndürənlər hazırda ərazidə işləyirlər";
  const g = gozle({id:"ig-123",hash:"a",goruntuIzi:iz(0),nitqIzi:MV.nitqIzi(soz)});
  const state = {gozle:[g]};
  for (const q of [{hash:"a"},{hash:"b",goruntuIzi:iz(1)},{hash:"c",nitqIzi:MV.nitqIzi("Son xəbər " + soz)}]) {
    const x = {id:"tg-diger/5",...q};
    assert.equal(T.gozleyen(state,now,x),g);
    assert.equal(T.yerVar(state,now,x),false);
    assert.equal(T.gozleyen(state,g.until,x),null);
    assert.equal(T.yerVar(state,g.until,x),true);
  }
  assert.equal(T.yerVar(state,now,{id:"ig-124",hash:"d"}),true);
});

test("məxfi mətn və ünvanı saxlamadan fərqləndirici başlığı tanıyır", () => {
  const x = {id:"ig-123",title:title + " https://example.org/private",text:"şəxsi izah",url:"gizli",tgenc:"şifrə"};
  const g = gozle(x);
  assert.deepEqual(Object.keys(T.izler(x)),["basliqIzi"]);
  assert.deepEqual(T.izler(g),T.izler(x));
  assert.match(g.basliqIzi,/^[a-f0-9]{64}$/);
  assert.equal(T.eyni(g,{id:"x",title:title.toLocaleUpperCase("az").replace(" ","\n")+"!"}),true);
  assert.equal(T.eyni(g,{id:"y",title:title.replace("Bakıda","Gəncədə")}),false);
  for (const ad of ["", "Təcili xəbər", "Sahibin göndərdiyi video"])
    assert.equal(T.eyni(gozle({id:"a",title:ad}),{id:"b",title:ad}),false);
});

test("eyni montaj üzrə təsdiq və təkrar cəhd bitməyincə boş yer yenidən istifadə olunmur", () => {
  for (const extra of [{q:{qerar:"tesdiq"}},{sahib:true,yalnizTikTok:true},{yalnizTikTok:true}]) {
    const g = {...gozle({id:"ig-1",hash:"eyni"}),...extra};
    const state = {gozle:[g]};
    assert.equal(T.yerVar(state,now),true);
    assert.equal(T.gozleyen(state,now,{id:"ig-1"}),g);
    assert.equal(T.yerVar(state,now,{id:"ig-2",hash:"eyni"}),false);
    assert.equal(T.yerVar(state,now,{id:"ig-3",hash:"digər"}),true);
  }
});
