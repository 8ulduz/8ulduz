"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const script = n => require("../.github/scripts/" + n + ".cjs");
const D = script("v2/duyme"), N = script("v2/novbe"), H = script("v2/hal"), T = script("v2/tesdiq");
const TK = script("v2/qaralama"), V = script("veziyyet"), TT = script("tiktok");
const env = { TELEGRAM_BOT_TOKEN: "33:test", SAHIB_TELEGRAM: "55", GH_TOKEN: "test", GITHUB_TOKEN: "test", TIKTOK_CLIENT_SECRET: "test-secret", TIKTOK_CLIENT_KEY: "test" };
const x = { id: "v2123", nov: "hesab", m: "maraqli", title: "İtaliyada qədim bina sökülüb", _az: false, url: "https://video.twimg.com/test.mp4" };
function temp(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "video-v2-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, "video.mp4");
  fs.writeFileSync(file, Buffer.from("0000ftypvideo-8ulduz.az"));
  return { dir, file };
}
test("Yenidən başladıqdan sonra hər iki hesabda son 60 dəqiqə nəzərə alınır", async () => {
  const state = H.bos(), now = Date.parse("2026-12-15T09:08:00Z");
  for (let i=0; i<30; i++) {
    const nets = ["facebook"];
    if (i<5) nets.push("youtube","tiktok");
    if (i<4) nets.push("instagram");
    H.qeydPost(state, { id: i+1, sahib:true }, now - 20000, nets);
  }
  state.posted[0].bitdi = now;
  const next = H.birlesdir(H.bos(), state);
  assert.equal((await H.rezerv(next, x, { env: {}, now })).ok, false);
  const r=await H.rezerv(next, x, { env: {}, now: now+3601000 });
  assert.ok(r.ok);
  assert.deepEqual(r.yalniz.slice(0,2),["facebook","instagram"]);
});
test("göndəriş jurnalı oxunmursa yeni paylaşım başlamır", async () => {
  const state = H.bos();
  let put = 0;
  const f = async (_, o) => { if (o.method === "PUT") put++; return {ok:false,status:503}; };
  const r = await H.rezerv(state, x, { env: { ...env, GITHUB_ACTIONS:"true" }, fetch:f });
  assert.equal(r.ok, false);
  assert.equal(put, 0);
  assert.deepEqual(state.posted, []);
});
test("nəzarətçinin siyahısı Telegram-a çıxmır", async () => {
  let count = 0;
  await script("paylasim-nezaret").telegramYaz(env, {}, async () => { count++; });
  assert.equal(count, 0);
});
test("şəxsi videoya imzalı təsdiq, növbədə fasilə, sonra yalnız TikTok ikinci dəfə yoxlanır", async t => {
  const { dir, file } = temp(t), state = H.bos(), now = Date.now();
  const cb = { data: "v2t:" + T.tokenOf(x.id), from: { id: 55 }, message: { chat: { id: 55, type: "private" }, from: { id: 33, is_bot: true }, message_id: 44, caption: T.metn(x), video: { file_id: "v" } } };
  let q, sends = 0, drafts = 0;
  const f = async (_, opt) => { q = JSON.parse(JSON.parse(opt.body).inputs.qerar); return { ok: true }; };
  assert.equal(await D.gonder({ ...cb, from: { id: 56 } }, env, f), false);
  assert.equal(await D.gonder(cb, env, f), true);
  N.paket(state, env, dir, file, x, 44, now);
  const g = state.gozle[0];
  assert.equal(N.yoxla(g, { ...q, mesaj: 45 }, env, now), false);
  assert.equal(N.yoxla(g, { ...q, qerar: "redd" }, env, now), false);
  const opts = { sonYoxla:async()=>"", qerarAl: async () => [q], paylas: async (file, _x, dep) => {
    sends++; assert.equal(dep.tesdiq, TK.iz(file)); return [{net:"facebook"}];
  }, tiktok: async () => { drafts++; return {net:"tiktok"}; } };
  const ctx = { state, dir, env, now, opts, VE: { blokSebebi: () => "", istisnaVar: () => false }, VTK: { silinibTekrar: () => "" }, siyaset: () => "", log: () => {} };
  await N.isle({ ...ctx, fasilə:true });
  assert.equal(sends, 0);
  await N.isle(ctx);
  assert.equal(sends, 1);
  await N.isle({ ...ctx, now:now+181000 });
  assert.equal(sends, 1);
  assert.equal(drafts, 1);
  assert.deepEqual(state.gozle, []);
});
function inbox(t,scope="video.upload") {
  const { file,dir } = temp(t), now = Date.now(), key = env.TIKTOK_CLIENT_SECRET;
  let state = { auth: TT.seal({ access: "secret-access", scope, accessUntil: now/1000+12000 }, key), posted: {} };
  const say = { uploads:0, opens:0, status:0 }, logs=[];
  const json = j => new Response(JSON.stringify(j), {status:200});
  const f = async (url, opt) => {
    if (url.endsWith("?ref=tiktok-veziyyet")) return json({sha:"test", content:Buffer.from(JSON.stringify(V.paket(state,key,"tiktok"))).toString("base64")});
    if (url.endsWith("/contents/tiktok.json")) {
      const data = JSON.parse(opt.body);
      state = V.ac(JSON.parse(Buffer.from(data.content,"base64")),key,"tiktok").state;
      return json({content:{sha:"next"}});
    }
    if (url.endsWith("/inbox/video/init/")) {
      say.opens++;
      if (say.redd) return json({error:{code:say.redd,message:"secret-access"}});
      return json({data:{publish_id:"pid"+say.opens,upload_url:"https://upload.example/"}});
    }
    if (url === "https://upload.example/") {
      assert.ok(Object.values(state.posted).some(v=>v.p==="pid"+say.opens && v.s==="init"));
      say.uploads++;
      if (say.itdi) throw Error("cavab itdi");
      return new Response("{}",{status:say.xeta ? 500 : 200});
    }
    if (url.includes("/video/list/")) return json({data:{videos:say.list || []}});
    if (url.endsWith("/status/fetch/")) {
      say.status++;
      const id=JSON.parse(opt.body).publish_id;
      return json({data:{status:say.hal?.[id] || "SEND_TO_USER_INBOX"}});
    }
    throw Error("gözlənilməyən sorğu");
  };
  return {file,dir,now,logs,say,hal:()=>state,deps:{env:{...env},fetch:f,now,log:s=>logs.push(s)}};
}
test("şifrəli bağlantı, yalnız inbox, yükləmədən əvvəl qeyd, eyni fayl ikinci dəfə getmir", async t => {
  const {file,deps,logs,say,hal}=inbox(t);
  assert.equal(await TK.tiktok(file,x,deps),null);
  deps.tesdiq = TK.iz(file);
  assert.equal((await TK.tiktok(file,x,deps))?.net,"tiktok",logs.join("\n"));
  await TK.tiktok(file,x,deps);
  assert.equal(say.uploads,1); assert.equal(say.opens,1);
  assert.equal(hal().posted[x.id].s,"SEND_TO_USER_INBOX");
  assert.doesNotMatch(logs.join("\n"),/secret-access/);
});

