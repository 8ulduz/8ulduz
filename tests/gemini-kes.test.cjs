// Gemini cavab keşi (koordinator, 2026-12-02 — kvota tədbiri 4: «namizəd üzrə cavab keşi»): eyni namizədin eyni ilk sualı 6 saat ərzində
// Gemini-yə ikinci dəfə getmir; düzəliş/təkrar sorğuları keşlənmir; yalnız JSON cavab saxlanır; keşdən cavab kvotaya sayılmır.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path"), os = require("os");
const VS = require("../.github/scripts/video-ssenari.cjs");
const GS = require("../.github/scripts/gemini-say.cjs");

const yer = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), "kes-")); return { GEMINI_SAY_FAYL: path.join(d, "gemini.json"), VIDEO_GEMINI_WAIT_MS: "0" }; };
function net(cavab = '{"uygun": true}') {
  const sorgu = [];
  const f = async (url, o) => {
    if (/models\?pageSize/.test(url)) return { ok: true, json: async () => ({ models: [{ name: "models/gemini-3.5-flash-lite", supportedGenerationMethods: ["generateContent"] }] }) };
    sorgu.push(JSON.parse(o.body).contents[0].parts);
    return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: typeof cavab === "function" ? cavab(sorgu.length) : cavab }] } }] }) };
  };
  return { f, sorgu };
}

test("answer cache: the same first question (text + frames) is asked once in 6 hours — the second answer comes from the cache, is not counted against the quota and is logged", async () => {
  GS._sifirla();
  const env = yer(), n = net(), logs = [];
  const kadr = [{ text: "Kadrlara bax." }, { inline_data: { mime_type: "image/jpeg", data: Buffer.from("k1").toString("base64") } }];
  const a = await VS.gemini(kadr, "g", n.f, s => logs.push(s), env, { kes: true });
  const info = {};
  const b = await VS.gemini(kadr, "g", n.f, s => logs.push(s), env, info);
  assert.equal(n.sorgu.length, 2, "info.kes olmadan keşə baxılmır");
  const c = await VS.gemini(kadr, "g", n.f, s => logs.push(s), env, Object.assign(info, { kes: true }));
  assert.deepEqual([a, b, c], ['{"uygun": true}', '{"uygun": true}', '{"uygun": true}']);
  assert.equal(n.sorgu.length, 2, "üçüncü — keşdən");
  assert.equal(info.kes, "hit");
  assert.ok(logs.some(s => /^video: Gemini cavabı keşdən \(0 dəq əvvəlki eyni sorğu, gemini-3\.5-flash-lite\) — kvotadan yemir$/.test(s)), logs.join(" | "));
  assert.equal(GS.cemi(GS.oxu(env)), 2, "keşdən cavab dəftərə düşmür");
  // Başqa kadr (başqa namizəd) — yeni sual.
  await VS.gemini([kadr[0], { inline_data: { mime_type: "image/jpeg", data: Buffer.from("k2").toString("base64") } }], "g", n.f, () => {}, env, { kes: true });
  assert.equal(n.sorgu.length, 3);
});

test("answer cache: a non-JSON answer is not kept (the next cycle asks again); entries older than 6 hours are dropped; GEMINI_KES=0 and runs without the ledger have no cache", async () => {
  GS._sifirla();
  let env = yer(), n = net(i => (i === 1 ? "bu JSON deyil" : '{"ok": 1}'));
  await VS.gemini("Mətn yaz.", "g", n.f, () => {}, env, { kes: true });
  await VS.gemini("Mətn yaz.", "g", n.f, () => {}, env, { kes: true });
  await VS.gemini("Mətn yaz.", "g", n.f, () => {}, env, { kes: true });
  assert.equal(n.sorgu.length, 2, "pozuq cavab saxlanmadı, düzgün cavab saxlandı");
  // 6 saatdan köhnə yazı: yenidən soruşulur.
  const kf = VS.kesFayl(env), j = JSON.parse(fs.readFileSync(kf, "utf8"));
  for (const v of Object.values(j)) v.t -= VS.KES_SAAT * 3600 + 1;
  fs.writeFileSync(kf, JSON.stringify(j));
  await VS.gemini("Mətn yaz.", "g", n.f, () => {}, env, { kes: true });
  assert.equal(n.sorgu.length, 3);
  // Söndürülüb və dəftərsiz iş.
  env = { ...yer(), GEMINI_KES: "0" }; n = net();
  for (let i = 0; i < 2; i++) await VS.gemini("Sual.", "g", n.f, () => {}, env, { kes: true });
  assert.equal(n.sorgu.length, 2);
  assert.equal(VS.kesFayl({ VIDEO_GEMINI_WAIT_MS: "0" }), "");
});

