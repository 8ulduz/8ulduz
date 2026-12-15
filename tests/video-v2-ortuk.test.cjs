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

test("Mərkəzi su nişanı, mənbə başlığı, loqo və xırda ünvan lentinin hamısı silinir", () => {
  const yazilar = [[.1,.41,.8,.07]];
  const r = Y.tehlukesizlikOxu({ortuk, yazilar});
  assert.equal(r.ortukXeta,"");
  assert.deepEqual(r.ortuk, ortuk.map(o => o.qutu));
  assert.deepEqual(r.yazilar, yazilar);
  const args = MD.renderArgs({file:"in",out:"out",width:1920,height:1080,ortuk:r.ortuk,yazilar});
  const fc = args[args.indexOf("-filter_complex")+1];
  const evvel = fc.split("split[fg][bg]")[0];
  assert.match(evvel,/delogo=/);
  assert.equal(evvel.match(/drawbox=[^,]+@1:t=fill/g).length,4);
  assert.match(evvel,/drawbox=x=0:y=1022:w=1920:h=\d+/);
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
test("FFmpeg mənbənin beş yazısını gizlədir, qorunan danışıq yazısını və səsi saxlayır", {skip:!ffmpegVar}, t => {
  const dir = qovluq(t), file = path.join(dir,"in.mp4"), out = path.join(dir,"out.mp4");
  const ffmpeg = args => {
    const r = spawnSync("ffmpeg",["-nostdin","-v","error",...args],{timeout:30000});
    assert.equal(r.status,0,String(r.stderr || r.error));
    return r.stdout;
  };
  // Ağ sınaq nişanları: beş örtük sahəsi və onların arasındakı qorunan altyazı.
  const yazilar = [[.1,.41,.8,.07]];
  const saheler = [...ortuk.map(o => o.qutu), ...yazilar];
  const merkez = ([x,y,w,h]) => [Math.round((x+w/2)*270), Math.round((y+h/2)*480)];
  const nisanlar = saheler.map(q => {
    const [x,y] = merkez(q);
    return "drawbox=x="+(x-20)+":y="+(y-3)+":w=40:h=6:color=white:t=fill";
  });
  ffmpeg(["-f","lavfi","-i","color=c=0x556677:size=270x480:r=15:d=0.6,"+nisanlar.join(","),
    "-f","lavfi","-i","sine=d=0.6","-c:v","libx264","-pix_fmt","yuv420p","-c:a","aac",file]);
  const r = MD.render({file,out,ortuk:ortuk.map(o => o.qutu),yazilar,title:"Bakıda yeni körpünün açılışı keçirildi"});
  assert.equal(r.ok,true,r.sebeb);
  const probe = MD.probe(out);
  assert.equal(probe.audio,true);
  assert.equal(probe.width,1080);
  assert.equal(probe.height,1920);
  const oxu = src => ffmpeg(["-ss","0.2","-i",src,"-vf","scale=270:480","-frames:v","1","-f","rawvideo","-pix_fmt","gray","-"]);
  const once = oxu(file), sonra = oxu(out);
  for (const [i,q] of saheler.entries()) {
    const [x,y] = merkez(q), idx = y*270+x;
    assert.ok(once[idx] > 200);
    if (i === ortuk.length) assert.ok(sonra[idx] > 200);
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
