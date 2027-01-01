"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const { spawnSync } = require("node:child_process");
const MD = require("../.github/scripts/v2/media.cjs");
const Y = require("../.github/scripts/v2/yoxla.cjs");

function qovluq(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),"v2-ortuk-"));
  t.after(() => fs.rmSync(dir, { recursive:true, force:true }));
  return dir;
}

const ortuk = [
  {tip:"loqo", qutu:[0,0,.2,.08]},
  {tip:"su_nisani", qutu:[.26,.5,.52,.065]},
  {tip:"basliq", qutu:[0,.66,1,.17]},
  {tip:"zolaq", qutu:[0,.85,1,.03]},
  {tip:"kanal_adi", qutu:[0,.955,1,.015]}
];

test("Loqo, su nişanı və kanal adı bərpa olunur, mənbə başlığı və zolağı örtülməyə ayrılır, danışıq qalır", () => {
  const yazilar = [[.1,.41,.8,.07]];
  const r = Y.tehlukesizlikOxu({ortuk, yazilar});
  assert.equal(r.ortukXeta,"");
  assert.deepEqual(r.ortuk, [ortuk[0].qutu,ortuk[1].qutu,ortuk[4].qutu]);
  assert.deepEqual(r.yazilar, yazilar);
  assert.deepEqual(r.zolaqlar.map(b=>b.map(v=>+v.toFixed(3))), [[0,.66,1,.22]]);
  const args = MD.renderArgs({file:"in",out:"out",width:1920,height:1080,ortuk:r.ortuk,yazilar});
  const fc = args[args.indexOf("-filter_complex")+1];
  assert.doesNotMatch(fc,/delogo=|drawbox=|boxblur=\d+:cr=/);
  assert.match(fc,/^\[0:v\]split/);
  assert.ok(fc.includes("split[fg][bg]"));
});

test("Qorunan altyazını tutan və yararsız mənbə örtükləri montaj üçün keçmir", () => {
  const r = Y.tehlukesizlikOxu({ortuk,yazilar:[[.1,.52,.7,.07]]});
  assert.match(r.ortukXeta,/kəsişir/);
  assert.ok(!r.ortuk.includes(ortuk[1].qutu));
  for (const qutu of [[.9,.1,.3,.2], [0,0,1,1], [0,0,0,.1], [0,0,1], [0,"1",1,1]]) {
    assert.ok(Y.tehlukesizlikOxu({ortuk:[{tip:"loqo",qutu}]}).ortukXeta);
  }
  const korlanmis = MD.render({ortuk:[[.2,.4,.1,-.2]],width:1080,height:1920}, () => assert.fail());
  assert.equal(korlanmis.ok,false);
});

test("Telefonun döndürülmüş kadrı düzgün ölçülür, ilk və son anlar yoxlanır, köhnə kadr sayılmır", t => {
  const dir = qovluq(t);
  const times = [];
  const run = (cmd,args) => {
    if (cmd === "ffprobe") {
      assert.match(args.join(" "), /stream_side_data=rotation/);
      return {status:0,stdout:JSON.stringify({format:{duration:100},
        streams:[{codec_type:"video",width:1920,height:1080,side_data_list:[{rotation:-90}]}]})};
    }
    times.push(Number(args[args.indexOf("-ss")+1]));
    if (times.length === 1) fs.writeFileSync(args.at(-1),"yeni");
    return {status:0};
  };
  assert.deepEqual(MD.probe("video",run),{width:1080,height:1920,duration:100,audio:false});
  for (let i = 0; i < 6; i++) fs.writeFileSync(path.join(dir,"k"+i+".jpg"),"köhnə");
  assert.deepEqual(MD.kadrlar("video",dir,run),[path.join(dir,"k0.jpg")]);
  assert.deepEqual(times,[0,15,40,65,85,99.7]);
  assert.deepEqual(fs.readdirSync(dir),["k0.jpg"]);
});