function emr(file,now,nets=["tiktok"]) {
  const Y=script("sahib-yeniden");
  const it={id:"123456789",gelib:new Date(now-1000).toISOString()};
  it.berpa=Y.hazirla(it,42,nets,env);
  const y={...x,sahib:true,sahibBot:1,nov:"sahib",id:Y.acar(it,env),_ilkinId:it.id,
    _berpa:it.berpa,gelib:it.gelib,_sahibImzali:true,_budaq:true};
  script("v2/son-kadr").qeyd(y,file);
  return y;
}
test("yeni imzalı sahib əmri eyni başlıqlı yeni montajı yalnız bir dəfə qaralamaya verir",async t=>{
  const {file,deps,now,say,hal}=inbox(t);
  await TK.tiktok(file,{...x,sahib:true},deps);
  fs.appendFileSync(file,"ikinci montaj");
  const y=emr(file,now);
  for (const z of [{...x,id:"adi",sahib:true},emr(file,now,["instagram"]),
    {...y,_sahibImzali:false},{...y,id:"berpa-"+"0".repeat(32)},
    {...y,_berpa:{...y._berpa,imza:"0".repeat(64)}},{...y,temizIz:"köhnə"}])
    assert.equal(await TK.tiktok(file,z,deps),null);
  assert.equal(say.opens,1);
  assert.equal((await TK.tiktok(file,y,deps))?.id,"pid2");
  assert.equal((await TK.tiktok(file,y,deps))?.id,"pid2");
  assert.equal(await TK.tiktok(file,{...y,_sahibImzali:false},deps),null);
  assert.equal(say.uploads,2); assert.equal(say.opens,2);
  assert.equal(hal().posted[y.id].v,"inbox");
});
test("dəqiq SHA-256 ilə verilmiş operator əmri əvvəlki bayt izi üzərindən yalnız həmin faylı keçirir",async t=>{
  const {file,dir,deps,now,say}=inbox(t);
  await TK.tiktok(file,{...x,sahib:true},deps);
  const id="987654321", link="https://x.com/Numune/status/"+id, gelib=new Date(now-1000).toISOString(), hash="a".repeat(64);
  deps.env.VIDEO_TEHLUKESIZLIK=path.join(dir,"tehlukesizlik.json");
  fs.writeFileSync(deps.env.VIDEO_TEHLUKESIZLIK,JSON.stringify({sahib:[{id,link,sha256:hash,
    berpa:{vaxt:gelib,url:x.url,nets:["tiktok"]}}]}));
  const y={...x,id,link,gelib,hash,nov:"sahib",sahib:true,sahibBot:1,title:"İtaliyada qədim bina söküldü"};
  const r=script("sahib-yeniden").operator(y,deps.env,false,now);
  Object.assign(y,{id:r.id,_ilkinId:id,_berpa:r.berpa});
  script("v2/son-kadr").qeyd(y,file);
  assert.equal(await TK.tiktok(file,{...y,hash:"b".repeat(64)},deps),null);
  assert.equal(await TK.tiktok(file,{...y,temizIz:"səhv"},deps),null);
  assert.equal((await TK.tiktok(file,y,deps))?.id,"pid2");
  await TK.tiktok(file,y,deps);
  assert.equal(say.opens,2); assert.equal(say.uploads,2);
});
test("imzalı təkrar TikTok-da hazırda görünən eyni postu keçmir",async t=>{
  const {file,deps,now,say}=inbox(t,"video.upload,video.list");
  await TK.tiktok(file,{...x,sahib:true},deps);
  say.list=[{title:x.title,create_time:Math.floor(now/1000)-60}];
  assert.equal(await TK.tiktok(file,emr(file,now),deps),null);
  assert.equal(say.opens,1);
});
test("ikinci yükləmənin uğursuzluğu əvvəlki başlıq və bayt izlərini silmir",async t=>{
  const {file,deps,now,say,hal}=inbox(t);
  await TK.tiktok(file,{...x,sahib:true},deps);
  const izler=Object.keys(hal().posted).filter(k=>/^[th]:/.test(k));
  assert.equal(izler.length,2);
  say.xeta=true;
  assert.equal(await TK.tiktok(file,emr(file,now),deps),null);
  for (const iz of izler) assert.ok(hal().posted[iz]);
  say.xeta=false;
  await TK.tiktok(file,{...x,id:"adi",sahib:true},deps);
  assert.equal(say.opens,2);
});

