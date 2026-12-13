// Meta Reels spesifikasiyası (developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/media,
// «Reel Specifications»): «Container: MOV or MP4 (MPEG-4 Part 14), no edit lists, moov atom at the front of the file.» Koordinator,
// 2026-12-06: dovşan videosu (iş 47644201959; faststart, yuv420p, sabit 30 fps, GOP 2 s, High 4.1, AAC 48 kHz — uyğun) hər iki izdə
// edit list daşıyırdı (video media_time 1024 = 2 kadr B-kadr gecikməsi, audio AAC priming). Montaj artıq edit list yazmır; köhnə
// artefakt video-yeniden-də edit list-siz qablaşdırılır; «Videonu yoxla» edit list-i saxlayır.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const VX = require("../.github/scripts/video-xeber.cjs");
const root = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8");

// Kiçik MP4: ftyp, moov (iki trak; elst — dovşandakı kimi bir giriş), mdat.
const box = (t, ...c) => { const body = Buffer.concat(c); const h = Buffer.alloc(8); h.writeUInt32BE(8 + body.length); h.write(t, 4, "latin1"); return Buffer.concat([h, body]); };
const elst = n => { const b = Buffer.alloc(8 + 12 * n); b.writeUInt32BE(n, 4); for (let i = 0; i < n; i++) { b.writeUInt32BE(90000, 8 + i * 12); b.writeInt32BE(1024, 12 + i * 12); } return box("elst", b); };
const trak = n => box("trak", box("tkhd", Buffer.alloc(84)), ...(n == null ? [] : [box("edts", elst(n))]), box("mdia", Buffer.alloc(8)));
const mp4 = ({ n = null, evvel = true } = {}) => { const moov = box("moov", box("mvhd", Buffer.alloc(100)), trak(n), trak(n)), mdat = box("mdat", Buffer.alloc(64)), ftyp = box("ftyp", Buffer.from("isom\0\0\x02\0isomiso2avc1mp41", "latin1")); return Buffer.concat(evvel ? [ftyp, moov, mdat] : [ftyp, mdat, moov]); };

test("mp4Qutu: edit list girişləri və moov-un yeri (dovşan: 2 giriş, faststart)", () => {
  assert.deepEqual(VX.mp4Qutu(mp4({ n: 1 })), { moov: true, faststart: true, elst: 2 }, "dovşanın faylı kimi: hər izdə bir elst girişi");
  assert.deepEqual(VX.mp4Qutu(mp4()), { moov: true, faststart: true, elst: 0 }, "yeni montaj: edit list yoxdur");
  assert.deepEqual(VX.mp4Qutu(mp4({ evvel: false })), { moov: true, faststart: false, elst: 0 });
  assert.deepEqual(VX.mp4Qutu(Buffer.from("boş fayl")), { moov: false, faststart: false, elst: 0 });
  // 0 girişli elst qutusu edit list sayılmır.
  assert.equal(VX.mp4Qutu(mp4({ n: 0 })).elst, 0);
});

test("montajın çıxışı Reels spesifikasiyasındadır: faststart, edit list yoxdur, yuv420p, sabit 30 fps, keyframe 2 s, High, AAC 48 kHz stereo", () => {
  const a = VX.ffmpegArgs({ tl: { duration: 90, chunks: [], parts: [] }, assFile: "v.ass", logo: "L.png", voiceFile: "ses.wav", out: "o.mp4" }), at = k => a[a.indexOf(k) + 1];
  assert.equal(at("-movflags"), "+faststart+negative_cts_offsets");
  assert.equal(at("-use_editlist"), "0");
  assert.equal(at("-pix_fmt"), "yuv420p");
  assert.deepEqual([at("-r"), at("-g"), at("-keyint_min"), at("-sc_threshold")], ["30", "60", "60", "0"], "sabit 30 fps, keyframe düz 2 s-dən bir");
  assert.deepEqual([at("-c:v"), at("-profile:v")], ["libx264", "high"]);
  assert.deepEqual([at("-c:a"), at("-ar"), at("-ac"), at("-b:a")], ["aac", "48000", "2", "128k"]);
  assert.ok(parseInt(at("-maxrate")) <= 8000, "VBR ≤ 8 Mbit/s (Meta: 25 Mbit/s maksimum)");
});

test("«Videonu yoxla» edit list-li videonu saxlayır; video-yeniden köhnə artefaktı edit list-siz qablaşdırır", () => {
  const sv = read(".github/workflows/sosial-video.yml");
  assert.match(sv, /const qt = VXM\.mp4Qutu\(fs\.readFileSync\("video-out\/video\.mp4"\)\);\s+if \(qt\.elst\) bad\.push\(`edit list var/);
  const vy = read(".github/workflows/video-yeniden.yml"), meta = vy.slice(vy.indexOf("\n  meta:\n"));
  const al = meta.indexOf("- name: Videonu al"), qab = meta.indexOf("- name: Edit list-siz nüsxə (köhnə artefakt)"), pay = meta.indexOf("- name: Təkrar paylaş");
  assert.ok(al > 0 && al < qab && qab < pay, "artefaktdan sonra, paylaşımdan əvvəl");
  const addim = meta.slice(qab, pay);
  assert.match(addim, /-c copy -use_editlist 0 -movflags \+faststart\+negative_cts_offsets/, "yenidən kodlanmır — yalnız qablaşdırma");
  assert.match(addim, /\[ "\$n" = "0" \] && \{ echo "edit list yoxdur/, "yeni artefakta toxunulmur");
  assert.match(addim, /::warning::video-yeniden: edit list-siz qablaşdırma alınmadı — köhnə fayl göndərilir/);
});

test("video-yeniden: FB/IG təkrarı pt və cehd-siz «skipped» olmur — aydın xəta verir", () => {
  const vy = read(".github/workflows/video-yeniden.yml");
  const giris = vy.slice(vy.indexOf("\n  meta-giris:\n"), vy.indexOf("\n  meta:\n"));
  assert.ok(giris.length > 50, "meta-giris işi meta-dan əvvəl");
  assert.match(giris, /if: github\.ref == 'refs\/heads\/main' && \(inputs\.sebeke == 'facebook' \|\| inputs\.sebeke == 'instagram'\) && \(!\(inputs\.cehd == '1' \|\| inputs\.cehd == '2'\) \|\| inputs\.pt == ''\)/);
  assert.match(giris, /::error::\$SEBEKE təkrarı üçün pt və cehd lazımdır/);
  assert.match(giris, /exit 1/);
  assert.match(giris, /permissions: \{\}/);
  assert.ok(vy.includes("  meta:\n    if: github.ref == 'refs/heads/main' && ((inputs.sebeke == 'hamisi' && inputs.tesdiq != '' && github.actor == 'github-actions[bot]') || ((inputs.sebeke == 'facebook' || inputs.sebeke == 'instagram') && (inputs.cehd == '1' || inputs.cehd == '2') && inputs.pt != ''))\n"));
});