const ffmpegVar = ["ffmpeg","ffprobe"].every(cmd => spawnSync(cmd,["-version"]).status === 0);
for (const [teze,sahib] of [[false,false],[true,false],[false,true]]) test((sahib?"Şəxsi":teze?"Birbaşa":"Aralıq")+" montajda loqo silinir, başlıq, altyazı və səs qalır", {skip:!ffmpegVar}, t => {
  const dir = qovluq(t), file = path.join(dir,"in.mp4"), out = path.join(dir,"out.mp4");
  const ffmpeg = args => {
    const r = spawnSync("ffmpeg",["-nostdin","-v","error",...args],{timeout:30000});
    assert.equal(r.status,0,String(r.stderr || r.error));
    return r.stdout;
  };
  const nisan = [[0,0,.2,.08],[.26,.5,.52,.065],[0,.955,1,.015]];
  const yazilar = [[.12,.22,.76,.07],[.1,.34,.8,.05]], danisiq = [[.1,.41,.8,.07]];
  const saheler = [...nisan,...yazilar,...danisiq];
  const merkez = ([x,y,w,h]) => [Math.round((x+w/2)*270), Math.round((y+h/2)*480)];
  const nisanlar = saheler.map(q => {
    const [x,y] = merkez(q);
    return "drawbox=x="+(x-20)+":y="+(y-3)+":w=40:h=6:color=white:t=fill";
  });
  ffmpeg(["-f","lavfi","-i","color=c=0x556677:size=270x480:r=25:d=0.6,"+nisanlar.join(","),
    "-f","lavfi","-i","sine=d=0.6","-c:v","libx264","-pix_fmt","yuv420p","-c:a","aac",file]);
  const opts={file,out,teze,sahib,trim:teze ? .4 : 0,ortuk:nisan,yazilar,danisiq,title:"Bakıda yeni körpünün açılışı keçirildi"};
  assert.equal(MD.render({...opts,ortuk:[[0,0,1,.6]]}).ok,false);
  const r = MD.render(opts);
  assert.equal(r.ok,true,r.sebeb);
  const probe = MD.probe(out);
  assert.equal(probe.audio,true);
  assert.equal(probe.width,1080);
  assert.equal(probe.height,1920);
  if (sahib) {
    assert.equal(probe.fps,25);
    assert.ok(Math.abs(probe.duration-.6)<.06);
    assert.ok(r.args.includes("pipe:0"));
  }
  if (teze) {
    assert.equal(probe.fps,25);
    assert.ok(Math.abs(probe.duration-.4)<.06);
  }
  const oxu = src => ffmpeg(["-ss","0.2","-i",src,"-vf","scale=270:480","-frames:v","1","-f","rawvideo","-pix_fmt","gray","-"]);
  const once = oxu(file), sonra = oxu(out);
  for (const [i,q] of saheler.entries()) {
    const [x,y] = merkez(q), idx = y*270+x;
    assert.ok(once[idx] > 200);
    if (i >= nisan.length) assert.ok(sonra[idx] > 200);
    else assert.ok(sonra[idx] < 130, "sahə "+i+" parlaqlıq "+sonra[idx]);
  }
});

test("FFmpeg tərcüməni şəffaf fonda brendin dərhal üstündə, başlığı bütün nisbətlərdə eyni yerdə saxlayır", {skip:!ffmpegVar}, t => {
  const dir = qovluq(t);
  const ffmpeg = args => {
    const r = spawnSync("ffmpeg",["-nostdin","-v","error",...args],{timeout:30000});
    assert.equal(r.status,0,String(r.stderr || r.error));
    return r.stdout;
  };
  const subs = MD.assYaz([{b:0,s:1,m:"Bu layihəni şəhər sakinləri ilə birlikdə həyata keçirdik."}],path.join(dir,"sub.ass"));
  for (const size of ["270x480","360x360","480x270"]) {
    const file = path.join(dir,size+".mp4"), out = path.join(dir,size+"-out.mp4");
    ffmpeg(["-f","lavfi","-i","color=c=0x555555:s="+size+":r=15:d=0.4","-c:v","libx264",file]);
    let say = 0;
    const r = MD.render({file,out,subs,title:"Bakıda yeni körpünün açılışı keçirildi"},(cmd,args,opts)=>{
      if (cmd==="ffmpeg") say++;
      return spawnSync(cmd,args,opts);
    });
    assert.equal(say,1);
    assert.equal(r.ok,true,r.sebeb);
    const a = ffmpeg(["-ss","0.1","-i",out,"-vf","scale=540:960","-frames:v","1","-f","rawvideo","-pix_fmt","gray","-"]);
    const parlaq = (ust,alt) => a.subarray(ust*540,alt*540).filter(x=>x>195).length;
    assert.ok(parlaq(610,643)>200 && parlaq(643,675)>200, size+" iki tərcümə sətri");
    assert.equal(parlaq(675,692),0);
    assert.ok(parlaq(695,720)>100 && parlaq(725,800)>500, size+" loqo və başlıq");
    assert.equal(parlaq(816,960),0);
    assert.ok(Math.abs(a[654*540+25]-85)<8, size+" tərcümə arxasında rəng dəyişməyib");
  }
});

