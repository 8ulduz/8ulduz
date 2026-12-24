"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const dir = path.join(__dirname, "../.github/workflows");
const oxu = ad => fs.readFileSync(path.join(dir, ad), "utf8");

test("OpenCV səs söndürüləndə də ilk montajdan və video sınağından əvvəl yoxlanılır", () => {
  for (const [ad,sonra] of [
    ["video-v2-demon.yml", "node .github/scripts/v2/demon.cjs"],
    ["sosial-video.yml", "node --test tests/video-kadr-pencere.test.cjs"],
    ["check.yml", "python -m unittest discover"]
  ]) {
    const wf = oxu(ad);
    const yer = wf.indexOf("opencv-python-headless");
    assert.ok(wf.indexOf("actions/setup-python@") >= 0 && wf.indexOf("actions/setup-python@") < yer && yer < wf.indexOf(sonra), ad);
    const addim = wf.slice(wf.lastIndexOf("\n      - ", yer), wf.indexOf("\n      - ", yer));
    assert.doesNotMatch(addim, /VIDEO_SES|continue-on-error:\s*true/, ad);
    assert.match(addim, /python3 -m pip install .*opencv-python-headless>=4\.10,<5.*numpy/, ad);
    assert.match(addim, /python3 -c .*cv2\.inpaint\(/, ad);
  }
});

// require() yoxlaması Python-u görmür. Hər checkout müstəqil işləməlidir.
test("montajı götürən hər sparse-checkout bərpa skriptinin hər iki hissəsini götürür", () => {
  const gorulen = new Set();
  for (const ad of fs.readdirSync(dir).filter(f=>f.endsWith(".yml"))) {
    for (const [,blok] of oxu(ad).matchAll(/sparse-checkout: \|\n([\s\S]*?)\n\s*sparse-checkout-cone-mode/g)) {
      const yollar = new Set(blok.split("\n").map(x=>x.trim()));
      if (!yollar.has(".github/scripts/video-xeber.cjs")) continue;
      for (const son of ["video-berpa.cjs","video-berpa.py","video_sil.py"])
        assert.ok(yollar.has(".github/scripts/"+son), ad+" "+son);
      gorulen.add(ad);
    }
  }
  assert.ok(gorulen.has("sosial-video.yml"));
});
