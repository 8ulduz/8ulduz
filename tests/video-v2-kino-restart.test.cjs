"use strict";
const test=require("node:test"), assert=require("node:assert/strict");
const {EventEmitter}=require("node:events");
const M=require("../.github/scripts/v2/montaj.cjs");
const H=require("../.github/scripts/v2/hal.cjs");
const S=require("../.github/scripts/v2/sahne.cjs");
const now=Date.parse("2026-12-31T08:00:00Z"), min=60000;
const env={KINO_VIDEO:"1",VIDEO_V2_MONTAJ:"1"};
const id="tg-kulis_az/123";
const klip={id,kanal:"kulis_az",film:"Qatarda",kino:true,tamasa:true,nov:"tg",m:"kino",
  _tgSahne:true,_kataloq:"a".repeat(64),url:"https://example.invalid/signed"};
const kopya=x=>JSON.parse(JSON.stringify(x));
function qur(t) {
  t.mock.method(require("node:fs"),"mkdirSync",()=>{});
  t.after(()=>M.dayandir());
  const basla=(state,x=klip,vaxt=now)=>{
    const c=new EventEmitter();
    c.send=()=>{};
    M.hazirla([x],{state,now:vaxt,dir:".",env,log:()=>{},baslat:()=>c});
    assert.ok(M.isler.has("kino"));
    return c;
  };
  return basla;
}

test("İşçi montajda və ya Meta növbəsində dəyişsə yalnız tamaşanın postu bir dəfə yenidən yoxlanır",t=>{
  const basla=qur(t);
  for (const hazir of [false,true]) {
    const state={...H.bos(),kinoEhtiyat:id};
    const c=basla(state);
    assert.equal(state.kinoEhtiyat,undefined);
    c.emit("message",hazir ? {hazir:{sec:{...klip,dil:"az"}}} : {addim:"ffmpeg"});
    if (hazir) M.hazirla([],{state,now:now+min,env,dir:".",log:()=>{},blok:true});
    assert.deepEqual(state.kinoKecid,{id,t:now});
    assert.equal(M.kinoQaytar(state,now+min),"");
    const yeni=kopya(state);
    M.dayandir();
    assert.equal(M.kinoQaytar(yeni,now+min),id);
    M.kinoQayitdi(yeni,"tg-kulis_az/124",now+min);
    assert.equal(M.kinoQaytar(yeni,now+min),id);
    M.kinoQayitdi(yeni,id,now+min);
    assert.equal(M.kinoQaytar(yeni,now+min),"");
    basla(yeni,klip,now+2*min);
    M.dayandir();
    assert.equal(M.kinoQaytar(kopya(yeni),now+3*min),"");
    assert.deepEqual(yeni.posted,[]);
  }
});

test("Göndərilmiş, rezerv edilmiş, qeyri-müəyyən, rədd edilmiş və köhnə post bərpa edilmir",t=>{
  const state=H.bos();
  qur(t)(state);
  M.dayandir();
  for (const extra of [
    {posted:[{id,nets:["instagram"]}]},{posted:[{id,proses:true}]},
    {posted:[{id,cehdVaxt:{facebook:now}}]},{evvel:[{id}]},{kino:[{id}]},
    {posted:[{id:"digər",_avtoId:id}]},{emn:{[id]:"blok"}},{cehd:{[id]:1}},
    {baxildi:{[id]:now+min}},{kinoKecid:{id:"https://example.invalid",t:now}},
    {montaj:{kino:{...state.montaj.kino,xeta:"redd"}}},{kinoKecid:{id,t:now-min}}
  ]) {
    const yeni={...kopya(state),...extra};
    assert.equal(M.kinoQaytar(yeni,now+min),"");
    assert.equal(yeni.kinoKecid,undefined);
  }
  assert.equal(M.kinoQaytar(kopya(state),now+86400e3),"");
  assert.equal(M.kinoQaytar(kopya(state),now-1),"");
});

test("Montaj rəddi dərhal, hazır video isə göndərişə keçən kimi bərpa siyahısından çıxır",t=>{
  const basla=qur(t);
  for (const msg of [{qati:true,sebeb:"səhnə təsdiqlənmədi"},{red:"qadağa"},{kod:"xidmet"}]) {
    const state=H.bos();
    basla(state).emit("message",msg);
    assert.equal(state.kinoKecid,undefined);
    M.dayandir();
  }
  const state=H.bos();
  state.posted.push({id:"xeber",pay:"az",az:true,nets:["facebook","instagram"],t:now/1000-1800});
  basla(state).emit("message",{hazir:{sec:{...klip,dil:"az"}}});
  const netice=M.hazirla([],{state,now:now+min,env,dir:".",log:()=>{}});
  assert.equal(netice.sec.id,id);
  assert.equal(state.kinoKecid,undefined);
});

test("Film, yanlış kanal və arxivdən kənar kliplər üçün tamaşa bərpası açılmır",t=>{
  const basla=qur(t);
  for (const extra of [{tamasa:false},{_tgSahne:false},{kanal:"basqa"},{_kataloq:"natamam"},{tesdiqli:true}]) {
    const state=H.bos();
    basla(state,{...klip,...extra});
    M.dayandir();
    assert.equal(state.kinoKecid,undefined);
  }
});

test("Yarımçıq montaj 30 dəqiqəlik adi axtarış fasiləsini gözləmədən arxiv işçisinə keçir",t=>{
  const kohne={...H.bos(),arxivSonra:now+60*min};
  qur(t)(kohne);
  M.dayandir();
  // Demonun saxladığı yerli jurnal bərpa olunur. Uzaq jurnalda
  // qəbz varsa, hətta köhnə keşdən gələn işarə də yenidən açılmır.
  const fs=require("node:fs"), files=new Map(), file=".video-v2/state.json";
  const yaz=t.mock.method(fs,"writeFileSync",(k,v)=>files.set(k,v));
  const kec=t.mock.method(fs,"renameSync",(a,b)=>files.set(b,files.get(a)));
  const oxu=t.mock.method(fs,"readFileSync",k=>files.get(k));
  H.yaz(file,kohne);
  const state=H.oxu(file);
  for (const m of [yaz,kec,oxu]) m.mock.restore();
  assert.equal(files.get(file).includes("signed"),false);
  H.birlesdir(state,{posted:[],kino:[]});
  const catib=kopya(state);
  H.birlesdir(catib,{posted:[{id,kino:true,t:now/1000,nets:["facebook"]}]});
  assert.equal(M.kinoQaytar(catib,now+min),"");
  const c=new EventEmitter(), args=[];
  c.send=()=>{};
  t.mock.method(require("node:child_process"),"fork",(_file,a)=>{args.push(a);return c;});
  assert.ok(state.kinoSonra>now+min);
  try {
    S.namized(state,now+min,".",env,()=>{});
    assert.equal(args.length,1);
    assert.equal(args[0][1],"sec");
    assert.equal(args[0][3],id);
    assert.equal(M.kinoQaytar(state,now+min),"");
    assert.deepEqual(state.posted,[]);
  } finally { c.emit("exit",0); }
});
