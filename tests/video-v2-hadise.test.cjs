"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const Q = require("../.github/scripts/v2/qayda.cjs"), H = require("../.github/scripts/v2/hal.cjs");
const now = Date.parse("2026-12-15T05:47:51Z");
const video = title => ({ id:"tg-2", nov:"tg", title, hash:"yeni" });
function tarixce(title, deq, nets = ["instagram", "facebook"]) {
  const s = H.bos();
  H.qeydPost(s, { id:"ig-1", nov:"ig", title, hash:"ilk" }, now - deq * 60000, nets);
  return s;
}

test("Eyni xəbər başqa kanaldan 78 dəqiqə sonra yeni video kimi getmir", async () => {
  const a = "Donald Tramp Azərbaycandan xoşu gəldiyini bildirib";
  const b = "ABŞ Prezidenti Donald Tramp Azərbaycandan xoşu gəldiyini bildirib";
  const s = tarixce(a, 78);
  assert.match(Q.tekrar(video(b), s, now), /eyni hadisə/);
  assert.match(Q.tekrar(video(a), tarixce(b, 78), now), /eyni hadisə/);
  assert.match(Q.tekrar(video(a.toLocaleUpperCase("az") + "!"), s, now), /eyni hadisə/);
  const r = await H.rezerv(s, video(b), { env:{}, now });
  assert.equal(r.ok, false);
  assert.match(r.sebeb, /eyni hadisə/);
  assert.equal(s.posted.length, 1);
  assert.match(Q.tekrar(video(b), tarixce(a, 25 * 60), now), /eyni hadisə/);
  assert.equal(Q.tekrar(video(b), tarixce(a, 78, []), now), "");
  assert.equal(Q.tekrar({ ...video(b), sahib:true }, s, now), "");
});

test("45 dəqiqəlik oxşarlıq həddi keçəndən sonra təkcə mövzu və ad kifayət etmir", () => {
  const a = "Bakıda yeni yaşayış binası istifadəyə verilib";
  const b = video("Bakıda yeni məktəb binası istifadəyə verilib");
  assert.match(Q.tekrar(b, tarixce(a, 45), now), /eyni hadisə/);
  assert.equal(Q.tekrar(b, tarixce(a, 46), now), "");
  assert.equal(Q.tekrar(video("Donald Tramp Ukrayna ilə ticarət sazişi imzaladı"),
    tarixce("Donald Tramp Vyetnam ilə ticarət sazişi imzaladı", 78), now), "");
  assert.equal(Q.tekrar(video("Təcili xəbər"), tarixce("Təcili xəbər", 78), now), "");
});

test("Fərqli şəhərin və marşrutun xəbəri köhnə sayılmır, media təkrarı həmişə saxlanır", () => {
  const a = "Bakıda 14 nömrəli avtobusun marşrutu dəyişib";
  for (const b of ["Gəncədə 14 nömrəli avtobusun marşrutu dəyişib", "Bakıda 15 nömrəli avtobusun marşrutu dəyişib"]) {
    const s = tarixce(a, 10);
    assert.equal(Q.tekrar(video(b), s, now), "");
    assert.equal(Q.eyniBasliq(a, b), false);
    assert.equal(Q.ilkVaxt(video(b), now, now, [{ title:a, publishedAt:new Date(now-600000).toISOString() }]), now);
    assert.match(Q.tekrar({ ...video(b), hash:"ilk" }, s, now), /eyni media hash/);
  }
  assert.equal(Q.eyniBasliq(a, "Bakı şəhərində 14 nömrəli avtobusun marşrutu dəyişib"), true);
  assert.equal(Q.eyniBasliq("Masallıda mebel sexində yanğında 2 nəfər xilas edilib", "Masallıda mebel sexində yanğında 3 nəfər xilas edilib"), true);
});

const ilk = "Masallıda mebel sexində yanğın baş verib";
const elave = "Masallı rayonundakı mebel sexində yanğın söndürülüb";
const ikinci = () => ({...video(elave), coxMuhum:true, yeniFakt:true, evvelkiBasliq:ilk});

test("Təzə xəbər özü istisna deyil. Əvvəlki xəbərlə müqayisə, çox mühüm hadisə və yeni fakt mütləqdir", () => {
  const s = tarixce(ilk,78);
  const x = { ...video(elave), _tecili:true, publishedAt:new Date(now-10000).toISOString() };
  assert.equal(Q.evvelkiBasliq(x,s,now),ilk);
  assert.equal(Q.tekrar(x,s,now,{ilkin:true}),"");
  assert.match(Q.tekrar(x,s,now),/eyni hadisə/);
  for (const field of [{coxMuhum:false}, {coxMuhum:"true"}, {yeniFakt:false}, {yeniFakt:1},
    {evvelkiBasliq:""}, {evvelkiBasliq:"başqa hadisə"}, {hash:""}, {title:ilk}]) {
    assert.match(Q.tekrar({...ikinci(), ...field},s,now), /eyni hadisə/);
  }
  assert.equal(Q.tekrar(ikinci(),s,now),"");
  assert.match(Q.tekrar(ikinci(),H.bos(),now),/təsdiqlənmədi/);
});

