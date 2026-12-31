"use strict";
const crypto = require("node:crypto");
const duz = s => String(s||"").normalize("NFKC").toLowerCase().replace(/\u0307/g,"")
  .replace(/[ə]/g,"e").replace(/ı/g,"i").replace(/ö/g,"o").replace(/ü/g,"u")
  .replace(/ğ/g,"g").replace(/ş/g,"s").replace(/ç/g,"c").replace(/[^\p{L}\p{N}]+/gu," ").trim();
const metn = x => duz([x.title,x.text,x.tesvir].filter(Boolean).join(" "));
function lider(x) {
  if (x.sahib || x.kino || x.m === "kino" || x.m === "tamaşa") return false;
  if (x.lider === true || /^@?azpresident$/i.test(x.hesab||"")) return true;
  const s=metn(x);
  return /\b(?:ilham|i) (?:eliyev|aliyev)|\bprezident ilham\b|\baz[eə]rbaycan(?: respublikasinin)? (?:prezident|lideri)|\baz[eə]rbaycan ve (?:[a-z]+ ){1,3}prezidentleri|\b[a-z]+ ve azerbaycan prezidentleri|\baz[eə]rbaycan cumhurbaskan|ильхам алиев|президент азербайджан/.test(s);
}
function qrup(x) {
  if (lider(x)) return "prezident";
  if (x.kino || x.m === "kino") return "kino";
  if (x.m === "hava") return "hava";
  const s=metn(x);
  for (const [ad,re] of [
    ["hava",/\b(?:yagis|hava proqnoz|kulek|qasirg|leysan|saxta hava|qar yag|hidrometeorol)/],
    ["idman",/\b(?:idman|futbol|cempion|qol |stadion|matc|boks|gules|olimpi|premyer liqa|oyununda)/],
    ["neqliyyat",/\b(?:metro|yol hareket|surucu|tixac|avtobus|qatar|neqliyyat|reys|azerbaycan hava yollari)/],
    ["tehsil",/\b(?:mekteb|imtahan|telebe|muellim|universitet|tehsil|sagird)/],
    ["sehiyye",/\b(?:xestexana|sehiyye|hekim|tibbi|derman|poliklinik)/],
    ["iqtisadiyyat",/\b(?:iqtisad|manat|qiymet|maas|pensiy|vergi|gomruk|bahalas|ucuzlas|bazar|biznes|sahibkar)/],
    ["medeniyyet",/\b(?:teatr|sehne|musiqi|konsert|mugenn|rejissor|medeniyyet|film|festival|sergi|aktrisa|aktyor)/],
    ["hadise",/\b(?:partlayis|qez[aə]|yangin|olubler|sel bas|zelzele|cinayet|hebs|xilas)/],
    ["temir",/\b(?:temir|tamir|usta |diy |tikinti|insaat|ev tik|ev yap|construction|repair|mimar|handyman)/],
    ["siyaset",/\b(?:sammit|g ?20\b|dovlet basci|prezident|nazirler kabineti|parlament|milli meclis|danisiqlar|diplomati)/]
  ]) if (re.test(s)) return ad;
  return "";
}
// Xəbərin mövzusu mənbənin adına və ya baxış sayına görə dəyişmir.
// Xüsusilə qəza, sürücü və qaraj xəbərləri ayrı bölmələrə dağılmasın.
const neqliyyat = /\b(?:avtomobil|elektromobil|avto(?:qeza|servis|yuma|park|salon|xuliqan)|motosik|moped|masin(?!qayir)|surucu|sukan arxa|taksi(?!t)|(?:mikro)?avtobus|neqliyyat vasite|qaraj|parkinq|parkovka|parklanma)/;
const marka = /\b(?:mercedes|bmw\b|toyota|hyundai|nissan|range rover|land rover|lada\b|vaz \d)/;
const hereket = /\b(?:yol (?:neqliyyat|hereket|polisi|patrul|qaydalar|ayric)|b?dypi?\b|ypx\b|tixac|svetofor|piyada kecid|piyada(?:ni)? vur|qirmizi isiqda kec|qarsi zola[gq]|neqliyyatin hereket|videoregistrator|dashcam|road accident|car crash)/;
const basqa = /\b(?:demir ?yol|qatar|metro|teyyare|helikopter|aviasiya|ucus|gemi|enerji|elektrik|qaz kemer|su xett|boru xett|aes\b|medende)/;
const yol = /\b(?:yol(?:da|un|u|unda|lar\w*)?\b|prospekt|sose|magistral|tunel|dairesi|kuce|korpu)/;
const hadise = /\b(?:qeza(?!li)|toqqus|cirpil|hereket\w* (?:mehdudlas|dayandir)|sixliq)/;
function avtomobil(t) {
  // Məişət texnikası, maşın tərcüməsi və maşın öyrənməsi ayrıca mövzudur.
  const s=t.replace(/\b(?:(?:paltaryuyan|qabyuyan|tikis|hesablama) masin\w*|masin (?:oyren|tercume)\w*)/g," ");
  if (neqliyyat.test(s) || marka.test(s) || hereket.test(s) ||
      /(?:^| )(?:дтп(?: |$)|автомобил|автобус|водител|дорожно транспорт|пробк[аиу])/u.test(s)) return true;
  // “Qəza” və “kamera” ayrılıqda avtomobilə dəlalət etmir.
  return !basqa.test(s) && ((yol.test(s) && hadise.test(s)) ||
    /\b(?:qeza toret|qeza(?:nin)? (?:ani|goruntuleri) kameraya|qezaya sebeb olan manevr|tehlukeli otme|yol(?:u|lar\w*)? (?:baglan|bagli))/.test(s));
}
function bolme(x) {
  const q=x.bolme || qrup(x);
  if (x.kino || x.proqnoz || x.nov==="hava" || q==="prezident") return q;
  const s=duz([x.title,x.text,x.tesvir,x.summary].filter(Boolean).join(" ")
    .replace(/(?:https?:\/\/|www\.|@)\S+/gi," "));
  if (avtomobil(s)) return "avtomobil";
  if (q) return q;
  if (/\b(?:texnolog|robot|internet|kosmos|peyk|dron|suni intellekt|smartfon|komputer|kompyuter)/.test(s)) return "texnologiya";
  if (/\b(?:tebiet|mese(?:de|ler|si)?\b|ceyran|heyvan|ekolog|milli park|qoruq|cayinda su)/.test(s)) return "tebiet";
  if (/\b(?:polis|mehkeme|ogurluq|deleduz|saxlanil|qacaqmal|yanir|yanib|cirpil)/.test(s)) return "hadise";
  if (/\b(?:xalq artisti|sair\b|kitab|muzey|ressam)/.test(s)) return "medeniyyet";
  if (/\b(?:isegoturen|isci\b|emek muqavile|muavinet|sosial yardim)/.test(s)) return "sosial";
  return ["idman","tehsil","sehiyye","siyaset","medeniyyet","iqtisadiyyat","sosial"].includes(x.category) ? x.category : "";
}

