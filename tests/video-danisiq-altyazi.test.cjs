"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const VO = require("../.github/scripts/video-ortuk.cjs");
const VX = require("../.github/scripts/video-xeber.cjs");
const { spawnSync, execFileSync } = require("node:child_process");
const { EventEmitter } = require("node:events");
const nitq = { tip: "danisiq", x0: .14, y0: .8, x1: .86, y1: .95, yazi: "ÖLÜMSÜZ MÜ?", kadrlar: [1] };
test("Ev sxemindəki 87 mətn qutusu videonu bağlamır, yalnız loqo təmizlənir", async () => {
  const sil = Array.from({length:87},(_,i)=>({
    tip:["zolaq","yazi","diger","kanal_adi","altyazi","su_nisani","statik"][i%7],
    x0:.18,x1:.94,y0:.12+(i%8)*.08,y1:.19+(i%8)*.08,sehne:true,
    yazi:["Evi kuzeye yasla","SALON","+50 cm","GÖLGEDE"][i%4]
  }));
  const c = {w:1080,h:1920,d:60.4,tamEn:true};
  const plan = VX.ortukKlip(c,{sil},null);
  assert.doesNotMatch(VX.clipFilter(plan,0),/delogo|boxblur|drawbox|crop=/);
  assert.deepEqual(VX.goruntuSahe(plan,1920),{x:0,y:0,w:1080,h:1920});
  const t = await VO.tap("test",{deps:{gemini:async()=>({qutular:[...sil,loqo],uzler:[]})}});
  assert.deepEqual(t.sil.map(x=>x.tip),["loqo"]);
  assert.equal(t.danisiq.length,87);
  assert.equal(VX.ortukKlip(c,t,null).yamaq.length,1);
  const yoxla = yazilar => VO.onYoxla("test",c,60.4,{env:{GEMINI_API_KEY:"test"},deps:{
    kadrlar:()=>[Buffer.from("test")],kadrSor:async()=>({j:{kadrlar:[{kadr:1,yazilar}]}})
  }});
  const soz = sil.map(b=>({metn:b.yazi,tip:b.tip,box:[200,200,300,800]}));
  assert.equal((await yoxla(soz)).ok,true);
  const qarisiq=await yoxla([...soz,{metn:"Başqa TV",tip:"loqo",box:[20,20,80,120]}]);
  assert.deepEqual(qarisiq.yad.map(b=>b.tip),["loqo"]);
});
test("8ulduz bloku tərpənmir, toqquşmada yazısız ikinci montaj hazırlanmır", async()=>{
  const p=VX.prepare({...require("./fixtures/video-xeber.json"),title:"Müstəqil ev tikənlərə məsləhət",qisa:""},{footage:true});
  const ilk=VX.blok(p), yerler=[];
  for (const box of [[700,100,880,800],[0,0,1000,1000]]) {
    await assert.rejects(VX.bloklaMontaj(p,async()=>yerler.push(VX.blok(p)),async()=>({toqqusma:1,danisiq:[{box}]})),e=>e.qapi && /üst-üstə/.test(e.message));
    assert.deepEqual(VX.blok(p),ilk);
    const ass=VX.ass(p,VX.timeline(p,null));
    assert.match(ass,/^Dialogue: .*?,Head,/m);
    assert.match(ass,/saytına baxın/);
  }
  assert.deepEqual(yerler,[ilk,ilk]);
});
test("Tərcümə bütün montajlarda sabit aşağı blokun üstündə, şəffaf fondadır",()=>{
  const title="Müstəqil ev tikənlərə məsləhət";
  const p={footage:true,sabitBlok:VX.SABIT,head:VX.sabitBasliq(title),tercumeVaxt:[[0,3]]};
  const ass=VX.ass(p,{duration:3,outro:[3,3],tercume:true,chunks:[{text:"Bu nümunəyə birlikdə baxaq.",at:[0,3]}]});
  assert.match(ass,/\\an2\\pos\(484,1348\)\\q2\}Bu nümunəyə/);
  assert.match(ass,/Style: Cap,Roboto Black,60,.*1,2\.5,0,2,/);
  assert.equal(VX.blok(p).logoY,1392);
  assert.equal(VX.blok(p).fadeTop,1372);
});
const loqo = { tip: "loqo", x0: .01, y0: .01, x1: .12, y1: .07, yazi: "TV" };
test("səsdəki dəqiq cümlə danışıqdır, eyni mətnli loqo və başqa yazı qapıda qalır",()=>{
  const ses="Şimdi bakın. Bu evde 7 hata var! Nasıl düzelir?", metn="Bu evde 7 hata var";
  const o={metn,box:[100,90,160,910],tip:"diger"};
  const run=(x,t=ses)=>VO.tutusdur({kadrlar:[{kadr:1,yazilar:[x]}]},[],[0.3],[],t);
  assert.equal(run(o).danisiq[0].metn,metn);
  assert.ok(run(o,"Başqa mətn").gecmir);
  for(const extra of [{tip:"loqo"},{danisiq:false},{metn:"@Bu evde 7 hata var"},{metn:"Bu evde 7 hata varmış"}])
    assert.ok(run({...o,...extra}).gecmir);
});
test("Volvo: mənbədən tanınan dəyişən danışıq son kadrda qalıbsa video saxlanır", () => {
  const kadrlar = ["KEMER DEĞİL", "BU ÇİZGİ", "IZGARANIN ÜZERİNDE"].map((metn, i) => ({
    kadr: i + 1, yazilar: [{ metn, tip: i ? "diger" : "danisiq", box: [120, 90, 250, 910] }]
  }));
  const r = VO.tutusdur({ kadrlar }, [], [0, 2, 4]);
  assert.equal(r.ok, true);
  assert.equal(r.danisiq.length, 3);
  const nitq = r.danisiq.map(b => b.metn);
  const bizim = [{ metn: "Radiator barmaqlığı", y0: .7, y1: .9, t0: 0, t1: 5 }];
  for (const k of kadrlar) {
    k.yazilar[0].tip = "diger";
    k.yazilar.push({ metn: bizim[0].metn, tip: "diger", box: [700, 50, 900, 950] });
  }
  assert.equal(VO.tutusdur({ kadrlar }, bizim, [0, 2, 4]).yad.length, 3);
  assert.equal(VO.tutusdur({ kadrlar }, bizim, [0, 2, 4], nitq).yad.length, 3);
  assert.equal(VO.tutusdur({ kadrlar }, bizim, [0, 2, 4], nitq, "", true).yad.length, 3);
  kadrlar[1].yazilar.push({ metn: nitq[0], tip: "reklam", box: [10, 10, 50, 150] });
  assert.equal(VO.tutusdur({ kadrlar }, bizim, [0, 2, 4], nitq).yad.length, 4);
});
test("Tərcümə: səs yazısındakı %18 ,5 onluqdur, 18, 5 siyahısı və yeni rəqəm keçmir", async () => {
  const VY = require("../.github/scripts/video-yazi.cjs");
  const yoxla = (m, n) => VY.tercumeYoxla([`Avtomobillərin ${n} faizi bu məsafəni gedir.`], [{ m, b: 0, s: 5 }]);
  const m = "%18 ,5 'u 400 bin kilometreyi görüyor.";
  assert.equal((await yoxla(m, "18,5")).seqmentler.length, 1);
  assert.match((await yoxla(m, "18,6")).yox, /olmayan rəqəm/);
  assert.match((await yoxla("18, 5 ve 400", "18,5")).yox, /olmayan rəqəm/);
});
const p = { head: { lines: ["Başlıq", "ikinci sətir"], size: 68 } };
test("73,5 saniyəlik klipdə eyni kadr üçün bir video girişi qalır, səs və altyazılar saxlanır", () => {
  const file = "tam.mp4", tl = { klipBas: 0, klipSon: 73.25, duration: 76.85, outro: [73.25, 76.85], chunks: Array.from({ length: 35 }, (_, i) => ({ at: [i * 2, i * 2 + 1] })) };
  const input = { tl, clips: [{file, dur: 73.5, w: 480, h: 852}], p: { ...p, footage: true }, origAudio: file, logo: "logo.png", assFile: "v.ass", out: "son.mp4", ortuk: { file, sil: [loqo], danisiq: [nitq] } };
  const a = VX.ffmpegArgs(input);
  assert.ok(VX.shotPlan(input.clips, tl).length > 10);
  assert.equal(a.filter(x => x === file).length, 2);
  assert.ok(!a.includes("-stream_loop"));
  const fc = a[a.indexOf("-filter_complex") + 1];
  assert.match(fc, /trim=duration=73\.25/);
  assert.match(fc, /ass=v\.ass/);
  assert.match(fc, /\[2:a\]aresample/);
  assert.match(fc, /delogo=/);
  assert.ok(VX.ffmpegArgs({ ...input, clips: [{ ...input.clips[0], dur: 10 }] }).includes("-stream_loop"));
});
test("Montaj yalnız kadr dayananda və vaxt qalanda bir dəfə təkrarlanır", async () => {
  const calls = [];
  const baslat = (cmd, args) => {
    calls.push(args);
    const proc = Object.assign(new EventEmitter(), { stdout: new EventEmitter(), stderr: new EventEmitter() });
    proc.kill = s => { assert.equal(s, "SIGKILL"); proc.emit("close", null); };
    if (calls.length === 2) setImmediate(() => proc.emit("close", 0));
    return proc;
  };
  const opts = { timeout: 60000, dayanMs: 100, baslat, log: () => {} };
  await VX.montajEt(["-preset", "veryfast", "a.mp4"], opts);
  assert.equal(calls.length, 2);
  assert.ok(calls[1].includes("superfast") && calls[1].includes("-filter_complex_threads"));
  await assert.rejects(VX.montajEt([], { ...opts, son: Date.now() - 1 }), /vaxt bitdi/);
  assert.equal(calls.length, 2);
  await assert.rejects(VX.montajEt([], { ...opts, timeout: 1000 }), /dayandı/);
  assert.equal(calls.length, 3);
});
const tap = qutular => VO.tap("sinaq", { deps: {
  statik: () => ({ qutular: [{ ...nitq, tip: "statik", x1: .17 }] }),
  gemini: async () => ({ qutular, uzler: [nitq] }),
  kadrSay: () => Array.from({length: 18}, (_, i) => i * 2)
} });
test("Danışıq yazısı müvəqqəti kart, üz üstündə yamaq və ya kəsim olmur", async () => {
  const r = await tap([nitq, loqo]);
  assert.deepEqual(r.danisiq, [nitq]);
  assert.equal(r.kecici, undefined);
  assert.deepEqual(r.sil.map(b => b.tip), ["loqo"]);
  assert.deepEqual(VO.qerar([nitq], [nitq], { uzOrt: true }).sil, []);
  assert.deepEqual(VO.yadQruplari([{ ...nitq, metn: nitq.yazi, t: 1 }]), []);
});
test("Planariya kimi ardıcıl danışıq sətirləri klipdən kəsilmir, eyni kadrdakı hesab adı ayrıca qalır", async () => {
  const texts = ["Bu canlının adı Planarya.", "ikiye de bölseniz ölmüyor", "aksine, artık iki tane", "Planaryanız oluyor."];
  const r = await tap(texts.map((yazi, i) => ({ ...nitq, tip: "altyazi", yazi, kadrlar: [i + 1] })));
  assert.equal(r.danisiq.length, 4);
  assert.equal(r.kecici, undefined);
  assert.deepEqual(r.sil, []);
  const kadrlar = texts.map((metn,i) => ({ kadr: i+1, yazilar: [{ metn, box: [700,140,805,860] }] }));
  assert.equal(VO.tutusdur({ kadrlar }, [], []).ok, true);
  kadrlar[0].yazilar.push({ metn: "@KanalTV", tip: "kanal_adi", box: [25,20,60,180] });
  assert.deepEqual(VO.tutusdur({ kadrlar }, [], []).yad.map(y => y.metn), ["@KanalTV"]);
});
test("OCR danışığı bütün əlifbalarda təmizləmə üçün tapır, reklam və su nişanı yoxlanır", () => {
  for (const metn of ["ÖLÜMSÜZ MÜ?", "Söz", "Как дела?", "كيف حالك", "你好", "안녕하세요", "नमस्ते"]) {
    const box = [50, 180, 140, 820];
    const k = { kadr: 1, yazilar: [{ metn, tip: "danisiq", box }] };
    const r = VO.tutusdur({ kadrlar: [k] }, [], [0]);
    assert.equal(r.ok, true);
    assert.deepEqual(r.danisiq[0].box, box);
    k.yazilar.push({ metn: "Endirim", tip: "reklam", box });
    assert.equal(VO.tutusdur({ kadrlar: [k] }, [], [0]).yad.length, 1);
  }
  for (const prompt of [VO.PROMPT, VO.ON_PROMPT, VO.YOXLA_OCR, VO.YOXLA_PROMPT]) assert.match(prompt, /danışığı, dialoqu/);
});
test("Başqa örtük olmadan da montaj danışıq üçün tam kadrı seçir", () => {
  const prep = VX.prepare(require("./fixtures/video-xeber.json"), { cats: [], footage: true });
  const file = "klip-menbe.mp4", clip = { file, dur: 40, w: 480, h: 852 };
  const ortuk = { file, sil: [], danisiq: [nitq] };
  const args = VX.ffmpegArgs({ tl: VX.timeline(prep, null), assFile: "a.ass", logo: "l.png", out: "o.mp4", clips: [clip], p: prep, ortuk });
  const base = VX.blok(prep);
  prep.tamNitq = VX.tamNitqPlan(clip,ortuk,prep);
  const m = VX.tamEnXerite(VX.ortukKlip(clip, ortuk, prep));
  assert.equal(prep.tamNitq.panel,false);
  assert.deepEqual(m,{sx:1080,sy:1920,ox:0,oy:0});
  const ass = VX.ass(prep,VX.timeline(prep,null));
  assert.match(ass, /^Dialogue: .*?,Head,/m);
  assert.match(ass, /^Dialogue: 2,.*?,Shape,/m);
  assert.equal(VX.blok(prep).logoY, base.logoY);
  const graph = args[args.indexOf("-filter_complex")+1];
  assert.ok(graph.includes(":"+VX.blok(prep).logoY+":format=rgb"));
  assert.equal(VX.tamNitqPlan(clip,{danisiq:[{...nitq,y0:0,y1:1}]},prep).panel,false);
  assert.equal(VX.tamNitqPlan({w:1080,h:1920},{}),null);
  assert.match(graph,/scale=1080:1920:flags=bicubic,setsar=1\[c0\]/);
  assert.match(graph,/delogo=[^,]+,scale=1080:1920/);
  assert.doesNotMatch(graph, /,pad=|\[nitq/);
});
test("Telefon videosu ekranı doldurur, mənbə altyazısı başlığın yerindən asılı olmayaraq silinir", () => {
  const p = VX.prepare(require("./fixtures/video-xeber.json"), {cats:[],footage:true});
  p.label="ÇOX BAXILAN";
  const clip={w:1080,h:1920,file:"v.mp4"}, base=VX.blok(p), tl=VX.timeline(p,null);
  for(const [y0,y1] of [[.49,.54],[.62,.7],[.72,.85],[.95,.99]]) {
    const ortuk={file:clip.file,danisiq:[{...nitq,y0,y1}],sil:[]};
    p.tamNitq=VX.tamNitqPlan(clip,ortuk,p);
    const b=VX.blok(p), ass=VX.ass(p,tl);
    const chip = ass.split("\n").filter(s => /^Dialogue: .*?,Chip,/.test(s));
    assert.equal(chip.length, 1);
    assert.match(chip[0], /\}saytına baxın$/);
    assert.ok(chip[0].includes("," + (b.logoY + VX.LF.logoH / 2) + ")"));
    assert.doesNotMatch(ass, /ÇOX BAXILAN|son xəbərlər üçün sayta baxın!/);
    assert.match(ass,/^Dialogue: .*?,Head,/m);
    assert.ok(ass.includes(VX.kuncXett(VX.LF.lineX,b.lineTop,b.lineY,VX.LF.right)));
    assert.equal(b.logoY,p.tamNitq.y);
    assert.equal(base.headTop-b.headTop,base.logoY-b.logoY);
    assert.equal(b.logoY,base.logoY);
    assert.equal(b.lineY,base.lineY);
    const c=VX.ortukKlip({...clip,d:1},ortuk,p);
    assert.deepEqual(VX.tamEnXerite(c),{sx:1080,sy:1920,ox:0,oy:0});
    const filter=VX.clipFilter(c,3);
    assert.doesNotMatch(filter, /,pad=|split=|crop=|overlay=|boxblur=|drawbox=/);
    assert.match(filter, /,delogo=[^,]+,scale=1080:1920/);
    assert.equal(filter.replace(/,delogo=[^,]+/,""),VX.clipFilter({...clip,d:1},3));
  }
});
test("Telefon kadrında 9:16, 9:19, 9:20 və sərhəd ölçüsü boş zolaqsızdır, kənardakı altyazı mənbədə silinir", () => {
  for(const [w,h] of [[480,852],[720,1280],[1080,2280],[1080,2400],[720,1200]]) {
    const clip={w,h,d:1}, ortuk={danisiq:[{...nitq,y0:.92,y1:.99}],sil:[]};
    const c=VX.ortukKlip(clip,ortuk,{...p,tamNitq:VX.tamNitqPlan(clip,ortuk,p)});
    for(const plan of [c,VX.cerceve(clip,[])]) {
      const m=VX.tamEnXerite(plan), filter=VX.clipFilter(plan,0);
      assert.ok(m.sx>=1080 && m.sy>=1920 && !m.kh);
      if(m.sx>1080 || m.sy>1920) assert.match(filter,/,crop=1080:1920:/);
      assert.doesNotMatch(filter,/,pad=|boxblur=|split=|overlay=|drawbox=/);
      assert.equal(filter.includes("delogo="),plan===c);
      if(plan===c) assert.ok(.99*m.sy-m.oy <= 1920);
    }
  }
  for(const [w,h] of [[720,1088],[720,900]]) {
    const clip={w,h,d:1}, ortuk={danisiq:[nitq],sil:[]};
    const plan=VX.tamNitqPlan(clip,ortuk,p);
    assert.equal(plan.panel,true);
    const c=VX.ortukKlip(clip,ortuk,{...p,tamNitq:plan});
    assert.match(VX.clipFilter(c,0),/,pad=1080:1920/);
  }
});
test("FFmpeg loqonu və mənbə altyazısını təmizləyir, ön plandakı obyektin üstünə kadr yapışdırmır", {skip:spawnSync("ffmpeg",["-version"]).status!==0},()=>{
  const prep={...p,tercumeVaxt:[[0,1]]}, clip={w:270,h:480,d:1};
  const ortuk={sil:[loqo],danisiq:[{...nitq,y0:.65,y1:.69}]};
  prep.tamNitq=VX.tamNitqPlan(clip,ortuk,prep);
  const c=VX.ortukKlip(clip,ortuk,prep), filter=VX.clipFilter(c,0);
  assert.match(filter,/\[y0_1\]setsar=1\[c0\]$/);
  assert.ok(c.blokUst < 1920*.65 && .69*1920 < VX.blok(prep).fadeTop);
  const logoOnly=VX.ortukKlip(VX.cerceve(clip,[]),{sil:[loqo],danisiq:[]},prep);
  assert.match(filter, /,delogo=[^,]+,scale=1080:1920/);
  assert.equal(filter.replace(/,delogo=[^,]+/,""),VX.clipFilter(logoOnly,0));
  assert.equal(c.yamaq.length,1);
  assert.ok(c.yamaq[0].y+c.yamaq[0].h < 1920*.65);
  const src="color=c=blue:s=270x480:r=30:d=1,drawbox=x=90:y=250:w=90:h=50:c=red:t=fill,drawbox=x=100:y=316:w=70:h=10:c=white:t=fill";
  const rgb=execFileSync("ffmpeg",["-v","error","-f","lavfi","-i",src,"-filter_complex",filter,"-map","[c0]","-frames:v","1","-pix_fmt","rgb24","-f","rawvideo","pipe:1"],{stdio:["ignore","pipe","pipe"],maxBuffer:10<<20});
  assert.equal(rgb.length,1080*1920*3);
  const pixel=(x,y,k)=>rgb[(1080*y+x)*3+k];
  for(const x of [0,1079]) for(const y of [0,1919]) assert.ok(pixel(x,y,2)>230);
  for(let y=1004;y<1196;y++) {
    assert.ok(pixel(540,y,0)>230 && pixel(540,y,1)<25 && pixel(540,y,2)<25);
  }
  for(let y=1268;y<1300;y++) assert.ok(pixel(540,y,2)>230 && pixel(540,y,0)<25);
  for(let y=0;y<1920;y++) assert.ok(pixel(540,y,1)<25);
});
test("9:16 danışıq videosunda şəklin ölçüsü 1080×1920-dir, kəsim və bulanıq kənar yoxdur", () => {
  const c = VX.ortukKlip({ w:720, h:1280, d:1 }, { danisiq:[nitq], sil:[] }, p);
  const filter = VX.clipFilter(c,0);
  assert.match(filter, /scale=1080:1920/);
  assert.doesNotMatch(filter, /crop=|boxblur=|overlay=/);
});
test("Bütün formatlarda mənbə nişanı və altyazısı miqyaslanmadan əvvəl silinir, səhnə və öz nişanımız qorunur", () => {
  for(const [w,h] of [[1280,720],[720,720],[1080,1920]]) {
    const filtr=boxes=>VX.clipFilter(VX.ortukKlip({w,h,d:1},{sil:boxes},p),0);
    for(const tip of ["danisiq","altyazi","kanal_adi","su_nisani","zolaq","basliq","reklam"]) {
      const q={...nitq,tip};
      assert.match(filtr([q]),/delogo=[^,]+,scale=/);
      assert.doesNotMatch(filtr([q,{...q,tip:"sehne",yazi:"10 AA 777"}]),/delogo|overlay|boxblur/);
      assert.doesNotMatch(filtr([{...q,sehne:true}]),/delogo|overlay|boxblur/);
    }
    assert.doesNotMatch(filtr([{...loqo,yazi:"8ulduz.az"}]),/delogo|overlay|boxblur/);
    assert.doesNotMatch(filtr([loqo,{...loqo,tip:"sehne",yazi:"Bayraq"}]),/delogo|overlay|boxblur/);
  }
  const clip={w:800,h:600,d:1,ic:{W0:1000,H0:800,w:800,h:600,x:100,y:100}};
  const c=VX.ortukKlip(clip,{sil:[],danisiq:[{tip:"danisiq",x0:.3,x1:.7,y0:.5,y1:.625}]},p);
  assert.match(VX.clipFilter(c,0),/crop=800:600:100:100,delogo=x=196:y=297:w=408:h=106,scale=/);
});
test("Gemini və OCR səhnə lövhəsini mənbə altyazısından ayırır, qutunun növü paketdə qalır", async()=>{
  assert.equal(VO.qutularOf({ortukler:[{...nitq,sehne:true}]})[0].tip,"sehne");
  const clip={w:720,h:1280,tamEn:true,d:1};
  const yazilar=[
    {metn:"da Omoda & Jaecoo",tip:"danisiq",box:[700,90,780,910]},
    {metn:"10 AA 777",tip:"sehne",box:[300,340,340,660]}];
  const r=await VO.onYoxla("v.mp4",clip,15,{env:{GEMINI_API_KEY:"test"},deps:{
    kadrlar:()=>[Buffer.from("test")],kadrSor:async()=>({j:{kadrlar:[{kadr:1,yazilar}]}})}});
  assert.deepEqual(r.danisiq.map(b=>b.qutu.tip),["danisiq","sehne"]);
  const plan=VX.ortukKlip(clip,{sil:[],danisiq:r.danisiq.map(b=>b.qutu)},p);
  assert.equal((VX.clipFilter(plan,0).match(/delogo=/g)||[]).length,1);
  const bizim=[{metn:"Bizim tərcümə",y0:.5,y1:.7,t0:0,t1:3}];
  const yoxla=rows=>VO.tutusdur({kadrlar:[{kadr:1,yazilar:[...rows,{metn:bizim[0].metn,tip:"danisiq",box:[500,60,600,810]}]}]},bizim,[1],[],"",true);
  assert.equal(yoxla(yazilar).yad[0].tip,"danisiq");
  assert.ok(yoxla([yazilar[1]]).ok);
});
test("Son OCR qalıq tapanda ilkin videodan bir düzəliş edilir, başlıqsız nüsxə yoxdur",async()=>{
  const prep=VX.prepare(require("./fixtures/video-xeber.json"),{cats:[],footage:true});
  const input={tl:VX.timeline(prep,null),clips:[{file:"menbe.mp4",w:480,h:852,dur:40}],p:prep,assFile:"v.ass",logo:"l.png",out:"yoxlama.mp4"};
  const yad=[{tip:"danisiq",metn:"yad",box:[680,200,730,800],t:1},{tip:"loqo",box:[20,50,70,120],t:2}];
  const graphs=[];
  const yig=async temir=>{
    const args=VX.ffmpegArgs({...input,temir});
    if(!args) return false;
    graphs.push(args[args.indexOf("-filter_complex")+1]);
  };
  let checks=0;
  await VX.bloklaMontaj(prep,yig,async()=>++checks===1 ? {yad} : {ok:true});
  assert.equal(checks,2);
  assert.equal(graphs.length,2);
  assert.doesNotMatch(graphs[0],/delogo=/);
  assert.match(graphs[1],/delogo=[^,]+,delogo=[^,]+,scale=1080:1920/);
  assert.equal(graphs[1].replace(/,delogo=[^,]+/g,""),graphs[0]);
  assert.ok(graphs.every(g=>g.includes("ass=v.ass")));
  assert.equal(VX.ffmpegArgs({...input,temir:{yad,saxla:yad.map(b=>({...b,tip:"sehne"}))}}),null);
});
test("Şaquli və üfüqi kadr tam görünür, danışığa yamaq və ya başlıq düşmür", () => {
  for (const [w,h] of [[480,852], [1280,720], [720,720]]) {
    const c = VX.ortukKlip({ w, h, d: 1 }, { sil: [{ ...nitq, tip: "yazi" }, loqo], danisiq: [nitq] }, p);
    const m = VX.tamEnXerite(c);
    assert.equal(VX.kesimFaizi(c), 0);
    assert.ok(m.sx - m.ox <= 1080 && m.sy - m.oy <= (h > w ? 1920 : VX.blok(p).fadeTop));
    assert.equal(m.sx,1080);
    assert.ok(m.ox <= 0 && m.oy <= 0);
    assert.equal(c.yamaq.length, 1);
    assert.ok(c.yamaq[0].y + c.yamaq[0].h < nitq.y0 * m.sy - m.oy);
    assert.doesNotMatch(VX.clipFilter(c, 0), /drawbox=/);
  }
});
test("FFmpeg 480×852 kadrın aşağısındakı səhnə yazısının incə ağ və qara xətlərini saxlayır", { skip: spawnSync("ffmpeg", ["-version"]).status !== 0 }, () => {
  const c = VX.ortukKlip({ w: 480, h: 852, d: 1 }, { danisiq: [{...nitq,sehne:true}], sil: [{ ...nitq, tip: "statik" }] }, p);
  const m = VX.tamEnXerite(c);
  const src = "color=c=black:s=480x852:r=30:d=1,drawbox=x=30:y=760:w=420:h=36:c=white:t=fill,drawbox=x=238:y=760:w=4:h=36:c=black:t=fill";
  const rgb = execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", src, "-filter_complex", VX.clipFilter(c, 0), "-map", "[c0]", "-frames:v", "1", "-pix_fmt", "rgb24", "-f", "rawvideo", "pipe:1"], { stdio: ["ignore","pipe","pipe"], maxBuffer: 10 << 20 });
  const y = Math.floor(778 * m.sy / 852 - m.oy);
  const red = x => rgb[3 * (1080 * y + Math.floor(x * m.sx / 480 - m.ox))];
  assert.ok(m.sx === 1080 && y > 1650 && y < 1920 && red(234) > 235 && red(240) < 20 && red(246) > 235);
});