const sahib = {...x,sahib:true,sahibBot:1};
const saat = 3600000;
function kohne(d,n,pending=0,yas=2*saat) {
  for (let i=0;i<n;i++) d.hal().posted["old"+i]={p:"q"+i,v:"inbox",t:Math.floor((d.now-yas)/1000)-i,
    s:i<pending ? "SEND_TO_USER_INBOX" : "PUBLISH_COMPLETE"};
}
test("V2 köhnə onluq dolsa da qutudakı boş yeri sahibə verir, 5 gözləyəndə dayanır",async t=>{
  const d=inbox(t),{file,deps,say,hal,now,logs}=d;
  deps.state=H.bos();
  kohne(d,10,5);
  assert.equal(await TK.tiktok(file,sahib,deps),null);
  assert.equal(say.opens,0);
  assert.equal(say.status,5);
  assert.match(logs.join("\n"),/qaralama həddi dolub/);
  assert.equal(deps.state.fasileSon.tiktok,now+60000);
  say.hal={q0:"PUBLISH_COMPLETE"};
  await TK.tiktok(file,sahib,deps);
  assert.equal(say.status,5);
  assert.equal(say.opens,0);
  assert.equal((await TK.tiktok(file,sahib,{...deps,now:now+61000})).net,"tiktok");
  assert.equal(hal().posted.old0.s,"PUBLISH_COMPLETE");
  assert.equal(say.uploads,1);
  assert.equal(deps.state.tiktok.derc,6);
  assert.equal(deps.state.tiktok.qutu,5);
});
test("5 həqiqi qəbz saatı bağlayır, uğursuz növbə yoxlamaları tutmur, xüsusi günlük hədd qorunur",async t=>{
  const d=inbox(t),{file,deps,say,now}=d;
  kohne(d,5,0,10000);
  assert.equal(await TK.tiktok(file,sahib,deps),null);
  assert.equal(say.opens,0);
  deps.env.TIKTOK_MAX_DAY="5";
  assert.equal(await TK.tiktok(file,sahib,{...deps,now:now+saat}),null);
  assert.equal(say.opens,0);
  delete deps.env.TIKTOK_MAX_DAY;
  const hal=H.bos();
  for (let i=0;i<5;i++) hal.posted.push({id:String(i),t:Math.floor(now/1000),nets:[],cehdVaxt:{tiktok:now}});
  assert.equal(script("v2/ritm").hesab(hal,"tiktok",now).rezerv,0);
  assert.ok(await TK.tiktok(file,sahib,{...deps,now:now+saat,state:hal}));
  assert.equal(say.opens,1);
});
test("son PUT cavabı itəndə yeni işçi faylsız və ikinci yükləməsiz yalnız həmin rezervin qəbzini tapır", async t=>{
  const d=inbox(t),{file,deps,say,now,hal,logs}=d;
  const state=H.bos();
  H.qeydPost(state,sahib,now,["facebook","instagram"]);
  const p=state.posted[0], t0=p.t;
  p.vaxt={facebook:now,instagram:now+1};
  say.itdi=true;
  assert.equal(await TK.tiktok(file,sahib,{...deps,state}),null);
  assert.equal(hal().posted[x.id].s,"upload_unknown");
  assert.equal(hal().posted[x.id].rezT,t0);
  assert.equal(state.tiktok.emal,1);
  fs.unlinkSync(file);
  const yeni=H.birlesdir(H.bos(),structuredClone(state));
  say.hal={pid1:"PROCESSING_UPLOAD"};
  await TK.izle(yeni,{...deps,now:now+31000});
  assert.equal(yeni.posted[0].nets.includes("tiktok"),false);
  say.hal.pid1="SEND_TO_USER_INBOX";
  await Promise.all([1,2].map(()=>TK.izle(yeni,{...deps,now:now+62000})));
  assert.deepEqual(yeni.posted[0].nets,["facebook","instagram","tiktok"]);
  assert.deepEqual(yeni.posted[0].vaxt,{facebook:now,instagram:now+1,tiktok:t0*1000});
  assert.equal(say.status,2);
  assert.equal(say.opens,1);
  assert.equal(say.uploads,1);
  assert.doesNotMatch(JSON.stringify(yeni)+logs.join(" "),/secret-access|pid1|upload\.example/);
  p.t--;
  const basqa=H.birlesdir(H.bos(),state);
  await TK.izle(basqa,{...deps,now:now+122000});
  assert.equal(basqa.posted[0].nets.includes("tiktok"),false);
});
test("24-cü saatdan sonra imzalı növbənin sonunadək yalnız açılmış yükləmənin statusu oxunur",async t=>{
  const {deps,hal,say,now}=inbox(t), state=H.bos();
  const vaxt=now-24*saat-1000;
  H.qeydPost(state,sahib,vaxt,["youtube"]);
  hal().posted[x.id]={t:state.posted[0].t,rezT:state.posted[0].t,s:"PROCESSING_UPLOAD",v:"inbox",p:"pid"};
  await TK.izle(state,deps);
  assert.deepEqual(state.posted[0].nets,["youtube","tiktok"]);
  assert.equal(say.status,1);
  assert.equal(say.opens,0);
});
test("TikTok-un öz fasiləsi, qəbzsiz imtina və sahibin sıra üstünlüyü qorunur",async t=>{
  const {file,deps,say,now,logs}=inbox(t);
  deps.state=H.bos();
  deps.state.gozle=[{id:"sahib",sahib:true,tekrar:["tiktok"],until:now+saat}];
  assert.equal(await TK.tiktok(file,x,{...deps,tesdiq:TK.iz(file)}),null);
  assert.equal(say.opens,0);
  say.redd="spam_risk_too_many_pending_share";
  assert.equal(await TK.tiktok(file,sahib,deps),null);
  assert.match(logs.join(" "),/spam_risk_too_many_pending_share/);
  assert.doesNotMatch(logs.join(" "),/secret-access/);
  assert.ok(deps.state.fasileSon.tiktok > now);
  await TK.tiktok(file,sahib,{...deps,now:now+60000});
  assert.equal(say.opens,1);
  assert.equal(say.uploads,0);
});

test("TikTok üçün son vaxt əmrə bağlıdır, yenidən növbəyə düşməklə təzələnmir",async t=>{
  const {file,deps,say,now}=inbox(t);
  const kohne={...sahib,gelib:new Date(now-2*saat).toISOString()};
  assert.equal(await TK.tiktok(file,kohne,deps),null);
  assert.equal(say.opens,0);
  assert.equal(say.uploads,0);
  const yeni={...kohne,tekrar:new Date(now-2000).toISOString()};
  assert.equal((await TK.tiktok(file,yeni,deps)).net,"tiktok");
  assert.equal(say.uploads,1);
});

test("TikTok vaxtı status yoxlamasında bitəndə yeni yükləmə açılmır",async t=>{
  const {file,deps,say,now}=inbox(t);
  let saatIndi=now;
  t.mock.method(Date,"now",()=>saatIndi);
  const f=async (url,opt)=>{
    const r=await deps.fetch(url,opt);
    if (url.endsWith("?ref=tiktok-veziyyet")) saatIndi+=2000;
    return r;
  };
  const son={...sahib,gelib:new Date(now-saat+1000).toISOString()};
  assert.equal(await TK.tiktok(file,son,{...deps,fetch:f,env:{...deps.env,GITHUB_ACTIONS:"true"}}),null);
  assert.equal(say.opens,0);
  assert.equal(say.uploads,0);
});

test("Qutu boşalanda 30 saniyəlik yoxlama təzə sahib paketini oyadır, ikinci init getmir",async t=>{
  const d=inbox(t),{deps,now,say,file}=d;
  const hal=deps.state=H.bos();
  kohne(d,5,5);
  const g={id:sahib.id,sahib:true,tekrar:["tiktok"],t:now,until:now+saat,sonra:now+60000};
  hal.gozle=[g];
  await TK.izle(hal,deps);
  assert.equal(say.status,5);
  assert.equal(hal.fasileSon.tiktok,now+30000);
  say.hal={q0:"PUBLISH_COMPLETE"};
  await TK.izle(hal,{...deps,now:now+29000});
  assert.equal(say.status,5);
  await TK.izle(hal,{...deps,now:now+30000});
  assert.equal(hal.fasileSon.tiktok,0);
  assert.equal(g.sonra,now+30000);
  assert.equal(say.opens,0);
  for(let i=0;i<2;i++)assert.equal((await TK.tiktok(file,sahib,{...deps,now:now+31000})).net,"tiktok");
  assert.equal(say.uploads,1);
  assert.equal(say.opens,1);
});

test("Qutu xətasından sonra yalnız TikTok-un təsdiqlədiyi dərc fasiləni açır",async t=>{
  for(const kod of ["spam_risk_too_many_pending_share","spam_risk_too_many_posts"]){
    const d=inbox(t),{deps,now,file,say,hal}=d;
    const state=deps.state=H.bos();
    kohne(d,4,4);
    say.redd=kod;
    assert.equal(await TK.tiktok(file,sahib,deps),null);
    const son=hal().pause;
    assert.ok(son>now/1000);
    await TK.izle(state,{...deps,now:now+60001});
    assert.equal(hal().pause,son);
    assert.equal(say.opens,1);
    say.hal={q1:"PUBLISH_COMPLETE"};
    say.redd="";
    await TK.izle(state,{...deps,now:now+370000});
    await TK.tiktok(file,sahib,{...deps,now:now+371000});
    if(kod.endsWith("pending_share")){
      assert.equal(hal().pause,undefined);
      assert.equal(say.uploads,1);
    }else{
      assert.equal(hal().pause,son);
      assert.equal(say.opens,1);
      assert.equal(say.uploads,0);
    }
  }
});

