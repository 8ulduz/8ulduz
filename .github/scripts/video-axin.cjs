"use strict";
// Seçim, montaj, son yoxlama və bot üçün bir qayda. Şəbəkədən asılı deyil.
const MAX_S = 180, OUTRO_S = 2.8;
const SAHIB_MAX_S = Math.floor(MAX_S - (OUTRO_S + 0.5) - 0.3 + 0.25);
const SAHIB_CEHD = 3, SAHIB_ARA_DEQ = 60, SAHIB_BIZIM_ARA_DEQ = 360, SAHIB_GEDIR_DEQ = 100;
const sehne = b => b?.sehne === true || b?.tip === "sehne";
const ozNisan = b => /^@?8\s*ulduz(?:\s*\.\s*az)?$/iu.test(String(b?.yazi || b?.metn || b?.ad || "").trim());
const loqodur = b => b?.tip === "loqo" && !sehne(b) && !ozNisan(b) && b.danisiq !== true;
// Köhnə paketlərdə danisiq siyahısına səhnə yazıları da düşüb. Yalnız
// mənbənin ayrıca təsnif olunmuş örtüklərini təmizləmək olar.
const menbeYazisi = b => !sehne(b) && !ozNisan(b) && (
  ["danisiq","altyazi","su_nisani","zolaq","kanal_adi","basliq","reklam"].includes(b?.tip) ||
  (!b?.tip && b?.danisiq === true));
