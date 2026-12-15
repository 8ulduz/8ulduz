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

test("V2 loqonu üfüqi kadrın və mərkəzdən kəsilən kadrın öz koordinatında örtür", () => {
  assert.match(MD.blur([[0,.5,.25,.125]],1920,1080,1320), /crop=270:76:0:1016,boxblur=18/);
  assert.match(MD.blur([[.25,.5,.25,.125]],720,960,1320), /crop=360:240:180:960,boxblur=18/);
  assert.equal(MD.blur([[.01,.02,.05,.06]],720,960,1320), "");
  assert.match(MD.blur([[.1,.5,.1,.04]],1920,1080,1320), /crop=108:24:108:1016,boxblur=6/);
});

function montaj(t, yazilar, opts = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "v2-yer-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const out = path.join(dir, "out.mp4");
  const subs = opts.cues ? MD.assYaz(opts.cues, path.join(dir,"sub.ass")) : "";
  const r = MD.render({ file:path.join(dir,"in.mp4"), out, width:1080, height:1920,
    title:"Bakıda yeni körpünün açılışı keçirildi", duration:12, yazilar, subs, ...opts }, cmd => {
    assert.equal(cmd, "ffmpeg");
    fs.writeFileSync(out, "sınaq");
    return { status:0 };
  });
  assert.equal(r.ok, true);
  const fc = r.args[r.args.indexOf("-filter_complex")+1], ass = fs.readFileSync(path.join(dir,"alt.ass"),"utf8");
  assert.ok(r.args.includes("0:a:0?"));
  assert.match(ass, /saytına baxın/);
  assert.match(ass, /Bakıda yeni/);
  const logo = Number(fc.match(/overlay=60:(\d+):format=yuv420:eof_action=repeat:repeatlast=1\[branded\]/)[1]);
  assert.ok(!r.args.includes("-loop"));
  assert.match(fc,/^\[0:v\]fps=30:eof_action=pass,/);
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

test("V2 mənbənin altyazısı ilə 8ulduz bloku toqquşanda yalnız kadrın yeri dəyişir", t => {
  const ilk = montaj(t, []);
  const ust = montaj(t, [[.1,.21,.75,.05]]);
  assert.doesNotMatch(ust.fc,/pad=/);
  assert.equal(ust.ass, ilk.ass);
  const r = montaj(t, [[.1,.75,.8,.1]]);
  assert.equal(r.ass, ilk.ass);
  assert.match(r.fc, /scale=\d+:1264:.*pad=1080:1920/);
  assert.doesNotMatch(r.fc, /crop=|boxblur/);
});

test("V2 tərcümə sətirləri sabit blokdan yuxarı, kadrın öz altyazısından aşağıdır", t => {
  const r = montaj(t, [], { cues:[{ b:0, s:3, m:"Bu uzun cümlə bir neçə sətir tutur. ".repeat(5) }] });
  assert.match(r.fc, /subtitles=/);
  assert.match(r.fc, /force_style=MarginV=572/);
  assert.match(r.ass, /pos\(0,1372\)/);
  const birlikde = montaj(t, [[.1,.85,.8,.1]], { cues:[{ b:0, s:2, m:"Tərcümə" }] });
  assert.match(birlikde.fc, /force_style=MarginV=572/);
  assert.match(birlikde.fc, /scale=\d+:1260:.*pad=1080:1920/);
  assert.equal(birlikde.ass, r.ass);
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

test("V2 boş yer qalmadıqda başlıq mənbəni örtmür və əlavə vaxt almır", t => {
  const r = montaj(t, [[0,0,1,1]]);
  assert.match(r.fc, /pad=1080:1920/);
  assert.doesNotMatch(r.fc, /boxblur|tpad=|concat=|crop=/);
  assert.ok(Number(r.fc.match(/scale=\d+:(\d+)/)[1]) < r.logo);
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
