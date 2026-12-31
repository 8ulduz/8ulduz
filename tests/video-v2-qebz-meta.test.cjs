"use strict";
const test=require("node:test"), assert=require("node:assert/strict");
const M=require("../.github/scripts/v2/qebz-meta.cjs");
const S=require("../.github/scripts/sosial-video.cjs");
const {metaOf}=require("../.github/scripts/v2/paylas.cjs");
const env={FB_PAGE_ID:"123456",IG_USER_ID:"234567",FB_PAGE_TOKEN:"test-user-key"};
const profil={id:env.FB_PAGE_ID,instagram_business_account:{id:env.IG_USER_ID},access_token:"test-page-key"};
const now=Date.parse("2026-12-31T08:00:00Z"), tarix=new Date(now-35000).toISOString();
const x={id:"sahib-1",title:"Bakıda bu gün yeni məktəb binası açılıb",sahib:true,nov:"sahib"};
const meta=metaOf(x,{metaKredit:true});
const ig={id:"17900000000000991",timestamp:tarix,media_type:"VIDEO",media_product_type:"REELS",caption:S.igText(meta)};
const fb={id:"90000000000011923",created_time:tarix,title:x.title,description:S.fbText(meta),
  status:{video_status:"ready",publishing_phase:{status:"complete"}}};