test("Gemini box_2d yuxarı, sol, aşağı, sağ sərhədlərini hər iki siyahıda eyni dəqiqliklə çevirir", () => {
  assert.match(Y.PROMPT, /"box_2d":\[y_min,x_min,y_max,x_max\]/);
  assert.match(Y.PROMPT, /0–1000/);
  const r = Y.tehlukesizlikOxu({
    ortuk:[{tip:"loqo",box_2d:[20,800,110,980]}, {tip:"zolaq",box_2d:[910,0,1000,1000]}],
    yazilar:[{box_2d:[710,125,799,887]}]
  });
  assert.equal(r.ortukXeta,"");
  assert.deepEqual(r.ortuk,[[.8,.02,.18,.09]]);
  assert.deepEqual(r.yazilar,[[.125,.71,.762,.089]]);
  assert.deepEqual(r.zolaqlar,[[0,.91,1,.09]]);
});

test("box_2d və köhnə qutu kəsişəndə altyazı qorunur, naməlum nişan silinmir", () => {
  const loqo={tip:"loqo",box_2d:[700,200,810,420]};
  for (const y of [{box_2d:[800,410,890,935]}, [.41,.8,.525,.09]]) {
    const r=Y.tehlukesizlikOxu({ortuk:[loqo],yazilar:[y]});
    assert.match(r.ortukXeta,/kəsişir/);
    assert.deepEqual(r.ortuk,[]);
    assert.deepEqual(r.yazilar,[[.41,.8,.525,.09]]);
  }
  const r=Y.tehlukesizlikOxu({ortuk:[{tip:"altyazi",box_2d:loqo.box_2d}]});
  assert.deepEqual(r.ortuk,[]);
  assert.deepEqual(r.yazilar,[[.2,.7,.22,.11]]);
});

test("səhv, qarışıq və adsız koordinatlar box_2d kimi təxmin edilmir", () => {
  for (const box_2d of [null,[],[0,0,20],[-1,0,20,30],[0,0,20,1001],[0,0,20.5,200],
      [0,"0",20,200],[90,0,90,100],[35,40,20,200],[0,50,20,50],[0,60,20,10],[0,0,.3,.7]]) {
    assert.match(Y.tehlukesizlikOxu({ortuk:[{tip:"loqo",box_2d}]}).ortukXeta,/yararsız/);
    assert.match(Y.tehlukesizlikOxu({yazilar:[{box_2d}]}).ortukXeta,/yararsız/);
  }
  const qutu=[20,800,110,980];
  for (const e of [qutu,{tip:"loqo",qutu},{tip:"loqo",qutu:[0,0,.2,.1],box_2d:qutu}])
    assert.match(Y.tehlukesizlikOxu({ortuk:[e]}).ortukXeta,/yararsız/);
  assert.match(Y.tehlukesizlikOxu({ortuk:[{tip:"loqo",box_2d:[0,0,800,950]}]}).ortukXeta,/çoxunu/);
});

test("sahibin videosunda silmənin vaxtı uzunluqla artır, xəbərin həddi dəyişmir",()=>{
  assert.equal(MD.sahibMs(20),320000);
  assert.equal(MD.sahibMs(135),780000);
  assert.equal(MD.sahibMs(3000),900000);
  assert.ok(MD.sahibMs(undefined)>210000);
});

