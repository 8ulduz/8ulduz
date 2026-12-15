"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const T = require("../.github/scripts/v2/tesdiq.cjs");
const N = require("../.github/scripts/v2/novbe.cjs");
const { imza } = require("../.github/scripts/v2/duyme.cjs");
const now = Date.parse("2026-12-15T19:40:00Z");
const env = { TELEGRAM_BOT_TOKEN:"33:test", GH_TOKEN:"test" };

test("dörd önbaxış gözləyə bilər, sahib göndərişi və TikTok onların yerini tutmur", () => {
  const gozle = [{ sahib:true }, { yalnizTikTok:true }, { until:now }];
  const state = { gozle };
  for (let i=0; i<4; i++) {
    assert.equal(T.yerVar(state,now),true);
    gozle.push({ id:String(i), t:now-240000, until:now+1800000 });
  }
  assert.equal(T.yerVar(state,now),false);
  gozle.at(-1).q = { qerar:"tesdiq" };
  assert.equal(T.yerVar(state,now),true);
  state.teklifler = [{ t:now }];
  assert.equal(T.yerVar(state,now+179999),false);
  assert.equal(T.yerVar(state,now+180000),true);
});

test("mesajda Bakı vaxtı və son nişan var, vaxtı keçmiş qərar yenidən açılmır", () => {
  const x = { id:"tg-nümunə/1", m:"xeber" };
  assert.match(T.metn(x,now),/30 dəqiqə.*2026-12-16 00:10/);
  assert.match(T.metn({ ...x, m:"maraqli" },now),/6 saat.*2026-12-16 05:40/);
  const token = T.tokenOf(x.id);
  assert.ok(T.metn(x,now).endsWith("8U2#" + token));
  const g = { token, mesaj:42, t:now, until:now+1800000 };
  for (const t of [g.until-1, g.until, g.until+1]) {
    const q = { token, mesaj:42, qerar:"tesdiq", t };
    q.imza = imza(env.TELEGRAM_BOT_TOKEN,q);
    assert.equal(N.yoxla(g,q,env,t),t<g.until);
  }
});

const qerar = mesaj => {
  const q = { token:T.tokenOf(mesaj), mesaj, t:now+mesaj, qerar:mesaj===2 ? "redd" : "tesdiq" };
  return { ...q, imza:imza(env.TELEGRAM_BOT_TOKEN,q) };
};
test("dörd eynivaxtlı qərar və təkrar çağırış bir-birini jurnalın üstündən silmir", async () => {
  let sha, content, writes=0, conflicts=0;
  const f = async (url,opt) => {
    if (opt.method !== "PUT") {
      assert.ok(url.endsWith("?ref=video-v2-durum"));
      const snapshot = { sha, content };
      return sha ? { ok:true, json:async()=>snapshot } : { status:404 };
    }
    const body = JSON.parse(opt.body);
    assert.equal(body.branch,"video-v2-durum");
    if (body.sha !== sha) { conflicts++; return { status:body.sha ? 409 : 422 }; }
    sha = String(++writes);
    content = body.content;
    return { ok:true, status:200 };
  };
  const qs = [1,2,3,4].map(qerar);
  assert.ok((await Promise.all(qs.map(q=>T.qerarYaz(env,q,f)))).every(Boolean));
  assert.ok(conflicts>0);
  assert.equal(await T.qerarYaz(env,qs[0],f),true);
  assert.equal(writes,4);
  const rows = await T.qerarAl(env,f);
  assert.deepEqual(rows.sort((a,b)=>a.mesaj-b.mesaj),qs);
});

test("oxunmayan jurnala boş siyahı yazılmır", async () => {
  for (const r of [{ status:503 }, { ok:true, json:async()=>({ sha:"old",content:"!" }) }]) {
    const f = async (_,opt) => { assert.notEqual(opt.method,"PUT"); return r; };
    assert.equal(await T.qerarYaz(env,qerar(1),f),false);
  }
});

test("şəxsi bota yalnız sahibin təsdiqini gözləyən video və iki qərar düyməsi gedir",async () => {
  const e={...env,SAHIB_TELEGRAM:"55"};
  let say=0;
  const f=async (url,opt)=>{
    say++;
    assert.ok(url.endsWith("/sendVideo"));
    assert.match(opt.body.toString(),/v2t:.+v2r:/);
    return {json:async()=>({ok:true,result:{message_id:41,chat:{id:55},video:{file_id:"v"}}})};
  };
  const x={id:"tg-x",nov:"tg",m:"xeber"};
  for(const nov of [{_az:true},{m:"hava"},{kino:true,dil:"az",film:"Arşın mal alan"},{sahib:true},{tesdiqli:true}])
    assert.equal(await T.gonder(e,__filename,{...x,...nov},f),false);
  assert.equal(await T.gonder({...e,SAHIB_TELEGRAM:"-123"},__filename,x,f),false);
  assert.equal(say,0);
  assert.equal(await T.gonder(e,__filename,{...x,_az:false},f),41);
  assert.equal(say,1);
});

test("təsdiq gözləyən eyni videonu başqa kanaldan ikinci dəfə bota yollamır",()=>{
  const s={gozle:[{id:"tg-1",hash:"eyni",t:now-240000,until:now+600000}]};
  assert.equal(T.yerVar(s,now,{id:"ig-2",hash:"eyni"}),false);
  assert.equal(T.yerVar(s,now,{id:"ig-3",hash:"ferqli"}),true);
});