test("Sahibə yalnız həqiqi qəbz çatdı sayılır, limitdə Bakı vaxtı və hazır fayl göstərilir",()=>{
  const now=Date.parse("2026-12-17T17:00:00Z");
  const s={posted:[],tiktok:{t:now,dolu:true,qutu:4,emal:1}};
  const v={...sahib,gelib:new Date(now-600000).toISOString()};
  const r={post:["telegram"],tekrar:["tiktok"],qeyriMueyyen:[],gozleyir:true};
  const link="https://t.me/sekkizulduz_az/123";
  const msg=TK.bildiris(s,v,r,[{net:"telegram",link}],now);
  assert.match(msg,/1 göndərişin emalı.*\n.*21:50/);
  assert.doesNotMatch(msg,/4 video|limit/i);
  assert.ok(msg.includes(link));
  assert.doesNotMatch(msg,/qəbul etdi/);
  assert.match(TK.bildiris(s,v,r,[],now+saat),/vaxt bitdi/);
  assert.match(TK.bildiris(s,v,{post:["tiktok"]},[],now),/qəbul etdi/);
});

test("Beş çatdırılma qəbzi telefonda beş qaralama demək deyil, yeni sahib əmrinə TikTok özü cavab verir",async t=>{
  for(const hal of ["qəbul","rədd","emalda","xüsusi hədd","köhnə","qəbzsiz rezerv","saatlıq hədd","status xətası"]){
    const d=inbox(t), {file,deps,say,now}=d;
    const state=deps.state=H.bos();
    const v={...sahib,nov:"sahib",gelib:new Date(now-(hal==="köhnə"?2*saat:5000)).toISOString()};
    script("v2/son-kadr").qeyd(v,file);
    if(hal!=="qəbzsiz rezerv") H.qeydPost(state,v,now,["telegram"]);
    kohne(d,5,5,hal==="saatlıq hədd"?10000:2*saat);
    if(hal==="rədd") say.redd="spam_risk_too_many_pending_share";
    if(hal==="emalda") say.hal={q0:"PROCESSING_UPLOAD"};
    if(hal==="xüsusi hədd") deps.env.TIKTOK_MAX_DAY="5";
    if(hal==="status xətası") {
      const f=deps.fetch;
      deps.fetch=(url,o)=>url.endsWith("/status/fetch/") ? Promise.resolve(new Response("{}",{status:503})) : f(url,o);
    }
    await TK.izle(state,deps);
    const R=script("v2/ritm");
    assert.equal(say.opens,0);
    if(hal==="qəbul" || hal==="rədd"){
      assert.ok(R.plan(state,now,deps.env,v).sahib.includes("tiktok"));
      assert.equal(R.sahibVaxti(state,"tiktok",now,deps.env),0);
    }
    if(hal==="status xətası") assert.ok(state.tiktok.statusXeta);
    const a=await TK.tiktok(file,v,deps);
    if(hal==="qəbul"){
      assert.equal(a?.net,"tiktok");
      assert.equal(say.uploads,1);
      assert.equal(say.opens,1);
      await TK.tiktok(file,v,deps);
      assert.equal(say.opens,1);
    }else{
      assert.equal(a,null,hal);
      assert.equal(say.uploads,0,hal);
      if(hal==="rədd"){
        assert.equal(state.tiktok.qutuFasilesi,true);
        assert.ok(!R.plan(state,now,deps.env,v).sahib.includes("tiktok"));
        await TK.tiktok(file,v,{...deps,now:now+61000});
        assert.equal(say.opens,1);
      }else assert.equal(say.opens,0,hal);
    }
  }
});

test("beş ayrı sahib videosu dalbadal beş qəbz alır, altıncı saatı gözləyir",async t=>{
  const {file,deps,say,now,logs}=inbox(t);
  deps.state=H.bos();
  for(let i=0;i<6;i++){
    fs.appendFileSync(file,"-"+i);
    const v={...sahib,id:"sahib-"+i,title:"İtaliyada yeni körpü açıldı "+i};
    const r=await TK.tiktok(file,v,{...deps,now:now+i*1000});
    assert.equal(r?.id,i<5?"pid"+(i+1):undefined,logs.join("\n"));
  }
  assert.equal(say.opens,5);
  assert.equal(say.uploads,5);
  assert.equal(deps.state.tiktok.qutu,5);
  assert.equal(deps.state.tiktok.emal,0);
});

test("pending_share fasiləsi hesab üzrə artır, təsdiqlənmiş yeni qəbul onu sıfırlayır",async t=>{
  const {file,deps,say,hal,now}=inbox(t);
  deps.state=H.bos();
  say.redd="spam_risk_too_many_pending_share";
  const at=min=>TK.tiktok(file,sahib,{...deps,now:now+min*60000});
  await at(0);
  await at(9);
  assert.equal(say.opens,1);
  await at(10);
  await at(29);
  assert.equal(say.opens,2);
  assert.equal(say.uploads,0);
  say.redd="";
  assert.equal((await at(30))?.id,"pid3");
  await at(31);
  assert.equal(hal().inboxStep,undefined);
  assert.equal(say.uploads,1);
});

test("əvvəlki altı saatlıq qutu fasiləsi digər hesab məhdudiyyətinə toxunmadan yenilənir",async t=>{
  for (const qutu of [true,false]){
    const {file,deps,say,hal,now}=inbox(t);
    const state=deps.state=H.bos();
    hal().pause=Math.floor(now/1000)+5*3600;
    if(qutu) hal().inboxPause=hal().pause;
    await TK.izle(state,deps);
    assert.equal(say.opens,0);
    assert.equal(state.fasileSon.tiktok>now,!qutu);
    await TK.tiktok(file,sahib,deps);
    assert.equal(say.uploads,qutu?1:0);
  }
});

test("TikTok Retry-After müddəti dərc qəbzi gələndə də gözlənilir",async t=>{
  const d=inbox(t),{file,deps,say,now}=d;
  deps.state=H.bos();
  kohne(d,1,1);
  const f=deps.fetch;
  let redd=true;
  deps.fetch=async(url,o)=>redd && url.endsWith("/inbox/video/init/")?
    new Response(JSON.stringify({error:{code:"spam_risk_too_many_pending_share"}}),{status:403,headers:{"Retry-After":"1300"}}):f(url,o);
  await TK.tiktok(file,sahib,deps);
  redd=false;
  say.hal={q0:"PUBLISH_COMPLETE"};
  await TK.izle(deps.state,{...deps,now:now+61000});
  await TK.tiktok(file,sahib,{...deps,now:now+1200000});
  assert.equal(say.opens,0);
  assert.equal((await TK.tiktok(file,sahib,{...deps,now:now+1301000}))?.id,"pid1");
});

