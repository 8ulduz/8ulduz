"use strict";
const test=require("node:test"), assert=require("node:assert/strict");
const Y=require("../.github/scripts/v2/yoxla.cjs");
const metnle=(menbe,extra={})=>Y.YOXLA+JSON.stringify({
  menbe,basliq:"",...Y.menbeFormasi(menbe),menbeEsas:true,tercume:false,...extra
});
const son=parts=>JSON.parse(parts.at(-1).text.slice(parts.at(-1).text.lastIndexOf("\n")+1));

test("Polyakca qısa başlıq: dil ipucu və müəllif hesabı tərcümə sorğusuna gedir",async()=>{
  const src="4x4 - ale patent😊";
  let gonderilen;
  const j=await Y.sorgu(metnle(src,{hesab:"auto_moto_pl"}),[],{gemini:async parts=>{
    assert.equal(parts.length,1);
    gonderilen=son(parts);
    return JSON.stringify({dil:"digər",duzelis:"4x4: belə də fənd olar!",altyazi:[]});
  }});
  assert.equal(gonderilen.metn,"4x4 - ale patent");
  assert.match(gonderilen.dilIpucu,/polyak/);
  assert.equal(gonderilen.muellif,"@auto_moto_pl");
  assert.equal(gonderilen.dilKodu,undefined,"daxili kod modelə getmir");
  assert.equal(Y.basliqSec("",Y.basliqOxu(j),src),"4x4: belə də fənd olar!");
});

test("Dil bilinmirsə ipucu əlavə olunmur, hesab yenə verilir",async()=>{
  let g;
  await Y.sorgu(metnle("Wow",{hesab:"someone"}),[],{gemini:async parts=>{g=son(parts);return JSON.stringify({dil:"digər",duzelis:"Vay",altyazi:[]});}});
  assert.equal(g.dilIpucu,undefined);
  assert.equal(g.muellif,"@someone");
});

test("Müəllif hesabı X, Instagram, TikTok, Telegram linkindən və hesab sahəsindən alınır",()=>{
  assert.equal(Y.menbeHesabi({link:"https://x.com/auto_moto_pl/status/2137602286415196577"}),"auto_moto_pl");
  assert.equal(Y.menbeHesabi({sourceUrl:"https://twitter.com/Some_User/status/1"}),"Some_User");
  assert.equal(Y.menbeHesabi({link:"https://www.instagram.com/moto.pl/"}),"moto.pl");
  assert.equal(Y.menbeHesabi({link:"https://www.tiktok.com/@kierowca/video/1"}),"kierowca");
  assert.equal(Y.menbeHesabi({link:"https://t.me/kanal_pl/12"}),"kanal_pl");
  assert.equal(Y.menbeHesabi({link:"https://x.com/i/status/1",hesab:"ehtiyat"}),"ehtiyat");
  assert.equal(Y.menbeHesabi({hesab:"@kanal"}),"kanal");
  assert.equal(Y.menbeHesabi({}),"");
  assert.equal(Y.menbeHesabi(null),"");
});

test("Boru müəllif hesabını başlıq sorğusuna ötürür",()=>{
  const fs=require("node:fs");
  const s=fs.readFileSync(require.resolve("../.github/scripts/v2/boru.cjs"),"utf8");
  assert.match(s,/const hesab = Y\.menbeHesabi\(sec\);/);
  assert.match(s,/\.\.\.\(hesab \? \{hesab\} : \{\}\) \};/);
});

test("Hərfi tərcümə bir dəfə yenidən soruşulur, düzgün cavab qəbul olunur",async()=>{
  const src="4x4 - ale patent😊";
  const sorğular=[];
  const j=await Y.sorgu(metnle(src,{hesab:"auto_moto_pl"}),[],{gemini:async parts=>{
    sorğular.push(son(parts));
    return JSON.stringify(sorğular.length===1
      ? {dil:"digər",duzelis:"4x4 - hər kəsə patent",altyazi:[]}
      : {dil:"digər",duzelis:"4x4: belə də fənd olar!",altyazi:[]});
  }});
  assert.equal(sorğular.length,2);
  assert.match(sorğular[1].yeniden,/hərfi və ya mənasız/);
  assert.match(sorğular[1].dilIpucu,/polyak/);
  assert.equal(sorğular[1].muellif,"@auto_moto_pl");
  assert.equal(Y.basliqSec("",Y.basliqOxu(j),src),"4x4: belə də fənd olar!");
});

