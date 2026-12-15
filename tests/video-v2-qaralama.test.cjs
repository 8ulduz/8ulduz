"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const script = n => require("../.github/scripts/" + n + ".cjs");
const D = script("v2/duyme"), N = script("v2/novbe"), H = script("v2/hal"), T = script("v2/tesdiq");
const TK = script("v2/qaralama"), V = script("veziyyet"), TT = script("tiktok");
const env = { TELEGRAM_BOT_TOKEN: "33:test", SAHIB_TELEGRAM: "55", GH_TOKEN: "test", GITHUB_TOKEN: "test", TIKTOK_CLIENT_SECRET: "test-secret", TIKTOK_CLIENT_KEY: "test" };
const x = { id: "v2123", nov: "hesab", m: "maraqli", title: "İtaliyada qədim bina sökülüb", _az: false, url: "https://video.twimg.com/test.mp4" };
function temp(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "video-v2-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, "video.mp4");
  fs.writeFileSync(file, Buffer.from("0000ftypvideo-8ulduz.az"));
  return { dir, file };
}
test("Yenidən başladıqdan sonra hər iki hesabda son 60 dəqiqə nəzərə alınır", async () => {
  const state = H.bos(), now = Date.parse("2026-12-15T09:08:00Z");
  for (let i=0; i<30; i++) {
    const nets = ["facebook"];
    if (i<5) nets.push("youtube","tiktok");
    if (i<4) nets.push("instagram");
    H.qeydPost(state, { id: i+1, sahib:true }, now - 20000, nets);
  }
  state.posted[0].bitdi = now;
  const next = H.birlesdir(H.bos(), state);
  assert.equal((await H.rezerv(next, x, { env: {}, now })).ok, false);
  const r=await H.rezerv(next, x, { env: {}, now: now+3601000 });
  assert.ok(r.ok);
  assert.deepEqual(r.yalniz.slice(0,2),["facebook","instagram"]);
});
test("göndəriş jurnalı oxunmursa yeni paylaşım başlamır", async () => {
  const state = H.bos();
  let put = 0;
  const f = async (_, o) => { if (o.method === "PUT") put++; return {ok:false,status:503}; };
  const r = await H.rezerv(state, x, { env: { ...env, GITHUB_ACTIONS:"true" }, fetch:f });
  assert.equal(r.ok, false);
  assert.equal(put, 0);
  assert.deepEqual(state.posted, []);
});
test("nəzarətçinin siyahısı Telegram-a çıxmır", async () => {
  let count = 0;
  await script("paylasim-nezaret").telegramYaz(env, {}, async () => { count++; });
  assert.equal(count, 0);
});
test("şəxsi videoya imzalı təsdiq, növbədə fasilə, sonra yalnız TikTok ikinci dəfə yoxlanır", async t => {
  const { dir, file } = temp(t), state = H.bos(), now = Date.now();
  const cb = { data: "v2t:" + T.tokenOf(x.id), from: { id: 55 }, message: { chat: { id: 55, type: "private" }, from: { id: 33, is_bot: true }, message_id: 44, caption: T.metn(x), video: { file_id: "v" } } };
  let q, sends = 0, drafts = 0;
  const f = async (_, opt) => { q = JSON.parse(JSON.parse(opt.body).inputs.qerar); return { ok: true }; };
  assert.equal(await D.gonder({ ...cb, from: { id: 56 } }, env, f), false);
  assert.equal(await D.gonder(cb, env, f), true);
  N.paket(state, env, dir, file, x, 44, now);
  const g = state.gozle[0];
  assert.equal(N.yoxla(g, { ...q, mesaj: 45 }, env, now), false);
  assert.equal(N.yoxla(g, { ...q, qerar: "redd" }, env, now), false);
  const opts = { sonYoxla:async()=>"", qerarAl: async () => [q], paylas: async (file, _x, dep) => {
    sends++; assert.equal(dep.tesdiq, TK.iz(file)); return [{net:"facebook"}];
  }, tiktok: async () => { drafts++; return {net:"tiktok"}; } };
  const ctx = { state, dir, env, now, opts, VE: { blokSebebi: () => "", istisnaVar: () => false }, VTK: { silinibTekrar: () => "" }, siyaset: () => "", log: () => {} };
  await N.isle({ ...ctx, fasilə:true });
  assert.equal(sends, 0);
  await N.isle(ctx);
  assert.equal(sends, 1);
  await N.isle({ ...ctx, now:now+181000 });
  assert.equal(sends, 1);
  assert.equal(drafts, 1);
  assert.deepEqual(state.gozle, []);
});
test("şifrəli bağlantı, yalnız inbox, yükləmədən əvvəl qeyd, eyni fayl ikinci dəfə getmir", async t => {
  const { file } = temp(t), now = Date.now(), key = env.TIKTOK_CLIENT_SECRET;
  let state = { auth: TT.seal({ access: "secret-access", scope: "video.upload", accessUntil: now/1000+12000 }, key), posted: {} };
  let uploads = 0, opens = 0;
  const json = j => new Response(JSON.stringify(j), {status:200});
  const f = async (url, opt) => {
    if (url.endsWith("?ref=tiktok-veziyyet")) return json({sha:"test", content:Buffer.from(JSON.stringify(V.paket(state,key,"tiktok"))).toString("base64")});
    if (url.endsWith("/contents/tiktok.json")) {
      const data = JSON.parse(opt.body);
      state = V.ac(JSON.parse(Buffer.from(data.content,"base64")),key,"tiktok").state;
      return json({content:{sha:"next"}});
    }
    if (url.endsWith("/inbox/video/init/")) { opens++; return json({data:{publish_id:"pid",upload_url:"https://upload.example/"}}); }
    if (url === "https://upload.example/") { assert.equal(state.posted[x.id].p,"pid"); uploads++; return json({}); }
    if (url.endsWith("/status/fetch/")) return json({data:{status:"SEND_TO_USER_INBOX"}});
    throw Error("gözlənilməyən sorğu");
  };
  const logs = [], deps = { env, fetch:f, now, log: s => logs.push(s) };
  assert.equal(await TK.tiktok(file,x,deps),null);
  deps.tesdiq = TK.iz(file);
  assert.equal((await TK.tiktok(file,x,deps))?.net,"tiktok",logs.join("\n"));
  await TK.tiktok(file,x,deps);
  assert.equal(uploads,1); assert.equal(opens,1);
  assert.equal(state.posted[x.id].s,"SEND_TO_USER_INBOX");
  assert.doesNotMatch(logs.join("\n"),/secret-access/);
});
