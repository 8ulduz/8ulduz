"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), crypto = require("node:crypto");
const D = require("../.github/scripts/v2/duyme.cjs"), T = require("../.github/scripts/v2/tesdiq.cjs");
const env = { TELEGRAM_BOT_TOKEN:"33:mock_bot_only", SAHIB_TELEGRAM:"22998877", GH_TOKEN:"mock-dispatch" };
const x = {id:"tg-Example/551",title:"Çay süfrəsində maraqlı söhbət",source:"Nümunə"};
const token=T.tokenOf(x.id), date=Date.parse("2026-01-01T08:17:10Z")/1000;
const video={file_id:"file-private_123",file_unique_id:"private-unique_1",duration:27,file_size:1423567};
const old="Təsdiq gözləyir.\n"+x.title+"\nMənbə: "+x.source;
const yeni="Təsdiq etsəniz, video bütün aktiv hesablar üçün növbəyə düşəcək.";
const caption=note=>old+(note ? "\n"+note : "")+"\n8U2#"+token;
function callback(patch={}) {
  return {data:"v2t:"+token,from:{id:Number(env.SAHIB_TELEGRAM),is_bot:false},
    message:{chat:{id:Number(env.SAHIB_TELEGRAM),type:"private"},from:{id:33,is_bot:true},
      date,message_id:44,caption:caption(),video,...patch}};
}
function bus() {
  const sent=[];
  const send=(cb,ok=true)=>D.gonder(cb,env,async (url,opt)=>{
    assert.equal(url,"https://api.github.com/repos/8ulduz/8ulduz/actions/workflows/video-v2-qerar.yml/dispatches");
    assert.equal(opt.method,"POST");
    const body=JSON.parse(opt.body);
    assert.equal(body.ref,"main");
    for (const s of [env.TELEGRAM_BOT_TOKEN,env.SAHIB_TELEGRAM,video.file_id,video.file_unique_id,x.title,x.source]) {
      assert.equal(opt.body.includes(s),false);
    }
    sent.push(JSON.parse(body.inputs.qerar));
    return {ok};
  });
  return {send,sent};
}
test("Köhnə və yeni bot önbaxışının təsdiqi yalnız şifrəli fayl və başlıq daşıyır", async()=>{
  const {send,sent}=bus();
  for (const text of [caption(),caption(yeni),T.metn(x,date*1000),
    caption("Cavab üçün 30 dəqiqə vaxt var (Bakı vaxtı ilə 2026-01-01 12:47)."),
    caption("Cavab üçün 6 saat vaxt var (Bakı vaxtı ilə 2026-01-01 18:17).")]) {
    assert.equal(await send(callback({caption:text})),true);
    const q=sent.at(-1);
    assert.deepEqual(Object.keys(q).sort(),["emr","imza","mesaj","qerar","t","token"]);
    assert.equal(q.imza,D.imza(env.TELEGRAM_BOT_TOKEN,q));
    assert.match(q.emr,/^[a-zA-Z0-9_-]+$/);
    assert.deepEqual(D.ac(q,env),{...video,title:x.title,date});
  }
  assert.equal(new Set(sent.map(q=>q.emr)).size,sent.length);
});
test("Fayl, əmrin vaxtı, bot, sahib, mesaj, qərar və nişan birlikdə qorunur", async()=>{
  const {send,sent}=bus();
  assert.equal(await send(callback(),false),false);
  assert.equal(await send(callback({message_id:45})),true);
  const [q,yeniden]=sent;
  assert.notEqual(q.emr,yeniden.emr);
  assert.deepEqual(D.ac(yeniden,env),{...video,title:x.title,date});
  for (const patch of [{token:"aaaaaaaaaaaa"},{mesaj:45},{t:q.t+1},{qerar:"redd"},
    {emr:yeniden.emr},{emr:q.emr.slice(1)},{emr:""}]) {
    const z={...q,...patch};
    assert.notEqual(D.imza(env.TELEGRAM_BOT_TOKEN,z),q.imza);
    assert.equal(D.ac(z,env),null);
    z.imza=D.imza(env.TELEGRAM_BOT_TOKEN,z);
    assert.equal(D.ac(z,env),null);
  }
  const {emr,...legacy}=q;
  assert.notEqual(D.imza(env.TELEGRAM_BOT_TOKEN,legacy),q.imza);
  assert.equal(D.ac({...q,imza:"0".repeat(64)},env),null);
  assert.equal(D.ac(q,{...env,SAHIB_TELEGRAM:"55"}),null);
  assert.equal(D.ac(q,{...env,TELEGRAM_BOT_TOKEN:"33:other"}),null);
});
test("Saxta, yönləndirilmiş, natamam və səhv başlıqlı təsdiq göndərilmir", async()=>{
  const {send,sent}=bus();
  for (const from of [{id:77},{id:env.SAHIB_TELEGRAM,is_bot:true}])
    assert.equal(await send({...callback(),from}),false);
  for (const patch of [{chat:{type:"group",id:env.SAHIB_TELEGRAM}},{chat:{type:"private",id:77}},
    {from:{id:55,is_bot:true}},{from:{id:33,is_bot:false}},{forward_origin:{}},{forward_from:{}},
    {forward_date:date},{via_bot:{}},{message_id:-1},{date:0},{date:undefined},{video:null},
    {video:{...video,file_unique_id:""}},{video:{...video,file_size:-1}},{video:{...video,file_id:""}},
    {caption:"8U2#"+token},{caption:caption("kənar göstəriş")},{caption:caption()+" "},
    {caption:caption().replace(x.title,"")},{caption:caption().replace("Mənbə:","Mətn:")},
    {caption:caption().replace(token,"ff".repeat(6))}])
    assert.equal(await send(callback(patch)),false);
  assert.equal(sent.length,0);
});
test("Rədd qərarı və köhnə fayl nümunəsi yalnız ilkin imza formasını saxlayır", async()=>{
  const {send,sent}=bus();
  assert.equal(await send({...callback(),data:"v2r:"+token}),true);
  assert.equal(await send(callback({video:{file_id:"v"},date:undefined})),true);
  for (const q of sent) {
    assert.equal(Object.hasOwn(q,"emr"),false);
    assert.equal(q.imza,crypto.createHmac("sha256",env.TELEGRAM_BOT_TOKEN)
      .update(["8U2",token,q.mesaj,q.qerar,q.t].join("|")).digest("hex"));
    assert.equal(D.ac(q,env),null);
  }
});