test("Mühüm hadisədə də eyni media, eyni danışıq və eyni kadrlar qadağandır", () => {
  const s = tarixce(ilk,5);
  const x = ikinci();
  assert.match(Q.tekrar({...x,hash:"ilk"},s,now),/media hash/);
  const nitqIzi = require("../.github/scripts/v2/movzu.cjs").nitqIzi("Bu gün səhər rayonumuzda mebel sexində yanğın başlayıb və yanğınsöndürənlər hazırda ərazidə işləyirlər");
  s.posted[0].nitqIzi = nitqIzi;
  assert.match(Q.tekrar({...x,nitqIzi},s,now),/eyni danışıq/);
  const goruntuIzi = "v1." + Buffer.from(Array.from({length:360},(_,i) => (i*7)%256)).toString("base64url");
  s.posted[0].goruntuIzi = goruntuIzi;
  assert.match(Q.tekrar({...x,goruntuIzi},s,now),/eyni video kadrları/);
});

test("İki paralel əlavədən biri rezerv alır, başlıq tam dəyişsə də üçüncü getmir",async () => {
  const s = tarixce(ilk,10);
  const x = {...ikinci(),title:"Alovun qonşu binalara keçməsinin qarşısı alınıb"};
  const y = {...ikinci(),id:"tg-3", hash:"yeni3"};
  const opts = {env:{},now};
  const [a,b] = await Promise.all([H.rezerv(s,x,opts), H.rezerv(s,y,opts)]);
  assert.ok(a.ok);
  assert.match(b.sebeb,/artıq iki/);
  const p = s.posted[1];
  assert.equal(p.hadiseId,s.posted[0].id);
  assert.equal(p.ikinci,true);
  assert.equal(p.coxMuhum,true);
  await H.bitir(s,x,now,["facebook"],{});
  const restored = H.birlesdir(H.bos(),JSON.parse(JSON.stringify(s)));
  assert.match(Q.tekrar({...video(elave),id:"tg-4",hash:"yeni4"},restored,now+60000,{ilkin:true}),/artıq iki/);
  assert.match(Q.tekrar(y,restored,now+60000),/artıq iki/);
});

test("Söndürülmə xəbərinin vaxtı yanğın başlanan vaxtdan ayrıdır, həmin yenilik köhnədirsə keçmir", () => {
  const x = {...video("Masallıda mebel sexində yanğın söndürülüb"),publishedAt:new Date(now-15000).toISOString()};
  const rss = [{title:ilk,publishedAt:new Date(now-4*3600e3).toISOString()}];
  assert.equal(Q.ilkVaxt(x,now,now,rss),now-15000);
  assert.equal(Q.teze(x,now,now,rss),"");
  rss.push({title:x.title,publishedAt:new Date(now-210*60000).toISOString()});
  assert.equal(Q.ilkVaxt(x,now,now,rss),now-210*60000);
  assert.match(Q.teze(x,now,now,rss),/köhnə xəbər/);
});

test("Seçimdən dərcə qədər kadr yoxlaması əvvəlki xəbəri görür, yalnız təsdiqli yeniliyi buraxır",async t => {
  const {boru} = require("../.github/scripts/v2/boru.cjs");
  const fs = require("node:fs"), path = require("node:path");
  const dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(),"v2-hadise-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  for (const coxMuhum of [false,true]) {
    const state = tarixce(ilk,40);
    let muqayise = "", derc = 0;
    await boru({state,dir,now,env:{VIDEO_V2_CANLI:"1",KINO_VIDEO:"0"},log(){},siyaset:()=>"",
      topla:async()=>({namized:[{...video(elave),publishedAt:new Date(now-30000).toISOString()}],
        rss:[{title:ilk,publishedAt:new Date(now-2400000).toISOString()}]}),
      eman:{istisnaVar:()=>false,blokSebebi:()=>""}, tekrar:{silinibOxu:()=>[],silinibTekrar:()=>""},
      endir:async()=>({ok:true}), probe:()=>({duration:6}), hash:()=>"yeni",
      kadrlar:()=>["kadr"], hereket:()=>false, sonYoxla:async()=>"",
      sorgu:async prompt=>{
        if (muqayise) return {uygun:true};
        muqayise = prompt;
        return {azXeber:true,coxMuhum,yeniFakt:true,basliq:"Masallıda alovun qarşısı alınıb"};
      },
      render:({out})=>{fs.writeFileSync(out,"montaj");return {ok:true};},
      paylas:async()=>{derc++;return [{net:"facebook"}];}
    });
    assert.ok(muqayise.includes(ilk));
    assert.equal(derc,Number(coxMuhum));
    if (coxMuhum) assert.equal(state.posted[1].hadiseId,state.posted[0].id);
  }
});