test("sahibin yeni əmri üçün gözləmə 2, sonra 4 dəqiqədir, eyni fayl bir dəfə gedir", async t=>{
  const d=inbox(t),{file,deps,say,now,hal}=d;
  const state=deps.state=H.bos();
  const v={...sahib,nov:"sahib",gelib:new Date(now-5000).toISOString()};
  script("v2/son-kadr").qeyd(v,file);
  H.qeydPost(state,v,now,["telegram"]);
  kohne(d,5,5);
  say.redd="spam_risk_too_many_pending_share";
  const at=s=>TK.tiktok(file,v,{...deps,now:now+s*1000});
  await at(0);
  await at(61);
  assert.equal(say.opens,1);
  await at(120);
  await at(359);
  assert.equal(say.opens,2);
  assert.equal(say.uploads,0);
  say.redd="";
  assert.equal((await at(360))?.net,"tiktok");
  await at(361);
  assert.equal(say.uploads,1);
  assert.equal(hal().inboxRejectedAt,undefined);
});

test("köhnə 40 dəqiqəlik fasilə sahib üçün ilk rəddən hesablanır, beş qəbz növbəni yatızdırmır",async t=>{
  const d=inbox(t),{deps,now,hal,say}=d;
  const sec=Math.floor(now/1000);
  const state=deps.state=H.bos();
  kohne(d,5,5);
  hal().pause=hal().inboxPause=sec+2400;
  hal().inboxStep=3;
  const g={sahib:true,t:now,rezT:sec,until:now+saat,sonra:now+2400000,tekrar:["tiktok"]};
  const adi={t:now,until:g.until,sonra:g.sonra,q:{t:now},yalnizTikTok:true};
  state.gozle=[g,adi];
  let oyandi=0;
  const at=s=>TK.izle(state,{...deps,now:now+s*1000,oyat:()=>oyandi++});
  await at(30);
  await at(120);
  assert.equal(hal().pause,sec+240);
  assert.equal(oyandi,0);
  await at(241);
  assert.equal(state.tiktok.dolu,true);
  assert.equal(state.tiktok.qutuFasilesi,false);
  assert.equal(oyandi,1);
  assert.equal(g.sonra,now+241000);
  assert.equal(adi.sonra,now+2400000);
  assert.equal(say.opens,0);
});

test("qəbzin 24 saatı bitəndə yerli fasilə də bitir, TikTok-un Retry-After həddi isə qalır", async t=>{
  for(const server of [0,1300]){
    const d=inbox(t),{file,deps,now,hal}=d;
    const state=deps.state=H.bos();
    const v={...sahib,nov:"sahib",gelib:new Date(now-5000).toISOString()};
    script("v2/son-kadr").qeyd(v,file);
    H.qeydPost(state,v,now,["telegram"]);
    kohne(d,5,5,24*saat-94000);
    const f=deps.fetch;
    deps.fetch=async(url,o)=>url.endsWith("/inbox/video/init/")?
      new Response(JSON.stringify({error:{code:"spam_risk_too_many_pending_share"}}),{status:403,headers:{"Retry-After":String(server)}}):f(url,o);
    await TK.tiktok(file,v,deps);
    assert.equal(hal().pause,Math.floor(now/1000)+(server||90));
    await TK.izle(state,{...deps,now:now+95000});
    assert.equal(state.tiktok.qutuFasilesi,Boolean(server));
  }
});

test("qutu qəbzindən sonra TikTok FAILED qaytaranda yerli pending_share fasiləsi bitir",async t=>{
  const d=inbox(t),{file,deps,now,say}=d;
  const state=deps.state=H.bos();
  kohne(d,4,4);
  say.redd="spam_risk_too_many_pending_share";
  await TK.tiktok(file,sahib,deps);
  say.hal={q0:"FAILED"};
  await TK.izle(state,{...deps,now:now+61000});
  assert.equal(state.tiktok.qutu,3);
  assert.equal(state.tiktok.qutuFasilesi,false);
  assert.equal(say.uploads,0);
});

test("son saatda dörd qəbz varsa avtomatik xəbər son yeri tutmur, sahib və imzalı təsdiq istifadə edə bilir",async t=>{
  for(const tesdiq of [false,true]){
    const d=inbox(t),{file,deps,now,say,logs}=d;
    deps.state=H.bos();
    kohne(d,4,4,120000);
    const az={...x,nov:"tg",m:"xeber",_az:true,title:"Bakıda metro stansiyası istifadəyə verilib",publishedAt:new Date(now-5000).toISOString()};
    assert.equal(await TK.tiktok(file,az,deps),null);
    assert.equal(say.opens,0);
    assert.equal(say.status,4);
    assert.equal(deps.state.tiktok.sahibYeri,true);
    assert.match(logs.join(" "),/son qaralama yeri/);
    if (tesdiq) deps.tesdiq=TK.iz(file);
    assert.equal((await TK.tiktok(file,tesdiq?x:sahib,deps))?.net,"tiktok");
    assert.equal(say.uploads,1);
    assert.equal(deps.state.tiktok.qutu,5);
  }
});

test("avtomatik xəbər üçün dördüncü qəbz də yenilənir, dərc təsdiqindən sonra eyni dövrədə göndərilir",async t=>{
  const d=inbox(t),{file,deps,now,say}=d;
  deps.state=H.bos();
  kohne(d,4,4);
  say.hal={q3:"PUBLISH_COMPLETE"};
  const az={...x,nov:"tg",m:"xeber",_az:true,title:"Bakıda yeni avtobus marşrutu açılıb",publishedAt:new Date(now-5000).toISOString()};
  assert.equal((await TK.tiktok(file,az,deps))?.net,"tiktok");
  assert.equal(say.uploads,1);
  assert.equal(deps.state.tiktok.derc,1);
  assert.equal(deps.state.tiktok.qutu,4);
});

test("TikTok dəstək nömrəsi yalnız sahibə gedir, açıq jurnala düşmür və köhnə rədd yenidə qalmır",async t=>{
  const d=inbox(t),{file,deps,now,logs,hal}=d;
  const s=deps.state=H.bos();
  const f=deps.fetch;
  deps.env.SAHIB_TELEGRAM="12345";
  const id="20261219183024ABCD901239";
  deps.fetch=async(url,o)=>url.endsWith("/inbox/video/init/") ?
    new Response(JSON.stringify({error:{code:"spam_risk_too_many_pending_share",log_id:id}}),{status:403}) : f(url,o);
  await TK.tiktok(file,sahib,deps);
  const r={post:["telegram"],tekrar:["tiktok"],qeyriMueyyen:[],gozleyir:true};
  assert.ok(TK.bildiris(s,sahib,r,[],now).includes(id));
  assert.ok(!(JSON.stringify(s)+logs.join(" ")).includes(id));
  assert.ok(!TK.bildiris(s,sahib,r,[],now+saat).includes(id));
  deps.fetch=f;
  await TK.tiktok(file,sahib,{...deps,now:now+601000});
  assert.equal(hal().inboxLog,undefined);
  assert.ok(!TK.bildiris(s,sahib,r,[],now+601000).includes(id));
});

