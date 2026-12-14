#!/usr/bin/env node
"use strict";
const fs = require("fs"), path = require("path");
const { boru } = require("./boru.cjs");
const { oxu, yaz } = require("./hal.cjs");

async function main() {
  const fayl = process.env.VIDEO_V2_HAL || path.join(process.cwd(), ".video-v2/state.json");
  const state = oxu(fayl);
  const dir = path.join(process.cwd(), "video-v2-out");
  let hesabat;
  try { hesabat = await boru({ state, dir, env: process.env }); }
  finally { try { yaz(fayl, state); } catch (e) { console.error(`v2 hal: yazılmadı (${String(e.message || e).slice(0, 120)})`); } }
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "hesabat.json"), JSON.stringify(hesabat || { xeta: true }, null, 1));
  console.log(`v2 hesabat: ${JSON.stringify({ namized: hesabat?.namized || 0, secildi: hesabat?.secildi || "", post: hesabat?.post || [], quru: Boolean(hesabat?.quru), secimMs: hesabat?.secimMs || 0, gecikmeMs: hesabat?.gecikmeMs || 0, hovuz: hesabat?.hovuz || {}, ms: hesabat?.ms || 0 })}`);
}
if (require.main === module) main().catch(e => { console.error(`v2: ${String(e.message || e).slice(0, 300)}`); process.exitCode = 1; });
module.exports = { main };
