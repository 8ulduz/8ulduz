"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const Y = require("../.github/scripts/v2/yoxla.cjs");
const MD = require("../.github/scripts/v2/media.cjs");

test("V2 yalnız müəyyən edilmiş qrafik loqonu örtür, yazıya toxunan qutu da qorunur", () => {
  const loqo = [.02, .03, .1, .06], yazi = [.2, .72, .6, .12];
  const r = Y.tehlukesizlikOxu({
    yazilar: [yazi],
    ortuk: [{ tip:"loqo", qutu:loqo }, { tip:"loqo", qutu:[.1,.7,.2,.1] },
      { tip:"altyazi", qutu:[0,.35,.6,.08] }, [.1,.5,.3,.1],
      { tip:"loqo", qutu:[.9,.2,.2,.1] }]
  });
  assert.deepEqual(r.ortuk, [loqo]);
  assert.deepEqual(r.yazilar, [yazi,[0,.35,.6,.08],[.1,.5,.3,.1]]);
  assert.deepEqual(Y.tehlukesizlikOxu({ortuk:[loqo]}).ortuk, []);
  assert.deepEqual(Y.tehlukesizlikOxu({ortuk:[{ tip:"loqo", qutu:[0,0,1,1] }]}).ortuk, []);
});

test("Birbaşa renderArgs mənbə yazısına heç bir filtr çəkmir, tərcümə ona toxunmur", () => {
  const danisiq = [[.1,.64,.8,.07]];
  for (const [width,height] of [[1080,1920],[1920,1080],[720,960]]) {
    const opts={width,height,danisiq,subs:"sub.ass",ortuk:[[.1,.1,.1,.03]]};
    const s = MD.renderArgs(opts).join(" ");
    assert.doesNotMatch(s,/delogo=|drawbox=|boxblur=\d+:cr=|nitq/);
    assert.deepEqual(MD.renderArgs(opts),MD.renderArgs({...opts,danisiq:[],yazilar:danisiq}));
    if (width===1080) {
      assert.match(s,/scale=1080:1920:flags=lanczos/);
      assert.doesNotMatch(s,/pad=|crop=|boxblur=/);
      assert.match(s,/force_style=MarginV=716/);
    }
  }
});

