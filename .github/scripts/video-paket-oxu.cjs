"use strict";
const zlib = require("node:zlib");
function zipFayl(buf, ad) {
  const e = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (e < 0) return null;
  let i = buf.readUInt32LE(e + 16);
  const son = i + buf.readUInt32LE(e + 12);
  while (i < son && buf.readUInt32LE(i) === 0x02014b50) {
    const meth = buf.readUInt16LE(i + 10), comp = buf.readUInt32LE(i + 20), nl = buf.readUInt16LE(i + 28), xl = buf.readUInt16LE(i + 30), cl = buf.readUInt16LE(i + 32), lo = buf.readUInt32LE(i + 42);
    if (buf.slice(i + 46, i + 46 + nl).toString() === ad) {
      const st = lo + 30 + buf.readUInt16LE(lo + 26) + buf.readUInt16LE(lo + 28), data = buf.slice(st, st + comp);
      return (meth === 8 ? zlib.inflateRawSync(data,{maxOutputLength:16*1024*1024}) : data).toString("utf8");
    }
    i += 46 + nl + xl + cl;
  }
  return null;
}
async function yukle(env, f, url) {
  const token = env.GH_TOKEN || env.GITHUB_TOKEN || "";
  const r = await f(url, { headers: { accept: "application/vnd.github+json", "user-agent": "8ulduz-video", ...(token ? { authorization: `Bearer ${token}` } : {}) }, redirect: "manual", signal: AbortSignal.timeout(20000) });
  const yer = r.headers?.get?.("location");
  const z = yer ? await f(yer, { signal: AbortSignal.timeout(30000) }) : r;   // blob ünvanı imzalıdır: açar ora getmir
  if (!z.ok) throw new Error(`artefakt ${z.status}`);
  return Buffer.from(await z.arrayBuffer());
}

module.exports = {zipFayl,yukle};