// İki hesabın qəbzi və başqa hesaba çatdırılan eyni montaj bir mövzudur.
// Yalnız redaksiyanın öz xəbəri və hələ qüvvədə olan rezervi nəzərə alınır.
const aciq = n=>n==="facebook" || n==="instagram" || n==="youtube";
function tarix(state,now,ara=3600e3) {
  const Q=require("./qayda.cjs");
  const say=new Map(), adlar=new Set(), izler=new Set();
  for (const p of [...(state.evvel||[]),...(state.posted||[])]) {
    if (!p || Q.payNovu(p)!=="az" || p.kino || p.tesdiqli || p.proqnoz || p.nov==="hava") continue;
    const t=p.t*1000;
    const catdi=p.nets?.some(n=>{
      const vaxt=p.vaxt?.[n] || p.bitdi || t;
      return aciq(n) && vaxt>now-ara && vaxt<=now;
    });
    const gedir=p.proses && t<=now && now-t<Math.min(ara,Q.PROSES_XEBER_MS) &&
      (!p.hedefler || p.hedefler.some(aciq));
    if (!catdi && !gedir) continue;
    if ((p.id && adlar.has(p.id)) || (p.hash && izler.has(p.hash))) continue;
    const q=bolme(p);
    if (!q) continue;
    if (p.id) adlar.add(p.id);
    if (p.hash) izler.add(p.hash);
    say.set(q,(say.get(q)||0)+1);
  }
  return say;
}
function menbe(x) {
  return duz(x.hesab || x.kanal || /^(?:tg|ig)-([^/]+)\//.exec(x.id||"")?.[1] || x.source).slice(0,64);
}
function qeyd(x) {
  const m = { bolme: bolme(x), menbe: menbe(x) };
  if (lider(x)) m.lider=true;
  if (x.coxMuhum === true) m.coxMuhum=true;
  if (x.hadiseId) m.hadiseId=String(x.hadiseId);
  if (x.ikinci === true) m.ikinci=true;
  if (x._avtoId) m._avtoId=x._avtoId;
  if (x.botTesdiq) m.botTesdiq=true;
  if (x.goruntuIzi) m.goruntuIzi=x.goruntuIzi;
  if (x.nitqIzi) m.nitqIzi=x.nitqIzi;
  return m;
}
// Açıq mətn saxlanmır. Beş ardıcıl sözdən iz çıxarılır. Köçürülmüş hissənin
// əvvəlindəki və sonundakı əlavə cümlələr ortadakı uyğunluğu dəyişmir.
function nitqIzi(cumleler) {
  const soz = duz(cumleler).split(/\s+/).filter(Boolean);
  if (soz.length<12) return "";
  const hisseler = new Set();
  for(let i=0;i+5<=soz.length && hisseler.size<180;i++) {
    const p=soz.slice(i,i+5);
    if(new Set(p).size<4) continue;
    hisseler.add(crypto.createHash("sha256").update(p.join(" ")).digest("base64url").slice(0,8));
  }
  return [...hisseler].join("");
}
function eyniNitq(a,b) {
  if (typeof a!=="string" || typeof b!=="string" || a.length<64 || b.length<64) return false;
  const x=new Set(a.match(/.{8}/g)), y=new Set(b.match(/.{8}/g));
  let n=0;
  for(const w of x) if(y.has(w)) n++;
  return n>=7 && (n>=24 || n/Math.min(x.size,y.size)>=0.45);
}
const redaksiya = (p,now) => p && p.pay !== "sahib" && p.nov !== "sahib" &&
  (p.nets?.length || (p.proses && now-p.t*1000 < 900000));
const xeber = p => p.pay==="az" || (p.pay==null && p.az) || lider(p);
function sonXeberler(state,now) {
  return (state.posted||[]).filter(p=>redaksiya(p,now) && xeber(p)).sort((a,b)=>b.t-a.t);
}
function novbe(x,state,now) {
  // Qalan hesaba eyni montajın çatdırılması yeni mövzu seçimi deyil.
  if (!x.sahib && !x._capraz && !x.proqnoz && !x.tesdiqli && !x.botTesdiq &&
      bolme(x)==="avtomobil" && require("./qayda.cjs").azSayilir(x) && tarix(state,now).has("avtomobil"))
    return "avtomobil mövzusu artıq seçilib, başqa xəbər gözlənilir";
  return "";
}
function limit(x,state,now) {
  if (!lider(x)) return "";
  if (sonXeberler(state,now).slice(0,5).some(lider))
    return "Prezident mövzusundan sonra 5 başqa Azərbaycan xəbəri gözlənilir";
  return "";
}
// İdman növlərini ayır. Mənbənin mövzu etiketi və kadr yoxlaması
// da nəzərə alınır. Sahibin əmrinə və kino proqramına aid deyil.
function istiqamet(x) {
  const t=metn(x)+" "+duz([x.m,x.category,x.movzu,x.hesab].join(" "));
  if (x.sehneNovu==="basketbol" || /(?:^| )(?:basketbol|basketball|ribaund|triple double|slam dunk|three pointer|nba\b|wnba\b|euroleague|баскетбол|lebron james|stephen curry|dunk contest)/u.test(t)) return "basketbol";
  if (x.sehneNovu==="futbol" || /(?:^| )(?:futbol|football|soccer|футбол|penalti|penalty kick|qapici|goalkeeper|qol vur|qol atdi|offside|uefa|fifa|champions league|premier league|premyer liqa|avropa liqasi|rabona|het trik|serbest zerbe|kunc zerbesi|qol pasi|penaltiler|ballon d or|goal scorer|messi\b|ronaldo\b|real madrid\b|premierleague\b|brfootball\b|barc[aə] fc|fcbarcelona\b|laliga\b)/u.test(t)) return "futbol";
  if (x.sehneNovu==="pisik" || /(?:^| )(?:pisik|kedi|кот(?:ик|ёнок|енок|ы|а|у|ов|ята)?(?: |$)|кошк|котят|(?:cat|cats|kitten|kittens|kitty|kitties|catsoftwitter|catsvideos)(?: |$))/u.test(t)) return "pisik";
  for (const [q,re] of [
    ["hadise",/\b(?:cinayet|xilas|tehlukeli veziyyet|polis[e ]|saxlanil|yan(gin|di)|qezaya|qeza |toqqusdu|asib dasdi|su bas|avtomobil vur|daginti|sel bas|rescue|accident|collision|earthquake|explosion|firefighter|flood)/],
    ["texnologiya",/\b(?:suni intellekt|texnolog|robot|dordayaqli|telefon|smartfon|komputer|kompyuter|pilotsuz|kosmos|cihaz|ixtira|iphone|smartphone|innovation|technology|gadget|invention|drone|spacecraft)/],
    ["avtomobil",/\b(?:avtomobil|masin|motosik|tesla|car\b|cars\b|vehicle|motorcycle|racing|araba|sukan|volkswagen|mercedes|bmw\b|toyota|ferrari|hyundai|muherrik|elektromobil|yaris avtomobili|truck\b|supercar|driver\b)/],
    ["heyvan",/\b(?:itler|iti |itin |kopek|heyvan|qus |ayi |aslan|panda|zubr|it balasi|bala it|ve[hx]si|delfin|fil |meymun|baliq|qartal|ceyran|maral|tulku|dovsan|dovshan|horse\b|parrot|elephant|monkey|bird\b|bear\b|dog\b|dogs\b|animal|puppy|wildlife|lion\b)/],
    ["aile",/\b(?:usaq|korp[eə]|atasi|anasi|ata |ana |aile|evlili|ovlad|neve\b|nevesi|qizini|qizina|oglu|oglan|bacisi|qardasi|heyat yoldasi|toy merasim|yasli (usaq|qiz|oglan)|kiz |cocuk|baby|babies|father|mother|kids?\b|child|daughter|family|toddler|wedding|parents|dad |mom |grandpa|grandma)/],
    ["yumor",/\b(?:gulmeli|zarafat|yumor|komik|funny|joke|prank|comedy)/],
    ["tebiet",/\b(?:tebiet|dag |okean|deniz|mese |menzere|qis fesli|gun batimi|selale|sahil|milli park|landscape|sunset|waterfall|ocean|nature|mountain)/],
    ["metbex",/\b(?:metbex|yemek|corek|tursulu as|plov|restoran|kabab|sirniyyat|xemir|resept|metbeyi|sup |dolma|tort |pizza|dessert|chef\b|food|cook|recipe)/],
    ["sehiyye",/\b(?:xerceng|mualice|xestelik|huceyre|cerrah|emeliyyat masasi|tibb |saglamliq|health|surgeon|medical|doctor\b)/],
    ["bacariq",/\b(?:meharet|senetkar|resm |ressam|yaradici|el isi|akrobat|rekord|maharet|istedad|tryuk|ustaliq|masterpiece|talent|skills?|craft|drawing|acrobat|artist\b|stunt|trick shot)/],
    ["siyaset",/\b(?:g20\b|g 20\b|tramp\b|trump\b|putin|zelenski|pasinyan|prezident|sammit|savas|muharibe|terrorla|herbi |nato\b|muqavile imzala|nazir |dovlet basci|president|prime minister|summit|missile|military)/],
    ["neqliyyat",/\b(?:tunel|prospekt|qatar|yolunda|korpusu|stansiya|teyyare|ucus|pilot |plane\b|airplane|airport|train\b|aircraft|traffic|railway)/],
    ["idman",/\b(?:tennis|gules|gimnast|voleybol|boks|idman|boxing|wrestling|volleyball|gymnast|athlete|mma\b|ufc\b)/],
    ["medeniyyet",/\b(?:concert|music|film|actor|singer|dance|reqs|televiziya|verilisi|aparici|ifasi|piano|mahni|sahnede|stand up)/]
  ]) if(re.test(t))return q;
  return qrup(x) || ({texnika:"texnologiya",yemek:"metbex",idman:"idman"})[x.m] || "";
}
function uygun(x,state,now,avto=false) {
  if(x.sahib || x.kino || x.m==="kino" || x.m==="tamaşa" || x.m==="hava")return true;
  const q=istiqamet(x);
  if(q==="futbol" || q==="pisik") return avto;
  return q!=="basketbol" || avto || !state.basketbolSon || now-state.basketbolSon>=7*86400000;
}
function teklifler(state,x,now) {
  if (x.sahib || x.kino) return;
  if(istiqamet(x)==="basketbol")state.basketbolSon=now;
  state.teklifler=[...(state.teklifler||[]),{menbe:menbe(x),bolme:qrup(x),t:now}].slice(-8);
}
// Təzə və uyğun namizədlərə üstünlük. Başqa seçim yoxdursa xəbər axını bağlı qalmır.
function sira(list,state,now,az) {
  const say=tarix(state,now);
  const evvelki=sonXeberler(state,now).slice(0,5);
  const son=(state.teklifler||[]).filter(x=>now-x.t<86400000).reverse();
  const sonlar=evvelki.map(p=>({menbe:p.menbe||menbe(p),bolme:bolme(p)}));
  return list.map((x,i)=>{
    if (x.sahib) return {x,i,nov:0,say:0,c:0};
    const yerli=az(x), ad=menbe(x), q=yerli ? bolme(x) : qrup(x);
    const evvel=yerli ? sonlar : son;
    const bonus=!yerli && !x.kino && state.igBaxis?.t>now-14*86400000 ? state.igBaxis.bal?.[istiqamet(x)]||0 : 0;
    const c=evvel.reduce((n,p,j)=>n+((ad&&p.menbe===ad?3:0)+(q&&p.bolme===q?2:0))*
      (j===0?4:j<3?2:1),0)-bonus;
    return {x,i,nov:yerli?1:2,say:yerli ? say.get(q)||0 : 0,c};
  }).sort((a,b)=>a.nov-b.nov || a.say-b.say || a.c-b.c || a.i-b.i).map(e=>e.x);
}
module.exports={ bolme,tarix,novbe,istiqamet,uygun,lider,qrup,menbe,qeyd,nitqIzi,eyniNitq,limit,teklifler,sira };
