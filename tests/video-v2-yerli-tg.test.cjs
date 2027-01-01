"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const VK = require("../.github/scripts/video-kanal.cjs");
const esas = require("../.github/video-kanal.json");
const yerli = require("../.github/video-yerli-tg.json");

test("Əlavə yerli kanallar əsas siyahını, o cümlədən söndürülmüş hesabları təkrarlamır", () => {
  const adlar = new Set(esas.telegram.map(m => m.kanal.toLowerCase()));
  assert.ok(yerli.telegram.length > 0);
  for (const m of yerli.telegram) {
    assert.match(m.kanal, /^[a-zA-Z][a-zA-Z0-9_]{4,31}$/);
    const k = m.kanal.toLowerCase();
    assert.ok(!adlar.has(k), m.kanal);
    adlar.add(k);
    assert.ok(m.ad.trim() && m.basliq.trim());
    const host = new URL(m.sayt).hostname;
    assert.equal(m.sayt, "https://" + host + "/");
    assert.equal(VK.muxalifet([m.ad, m.kanal, m.basliq, host]), "", m.kanal);
    assert.ok(m.yoxlama.includes("t.me/" + m.kanal) || m.yoxlama.includes("t.me/s/" + m.kanal), m.ad);
  }
});

test("Kataloqda yoxlama vaxtına yaxın hər kanalın öz MP4 nümunəsi göstərilib", () => {
  const gun = 86400000;
  const son = Date.parse(yerli.yoxlanib + "T00:00:00Z") + gun;
  for (const m of yerli.telegram) {
    assert.match(m.numune, new RegExp("^" + m.kanal + "/[1-9][0-9]*$"));
    const yas = son - Date.parse(m.sonVideo);
    assert.ok(yas > 0 && yas <= 30 * gun, m.numune);
    assert.ok(Number.isSafeInteger(m.bayt) && m.bayt > 10000 && m.bayt < 40000000, m.numune);
  }
});

test("Əlavə Telegram və Instagram kanalları saytın icazəli domeni ilə uyğun gəlir",()=>{
  const A=require("../.github/scripts/v2/yerli-axin.cjs"), policy=VK.qayda();
  assert.equal(A.telegram([]).length,yerli.telegram.length);
  assert.equal(A.instagram([]).length,yerli.instagram.length);
  for (const m of [...yerli.telegram,...yerli.instagram]) {
    const host=new URL(m.sayt).hostname;
    assert.ok(policy.azSources[m.ad]?.includes(host),m.ad);
    assert.ok(!policy.blockedHosts.some(b=>host===b||host.endsWith("."+b)),m.ad);
  }
  const adlar=new Set(esas.instagram.map(m=>m.hesab.toLowerCase()));
  for (const m of A.instagram([])) {
    const k=m.hesab.toLowerCase();
    assert.ok(!adlar.has(k),k);
    adlar.add(k);
    assert.ok(m.yoxlama.includes("instagram.com/"+m.hesab));
    assert.equal(m.elaveYerli,true);
    assert.equal(m.fayl,null);
    const off={hesab:k.toUpperCase(),aktiv:false};
    assert.deepEqual(A.instagram([off]).filter(a=>a.hesab.toLowerCase()===k),[off]);
  }
  for(const k of ["shimal.news","cenublu.az","sumqayit24.az","kanal_s_official","naxcivanxeberleri.az"])assert.ok(adlar.has(k),k);
});
test("Təsdiqli kanala başqa yerdən yönləndirilən fayl həmin kanalın orijinalı deyil",()=>{
  const M=require("../.github/scripts/v2/menbe.cjs");
  const m=yerli.telegram.find(a=>a.kanal==="azerbaycanfhn");
  const p={post:m.numune,at:Date.parse(m.sonVideo),link:"https://t.me/"+m.numune,video:"https://cdn4.telesco.pe/file/example",text:"Sumqayıtda xilasetmə təlimi keçirilib"};
  assert.equal(M.tgAday(p,m,{}).source,m.ad);
  assert.equal(M.tgAday({...p,fwd:{kanal:"başqası"}},m,{}),null);
});