function montaj(t, yazilar, opts = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "v2-yer-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const out = path.join(dir, "out.mp4"), file = path.join(dir,"in.mp4");
  fs.writeFileSync(file,"sınaq giriş");
  const subs = opts.cues ? MD.assYaz(opts.cues, path.join(dir,"sub.ass")) : "";
  const {width=1080,height=1920,duration=12} = opts;
  const emal = !!opts.ortuk?.length;
  const calls = [];
  const r = MD.render({file, out, title:"Bakıda yeni körpünün açılışı keçirildi", yazilar, subs, ...opts }, (cmd,args,opt) => {
    calls.push(cmd);
    if (cmd==="ffprobe") {
      assert.equal(args.at(-1),file);
      return {status:0,stdout:JSON.stringify({format:{duration},streams:[{codec_type:"video",width,height}]})};
    }
    if (cmd==="python3") {
      assert.equal(args[1],file);
      const cfg=JSON.parse(opt.input);
      // Dünya videosunun montajı uzun, xəbərinki isə əvvəlki kimi qısadır.
      assert.equal(opt.timeout,opts.teze || opts.sahib ? opts.teze ? 245000 : 185000 : 320000);
      assert.deepEqual(cfg.ortuk,opts.ortuk || []);
      assert.deepEqual(cfg.danisiq ?? [],[]);
      const sahə = [...yazilar,...(opts.danisiq || [])].map(b=>b.join(","));
      assert.deepEqual(cfg.yazilar.map(b=>b.join(",")),[...new Set(sahə)]);
      // Bərpa edilmiş kadr aralıq fayl olmadan başlıqlı montaja gedir.
      assert.equal(args[2],out);
      assert.equal(args.at(-1),out);
      assert.ok(args.includes("pipe:0") && args.indexOf("-i")>2);
      fs.writeFileSync(out,"sınaq");
      return {status:0,stdout:"OK 360"};
    }
    assert.equal(cmd, "ffmpeg");
    assert.equal(args[args.indexOf("-i")+1],file);
    fs.writeFileSync(out, "sınaq");
    return { status:0 };
  });
  assert.equal(r.ok, true,r.sebeb);
  assert.deepEqual(calls,["ffprobe",emal ? "python3" : "ffmpeg"]);
  assert.deepEqual(fs.readdirSync(dir).filter(f=>/^berpa-/.test(f)),[]);
  const fc = r.args[r.args.indexOf("-filter_complex")+1], ass = fs.readFileSync(path.join(dir,"alt.ass"),"utf8");
  assert.doesNotMatch(fc,/delogo=|drawbox=|boxblur=\d+:cr=/);
  assert.ok(r.args.includes("0:a:0?"));
  assert.match(ass, /saytına baxın/);
  assert.match(ass, /Bakıda yeni/);
  const logo = Number(fc.match(/overlay=60:(\d+):format=yuv420:eof_action=repeat:repeatlast=1\[branded\]/)[1]);
  assert.ok(!r.args.includes("-loop"));
  assert.ok(fc.startsWith(emal ? "[2:v]format=yuv420p," : "[0:v]fps=30:eof_action=pass,"));
  assert.match(fc,/setsar=1,ass=/);
  assert.equal(r.args[r.args.indexOf("-filter_complex_threads")+1],"1");
  assert.equal(logo, 1392);
  assert.match(ass, /pos\(60,1436\)/);
  assert.match(ass, /m 20 1384 .* l 908 1614 908 1608/);
  assert.match(ass, /\\move\(66,1611,908,1611,/);
  const rows = ass.split("\n").filter(s => s.includes(",Head,"));
  assert.ok(rows.length >= 1 && rows.length <= 2);
  for (const row of rows) {
    const y = Number(row.match(/\\pos\(60,(\d+)\)/)[1]);
    assert.ok(y > 1436 && y < 1550);
    assert.doesNotMatch(row,/\\move|\\fad|\\1c/);
  }
  return { fc, ass, logo, args:r.args };
}

test("V2 telefon kadrında mənbə altyazısı və fonu köçürülmür, səhnə yazısı və kadr ölçüsü dəyişmir", t => {
  const ilk = montaj(t, []);
  const ust = montaj(t, [[.1,.21,.75,.05]]);
  assert.doesNotMatch(ust.fc,/pad=/);
  assert.equal(ust.ass, ilk.ass);
  const h = Y.tehlukesizlikOxu({yazilar:[
    {tip:"danisiq",box_2d:[750,100,850,900]}, {tip:"sehne",box_2d:[700,0,980,1000]}]});
  assert.deepEqual(h.danisiq,[[.1,.75,.8,.1]]);
  const r = montaj(t, h.yazilar, {danisiq:h.danisiq});
  assert.equal(r.ass, ilk.ass);
  assert.match(r.fc, /scale=1080:1920:flags=lanczos/);
  assert.doesNotMatch(r.fc, /pad=|boxblur|crop=|delogo=|split=|nitq/);
  assert.equal(r.fc.replace(/ass=[^:]+/,"ass="),ilk.fc.replace(/ass=[^:]+/,"ass="));
  assert.equal(r.fc.match(/overlay=/g).length,1);
  const sahne = montaj(t,h.yazilar);
  assert.equal(sahne.fc.replace(/ass=[^:]+/,"ass="),ilk.fc.replace(/ass=[^:]+/,"ass="));
});

test("V2 tərcümə sətirləri sabit blokdan yuxarıdır, mənbə altyazısı da öz yerində qalır", t => {
  const r = montaj(t, [], { cues:[{ b:0, s:3, m:"Bu uzun cümlə bir neçə sətir tutur. ".repeat(5) }] });
  assert.match(r.fc, /subtitles=/);
  assert.match(r.fc, /force_style=MarginV=572/);
  assert.match(r.ass, /pos\(0,1372\)/);
  const danisiq = [[.1,.75,.8,.1]];
  const birlikde = montaj(t, [], { danisiq, cues:[{ b:0, s:2, m:"Tərcümə" }] });
  assert.match(birlikde.fc, /force_style=MarginV=572/);
  assert.match(birlikde.fc, /scale=1080:1920:.*subtitles=/);
  assert.equal(birlikde.fc.match(/overlay=/g).length,1);
  assert.doesNotMatch(birlikde.fc,/pad=|crop=|split=|nitq|boxblur=/);
  assert.equal(birlikde.ass, r.ass);
  const ust = montaj(t, [[.01,.1,.2,.04]], {danisiq:[[.1,.64,.8,.07]],ortuk:[[.9,.02,.05,.02]],
    obyektler:[[0,0,1,1]], cues:[{b:0,s:2,m:"Tərcümə"}]});
  assert.match(ust.fc,/force_style=MarginV=716/);
  assert.equal(ust.ass, r.ass);
  const genis = montaj(t, [], {width:1920,height:1080,danisiq:[[.1,.90,.8,.1]],cues:[{b:0,s:2,m:"Tərcümə"}]});
  assert.match(genis.fc,/overlay=0:652/);
});

test("V2 qısa və uzun başlıqlarda, şaquli, kvadrat və üfüqi videolarda eyni blok qalır", t => {
  for (const [width,height] of [[1080,1920],[1080,1080],[1920,1080]]) {
    for (const title of ["Bakıda yeni yol", "Bakıda yeni salınan böyük istirahət parkı şəhər sakinlərinin istifadəsinə verilib"]) {
      const r = montaj(t, [], { width, height, title });
      const rows = r.ass.split("\n").filter(s => s.includes(",Head,"));
      assert.equal(rows.length, title.length > 20 ? 2 : 1);
      assert.equal(rows.map(s => s.split("}").at(-1)).join(" "), title);
      if (width >= height) assert.match(r.fc, /overlay=0:\d+/);
    }
  }
});

test("V2 bütün kadr yazı işarələnsə də telefon videosu kiçilmir, başqa nisbətdə qorunan sahə saxlanır", t => {
  const r = montaj(t, [[0,0,1,1]]);
  assert.match(r.fc, /scale=1080:1920:/);
  assert.doesNotMatch(r.fc, /boxblur|pad=|concat=|crop=/);
  const genis = montaj(t, [[0,0,1,1]], {width:720,height:960});
  assert.match(genis.fc,/pad=1080:1920/);
  assert.ok(Number(genis.fc.match(/scale=\d+:(\d+)/)[1]) < genis.logo);
});

test("Telegram ölçüsü üçün VBV real müddəti, səsi və buferi bir kodlaşmada nəzərə alır", t => {
  const maxBytes = 45_000_000;
  const rate = (args, key) => parseInt(args[args.indexOf(key)+1],10);
  assert.ok(!MD.renderArgs({duration:180}).includes("-maxrate"));
  assert.ok(!MD.renderArgs({maxBytes}).includes("-maxrate"));
  for (const duration of [15, 59, 90, 180]) {
    const { args, fc } = montaj(t, [], {duration, maxBytes});
    const kbps = rate(args, "-maxrate"), buf = rate(args, "-bufsize");
    assert.ok(kbps >= 512 && kbps <= 12000);
    assert.equal(buf, 2 * kbps);
    assert.ok(((kbps + 128) * duration + buf) * 1000 / 8 <= maxBytes * 0.95);
    assert.ok(args.includes("128k") && !args.includes("-t"));
    assert.equal(args.filter(s => s === "libx264").length, 1);
    assert.doesNotMatch(fc, /drawbox=/);
  }
  const { args } = montaj(t, [], {duration:180, trim:59, maxBytes});
  assert.equal(rate(args, "-maxrate"), rate(MD.renderArgs({duration:59, maxBytes}), "-maxrate"));
  assert.equal(rate(args,"-t"), 59);
});

test("V2 eyni başlıq və tərcüməni bir montajda göstərir, yazısız çıxış yoxdur", t => {
  for (const title of [undefined, "", "   "]) {
    const r = MD.render({title,duration:2}, () => assert.fail("yazısız montaj"));
    assert.equal(r.ok, false);
  }
  const cues = [{b:0, s:7, m:"Bu gün səhər şəhərin mərkəzində yeni körpünün açılışı oldu. Mərasimdən dərhal sonra piyadalar körpüdən keçməyə başladılar."}];
  const {fc,args} = montaj(t, [], {cues,width:1920,height:1080});
  assert.match(fc,/overlay=0:756/);
  assert.equal(args.filter(s=>s==="-filter_complex").length,1);
  assert.equal(args[args.indexOf("-map")+1], "[branded]");
  const ass = fs.readFileSync(path.join(path.dirname(args.at(-1)),"sub.ass"),"utf8");
  assert.match(ass, /Style: Default,Roboto Black,60,.*&HFF000000,.*1,2\.5,0,2,60,172,572,1/);
  const lines = ass.split("\n").filter(x=>x.startsWith("Dialogue:")).map(x=>x.split(",").slice(9).join(",").split("\\N"));
  assert.ok(lines.length>1 && lines.every(row=>row.length<=2));
  assert.equal(lines.flat().join(" "),cues[0].m);
  assert.equal(MD.assVaxt(59.999),"0:01:00.00");
});

test("Telefon formatı panel istəyi, loqo, kənar yazı və tərcümə olduqda da kəsilmir", t=>{
  const Tel = require("../.github/scripts/video-telefon.cjs");
  for(const [width,height] of [[480,852],[540,960],[1080,1920],[1284,2778],[720,1200],[900,2000]]){
    const {fc} = montaj(t,[[0,.69,1,.21]],{width,height,panel:1260,ortuk:[[.08,.4,.08,.04]],
      cues:[{b:0,s:2,m:"İlk nəticələr açıqlandı."}]});
    const {sx,sy,ox,oy} = Tel.xerite(width,height);
    assert.ok(sx<=1080 && sy<=1920 && ox<=0 && oy<=0);
    assert.ok((sx===1080 || sy===1920) && sx-ox<=1080 && sy-oy<=1920);
    assert.ok(Math.abs(sx/sy-width/height)<.002);
    assert.ok(fc.includes("scale="+sx+":"+sy+":flags=lanczos"));
    assert.doesNotMatch(fc,/crop=|\[bg\]/);
    assert.doesNotMatch(fc,/delogo=|boxblur=|drawbox=/);
    assert.match(fc,/subtitles=.*overlay=60:1392/);
    if (sy<1920 || sx<1080) assert.ok(fc.includes("pad=1080:1920:"+(-ox)+":"+(-oy)));
    else assert.doesNotMatch(fc,/pad=/);
    const direct = MD.renderArgs({width,height,panel:1200,band:1200}).join(" ");
    assert.doesNotMatch(direct,/crop=/);
  }
  const tel = Tel.xerite(900,2000,[[.1,.92,.8,.07]]);
  assert.ok(tel.sy*.99-tel.oy <= 1920);
  assert.equal(Tel.telefon(1080,1080),false);
  assert.equal(Tel.telefon(1920,1080),false);
});

const {spawnSync,execFileSync} = require("node:child_process");
test("FFmpeg telefon videosunda yanları və aşağı kənarı görüntü ilə doldurur, səs qalır və mənbə altyazısı qorunur",
  {skip:spawnSync("ffmpeg",["-version"]).status!==0},t=>{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),"telefon-test-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const file = path.join(dir,"giris.mp4"), out = path.join(dir,"son.mp4");
  const ff = args=>execFileSync("ffmpeg",["-nostdin","-loglevel","error",...args],{timeout:30000,maxBuffer:12<<20});
  ff(["-f","lavfi","-i","color=c=0xbcbcbc:s=360x640:r=15:d=0.6,drawbox=x=48:y=490:w=264:h=20:color=black:t=fill,drawbox=x=48:y=332:w=264:h=20:color=black:t=fill",
    "-f","lavfi","-i","sine=frequency=360:duration=0.6","-c:v","libx264","-c:a","aac",file]);
  const danisiq = [[.1,.75,.8,.06],[.1,.51,.8,.06]], yazilar = [[0,.36,.4,.1]];
  const subs = MD.assYaz([{b:0,s:.6,m:"Bu gün rekord yeniləndi."}],path.join(dir,"sub.ass"));
  const r=MD.render({file,out,subs,danisiq,yazilar,ortuk:[[.05,.15,.1,.05]],title:"Yarışın qalibi məlum oldu"});
  assert.equal(r.ok,true,r.sebeb);
  const info=MD.probe(out);
  assert.deepEqual([info.width,info.height,info.audio],[1080,1920,true]);
  const frames=ff(["-i",out,"-vf","scale=540:960","-pix_fmt","gray","-f","rawvideo","-"]);
  const size=540*960, n=frames.length/size;
  assert.ok(n>=15);
  for(let i=0;i<n;i++){
    const pix=(x,y)=>frames[i*size+y*540+x];
    for(const [x,y] of [[4,4],[535,4],[4,430],[536,430],[4,947],[270,947],[535,947]]) assert.ok(pix(x,y)>150,[i,x,y]);
    // Qara sətir əvvəl bu sahənin üzərinə kopyalanırdı.
    for (const y of [568,575,586,593]) for (const x of [104,270,432])
      assert.ok(pix(x,y)>150,[i,x,y,"ön planda mənbənin zolağı yoxdur"]);
    assert.ok(pix(423,510)<35 && pix(522,510)>150,"qara altyazı öz yerində qalıb");
    assert.ok(pix(530,580)>150);
  }
});