test("TikTok qəbzi yalnız tətbiqdəki bildirişə yönəldir, şəxsi cavab üçün video faylı saxlanmır",async t=>{
  const {file,now}=inbox(t);
  const K=script("v2/kanal"),s=H.bos();
  let say=0;
  const f=async(url,o)=>{
    say++;
    assert.equal(o.body.get("chat_id"),"@sekkizulduz_az");
    return new Response(JSON.stringify({ok:true,result:{message_id:41,chat:{type:"channel",username:"sekkizulduz_az"},video:{file_id:"channel-only"}}}));
  };
  const q=await K.gonder(file,sahib,{env:{...env,SAHIB_TELEGRAM:"12345"},fetch:f});
  assert.deepEqual(q,{net:"telegram",id:"41",link:"https://t.me/sekkizulduz_az/41"});
  const m=TK.bildiris(s,sahib,{post:["tiktok","telegram"]},[q],now);
  assert.match(m,/Входящие → Уведомления системы → Платформа TikTok/);
  assert.doesNotMatch(m,/Telegram|Черновики|channel-only/);
  assert.equal(say,1);
});

function avtoHazir(t) {
  const d=inbox(t), {file,dir,now,deps}=d, state=deps.state=H.bos();
  deps.env.VIDEO_V2_CANLI="1";
  const elave=(id,at,nets=["facebook"])=>{
    fs.writeFileSync(file,"0000ftypvideo-8ulduz.az-"+id);
    const v={...x,id,hash:"fayl-"+id,title:"Bakıda yeni avtobus marşrutu açılıb "+id,
      _az:true,nov:"tg",m:"xeber",publishedAt:new Date(at-30000).toISOString(),xeberSon:at+210000};
    script("v2/son-kadr").qeyd(v,file);
    H.qeydPost(state,v,at,nets);
    return N.avtoPaket(state,deps.env,dir,file,v,at+8000);
  };
  const ctx={state,dir,now,env:deps.env,log:deps.log,f:deps.fetch,
    opts:{qerarAl:async()=>[],paylas:async()=>assert.fail("ictimai paylaşım təkrarlanmamalıdır")},
    VE:{blokSebebi:()=>"",istisnaVar:()=>false},VTK:{silinibTekrar:()=>""},siyaset:()=>""};
  return {...d,state,ctx,elave};
}

test("hazır avtomatik videolar yer açılan kimi təzədən köhnəyə, ikinci ictimai dərc olmadan gedir",async t=>{
  const d=avtoHazir(t),{elave,state,say,ctx,now,hal,logs}=d;
  const a=elave("bir",now-900000,["instagram"]);
  const b=elave("iki",now-600000);
  assert.ok(a && b);
  kohne(d,5,5);
  // İlk cəhdi server dayandırıb. Dərc təsdiqi gələndə növbə oyanır.
  hal().pause=hal().inboxPause=Math.floor(now/1000)+600;
  hal().inboxStep=1;
  await TK.izle(state,d.deps);
  await N.isle(ctx);
  assert.equal(say.opens,0);
  say.hal={q1:"PUBLISH_COMPLETE",q2:"PUBLISH_COMPLETE",q3:"PUBLISH_COMPLETE"};
  let oyandi=0;
  const oyat=()=>oyandi++;
  ctx.opts.oyat=oyat;
  await TK.izle(state,{...d.deps,now:now+31000,oyat});
  assert.equal(oyandi,1);
  await N.isle({...ctx,now:now+32000});
  assert.equal(say.uploads,1,logs.join("\n"));
  assert.ok(hal().posted.iki?.p);
  assert.ok(!hal().posted.bir);
  await N.isle({...ctx,now:now+37000});
  assert.equal(say.uploads,2,logs.join("\n"));
  assert.equal(state.gozle.length,0);
  assert.deepEqual(state.posted.map(p=>p.nets),[["instagram","tiktok"],["facebook","tiktok"]]);
  await N.isle({...ctx,now:now+39000});
  assert.equal(say.opens,2);
  assert.equal(state.tiktok.qutu,4);
});

test("son yer sahibin əmri gözləməyəndə də avtomatik montaja getmir",async t=>{
  const d=avtoHazir(t),{elave,state,ctx,say,now}=d;
  kohne(d,4,4,saat-50000);
  elave("nomre",now-180000);
  await N.isle({...ctx,sahibGozleyir:true});
  assert.equal(say.opens,0);
  await N.isle(ctx);
  assert.equal(say.opens,0,d.logs.join("\n"));
  assert.equal(state.gozle.length,1);
  assert.equal(state.tiktok.sahibYeri,true);
  assert.equal(script("v2/ritm").avtoQutuYeri(state,now,d.deps.env),false);
  t.mock.method(Date,"now",()=>now+62000);
  say.hal={q0:"PUBLISH_COMPLETE"};
  await TK.izle(state,{...d.deps,now:now+61000});
  await N.isle({...ctx,now:now+62000});
  assert.equal(say.uploads,1);
  assert.equal(state.gozle.length,0);
});

test("avtomatik TikTok paketinə yalnız təsdiqli açıq dərcdən sonra icazə var, vaxt və fayl dəyişdirilmir",async t=>{
  for(const sebeb of ["dərcsiz","qəbz","müddət","vaxtı keçib","dəyişib","başqa rezerv","siyasət","söndürülüb"]){
    const {state,ctx,say,elave,now,dir}=avtoHazir(t);
    const g=elave("qorunan",now-60000,sebeb==="dərcsiz"?[]:sebeb==="qəbz"?["youtube","tiktok"]:["youtube"]);
    if(["dərcsiz","qəbz"].includes(sebeb)){ assert.equal(g,undefined); continue; }
    assert.ok(g);
    if(sebeb==="müddət") g.until+=saat;
    if(sebeb==="vaxtı keçib") ctx.now=now+saat;
    if(sebeb==="dəyişib") fs.writeFileSync(path.join(dir,g.iz+".enc"),"x");
    if(sebeb==="başqa rezerv") state.posted[0].t++;
    if(sebeb==="siyasət") ctx.siyaset=()=>"blok";
    if(sebeb==="söndürülüb") ctx.env.TIKTOK="0";
    await N.isle(ctx);
    assert.equal(say.opens,0,sebeb);
    assert.equal(say.uploads,0,sebeb);
  }
});

