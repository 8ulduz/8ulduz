// Saytdakı səhnənin yerli ixracı. Chromium-a yalnız seçilən fayllar verilir.
// node .github/scripts/studiya-mp4.cjs .metn <id> <şəkil və ya mp4> <çıxış.mp4>
"use strict";
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const { execFileSync } = require("node:child_process");
const { chromium } = require("playwright");
const root = path.resolve(__dirname, "../..");

async function main(folder, id, media, out, recording) {
  if (!/^[a-f0-9]{16}$/.test(id) || !/\.(?:mp4|webp|png|jpe?g)$/i.test(media) || !/\.mp4$/i.test(out))
    throw Error("Giriş: .metn xəbər_id şəkil_və_ya_mp4 çıxış.mp4 [çəkiliş_qovluğu]");
  const read = f => JSON.parse(fs.readFileSync(path.join(folder, f), "utf8"));
  const row = read(id.slice(0, 2) + ".json")[id];
  if (!/^\w{16}-\d{13}\.json$/.test(row?.efir) || !row.efir.startsWith(id + "-")) throw Error("Hazır oxunuş yoxdur");
  const timing = read("studiya/" + row.efir);
  const { usaqHadise } = await import("../../assets/metn.js");
  const a = { id, title:row.b, source:row.s, sourceUrl:row.u, summary:row.m || row.x, category:row.c, lang:"az" };
  if (require("./topics.cjs").loadApp(root).policyViolation(a) || usaqHadise(a.title, a.summary) ||
      !a.summary?.startsWith(timing.cues.map(c => c[1]).join(" "))) throw Error("Mənbə və mətn yoxlaması keçmədi");
  media = path.resolve(media);
  const video = /\.mp4$/i.test(media);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "8ulduz-"));
  let browser;
  try {
    browser = await chromium.launch({ executablePath:process.env.CHROME, args:["--enable-unsafe-swiftshader"] });
    const page = await browser.newPage({ viewport:{width:1280, height:820} });
    await page.route("**/*", route => {
      const url = new URL(route.request().url());
      if (url.pathname === "/") return route.fulfill({contentType:"text/html", body:"<!doctype html><body></body>"});
      if (/^\/assets\/(aparici|studiya|jest|nitq|cekilis)\.(js|webp)$/.test(url.pathname)) return route.fulfill({path:path.join(root,url.pathname)});
      if (/^\/assets\/aparici\/(kadr\.mp4|ses\.webp|plan\.json)$/.test(url.pathname)) {
        const dir=recording || path.join(root,"assets/aparici");
        return route.fulfill({path:path.join(dir,path.basename(url.pathname))});
      }
      if (url.pathname === "/packet") return route.fulfill({json:timing});
      if (url.pathname === "/photo") return route.fulfill({path:media});
      return route.abort();
    });
    await page.goto("https://8ulduz.az/");
    await page.addStyleTag({content:".efir{width:1280px!important;border-radius:0!important}.efir .control,.efir audio{display:none!important}"});
    const duration = await page.evaluate(async ({a,video,take}) => {

      window.studio = await (await import("/assets/studiya.js")).openStudio(a,"/packet",video ? [] : ["/photo"],true,take);
      if (!window.studio) throw Error(document.querySelector("[role=status]").textContent);
      if (!video) await document.querySelector(".wall img").decode();
      return window.studio.duration;
    }, {a,video,take:recording?true:undefined});
    const clip = await page.locator(".efir-set").boundingBox();
    const wall = await page.locator(".wall").boundingBox();
    for (let i=0; i<Math.ceil(duration*25); i++) {
      await page.evaluate(t => window.studio.frame(t), i/25);
      await page.screenshot({clip,type:"jpeg",quality:95,path:path.join(tmp,String(i)+".jpg")});
    }
    const mp3 = path.join(tmp,"ses.mp3");
    fs.writeFileSync(mp3, Buffer.from(timing.audio,"base64"));
    // Videonun kadr vaxtlarını FFmpeg oxuyur. Qısa klipdə son kadr qalır.
    const even = n => 2*Math.round(n/2);
    const w = even(wall.width), h = even(wall.height);
    const filter = `[2:v]setpts=PTS-STARTPTS,scale=${w}:${h}:force_original_aspect_ratio=decrease,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2:0x071831[v];[0:v][v]overlay=${even(wall.x-clip.x)}:${even(wall.y-clip.y)}[out]`;
    execFileSync("ffmpeg",["-n","-loglevel","error","-framerate","25","-i",path.join(tmp,"%d.jpg"),"-i",mp3,
      ...(video ? ["-protocol_whitelist","file","-i",media,"-filter_complex",filter,"-map","[out]"] : ["-map","0:v"]),
      "-map","1:a","-c:v","libx264","-preset","fast","-crf","17","-pix_fmt","yuv420p","-c:a","aac","-movflags","+faststart","-shortest",out]);
  } finally {
    await browser?.close();
    fs.rmSync(tmp, {recursive:true,force:true});
  }
}
main(...process.argv.slice(2)).catch(err=>{console.error(err.message);process.exitCode=1;});