test("Maşının və ya üzün üstünə mənbənin fonu köçürülmür, şəffaf tərcümə ən yaxın boş yerə çəkilir",t=>{
  const h=Y.tehlukesizlikOxu({obyektler:[{box_2d:[410,50,785,964]},{box_2d:[15,0,-3,0]}],
    yazilar:[{tip:"danisiq",box_2d:[805,192,867,811]}]});
  assert.deepEqual(h.obyektler,[[.05,.41,.914,.375]]);
  assert.deepEqual(h.ortuk,[]);
  const opts={width:480,height:852,cues:[{b:0,s:2,m:"Sınaq meydançasında avtomobilin manevri nümayiş etdirildi."}],
    danisiq:h.danisiq,obyektler:h.obyektler};
  const {fc,ass}=montaj(t,h.sehne,opts);
  assert.equal(fc.match(/overlay=/g).length,1);
  assert.match(fc,/scale=1080:1920/);
  assert.doesNotMatch(fc,/split=|pad=|crop=|boxblur/);
  const alt=1920-Number(fc.match(/force_style=MarginV=(\d+)/)[1]);
  assert.ok(alt<=.41*1920-24 && alt>.41*1920-26);
  for(const obyektler of [[[.2,.18,.6,.2]],[[0,0,1,1]],[]]){
    const adi=montaj(t,h.sehne,{...opts,obyektler});
    assert.equal(adi.ass,ass);
    assert.match(adi.fc,/force_style=MarginV=572/);
  }
});