test("son saatın beşinci yeri də sahib və imzalı təsdiq üçün qalır, saat keçəndə avtomatik növbə açılır",async t=>{
  for (const hal of ["sahib","təsdiq","avtomatik"]) {
    const d=avtoHazir(t),{elave,state,ctx,say,now,file,deps}=d;
    kohne(d,4,0,saat-90000);
    elave("son"+hal,now-120000);
    await TK.izle(state,deps);
    const R=script("v2/ritm");
    assert.equal(state.tiktok.sahibYeri,true);
    assert.ok(!R.plan(state,now,deps.env,{nov:"tg",m:"xeber",_az:true}).az.includes("tiktok"));
    assert.ok(R.plan(state,now,deps.env,sahib).sahib.includes("tiktok"));
    await N.isle(ctx);
    assert.equal(say.opens,0);
    if(hal==="avtomatik"){
      t.mock.method(Date,"now",()=>now+96000);
      await TK.izle(state,{...deps,now:now+95000});
      await N.isle({...ctx,now:now+96000});
    }else{
      if(hal==="təsdiq") deps.tesdiq=TK.iz(file);
      await TK.tiktok(file,hal==="sahib"?sahib:x,deps);
    }
    assert.equal(say.uploads,1,hal+" "+d.logs.join(" "));
  }
});

test("TikTok həddi bir saatdan gec açılanda imzalı montaj yenidən başladıqdan sonra bir dəfə inbox-a gedir",async t=>{
  for(const tesdiq of [true,false]){
    const d=inbox(t),{dir,file,now,say,deps}=d, state=deps.state=H.bos();
    const v={...sahib,nov:"sahib",botTesdiq:tesdiq,gelib:new Date(now-5000).toISOString()};
    script("v2/son-kadr").qeyd(v,file);
    const nets=["facebook","instagram","youtube","telegram"].map(net=>({net}));
    nets.tekrar=["tiktok"];
    H.qeydPost(state,v,now,nets.map(n=>n.net));
    kohne(d,5,5,24*saat-95*60000);
    // Əvvəlki versiyada açılmış bir saatlıq növbə.
    assert.ok(N.sahibPaket(state,env,dir,file,v,now,nets).gozleyir);
    const [g]=state.gozle;
    const ilk=now-5000;
    assert.equal(g.until,ilk+saat);
    say.redd="spam_risk_too_many_pending_share";
    assert.equal(await TK.tiktok(file,v,deps),null);
    assert.equal(state.tiktok.qutuFasilesi,true);
    const ctx={dir,state,env,now:now+10000,opts:{qerarAl:async()=>[]},log:deps.log,f:deps.fetch,
      VE:{blokSebebi:()=>"",istisnaVar:()=>false},VTK:{silinibTekrar:()=>""},siyaset:()=>""};
    await N.isle(ctx);
    assert.equal(g.until,ilk+2*saat);
    assert.equal(say.uploads,0);
    const disk=path.join(dir,"hal.json");
    H.yaz(disk,state);
    ctx.state=H.oxu(disk);
    ctx.now=now+95*60000+1000;
    say.redd="";
    await TK.izle(ctx.state,{...deps,now:ctx.now});
    await N.isle(ctx);
    assert.equal(say.uploads,1,JSON.stringify(d.logs));
    assert.deepEqual(ctx.state.gozle,[]);
    assert.deepEqual(ctx.state.posted[0].nets.sort(),["facebook","instagram","telegram","tiktok","youtube"]);
    await N.isle({...ctx,now:ctx.now+60000});
    assert.equal(say.uploads,1);
  }
});

test("Beş köhnə bildiriş zamanı həqiqi Təsdiq üçün qərarı TikTok verir, eyni yükləmə təkrarlanmır", async t=>{
  const d=inbox(t),{file,dir,deps,say,now,logs}=d;
  const state=deps.state=H.bos();
  kohne(d,5,5);
  const v={...x,hash:"ilk-montaj"};
  script("v2/son-kadr").qeyd(v,file);
  const g=N.paket(state,env,dir,file,v,42,now);
  const q={token:g.token,mesaj:42,t:now,qerar:"tesdiq"};
  q.imza=D.imza(env.TELEGRAM_BOT_TOKEN,q);
  const opts={qerarAl:async()=>[q],rezerv:async()=>({ok:true,yalniz:["facebook"]}),
    paylas:async()=>[{net:"facebook"}],tiktok:TK.tiktok};
  const at=ms=>N.isle({state,dir,env,now:now+ms,opts,log:s=>logs.push(s),f:deps.fetch,
    VE:{blokSebebi:()=>"",istisnaVar:()=>false},VTK:{silinibTekrar:()=>""},siyaset:()=>""});
  await at(0);
  assert.equal(state.posted[0].botTesdiq,true);
  const y={...v,tesdiqli:true,botTesdiq:true};
  const call={...deps,tesdiq:g.iz,tikSon:now+saat,now:now+61000};
  const imza=g.icaze;
  g.icaze="saxta";
  assert.equal(await TK.tiktok(file,y,call),null);
  assert.equal(say.opens,0);
  g.icaze=imza;
  say.redd="spam_risk_too_many_pending_share";
  await at(62000);
  assert.equal(say.opens,1,logs.join(" "));
  assert.equal(say.uploads,0);
  assert.equal(state.tiktok.qutuFasilesi,true);
  await at(125000);
  assert.equal(say.opens,1);
  say.redd="";
  await at(190000);
  await at(260000);
  assert.equal(say.uploads,1,logs.join(" "));
  assert.deepEqual(state.posted[0].nets.sort(),["facebook","tiktok"]);
  assert.equal(state.gozle.length,0);
});

test("Gözləyən siyahı yalnız açıq videonun yoxlanmış vaxtıdır, şəxsi məlumat və köhnə rezerv çıxmır",async t=>{
  const d=inbox(t),{deps,now,say,hal}=d;
  const state=H.bos();
  kohne(d,5,5);
  const times=[];
  for(let i=0;i<5;i++){
    const id="old"+i, e=hal().posted[id], t=e.t*1000;
    times.push(t);
    e.rezT=e.t-10;
    state.posted.push({id,t:e.rezT,nets:i===1?["tiktok"]:["instagram","tiktok"],vaxt:{tiktok:t}});
  }
  hal().posted.old2.rezT--;
  say.hal={q3:"PUBLISH_COMPLETE"};
  await TK.izle(state,deps);
  assert.deepEqual(state.tiktok.gozleyenVaxtlar,[times[4],times[0]]);
  assert.doesNotMatch(JSON.stringify(state.tiktok),/old[0-4]|q[0-4]|secret-access/);
  say.hal.q4="PUBLISH_COMPLETE";
  await TK.izle(state,{...deps,now:now+61000});
  assert.deepEqual(state.tiktok.gozleyenVaxtlar,[times[0]]);
});