test("Təkrar sorğuda da hərfi tərcümə gəlsə başlıq boş qalır, üçüncü sorğu yoxdur",async()=>{
  const src="4x4 - ale patent😊";
  let n=0;
  const j=await Y.sorgu(metnle(src),[],{gemini:async()=>{n++;return JSON.stringify({dil:"digər",duzelis:"4x4 - hər kəsə patent",altyazi:[]});}});
  assert.equal(n,2);
  const y=Y.basliqOxu(j);
  assert.ok(y);
  assert.equal(y.duzelis,"");
  assert.equal(Y.basliqSec("",y,src),"");
});

test("Təkrar sorğu xəta versə video buraxılır, xəta lentə ötürülmür",async()=>{
  const src="4x4 - ale patent😊";
  let n=0;
  const j=await Y.sorgu(metnle(src),[],{gemini:async()=>{n++; if(n===1) return JSON.stringify({dil:"digər",duzelis:"4x4 - hər kəsə patent"}); throw Error("şəbəkə");}});
  assert.equal(n,2);
  assert.equal(Y.basliqSec("",Y.basliqOxu(j),src),"");
});

test("Düzgün tərcümə təkrar sorğuya getmir",async()=>{
  for (const [src,dil,d] of [["4x4 - ale patent😊","digər","4x4: belə də fənd olar!"],
    ["Drone savaşlarının acımasız iç yüzü.","tr","Dron müharibələrinin amansız iç üzü"],
    ["Why did the train stop?","digər","Qatar niyə dayandı?"]]) {
    let n=0;
    const j=await Y.sorgu(metnle(src),[],{gemini:async()=>{n++;return JSON.stringify({dil,duzelis:d,altyazi:[]});}});
    assert.equal(n,1,src);
    assert.equal(Y.basliqSec("",Y.basliqOxu(j),src),d);
  }
});

test("Dil təxmini və mənasız tərcümə yoxlaması",()=>{
  assert.equal(Y.menbeDili("4x4 - ale patent😊","auto_moto_pl"),"pl");
  assert.equal(Y.menbeDili("Жиза, когда опоздал"),"ru");
  assert.ok(Y.menasizTercume("4x4 - ale patent😊","4x4 - hər kəsə patent","pl"));
  assert.equal(Y.menasizTercume("4x4 - ale patent😊","4x4: belə də fənd olar!","pl"),false);
});

test("Azərbaycan hərfləri olmadan yazılmış tərcümə bir dəfə yenidən soruşulur",async()=>{
  const src="No cap, this is insane 😳";
  let n=0;
  const j=await Y.sorgu(metnle(src),[],{gemini:async()=>{n++;return JSON.stringify(n===1
    ? {dil:"digər",duzelis:"Heqiqeten de, bu aglasigmardir",altyazi:[]}
    : {dil:"digər",duzelis:"Vallahi, bu ağlasığmazdır",altyazi:[]});}});
  assert.equal(n,2);
  assert.equal(Y.basliqSec("",Y.basliqOxu(j),src),"Vallahi, bu ağlasığmazdır");
});

test("Fakt səbəbilə rədd edilən tərcümə burada təkrar sorğuya getmir",async()=>{
  const src="Bakıda güclü yağış yağdı";
  let n=0;
  await Y.sorgu(metnle(src),[],{gemini:async()=>{n++;return JSON.stringify({dil:"digər",duzelis:"Bakıda yağış zamanı bir nəfər həlak olub",altyazi:[]});}});
  assert.equal(n,1);
});