test("3:4 və 4:5 ölçülü çəkiliş böyüdülüb kəsilmir, hər dörd kənarı görünür", t=>{
  for (const [width,height] of [[480,642],[720,960],[1080,1350]]) {
    const {fc} = montaj(t,[],{width,height});
    const [,sx,sy,x,y]=fc.match(/scale=(\d+):(\d+):flags=lanczos,setsar=1,pad=1080:1920:(\d+):(\d+)/).map(Number);
    assert.doesNotMatch(fc,/crop=/);
    assert.ok(sx>=1000 && sx+x<=1080 && sy+y<=1384);
    assert.ok(Math.abs(sx/sy-width/height)<.002);
  }
});

function numune(w,h,a,b,n,yazi=true) {
  const buf=Buffer.alloc(w*h*n,32);
  for (let k=0;k<n;k++) {
    for (let y=a;y<b;y++) for(let x=0;x<w;x++) {
      buf[(k*h+y)*w+x]=97+(x*17+y*19+k*31)%140;
    }
    if (yazi) for (let y=b+30;y<b+42;y++) for (let x=20;x<w-20;x+=12) {
      const i=(k*h+y)*w+x;
      buf.fill(232,i,i+6);
    }
  }
  return buf;
}
test("Mənbənin asimmetrik dizaynı ayrılır, səma, divar və dəyişən sərhəd kəsilmir",()=>{
  const {pencere}=require("../.github/scripts/video-telefon.cjs");
  const oxu=buf=>pencere(buf,192,674);
  const s=numune(192,674,100,404,6);
  assert.deepEqual(oxu(s),{a:100,b:404,xett:1});
  assert.equal(oxu(s.subarray(0,192*674)),null);
  assert.equal(oxu(Buffer.alloc(s.length,20)),null);
  assert.equal(oxu(numune(192,674,100,674,6,false)),null);
  assert.equal(oxu(numune(192,674,100,404,6,false)),null);
  const ferqli=numune(192,674,0,674,1,false);
  ferqli.copy(s,192*674*3);
  assert.equal(oxu(s),null);
});