test("Eyni yükləmənin təsdiqli ictimai post nömrəsi köhnə bildirişin yerini açır, beşinci yer qalır", async t=>{
  const d=avtoHazir(t), {state,ctx,now,elave,say,hal}=d;
  kohne(d,4,4,120000);
  hal().posted.old2.t=Math.floor((now-saat+50000)/1000);
  elave("ilk",now-900000);
  elave("yeni",now-600000);
  await TK.izle(state,d.deps);
  assert.equal(state.tiktok.qutu,4);
  const normal=d.deps.fetch;
  let id="0", oyandi=0;
  const f=async(url,opt)=>{
    if(url.endsWith("/status/fetch/") && JSON.parse(opt.body).publish_id==="q2")
      return new Response('{"data":{"status":"SEND_TO_USER_INBOX","publicaly_available_post_id":['+id+']}}');
    return normal(url,opt);
  };
  const izle=s=>TK.izle(state,{...d.deps,fetch:f,now:now+s*1000,oyat:()=>oyandi++});
  await izle(31);
  assert.equal(state.tiktok.qutu,4);
  assert.equal(oyandi,0);
  id="7891234567891234567";
  t.mock.method(Date,"now",()=>now+63000);
  await izle(62);
  assert.equal(state.tiktok.qutu,3);
  assert.equal(state.tiktok.derc,1);
  assert.equal(hal().posted.old2.id,id);
  assert.equal(oyandi,1);
  await N.isle({...ctx,f,now:now+63000});
  await N.isle({...ctx,f,now:now+64000});
  assert.equal(say.uploads,1);
  assert.ok(hal().posted.yeni?.p);
  assert.equal(state.tiktok.sahibYeri,true);
  assert.ok(!JSON.stringify(state.tiktok).includes(id));
});

test("Hesab yoxlaması profil adı ilə istifadəçi adını ayırır, məxfi məlumatı çıxarmır",async t=>{
  const d=inbox(t,"user.info.basic,video.upload"), state=H.bos();
  kohne(d,4,4);
  let calls=0;
  const user={open_id:"private-account-id",display_name:"8ULDUZ"};
  const f=async(url,opt)=>{
    if (!url.includes("/user/info/")) return d.deps.fetch(url,opt);
    calls++;
    assert.equal(opt.method,"GET");
    assert.equal(url,"https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name");
    return new Response(JSON.stringify({data:{user}}));
  };
  for (const s of [0,61,122]) await TK.izle(state,{...d.deps,fetch:f,now:d.now+s*1000});
  assert.equal(calls,1);
  assert.equal(state.tiktok.hesab,"ad_uygun");
  assert.doesNotMatch(JSON.stringify(state.tiktok),/private-account-id|8ULDUZ|secret-access/);
  assert.equal(d.say.opens,0);
  const profil={access:"test",scope:"user.info.basic,user.info.profile",openId:user.open_id};
  const yoxla=()=>TT.hesabUyumu(async(url)=>{
    assert.ok(url.endsWith("display_name,username"));
    return new Response(JSON.stringify({data:{user}}));
  },profil);
  user.username="ferqli";
  assert.equal(await yoxla(),"istifadeci_ferqli");
  user.username="8ulduz.az";
  assert.equal(await yoxla(),"istifadeci_uygun");
  user.open_id="ferqli";
  assert.equal(await yoxla(),"baglanti_ferqli");
  assert.equal(await TT.hesabUyumu(async()=>{throw Error("şəbəkə")},profil),"yoxlanmadi");
});

test("4 və daha çox köhnə bildiriş təzə xəbər üçün inbox sorğusunu saxlamır",async t=>{
  for (const n of [4,5,7]) {
    const d=avtoHazir(t), {state,say,ctx,elave,now,hal}=d;
    kohne(d,n,n);
    elave("xeber"+n,now-90000);
    await TK.izle(state,d.deps);
    assert.equal(state.tiktok.qutu,n);
    assert.equal(state.tiktok.saatSay,0);
    const R=script("v2/ritm");
    assert.ok(R.avtoQutuYeri(state,now,d.deps.env));
    assert.ok(R.plan(state,now,d.deps.env,{nov:"tg",m:"xeber",_az:true}).az.includes("tiktok"));
    await N.isle(ctx);
    await N.isle(ctx);
    assert.equal(say.opens,1,d.logs.join(" "));
    assert.equal(say.uploads,1);
    assert.equal(hal().posted["xeber"+n].v,"inbox");
    assert.equal(state.tiktok.saatSay,1);
    assert.deepEqual(state.posted.at(-1).nets,["facebook","tiktok"]);
  }
});

test("Köhnə bildirişlərlə belə sürüşən saatda dörd avtomatik montajdan sonra beşinci yer sahibindir",async t=>{
  const d=avtoHazir(t), {state,say,ctx,elave,now,file,deps}=d;
  kohne(d,5,5);
  for(let i=0;i<5;i++) elave("avto"+i,now-90000-i*1000);
  await TK.izle(state,deps);
  for(let i=0;i<5;i++) await N.isle(ctx);
  assert.equal(say.opens,4,d.logs.join(" "));
  assert.equal(state.tiktok.sahibYeri,true);
  assert.equal(state.gozle.length,1);
  assert.equal(state.gozle[0].id,"avto4");
  const v={...sahib,hash:"sahib-hash",gelib:new Date(now-5000).toISOString()};
  fs.writeFileSync(file,"0000ftypvideo-8ulduz.az-sahib");
  script("v2/son-kadr").qeyd(v,file);
  H.qeydPost(state,v,now,["instagram"]);
  assert.equal((await TK.tiktok(file,v,deps))?.net,"tiktok",d.logs.join(" "));
  assert.equal(say.uploads,5);
  assert.ok(state.tiktok.saatSon>now);
  await N.isle(ctx);
  assert.equal(say.opens,5);
});

test("TikTok real imtinadan sonra növbəni saxlayır, vaxtında yalnız ən təzə montajla davam edir",async t=>{
  const d=avtoHazir(t), {state,say,ctx,elave,now,hal,deps}=d;
  kohne(d,5,5);
  elave("evvel",now-90000);
  say.redd="spam_risk_too_many_pending_share";
  await TK.izle(state,deps);
  await N.isle(ctx);
  assert.equal(say.opens,1);
  assert.equal(say.uploads,0);
  assert.ok(state.tiktok.qutuFasilesi);
  const son=state.tiktok.fasilə;
  elave("sonra",now-60000);
  await N.isle({...ctx,now:son-1000});
  assert.equal(say.opens,1);
  t.mock.method(Date,"now",()=>son+2000);
  say.redd="";
  await TK.izle(state,{...deps,now:son+1000});
  await N.isle({...ctx,now:son+2000});
  assert.equal(say.opens,2,d.logs.join(" "));
  assert.equal(say.uploads,1);
  assert.ok(hal().posted.sonra?.p);
  assert.ok(!hal().posted.evvel?.p);
});

test("Avtomatik qutuda emal, status xətası və xüsusi hədd hələ də qorunur",async t=>{
  for(const sebeb of ["emal","status","hedd"]){
    const d=avtoHazir(t),{state,say,ctx,elave,now,deps}=d;
    kohne(d,5,5);
    elave("hazir",now-90000);
    if(sebeb==="emal")say.hal={q0:"PROCESSING_UPLOAD"};
    if(sebeb==="hedd")deps.env.TIKTOK_MAX_DAY="5";
    if(sebeb==="status"){
      const f=deps.fetch;
      ctx.f=deps.fetch=(u,o)=>u.includes("/status/fetch/") ? new Response("{}",{status:503}) : f(u,o);
    }
    await TK.izle(state,deps);
    await N.isle(ctx);
    assert.equal(say.opens,0,sebeb);
    assert.equal(state.gozle.length,1);
  }
});