function yalnizLoqo(o) {
  if (!o?.sil?.length) return o;
  const metn = o.sil.filter(b => !loqodur(b));
  if (!metn.length) return o;
  return { ...o, sil:o.sil.filter(loqodur), danisiq:[...(o.danisiq || []),...metn] };
}
const merhele = {
  sec:"Seçim", ses:"Səs və tərcümə", montaj:"Montaj", yoxla:"Video və səs yoxlaması",
  real:"Mənbə kadrlarının yoxlanması", ortuk:"Yazı və loqoların son yoxlaması", paylas:"Hesablara göndəriş",
  paket:"Videonun saxlanması", baxis:"Telegram-a önizləmənin göndərilməsi"
};
const addimlar = [
  [/^Xəbər seç/,"sec"],[/^Səs qrupu|^Səsi dinlə/,"ses"],[/^Video hazırla|^Montaj qapısı/,"montaj"],
  [/^Videonu yoxla/,"yoxla"],[/^Real kadr/,"real"],[/^Yad örtük/,"ortuk"],
  [/^Paylaş/,"paylas"],[/^Video \(artefakt/,"paket"],[/^Hazır videonu yalnız sahibə/,"baxis"]
];
function isHali(jobs) {
  const steps = (jobs || []).flatMap(j=>j.steps||[]);
  const step = steps.find(s=>(s.conclusion==="failure" || s.conclusion==="cancelled") && addimlar.some(([re])=>re.test(s.name))) ||
    steps.find(s=>s.status==="in_progress");
  const key = addimlar.find(([re])=>re.test(step?.name||""))?.[1];
  if (!key) return "";
  return merhele[key] + (step.status==="in_progress" ? " davam edir." : " tamamlanmadı. Nəticə növbəyə yazılır.");
}
function sebebOf(s) {
  const v=String(s||"");
  if(v.includes("Montajın vaxtı bitdi"))return "Montajın vaxtı bitdi.";
  if(v.includes("Montaj zamanı video faylı"))return "Video faylı hazırlana bilmədi.";
  if(v.includes("Montaj proqramı"))return "Montaj proqramı xəta ilə dayandı.";
  for (const [re,msg] of [
    [/ffmpeg.*(vaxt bitdi|timeout|irəliləmir|dayandı)/i,"Montajın vaxtı bitdi."],
    [/ffmpeg/i,"Montaj zamanı video faylı hazırlana bilmədi."],
    [/üst-üstə düş|toqquşma/i,"8ulduz başlığı mənbənin yazısı ilə üst-üstə düşüb."],
    [/tərcümə.*rəqəm/i,"Tərcümədə rəqəm mənbəyə uyğun gəlmir."],
    [/tərcümə/i,"Tərcümə yoxlamadan keçmədi."],
    [/başlığın dəqiqliyi|təsdiqlənməyən iddia/i,"Başlığın mənbəyə uyğunluğu təsdiqlənmədi."],
    [/başlıq.*(sığmır|simvol|yarımçıq)/i,"Başlıq ölçü və ya tamlıq yoxlamasından keçmədi."],
    [/kadr qapısı|qara kadr|donmuş kadr/i,"Kadrın keyfiyyəti təsdiqlənmədi."],
    [/şəxsi təsdiq|önizləmə/i,"Önizləmənin çatdırılması təsdiqlənməyib."],
    [/fayl yoxdur|video tapılmadı|real videosu/i,"Mənbədə işlək video tapılmadı."],
    [/Türkiyə (sırası|payı)/i,"Türkiyə videoları üçün ayrılmış növbə gözlənilir."],
    [/3 dəqiqə|çox uzun/i,"Video müddət həddini aşır."],
    [/yad loqo|yad örtük qalıb/i,"Kadrda mənbənin loqosu qalıb."],
    [/kadrlar yoxlanmadı|JSON deyil|Gemini cavab|cavabda kadrlar/i,"Kadr yoxlaması cavab verməyib."],
    [/bulanıq|bağlanır|örtük/i,"Montajda örtük problemi yaranıb."],
    [/yüklənmədi|endirilə bilmədi|yükləmə alınmadı/i,"Mənbədən video endirilmədi."],
    [/dərc təsdiqlənmədi/i,"Platforma dərc olunduğunu təsdiqləməyib."],
    [/səs yoxdur|səssiz|səs eşidilmir/i,"Səs yoxlamadan keçmədi."],
    [/sərt qapı/i,"Məzmun yoxlamadan keçmədi."],
    [/Telegram/i,"Önizləmənin çatdırılması təsdiqlənməyib."],
    [/kvota|429|sorğu həddi/i,"Xidmətin sorğu həddi dolub."],
    [/vaxt bitdi|timeout/i,"Gözləmə vaxtı bitdi."]
  ]) if(re.test(v))return msg;
  return "";
}
function ara(e) {
  if(e.bizim && Number(e.n)>=SAHIB_CEHD) return SAHIB_BIZIM_ARA_DEQ;
  // Yalnız texniki nasazlıq. Paylaşım qeyri-müəyyəndirsə erkən təkrar yoxdur.
  if(e.bizim && e.texniki && ["montaj","baxis","paket","ortuk","yoxla"].includes(e.addim)) return Number(e.n)>1?15:5;
  return SAHIB_ARA_DEQ;
}
function tekrarVaxt(e) {
  return (e.n || e.gec) && Number(e.t)>0 ? (Number(e.t)+ara(e)*60)*1000 : 0;
}
function bagli(e) { return !!(e.s || (Number(e.n)>=SAHIB_CEHD && !e.bizim)); }
function novbeHal(e,now,icaze=[]) {
  if(e.s) return "Paylaşılıb" + (e.nets ? " ("+e.nets+")":"")+".";
  if(e.baxis) {
    if(icaze.includes(String(e.baxis)))return "Təsdiq alınıb. Hesablardan dərc cavabı gözlənilir.";
    if(e.t && now-e.t*1000>70*3600000)return "Təsdiq müddəti bitib. Video dərc edilməyib.";
    return "Hazırlanıb. Botun göndərdiyi videoya cavab olaraq Təsdiq yazın.";
  }
  if(e.p>0)return e.canli || "Video emaldadır. Son qeyd olunan mərhələ seçimdir.";
  if(e.tr===new Date(now+14400000).toISOString().slice(0,10) && e.trSebeb) return "Bu gün Türkiyə payı dolub.";
  if(!e.t || !(e.gec||e.n||e.bizim))return "Seçim növbəsini gözləyir.";
  const deq=Math.ceil((tekrarVaxt(e)-now)/60000);
  const izah=e.izah || sebebOf(e.sebeb || e.gec);
  const ad=merhele[e.addim];
  const hal=(ad ? ad+" mərhələsində dayandı. ":"") + (izah || (ad?"": "Əvvəlki cəhdin mərhələsi qeydə alınmayıb."));
  if(bagli(e))return hal.trim();
  return hal.trim() + (deq>0 ? " Növbəti təkrar yoxlamaya "+deq+" dəq qalıb. Bakı vaxtı ilə "+
    new Date(tekrarVaxt(e)+14400000).toISOString().slice(11,16)+" etibarilə seçimə açılır." : " Növbəti uyğun seçim gözlənilir.");
}
function xeta(e,addim,s,texniki=false) {
  e.addim=addim;
  e.izah=sebebOf(s);
  e.texniki=texniki?1:0;
  return e;
}
module.exports={ MAX_S,OUTRO_S,SAHIB_MAX_S,SAHIB_CEHD,SAHIB_ARA_DEQ,SAHIB_BIZIM_ARA_DEQ,SAHIB_GEDIR_DEQ,
  loqodur,menbeYazisi,sehne,ozNisan,yalnizLoqo,merhele,isHali,sebebOf,ara,tekrarVaxt,bagli,novbeHal,xeta };