test("FFmpeg mənbə panelini həm fondan, həm ön plandan çıxarır, səs və 8ulduz.az bloku qalır",
  {skip:spawnSync("ffmpeg",["-version"]).status!==0}, t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"v2-panel-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const file=path.join(dir,"in.mp4"), out=path.join(dir,"out.mp4");
  execFileSync("ffmpeg",["-nostdin","-v","error","-f","rawvideo","-pixel_format","gray",
    "-video_size","320x400","-framerate","8","-i","pipe:0","-f","lavfi","-i","sine=duration=1.5",
    "-pix_fmt","yuv420p","-c:v","libx264","-crf","10","-threads:v","1","-c:a","aac","-shortest",file],
    {input:numune(320,400,60,240,12),timeout:30000});
  const {sablonOf}=require("../.github/scripts/video-xeber.cjs");
  const yoxla=ic=>assert.deepEqual([ic?.x,ic?.y,ic?.w,ic?.h],[0,60,320,180]);
  yoxla(sablonOf({file,w:320,h:400,dur:1.5}));
  const kadrlar=MD.kadrlar(file,dir);
  assert.equal(kadrlar.length,6);
  const r=MD.render({file,out,kadrlar,title:"Bakıda su xəttində qəza baş verdi",teze:true,
    yazilar:[[.15,.75,.65,.06]],ortuk:[[.02,.01,.05,.04]]});
  assert.ok(r.ok,r.sebeb);
  yoxla(r.ic);
  const fc=r.args[r.args.indexOf("-filter_complex")+1];
  assert.match(fc,/crop=320:180:0:60,split\[fg\]\[bg\]/);
  assert.match(fc,/\[fg\]scale=1080:608:flags=lanczos,setsar=1\[fg\]/);
  assert.match(fc,/overlay=60:1392/);
  assert.equal(r.cevirme.sahe[1],r.cevirme.dy+r.cevirme.sy*60/400);
  const {width,height,audio}=MD.probe(out);
  assert.deepEqual([width,height,audio],[1080,1920,true]);
});

