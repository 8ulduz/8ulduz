"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const {spawnSync} = require("node:child_process");
const workflow = fs.readFileSync(path.join(__dirname, "../.github/workflows/video-v2-demon.yml"), "utf8");
const script = workflow.split("id: media\n")[1].split("run: |\n")[1].split("\n      - name:")[0].replace(/^          /gm,"");

function run(t, code) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "demon-ffmpeg-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const r = spawnSync("bash",["-c",code],{encoding:"utf8",timeout:15000,stdio:["ignore","pipe","pipe"],
    env:{...process.env,TMPDIR:dir,RUNNER_TEMP:dir,GITHUB_OUTPUT:path.join(dir,"output")}});
  assert.equal(r.status,0,r.error?.message || r.stdout+r.stderr);
  return dir;
}

test("V2 demon rəsmi Ubuntu mənbəyinə keçir, yalnız yoxlanmış keşdən istifadə edir, dpkg vaxt həddinə düşmür",t=>{
  assert.match(script,/signed-by=\/usr\/share\/keyrings\/ubuntu-archive-keyring\.gpg\] https:\/\/archive\.ubuntu\.com/);
  assert.doesNotMatch(script,/--allow-unauthenticated|trusted=yes|curl |wget |timeout .*--no-download/);
  assert.match(script,/Acquire::ForceHash=SHA256 --print-uris/);
  // Şəbəkə və sudo olmadan ilk güzgüdə vaxt bitməsini, ikinci güzgüdə
  // düzgün və korlanmış iki keş faylını sına.
  const offline = script.slice(script.indexOf('cache="$RUNNER_TEMP/video-deb"'))
    .replaceAll("/usr/bin/apt-get","apt_test").replace("/etc/apt/sources.list.d/ubuntu.sources",'"$RUNNER_TEMP/runner.sources"');
  const dir=run(t,`set -euo pipefail
    tmp=$(mktemp -d)
    touch "$RUNNER_TEMP/runner.sources"
    mkdir "$RUNNER_TEMP/video-deb"
    printf paket > "$RUNNER_TEMP/video-deb/good.deb"
    printf korlanib > "$RUNNER_TEMP/video-deb/bad.deb"
    media_ok() { test -f "$RUNNER_TEMP/installed"; }
    sudo() {
      if [[ $1 == timeout ]]; then shift 2; else shift; fi
      [[ $1 == apt_test ]] || exit 1
      apt_test "$@"
    }
    apt_test() {
      case "$*" in
        *--print-uris*)
          for f in good bad; do echo "uri $f.deb 5 SHA256:$(printf paket | sha256sum | cut -d' ' -f1)"; done ;;
        *--download-only*)
          [[ -f $tmp/archives/good.deb && ! -f $tmp/archives/bad.deb ]] || exit 1
          if [[ $source == *runner.sources ]]; then touch "$RUNNER_TEMP/failed"; return 124; fi
          test -f "$RUNNER_TEMP/failed" ;;
        *--no-download*) touch "$RUNNER_TEMP/installed" ;;
      esac
    }
  `+offline);
  assert.match(fs.readFileSync(path.join(dir,"output"),"utf8"),/loaded=1/);
});

test("V2 demon bir kadrda delogo, ass, subtitles, drawtext, libx264 və ffprobe-u sınayır",
  {skip:!["/usr/bin/ffmpeg","/usr/bin/ffprobe","/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"].every(f=>fs.existsSync(f))},t=>{
    const probe = script.split("if media_ok;")[0];
    assert.match(probe,/delogo=.*ass=.*subtitles=.*drawtext=/);
    assert.match(probe,/-c:v libx264/);
    assert.match(probe,/ffprobe .*== h264/);
    run(t,probe+"\nmedia_ok");
  });
