const test = require("node:test");
const assert = require("node:assert/strict");
const VD = require("../.github/scripts/video-dunya.cjs");
const D = require("../.github/scripts/video-dil.cjs").dil();
const gem = body => async url => {
  if (/models\?pageSize/.test(url)) return { ok: true, json: async () => ({ models: [{ name: "models/gemini-3.5-flash-lite", supportedGenerationMethods: ["generateContent"] }] }) };
  return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(body) }] } }] }) };
};
const env = { GEMINI_API_KEY: "g", VIDEO_GEMINI_WAIT_MS: "0", TERCUME_MENA: "0" };

test("volcano (owner bot item): the explanation is short (29) — Gemini's «elave» (50) is used as the explanation for the frame sentence", async () => {
  const c = { id: "x1", c: "", x: { id: "2130210785561600008", a: "gazetory", n: "Gazetory" } };
  const body = { elave: "İndoneziyada vulkanın püskürmə anı kameraya düşüb.", basliq: "", qisa_basliq: "", qisa: "Vulkan püskürdü", izah: "İndoneziyada vulkan püskürüb.", tercume: [], adlar: [] };
  const logs = [];
  const m = await VD.xMetn(c, { env, fetch: gem(body), policy: () => false, log: s => logs.push(s), D, esli: "Endonezya'da bir yanardağın patlama anı.", gorunti: true, sahib: true });
  assert.equal(m.yox, undefined, JSON.stringify(m));
  assert.equal(m.kadrCumle, true);
  assert.match(m.izah, /vulkanın püskürmə anı kameraya düşüb/);
});

test("volcano: non-owner item with the same short explanation is not repaired this way", async () => {
  const c = { id: "x1", c: "", x: { id: "1", a: "gazetory", n: "Gazetory" } };
  const body = { elave: "İndoneziyada vulkanın püskürmə anı kameraya düşüb.", basliq: "", izah: "İndoneziyada vulkan püskürüb." };
  const m = await VD.xMetn(c, { env, fetch: gem(body), policy: () => false, log: () => {}, D, esli: "Endonezya'da bir yanardağın patlama anı.", gorunti: true });
  assert.ok(m.yox, JSON.stringify(m));
});

test("Ronieutd (owner item): the frame-sentence path also prepares the full translation of foreign speech", async () => {
  const c = { id: "x2", c: "", x: { id: "2128497642644885828", a: "Ronieutd", n: "Ronie" } };
  const body = { elave: "", basliq: "Hakimlər və oyunçular arasındakı mübahisəli an diqqət çəkib.", qisa_basliq: "", qisa: "", izah: "Futbol matçında hakim və oyunçular arasında qəribə anlar qeydə alınıb.", tercume: ["Hər şey qaydasındadır, hamısı qaydasındadır."], adlar: [] };
  const seg = [{ b: 0, s: 2.9, m: "It's over, it's over, it's over" }];
  const logs = [];
  const m = await VD.xMetn(c, { env, fetch: gem(body), policy: () => false, log: s => logs.push(s), D, esli: "Referees vs players: the first moment will leave you speechless.", yaziDil: "en", seqmentler: seg, gorunti: true, sahib: true });
  assert.equal(m.yox, undefined, JSON.stringify(m) + logs.join("\n"));
  assert.equal(m.kadrCumle, true);
  assert.ok(m.tercume && m.tercume.seqmentler.length === 1, JSON.stringify(m) + logs.join("\n"));
});