test("Qara panellər arasında yer dəyişən loqo çəkilişin sabit sərhədini pozmur",()=>{
  const {pencere}=require("../.github/scripts/video-telefon.cjs");
  const w=192,h=700,n=6,a=228,b=472;
  const buf=numune(w,h,a,b,n);
  for(let k=0;k<n;k++){
    for(let y=0;y<h;y++) if(y<a || y>=b){
      const start=(k*h+y)*w;
      for(let i=start;i<start+w;i++) if(buf[i]===32) buf[i]=0;
    }
    const t=k%2 ? h-45 : 20;
    for(let y=t;y<t+13;y++){
      const j=(k*h+y)*w+23;
      buf.fill(245,j,j+45);
    }
  }
  const z=pencere(buf,w,h);
  assert.deepEqual([z?.a,z?.b,z?.qaraPanel],[a,b,true]);
  // Kamera başqa səhnəyə keçəndə tək bir bütöv kadr da kəsilməməlidir.
  const tam=Buffer.from(buf);
  numune(w,h,0,h,1,false).copy(tam,2*w*h);
  assert.equal(pencere(tam,w,h),null);
  // Eyni qara fonda ikinci çəkiliş və geniş hərəkət varsa ayırma.
  const iki=Buffer.from(buf);
  for(let k=0;k<n;k++) iki.fill(k%2?235:0,(k*h+5)*w,(k*h+40)*w);
  assert.equal(pencere(iki,w,h),null);
});
