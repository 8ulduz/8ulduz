"use strict";
const test=require("node:test"), assert=require("node:assert/strict");
const v=n=>require("../.github/scripts/"+n+".cjs");
const P=v("v2/paylas"), H=v("v2/hal"), TK=v("v2/qaralama"), C=v("v2/catdir");
const V=v("veziyyet"), TT=v("tiktok");
const env={TELEGRAM_CHAT:"@sekkizulduz_az",TELEGRAM_BOT_TOKEN:"test",TIKTOK_CLIENT_SECRET:"secret",TIKTOK_CLIENT_KEY:"key",GITHUB_TOKEN:"test"};
const x={id:"sahib-1",sahib:true,title:"Bakıda yeni körpü istifadəyə verildi",duration:10,url:"https://video.twimg.com/video.mp4"};

test("Telegram bağlantısı qurulmayıbsa növbə davam edir, itən cavab təkrarlanmır",async()=>{
  const xeta=code=>Object.assign(Error("gizli"),{code});
  for (const [cause,tekrar] of [[xeta("EAI_AGAIN"),true],[xeta("UND_ERR_CONNECT_TIMEOUT"),true],
    [new AggregateError([xeta("ECONNREFUSED"),xeta("ENETUNREACH")]),true],
    [xeta("ECONNRESET"),false],[xeta("UND_ERR_SOCKET"),false],[xeta("ETIMEDOUT"),false],
    [new AggregateError([xeta("ECONNREFUSED"),xeta("ECONNRESET")]),false],[undefined,false]]) {
    let say=0;
    const log=[];
    const nets=await P.paylas(__filename,{...x},{env,state:H.bos(),yalniz:["telegram"],log:s=>log.push(s),
      fetch:async()=>{say++;throw new TypeError("gizli",{cause});}});
    assert.equal(say,1);
    assert.deepEqual(nets.tekrar,tekrar?["telegram"]:[]);
    assert.deepEqual(nets.qeyriMueyyen,tekrar?[]:["telegram"]);
    assert.doesNotMatch(log.join(" "),/gizli/);
  }
});

const paket=state=>Buffer.from(JSON.stringify(V.paket(state,env.TIKTOK_CLIENT_SECRET,"tiktok"))).toString("base64");
test("TikTok yazısının cavabı itəndə yalnız həmin şifrəli nüsxə təsdiqdir",async()=>{
  for(const hal of ["eyni","fərqli","əvvəlki"]) {
    let sha="a",content=paket({auth:"a",posted:{}}),say=0;
    const f=async(u,o)=>{
      if (o.method!=="PUT") return Response.json({sha,content});
      const body=JSON.parse(o.body);
      assert.equal(body.sha,sha);
      if (++say===2) return Response.json({content:{sha:"c"}});
      if (hal!=="əvvəlki") {
        content=hal==="eyni"?body.content.replace(/(.{60})/g,"$1\n"):paket({auth:"b",posted:{}});
        sha="b";
      }
      throw Error("cavab itdi");
    };
    const {state,save}=await TK.anbar(env,f);
    state.posted.x={p:"pid",s:"init"};
    if (hal==="eyni") {
      await save();
      await save();
      assert.equal(say,1);
      state.posted.x.s="SEND_TO_USER_INBOX";
      await save();
      assert.equal(say,2);
    } else {
      await assert.rejects(save,/təsdiqlənmədi/);
      assert.equal(say,1);
    }
  }
});
test("əvvəlki TikTok qəbzi növbəti status xətasından asılı deyil, başqa rezervə düşmür",async t=>{
  const now=Date.now(),rezT=Math.floor(now/1000)-600,hal=H.bos(),log=[];
  const qeyd={p:"pid",v:"inbox",s:"SEND_TO_USER_INBOX",rezT,t:rezT+2};
  const content=paket({auth:"a",posted:{x:qeyd,y:{...qeyd,rezT:rezT-2},z:{...qeyd,s:"upload_unknown"}}});
  hal.posted=["x","y","z"].map(id=>({id,t:rezT,nets:["instagram"],hedefler:["instagram","tiktok"]}));
  t.mock.method(TT,"run",async()=>{throw Error("məxfi");});
  const deps={env,log:s=>log.push(s),fetch:async()=>Response.json({sha:"a",content})};
  await TK.izle(hal,{...deps,now});
  await TK.izle(hal,{...deps,now:now+70000});
  await C.bitir();
  assert.deepEqual(hal.posted.map(p=>p.nets),[["instagram","tiktok"],["instagram"],["instagram"]]);
  assert.equal(hal.posted[0].vaxt.tiktok,qeyd.t*1000);
  assert.equal(log.filter(s=>s.includes("gecikmiş qəbz")).length,1);
  assert.match(log.join(" "),/status və hesabın yoxlanması/);
  assert.doesNotMatch(log.join(" "),/məxfi|pid/);
});
