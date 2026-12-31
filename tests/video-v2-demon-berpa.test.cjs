"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const D = require("../.github/scripts/v2/demon.cjs");
const C = require("../.github/scripts/v2/catdir.cjs");

function saat(omur = 1000) {
  let t = 0;
  const ara = [], jurnal = [];
  return {
    env:{VIDEO_V2_OMUR_MS:String(omur)}, indi:()=>t, ara, jurnal,
    log:s=>jurnal.push(s), gozle:async ms=>{ ara.push(ms); t += ms; },
    bir:async()=>{}, montaj:{yarimciq:()=>false,dayandir(){}},
  };
}
test("Dövrələr ardıcıl bərpa olunur, fasilə hədlidir və uğurdan sonra sıfırlanır", async () => {
  const s = saat(0);
  let say = 0, aktiv = 0;
  const v = await D.dovrler({...s, dayan:()=>say>=9, bir:async()=>{
    assert.equal(++aktiv,1);
    await Promise.resolve();
    aktiv--; say++;
    if (say === 7) return {};
    if (say === 8) return {kilidsiz:true};
    throw Error("məxfi məlumat");
  }});
  assert.equal(v.sebeb,"dayandı");
  assert.deepEqual(s.ara,[1000,2000,4000,8000,12000,12000,12000,1000]);
  assert.doesNotMatch(s.jurnal.join(" "),/məxfi/);
});
test("Kilid xətasından sonra eyni vəziyyət yenidən yoxlanır, göndərişə keçilmir", async t=>{
  const H = require("../.github/scripts/v2/hal.cjs");
  const s = saat(3100), state = H.bos();
  const oxu = t.mock.method(H,"oxu",()=>state);
  t.mock.method(H,"yaz",()=>{});
  let say = 0;
  t.mock.method(H,"hazir",async hal=>{
    if (hal !== state) return {ok:false};
    if (++say === 1) throw Error("kilid");
    return {ok:false,sebeb:"bağlıdır"};
  });
  const bagla = t.mock.method(H,"prosesBagla",async()=>[]);
  const v = await D.dovrler({...s,bir:null,env:{...s.env,GITHUB_ACTIONS:"true",VIDEO_V2_VARIS:"0"}});
  assert.equal(v.sebeb,"varis bağlıdır");
  assert.equal(oxu.mock.callCount(),1);
  assert.equal(say,3);
  assert.equal(bagla.mock.callCount(),0);
  assert.deepEqual(s.ara,[1000,2000,100]);
});
test("Ömrün sonu uğursuz dövrəni kəsir, açıq 429 cavabından sonra varis gözləyib başlayır", async () => {
  const s = saat(1150);
  let say = 0;
  const v = await D.dovrler({...s, env:{...s.env,GITHUB_TOKEN:"test"},
    bir:async()=>{throw Error("test");},
    fetch:async (_,o)=>{
      assert.ok(o.signal instanceof AbortSignal);
      return ++say === 1 ? {status:429,headers:{get:()=>"3"}} : {status:204};
    }});
  assert.equal(v.ok,true);
  assert.deepEqual(s.ara,[1000,150,3000]);
  assert.equal(say,2);
});
test("Varisin qəti rəddi və uzun gözləmə dayandırılır, sürət həddi ən çox üç dəfə yoxlanılır", async()=>{
  for (const [r,n] of [[{status:429},3],[{status:403},1],[{status:429,ara:60000},1]]) {
    const s = saat();
    let say = 0;
    const v = await D.dovrler({...s,varis:async()=>{say++;return {ok:false,...r};}});
    assert.equal(v.ok,false);
    assert.equal(say,n);
    assert.ok(s.indi() <= 7000);
  }
});
test("Yeni kodda naməlum POST cari dövrələri saxlamır, ömrün sonunda da təkrarlanmır", async()=>{
  for (const cavab of [null,{ok:false,status:503},{ok:false,status:408}]) {
    const s = saat(26000);
    let say = 0, dovr = 0;
    const v = await D.dovrler({...s,bir:async yenile=>{dovr++;yenile();},
      varis:async()=>{say++;if (!cavab) throw Error("məxfi məlumat");return cavab;}});
    assert.equal(say,1);
    assert.equal(dovr,3);
    assert.equal(v.ok,false);
    assert.doesNotMatch(s.jurnal.join(" "),/məxfi/);
  }
});
test("Keçiddə gecikən hesab digər hesabı və xəbər seçimini saxlamır", async()=>{
  const s = saat(90000), iz = [];
  let ac, dovr = 0;
  const cavab = new Promise(r=>{ac=r;});
  const v = await D.dovrler({...s, bir:async yenile=>{
    yenile();
    iz.push(++dovr);
    if (dovr===1) {
      void C.hesab("instagram",{},async()=>{await cavab;iz.push("qəbz");});
      void C.hesab("instagram",{},async()=>{iz.push("ikinci");});
    }
    if (dovr===2) await C.hesab("facebook",{},async()=>{iz.push("ayrı");});
  },gozle:async ms=>{
    await s.gozle(ms);
    if (dovr===2) { ac(); await C.bitir(); }
  },varis:async()=>{iz.push("keçid");return {ok:true};}});
  assert.equal(v.ok,true);
  assert.deepEqual(iz,[1,2,"ayrı","qəbz","ikinci","keçid"]);
  assert.deepEqual(s.ara,[12000,12000]);
});
test("Hər seçimdə açılan fon sorğusu keçidi növbəti dövrəyə qədər gecikdirir", async()=>{
  const s = saat(90000);
  let ac, say = 0, varis = 0;
  await D.dovrler({...s, bir:async yenile=>{
    say++; yenile();
    C.fon(s,"yoxla",()=>new Promise(r=>{ac=r;}),s.log);
  },gozle:async ms=>{
    await s.gozle(ms);
    ac(); await C.bitir();
  },varis:async()=>{varis++;return {ok:true};}});
  assert.equal(say,1);
  assert.equal(varis,1);
  assert.deepEqual(s.ara,[12000]);
});
test("Keçid həddində də hesabın son cavabı yazılmadan varis başlamır", async()=>{
  const s = saat(1800000), iz = [];
  let ac, say = 0;
  const cavab = new Promise(r=>{ac=r;});
  const v = await D.dovrler({...s,bir:async yenile=>{
    say++; yenile();
    if (say===1) void C.hesab("telegram",{},async()=>{await cavab;iz.push("qəbz");});
    if (say===21) setImmediate(ac);
  },gozle:async()=>s.gozle(60000),varis:async()=>{iz.push("keçid");return {ok:true};}});
  assert.equal(v.ok,true);
  assert.equal(say,21);
  assert.deepEqual(iz,["qəbz","keçid"]);
  assert.equal(C.yarimciq(),false);
});
test("Hesab xətası bitən işi açıq saxlamır",async()=>{
  await assert.rejects(C.hesab("facebook",{},async()=>{throw Error("test");}),/test/);
  assert.equal(C.yarimciq(),false);
});
test("Məzmun qaydaları dəyişəndə yeni kod siqnalı verilir", async()=>{
  let yollar = [], siqnal = 0;
  const env = {GITHUB_ACTIONS:"true",GITHUB_REPOSITORY:"8ulduz/8ulduz",GITHUB_REF:"refs/heads/main"};
  await D.lentYenile(env,60000,async(_,args)=>{
    if (args[0] === "diff") {
      yollar = args;
      return {stdout:".github/scripts/video-blok.cjs"};
    }
  },()=>siqnal++);
  for (const ad of ["blok","turkiye","tekrar"]) assert.ok(yollar.includes(`.github/scripts/video-${ad}.cjs`));
  assert.equal(siqnal,1);
});
test("Dayanma siqnalı gözləməni və varis sorğusunu bağlayır", async()=>{
  for (const post of [false,true]) {
    const s = saat(), c = new AbortController();
    let say = 0;
    const v = await D.dovrler({...s,env:{...s.env,GITHUB_TOKEN:"test"},signal:c.signal,
      gozle:async ms=>{if (ms===2000) c.abort();await s.gozle(ms);},
      fetch:async(_,o)=>{
        say++;
        if (!post) return {status:429};
        c.abort();o.signal.throwIfAborted();
      }});
    assert.equal(say,1);
    assert.equal(v.sebeb,"dayandı");
  }
});
test("Kilid yalnız düzgün cavabdan sonra açılır, naməlum vəziyyət və dayanma paralel demon açmır", async()=>{
  const env = {GITHUB_ACTIONS:"true",GITHUB_TOKEN:"test",GITHUB_RUN_ID:"9"};
  const s = saat();
  let say = 0;
  assert.notEqual(await D.kohneBitene(env,async()=>{
    if (++say===1) throw Error("test");
    return {ok:true,json:async()=>({workflow_runs:[{id:say===2?8:9}]})};
  },s),false);
  assert.deepEqual(s.ara,[1000,5000,4000]);
  const x = saat();
  assert.equal(await D.kohneBitene(env,async()=>({ok:true,json:async()=>({total_count:2,workflow_runs:[]})}),x),false);
  assert.deepEqual(x.ara,[1000,2000,4000]);
  const c = new AbortController();
  assert.equal(await D.kohneBitene(env,async(_,o)=>{
    c.abort();o.signal.throwIfAborted();
  },{signal:c.signal,gozle:assert.fail}),false);
});