test("answer cache: only first questions opt in (text requests of news/world/X/channel/account, world translation, frame checks); fixes, retries, the editor, the meaning check and the overlay finder do not", () => {
  const oku = f => fs.readFileSync(path.join(__dirname, "..", ".github", "scripts", f), "utf8");
  const dunya = oku("video-dunya.cjs"), kanal = oku("video-kanal.cjs"), hesab = oku("video-hesab.cjs"), ssenari = oku("video-ssenari.cjs"), menbe = oku("video-menbe.cjs"), ortuk = oku("video-ortuk.cjs"), yazi = oku("video-yazi.cjs");
  assert.match(dunya, /VS\.gemini\(promptOf\(list\), env\.GEMINI_API_KEY, f, log, env, \{ kes: true(, kesId: [^}]*)? \}\)/, "dünya seçimi");
  assert.match(dunya, /const prompt = xPromptOf\([^)]*\);[\s\S]*?VS\.gemini\(prompt \+ qeyd, env\.GEMINI_API_KEY, f, log, env, \{ kes: !metnTekrar, kesId: c\?\.id \|\| "" \}\)/, "X mətni yalnız ilk sorğuda keşlənir");
  assert.match(dunya, /return xMetn\(c, \{ env: \{ \.\.\.env, GEMINI_KES: "0" \}, .*metnTekrar: true \}\)/, "mətnin ikinci variantı keşdən gəlmir");
  assert.match(dunya, /VS\.gemini\(xSayPromptOf\([^)]*\), env\.GEMINI_API_KEY, f, log, env\)/, "cümlə sayının təkrarı keşlənmir");
  assert.match(kanal, /VS\.gemini\(promptOf\(c, D\), env\.GEMINI_API_KEY, f, log, env, \{ kes: true(, kesId: [^}]*)? \}\)/);
  assert.match(hesab, /promptOf\(c, D\), env\.GEMINI_API_KEY, f, log, env, \{ kes: true(, kesId: [^}]*)? \}\)/);
  assert.match(ssenari, /const raw = await gemini\(prompt, key, f, log, env, \{ kes: true(, kesId: [^}]*)? \}\);/, "xəbər ssenarisi");
  assert.match(ssenari, /gemini\(dilPromptOf\(title, text, r\), env\.GEMINI_API_KEY, f, log, env\)/, "dil düzəlişi keşlənmir");
  assert.equal((menbe.match(/kes: true(, kesId: [^}]*)? \}\)/g) || []).length, 1, "mənbə kadr yoxlaması");
  assert.equal((dunya.match(/ortuk: file, kes: true(, kesId: [^}]*)? \}\)/g) || []).length, 1, "X kadr yoxlaması");
  assert.match(kanal, /ortuk: file, kes: true(, kesId: [^}]*)? \}\)/, "kanal kadr yoxlaması");
  assert.doesNotMatch(ortuk, /kes: true/, "yad örtük tapması (pozuq JSON-da bir də soruşur) keşlənmir");
  assert.doesNotMatch(yazi, /kes: true/, "tərcümənin mənası keşlənmir");
});
