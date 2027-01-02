"use strict";
// Hesabın redaksiya arası ayrıca qorunur. Hədəf yalnız yerli xəbər qəbzləridir.
const HEDEF=40, PENCERE=12*3600e3;
const {AZ_YER,elaveYer}=require("../az-movzu.cjs");
const yer=new RegExp("(?<!\\p{L})(?:"+AZ_YER.source+"|şahbuz|şərur|ordubad|sədərək|kəngərli|culfa|babək(?=də|\\s+rayon)|şəki)(?:da|də|dan|dən|dakı|dəki|ya|yə|a|ə|n?[ıiuü]n|sında|sində)?(?!\\p{L})","u");
const yerli=/dənizkənarı milli park|bakı metropoliteni|içərişəhər|bakı bulvarı|azərbaycan respublikasında|(?<!\p{L})(?:в|под|из)\s+(?:баку|азербайджан[еа]|сумга(?:йы|и)т[еа]|гяндж[еи]|нахчыван[еиа]|абшерон[еа]|шуш[еиа]|шеки|ханкенди)(?!\p{L})/u;
// Yer adı yalnız yer bildirən ifadədədir. «В Сабаильском районе Баку»
// kimi ifadələrdə şəhər önlükdən sonra bir neçə söz aralıdır.
const bolge=/(?<!\p{L})(?:qobu(?:da|dan|dakı|\s+qəsəbəsi\p{L}*)|gəbədəy(?:də|dən|dəki)?|xocəsən(?:də|dən|dəki)?|sulutəpə(?:də|dən|dəki)?|abşeron rayonu\p{L}*|aşağı güzdək(?:də|dən|dəki)?|saray qəsəbəsi\p{L}*|yeni yasamal(?:da|dan|dakı)?|qaraçuxur qəsəbəsi\p{L}*)(?!\p{L})/u;
const rusMekan=/(?<!\p{L})(?:(?:в|под)\s+(?:гобу|агджабеди|гедабеке|габале|ленкорани|мингячевире|мингечевире|шамахе|хырдалане|лахыдже|физули|агдаме|лачине|зангилане|газахе|товузе|загатале|ханкенди|гёйгёле|шамкире|сабирабаде)|(?:в|на)\s+(?:[а-яё-]+ском районе|[а-яё-]+ской улице|севере|юге|западе|востоке|центре)\s+(?:баку|азербайджана)|бакинск(?:ое|ом)\s+метро)(?!\p{L})/u;
// Mətnin məkan bildirən hissəsi. "Türkiyənin Naxçıvandakı konsulluğu"
// ilə "Türkiyədə Azərbaycan konsulluğu" ayrı hadisələrdir.
const xaric=/(?<!\p{L})(?:(?:türkiyə|istanbul|ankara|antalya|gürcüstan|tbilisi|ermənistan|irəvan|rusiya|moskva|ukrayna|kiyev|iran|tehran|israil|fələstin|qəzza|suriya|abş|amerika|vaşinqton|nyu-york|los-anceles|fransa|paris|strasburq|almaniya|berlin|britaniya|london|italiya|ispaniya|çin|tibet|yaponiya|tokio|koreya|busan|hindistan|dubay|bƏƏ|qazaxıstan|özbəkistan|pakistan|əfqanıstan|avropa|xaric)(?:[-'’]?(?:da|də|dakı|dəki|dan|dən)|(?:n?[ıiuü]n\s+(?:cənub|şimal|qərb|şərq|paytaxt|ərazi)\p{L}*|n?[ıiuü]n\s+[^\n.]{1,45}?(?:şəhər|əyalət|bölgə|rayon)\p{L}*))|(?:во?|под|из|на)\s+(?:кубе|кубы|египте|оаэ|ницце|индии|берлине|стамбуле|тбилиси|казахстане|израиле|италии|испании|москве|россии|турции|иране|иран[ае]|украине|сша|киеве|грузии|польше|германии|франции|китае|японии))(?!\p{L})/iu;
// Xidmət, tarif və digər mövzu ipucları yalnız kadr yoxlamasına
// növbə verir. Bunlar heç vaxt ölkə sübutu və ya dərc icazəsi deyil.
const ipucu=/(?<!\p{L})(?:paytaxtda\p{L}*\s+[^.!?\n]{0,60}metro\p{L}*|metronun\s+[^.!?\n]{0,60}stansiyası\p{L}*|tarif şurası\p{L}*|socar petroleum|ictimai nəqliyyat\p{L}*|asan xidmət|təbib|azərişıq|azərsu|azəriqaz|azərenerji|bakıkart|kür çayı\p{L}*|жител\p{L}* баку|бакинц\p{L}*|бакинск\p{L}*|каспийск\p{L}* мор\p{L}*)(?!\p{L})/u;
function yoxlamaSirasi(x) {
  return x?._yerli===null && ipucu.test(metn(x)) && mekan(x)!==false;
}
const metn=x=>[x?.title,x?.text].filter(Boolean).join("\n").slice(0,2400).normalize("NFC")
  .replace(/(?:https?:\/\/|www\.|@|#)\S+|\b[a-z0-9-]+\.az\b/giu," ").toLocaleLowerCase("az");
// Bu gün lentə qoyulmuş köhnə kadr və ad günü xatırlatması yeni
// hadisə deyil. Bu gün keçirilmiş tədbirin özü ayrıca xəbər ola bilər.
const arxiv=/(?<!\p{L})(?:(?:\d+|on|iyirmi|otuz|qırx|əlli)\s+il\s+(?:əvvəlki|öncəki)\s+(?:görüntü|kadr|çəkiliş)\p{L}*|(?:arxiv|nostalji)\s+(?:görüntü|kadr|çəkiliş)\p{L}*|nostalji\s+yaşatdı|архивн\p{L}*\s+(?:кадр|видео|съ[её]мк)\p{L}*|\d+\s+лет\s+назад\s+(?:в кадре|на видео))(?!\p{L})/u;
const xatire=/(?:(?:milli qəhrəman|şəhid)\p{L}*[^.!?\n]{0,100}(?:19\d\d|20[01]\d)-c[ıiuü] il[^.!?\n]{0,100}anadan olub|\d+\s+yaşı\s+(?:tamam\s+)?olacaqdı|anadan olmasının\s+\d+(?:-ci|-cı|-cu|-cü)?\s+ildönümüdür|исполнилось бы\s+\d+\s+(?:год|лет))/u;
const tedbir=/(?:mərasim|tədbir|turnir|anım yürüşü)\p{L}*\s+(?:başla|keçiril|təşkil olun)|(?:məzar|abidə)\p{L}*\s+ziyarət (?:edil|etdi)|состоял\p{L}*\s+(?:церемония|мероприятие)/u;
function kohneMovzu(x) {
  const t=metn(x);
  return arxiv.test(t) || (xatire.test(t) && !tedbir.test(t));
}
// Xarici şəhərdəki hadisə və xarici qurumun öz əhalisinə müraciəti.
const xaricde=/(?<!\p{L})(?:(?:t[əe]l[- ]?[əa]viv|bağdad|beyrut|dubay|əbu[- ]dabi|kərbəla|qətər|küveyt|oman|səudiyyə ərəbistanı|misir|tailand|tirana|hörmüz boğazı)(?:n?da|n?də|n?dakı|n?dəki)|(?:в|из|под)\s+(?:тель[- ]авиве|багдаде|бейруте|дубае|тегеране|абу[- ]даби|маскате|кувейте|дубая))(?!\p{L})/u;
// Xarici hədəf və məkan aydındırsa, təcili xəbər etiketi yerli
// araşdırma yerini tutmasın. Yerli hadisəyə dair ayrıca sübut üstün qalır.
const xaricHadise=/(?<!\p{L})(?:(?:irana|israilə|iranı|iranın hərbi obyektlərinə|yaxın şərqdəki|iraqın kərbəla şəhərini|iordaniyadakı)\s+[^.!?\n]{0,80}(?:zərbə|vur|hücum|raket|hərbi əməliyyat|hədəf|bombala|aviabaza)|(?:tehran|məşhəd)\s+(?:aeroportu|küçələri|bombalan|şəhəri vurul)|b[əe][əe] hakimiyyəti sakinlərə|(?:удар\p{L}*|атака)\s+по\s+(?:ирану|израилю)|иран атаковал израиль|(?:удар\p{L}* по (?:военным )?объектам ирана)|против ирана\s+[^.!?\n]{0,40}авиабомб)/u;
const xaricMuraciet=/(?<!\p{L})власти (?:оаэ|ирана|израиля|египта|турции) (?:призвали|предупредили) (?:жителей|граждан|туристов)(?!\p{L})/u;
function mekan(x) {
  const t=metn(x);
  if (x?.category==="dunya" || xaric.test(t) || xaricde.test(t) || /iranın (?:astara|culfa)|birləşmiş ərəb əmirliklərində/u.test(t)) return false;
  const temiz=t.replace(/(?<!\p{L})(?:səbail|sumqayıt|şamaxı|qəbələ|turan tovuz|kəpəz|zirə|şahdağ|qarabağ|bakı|naxçıvan)[”»"’']?(?:[ıiuü]n|n[ıiuü]n)?\s+(?=(?:futbolçu|oyunçu|klubu|komanda|hücumçu|müdafiəçi|qapıçı|məşqçi|pfk|fk|baş məşqçi))/gu," ")
    .replace(/(?<!\p{L})(?:azərbaycan|azerbaycan|baku|bakı)\s+(?:televisiyası|televiziyası|tv|mediası|xəbərləri|agentliyi|kanalı|mətbuatı|səfirliyi|vətəndaşı|yığması|millisi|bayrağı|nümayəndə heyəti)/gu," ");
  if (yerli.test(temiz) || yer.test(temiz) || bolge.test(temiz) || rusMekan.test(temiz) || elaveYer(temiz)) return true;
  return xaricMuraciet.test(temiz) || xaricHadise.test(temiz) ? false : null;
}
function tesdiq(x,h) {
  if (h?.azXeber!==true || h.menbeHal==="zidd" || h.kino || h.hava) return false;
  const y={title:h.basliq,text:h.tesvir};
  if (kohneMovzu(x) || kohneMovzu(y)) return false;
  const menbe=mekan(x), kadr=mekan(y);
  return menbe!==false && kadr!==false && (menbe===true || kadr===true);
}
function adi(x) {
  return x && !x.sahib && !x.botTesdiq && !x.tesdiqli && !x.kino && !x.proqnoz;
}
function hesab(rows,now,net="instagram") {
  const ids=new Set(), izler=new Set(), qebzler=new Set();
  let son=0;
  for(const p of rows || []) {
    if (!adi(p) || p.pay!=="az" || !p.yerliXeber || !p.id || !p.nets?.includes(net)) continue;
    const t=p.vaxt?.[net],q=p.metaId?.[net];
    if (!Number.isSafeInteger(t) || t<=now-PENCERE || t>now || ids.has(p.id) ||
        typeof q!=="string" || !q.trim() || qebzler.has(q) || (p.hash && izler.has(p.hash)) ||
        kohneMovzu(p)) continue;
    ids.add(p.id);
    qebzler.add(q);
    if (p.hash) izler.add(p.hash);
    son=Math.max(son,t);
  }
  return {saat:12,hedef:HEDEF,say:ids.size,qalan:Math.max(0,HEDEF-ids.size),son};
}
// İctimai cavabı itən hesabı açma. Dərcə çatmadan bağlanmış rezerv
// bir dəfə, ən azı bir dəqiqə sonra və xəbər hələ təzədirsə yoxlanır.
function catdirilaBiler(rows,net,now) {
  const ilk=rows.find(p=>p.yerliXeber && p.pay==="az" && adi(p) &&
    p.nets?.some(n=>["facebook","instagram","youtube"].includes(n)));
  if (!ilk || !Number.isSafeInteger(ilk.xeberSon) || now>=ilk.xeberSon) return false;
  if (rows.some(p=>p.proses || p.nets?.includes(net) || p.cehdVaxt?.[net])) return false;
  const cehd=rows.filter(p=>p.capraz && p.hedefler?.includes(net));
  return !cehd.length || (cehd.length===1 && cehd[0].bitdi>0 && now-cehd[0].bitdi>=60000);
}
module.exports={HEDEF,PENCERE,adi,mekan,kohneMovzu,yoxlamaSirasi,tesdiq,hesab,catdirilaBiler};