test("silmənin büdcəsi videonun uzunluğuna uyğundur, xəbərin 10 dəqiqəlik həddi qorunur",()=>{
  const B=require("../.github/scripts/v2/boru.cjs").silVaxti;
  assert.equal(B({teze:true,duration:25},280),20);
  assert.equal(B({teze:true,duration:80},280),45);
  assert.equal(B({teze:true,duration:25},130),10);
  assert.equal(B({sahib:true,duration:25}),90);
  assert.equal(B({sahib:true,duration:200}),90);
  assert.equal(B({duration:25}),20);
  assert.equal(B({duration:100}),30);
});

test("vaxta sığmayan montaj başlamır, sığa bilən xəbər və sahibin videosu saxlanmır",()=>{
  const S=require("../.github/scripts/v2/boru.cjs").sigmir, o=[[0,0,1,1]];
  assert.equal(S({teze:true,duration:120,ortuk:o},100),true);
  assert.equal(S({teze:true,duration:84,ortuk:o},270),false);
  assert.equal(S({teze:true,duration:38,ortuk:o},53),false);
  assert.equal(S({teze:true,duration:100,ortuk:[]},60),false);
  assert.equal(S({teze:true,duration:100,ortuk:[]},30),true);
  assert.equal(S({teze:false,sahib:true,duration:600,ortuk:o},1),false);
});

test("ləkəli silinmə qoruması heç bir video üçün söndürülmür",()=>{
  const s=fs.readFileSync(path.join(__dirname,"../.github/scripts/video-berpa.py"),"utf8");
  assert.match(s,/length\*fps,(?:\s*#[^\n]*)*\s*Sil\.Paint\.LIMIT\)/);
  assert.doesNotMatch(s,/None if config\.get\('sahib'\)/);
});

test("təzə xəbərdə adi və bərpalı montaj eyni real qalıqla işləyir, son dərc üçün vaxt qalır",t=>{
  const dir=qovluq(t),file=path.join(dir,"in.mp4"),out=path.join(dir,"out.mp4");
  fs.writeFileSync(file,"test");
  let indi=1000000;
  t.mock.method(Date,"now",()=>indi);
  for (const ortuk of [[],[[.1,.1,.08,.06]]]) {
    for (const [qalanMs,gozle,tekrarTemizlik,duration] of [[0,0],[14000,0],[18000,0],[85000,64000],[300000,116000],
      [246000,176000,true],[85000,64000,true],[320000,236000,false,134],[160000,116000,true,134],
      [500000,279000,false,134],[500000,356000,false,200]]) {
      let kodlama=0;
      const r=MD.render({file,out,title:"Bakıda körpü açıldı",teze:true,qalanMs,ortuk,tekrarTemizlik,duration},(cmd,args,opts)=>{
        if (cmd==="ffprobe") {
          indi+=4000;
          return {status:0,stdout:JSON.stringify({streams:[{codec_type:"video",width:1080,height:1920}],format:{duration:duration||54}})};
        }
        assert.equal(cmd,ortuk.length?"python3":"ffmpeg");
        kodlama++;
        assert.equal(opts.timeout,gozle);
        return {status:null,error:{code:"ETIMEDOUT"}};
      });
      assert.equal(kodlama,Number(gozle>0));
      assert.equal(r.ok,false);
      assert.match(r.sebeb,gozle?/timeout/:/10 dəqiqə/);
    }
  }
});

test("uzun şəxsi video üçün 25 kadr/s və sürətli kodlama, yarımçıq fayl üçün ayrıca vaxt xətası",t=>{
  const dir=qovluq(t),file=path.join(dir,"in.mp4"),out=path.join(dir,"out.mp4");
  fs.writeFileSync(file,"test");
  const run=(cmd,args,opts)=>{
    if(cmd==="ffprobe")return {status:0,stdout:JSON.stringify({streams:[{codec_type:"video",width:1080,height:1920,avg_frame_rate:"25/1"}],format:{duration:135}})};
    assert.equal(cmd,"ffmpeg");
    assert.equal(args[args.indexOf("-preset")+1],"superfast");
    assert.equal(args[args.indexOf("-r")+1],"25");
    assert.equal(opts.timeout,210000);
    fs.writeFileSync(out,"yarımçıq");
    return {status:null,error:{code:"ETIMEDOUT"}};
  };
  const r=MD.render({file,out,title:"Bakıda körpü açıldı",sahib:true},run);
  assert.equal(r.ok,false);
  assert.match(r.sebeb,/timeout/);
});