function qur(cavablar) {
  const calls=[];
  const f=async(url,opt)=>{
    const u=new URL(url);
    calls.push({url:u,opt});
    const variant=cavablar[u.pathname.split("/").at(-1)];
    const j=u.pathname.endsWith("/"+env.FB_PAGE_ID) ? cavablar.profil||profil : typeof variant==="function" ? variant(u) : variant;
    if (j instanceof Error) throw j;
    return new Response(JSON.stringify(j),{status:200});
  };
  return {calls,oxu:(net,opts={})=>M.oxu(net,{env,fetch:f,now,...opts})};
}
test("Eyni mətn izini göndərişlə eyni modullar verir, yanlış iz başlıqla əvəz edilmir",async()=>{
  const api=qur({media:{data:[ig]}, video_reels:{data:[fb]},videos:{data:[fb]}});
  for (const net of ["instagram","facebook"]) {
    const rows=await api.oxu(net);
    assert.equal(rows.length,1);
    const [r]=rows;
    assert.equal(r.id,net==="instagram"?ig.id:fb.id);
    assert.equal(r.t,now-35000);
    assert.equal(r.title,x.title);
    const iz=M.iz(net,x);
    assert.match(iz,/^[a-f0-9]{64}$/);
    assert.equal(r.iz,iz);
    assert.equal(M.uygun(net,{...x,qebzIz:{[net]:iz}},r),true);
    assert.equal(M.uygun(net,{...x,qebzIz:{[net]:"a".repeat(64)}},r),false);
    assert.equal(M.uygun(net,x,r),true,"köhnə sahib rezervi");
    assert.equal(M.uygun(net,{title:"Sahibin göndərdiyi video"},{...r,title:"Sahibin göndərdiyi video"}),false);
    assert.equal(M.uygun(net,{title:x.title+"!"},r),false);
    assert.equal(M.uygun(net,x,{...r,etiket:false}),false);
    if (net==="facebook") assert.equal(M.uygun(net,x,{...r,fbTitle:"Digər məktəb"}),false);
    assert.doesNotMatch(JSON.stringify(r),/test-user-key|test-page-key|#video|access_token/);
  }
  assert.equal(api.calls.length,5);
  for (const {url,opt} of api.calls) {
    assert.equal(url.origin,"https://graph.facebook.com");
    assert.equal(opt.method,"GET");
    assert.equal(opt.redirect,"error");
    assert.ok(opt.signal);
    assert.equal(url.searchParams.has("access_token"),false);
    assert.equal(opt.headers.authorization,"Bearer "+(url.pathname.endsWith("/"+env.FB_PAGE_ID)?env.FB_PAGE_TOKEN:profil.access_token));
  }
});

test("Şəkil, köhnə və gələcək paylaşım, emal mərhələsi, qeyri-dəqiq oxşarlıq təsdiq deyil",async()=>{
  const api=qur({
    media:{data:[
      {...ig,id:"1",media_type:"IMAGE"},
      {...ig,id:"2",timestamp:new Date(now+5000).toISOString()},
      {...ig,id:"3",caption:"Başqa xəbər\n"+ig.caption},
      {...ig,id:"4",caption:ig.caption.replace("məktəb","məktəbin")},
      {...ig,id:"5",caption:x.title},
      {...ig,id:"6",timestamp:new Date(now-86400001).toISOString()}
    ]},
    videos:{data:[{...fb,status:{video_status:"ready",publishing_phase:{status:"error"}}}]},
    video_reels:{data:[{...fb,status:{video_status:"processing"}}]}
  });
  const rows=await api.oxu("instagram");
  assert.deepEqual(rows.map(r=>r.id),["3","4","5"]);
  assert.equal(rows.some(r=>M.uygun("instagram",x,r)),false);
  assert.deepEqual(await api.oxu("facebook"),[]);
});

test("Səhifələmə keçidinə açar verilmir, uyğun videolar fərqli nömrələrlə birləşdirilmir",async()=>{
  const api=qur({media:u=>u.searchParams.get("after")==="iki" ? {data:[{...ig,id:"999"}]} :
    {data:[ig],paging:{next:"https://example.invalid/",cursors:{after:"iki"}}}});
  const rows=await api.oxu("instagram");
  assert.equal(rows.filter(r=>M.uygun("instagram",x,r)).length,2);
  assert.ok(api.calls.every(c=>c.url.hostname==="graph.facebook.com"));
});

test("Hesab uyğunsuzluğu, kəsilmiş səhifə və yarımçıq cavab müsbət qəbz yaratmır",async()=>{
  for (const c of [
    {profil:{...profil,id:"3"}},
    {profil:{...profil,instagram_business_account:{id:"4"}}},
    {profil:{...profil,access_token:""},me:{id:"4"}},
    {media:{data:[ig,{...ig,id:"55",media_product_type:undefined}]}},
    {media:{data:[ig],paging:{next:"var"}}},
    {media:{data:[ig],paging:{next:"var",cursors:{after:"dövrə"}}}},
    {media:{data:[ig,{...ig,timestamp:null}]}},
    {media:{data:[ig,{...ig,id:Number(ig.id)}]}},
    {media:{error:{message:env.FB_PAGE_TOKEN}}},
    {media:new Error(profil.access_token)}
  ]) {
    const api=qur({media:{data:[ig]},...c});
    await assert.rejects(api.oxu("instagram"),e=>!String(e).includes("key"));
    assert.ok(api.calls.length<=3);
  }
  const fb1=qur({video_reels:{data:[fb]},videos:{error:{code:4}}});
  await assert.rejects(fb1.oxu("facebook"));
  const fb2=qur({video_reels:{data:[fb]},videos:{data:[{...fb,description:"Başqa paylaşım"}]}});
  await assert.rejects(fb2.oxu("facebook"));
  const fb3=qur({video_reels:{data:[fb]},videos:{data:[{...fb,id:"99",status:undefined}]}});
  await assert.rejects(fb3.oxu("facebook"));
  const oz=qur({profil:{...profil,access_token:""},me:{id:env.FB_PAGE_ID},media:{data:[ig]}});
  assert.equal((await oz.oxu("instagram"))[0].id,ig.id);
});

test("Yeni rezerv təsvirin dəqiq izini tələb edir, formatın texniki fərqi işi pozmur",async()=>{
  const iz=M.iz("instagram",x), p={...x,qebzIz:{instagram:iz}};
  const api=qur({media:{data:[{...ig,caption:ig.caption.normalize("NFD").replaceAll("\n","\r\n")},
    {...ig,id:"99",caption:ig.caption.replace("\n","\nƏlavə mətn\n")}]}});
  const [a,b]=await api.oxu("instagram");
  assert.equal(M.uygun("instagram",p,a),true);
  assert.equal(M.uygun("instagram",p,b),false);
  assert.equal(M.uygun("facebook",p,a),false);
});
