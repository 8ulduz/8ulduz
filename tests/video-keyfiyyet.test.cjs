"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const { execFileSync, spawnSync } = require("node:child_process");
const V = require("../.github/scripts/video-xeber.cjs");

test("Sonluq və mənbədə olmayan saniyələr 15 saniyəlik həddə daxil deyil", () => {
  const tl = { klipSon: 15, outro: [15, 19] };
  assert.equal(V.goruntuMuddeti(20, tl), 15);
  for (const [dur, plan] of [[14, tl], [20, { ...tl, klipSon: 12 }], [20, { outro: [10, 17] }]])
    assert.throws(() => V.goruntuMuddeti(dur, plan), /çox qısadır/);
});

test("başlıq yuxarı keçəndə alt hissə yoxlanır, bloksuz kadr bütöv ölçülür",()=>{
  const c={tamEn:true,w:720,h:1280,danisiq:true,blokUst:210};
  const b={y:330,top:210,bottom:830};
  assert.deepEqual(V.goruntuSahe(c,322,b),{x:0,y:830,w:1080,h:1090});
  assert.deepEqual(V.goruntuSahe(c,322,{y:null}),{x:0,y:0,w:1080,h:1920});
  assert.throws(()=>V.goruntuSahe({...c,yamaq:[{x:0,y:830,w:1080,h:590}]},322,b),/bulanıq/);
});

test("Üfüqi görüntüdə fon sayılmır, mərkəzi bağlayan yamaq və iri panel keçmir", () => {
  const c = { tamEn: true, w: 1920, h: 1080, blokUst: 1214, kadrAlt: 1334 };
  const logo = { x: 0, y: 740, w: 120, h: 90 };
  assert.deepEqual(V.goruntuSahe({ ...c, yamaq: Array(20).fill(logo) }, 1334), { x: 0, y: 726, w: 1080, h: 608 });
  assert.throws(() => V.goruntuSahe({ ...c, yamaq: [{ x: 300, y: 950, w: 480, h: 140 }] }, 1334), /bulanıq/);
  assert.throws(() => V.goruntuSahe({ ...c, ortuk: "drawbox=x=0:y=1050:w=1080:h=870" }, 1334), /bağlanır/);
  assert.throws(() => V.goruntuSahe({ ...c, h: 540 }, 1334), /dörddə/);
});

test("FFmpeg: başlıq sahəsi parlaq olsa da qaranlıq və bulanıq əsas görüntü keçmir",
  { skip: spawnSync("ffmpeg", ["-version"]).status !== 0 }, t => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "keyfiyyet-"));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    const file = path.join(dir, "klip.mp4");
    for (const filter of ["null", "drawbox=x=0:y=0:w=320:h=180:color=black:t=fill", "gblur=sigma=30"]) {
      execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=320x360:r=10:d=18", "-vf", filter, "-c:v", "mpeg4", file]);
      const yoxla = () => V.goruntuYoxla(file, 15, { x: 0, y: 0, w: 320, h: 180 });
      if (filter === "null") assert.doesNotThrow(yoxla);
      else assert.throws(yoxla, /qeyri-aydındır/);
    }
  });
