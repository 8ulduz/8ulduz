// izle.cjs: şəbəkə xətasında («fetch failed») yalnız oxuyan Telegram metodları təkrarlanır; göndərənlər təkrarlanmır (mesaj iki dəfə getməsin).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const I = require("../.github/scripts/izle.cjs");

const ok = { json: async () => ({ ok: true, result: {} }) };
test("izlə: getMe survives two «fetch failed» errors in the same run", async () => {
  let n = 0;
  const f = async () => { if (++n < 3) throw new TypeError("fetch failed"); return ok; };
  const d = await I.call("T", { method: "getMe" }, f, { gozle: async () => {} });
  assert.equal(d.ok, true); assert.equal(n, 3);
});
test("izlə: a third failure is thrown; sendMessage is never retried", async () => {
  let n = 0;
  await assert.rejects(I.call("T", { method: "getWebhookInfo" }, async () => { n++; throw new TypeError("fetch failed"); }, { gozle: async () => {} }), /fetch failed/);
  assert.equal(n, 3);
  n = 0;
  await assert.rejects(I.call("T", { method: "sendMessage", chat_id: "1", text: "x" }, async () => { n++; throw new TypeError("fetch failed"); }, { gozle: async () => {} }), /fetch failed/);
  assert.equal(n, 1);
  assert.deepEqual([...I.OXU_METOD].sort(), ["getFile", "getMe", "getUpdates", "getWebhookInfo"]);
});
test("izlə: getFile (reads a screenshot of the owner's album) survives «fetch failed» and a Telegram error answer is returned, not thrown", async () => {
  let n = 0;
  const f = async () => { if (++n < 3) throw new TypeError("fetch failed"); return { json: async () => ({ ok: true, result: { file_path: "photos/a.jpg" } }) }; };
  const d = await I.call("T", { method: "getFile", file_id: "F" }, f, { gozle: async () => {} });
  assert.equal(d.result.file_path, "photos/a.jpg"); assert.equal(n, 3);
  const e = await I.call("T", { method: "getFile", file_id: "F" }, async () => ({ json: async () => ({ ok: false, description: "Bad Request: file is too big" }) }), { gozle: async () => {} });
  assert.equal(e.ok, false);
});
