// Pulsuz Edge «Ucadan oxu» (eyni yol: .github/scripts/ses.py, edge-tts 7.3+). Azure açarı işləməyəndə Babək səsi buradan gəlir.
// Token: Sec-MS-GEC v2 (CS64 + SHA-256, 5 dəqiqəlik pəncərə). Sintez: WebSocket, audio-24khz-48kbitrate-mono-mp3.

const TOKEN = "6A5AA1D4EAFF4E9FB37E23D68491D6F4";
const PREFIX = new TextEncoder().encode("Copyright (C) Microsoft Corporation. All rights reserved.");
const WIN_EPOCH = 11644473600;
const CHROMIUM = "143.0.3650.75";
const GEC_VERSION = `2-${CHROMIUM}`;
const VOICE = "az-AZ-BabekNeural";
// Sahib, 2026-12-30: Babək xəbər aparıcısı kimi bir az tez oxusun. Ölçü (APA mətni, 90 söz): +0% 117 söz/dəq, +12% 131, +15% 134.
// İcazəli aralığın yuxarısı; ton dəyişmir.
export const RATE = "+15%";
const MAX_BYTES = 4096;
const WSS = "https://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1";
const UA = `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0`;
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const CS64_COEFFICIENTS = [
  [0xe82e91b1, 0xb32700d0], [0x44de24c6, 0x88dff51d], [0x3beb65bc, 0x29514038], [0xc89c5933, 0xb328cbdf],
  [0x8d1ec211, 0xd405b4d5], [0x314ef5d5, 0x26e55f3c], [0xe92491b1, 0x607801c6], [0xf0a5b9d5, 0x82b2c1fb],
  [0x06064cf3, 0xfa51a3da], [0xda79fa60, 0x207cc464], [0xbed20560, 0x3c3c74f3], [0x89f9c9f8, 0xd2d14b61],
  [0x35fa38c6, 0xbb04a2c1], [0xcb49e3c6, 0xc5626167],
];
const CS64_FACTOR = 0x82893933, CS64_ADJUSTMENT0 = 0xf2f90b1a, CS64_ADJUSTMENT1 = 0x0b1a0000;
const u32 = n => n >>> 0;
const rol16 = v => u32((v << 16) | (v >>> 16));
const hex = bytes => [...bytes].map(b => b.toString(16).padStart(2, "0")).join("").toUpperCase();

function wordsLeEven(data) {
  const pad = (4 - (data.length % 4)) % 4;
  const bytes = new Uint8Array(data.length + pad);
  bytes.set(data);
  const view = new DataView(bytes.buffer);
  const words = [];
  for (let i = 0; i < bytes.length; i += 4) words.push(view.getUint32(i, true));
  if (words.length % 2) words.push(0);
  return words;
}

function cs64Digest(data, digest) {
  const dv = new DataView(digest.buffer, digest.byteOffset, digest.byteLength);
  const keyA = u32(dv.getUint32(0, true) | 1), keyB = u32(dv.getUint32(4, true) | 1);
  const factors = [Math.imul(keyA, CS64_FACTOR) >>> 0, Math.imul(keyB, CS64_FACTOR) >>> 0];
  const terms = CS64_COEFFICIENTS.map(([c], i) => Math.imul(c, factors[i % 2]) >>> 0);
  const offsets = CS64_COEFFICIENTS.map(([, o]) => o);
  const prefixed = new Uint8Array(1 + data.length); prefixed.set(data, 1);
  wordsLeEven(prefixed).forEach((word, index) => {
    const even = index % 2 === 0;
    let term = Math.imul(word, even ? keyA : keyB);
    let offset = Math.imul(rol16(word), even ? 0xef0569fb : 0xc31713db);
    if (index === 0) { term += Math.imul(CS64_ADJUSTMENT0, factors[0]); offset += CS64_ADJUSTMENT1; }
    terms.push(term >>> 0); offsets.push(offset >>> 0);
  });
  let swapAcc = 0, swapLast = 0, state = 0, acc = 0;
  for (let i = 0; i < terms.length; i += 2) {
    const x = terms[i], y = terms[i + 1];
    let q = Math.imul(rol16(u32(offsets[i] + x)), 0x76f50f34) >>> 0;
    swapAcc = u32(swapAcc + u32(Math.imul(rol16(q), 0xc3efea97) + q));
    q = Math.imul(rol16(u32(offsets[i + 1] + y)), 0x1881ce3c) >>> 0;
    swapLast = u32(Math.imul(rol16(q), 0x35bd1ec9) + q);
    swapAcc = u32(swapAcc + swapLast);
    state = u32(Math.imul(state, keyA) + x);
    state = Math.imul(rol16(state), 0xcf98b111) >>> 0;
    state = Math.imul(rol16(state), 0x87085b9f) >>> 0;
    state = Math.imul(rol16(state), 0x12ceb96d) >>> 0;
    state = Math.imul(rol16(state), 0x257e1d83) >>> 0;
    acc = u32(acc + state);
    let t = u32(Math.imul(state, keyB) + y);
    t = Math.imul(rol16(t), 0xa27416f5) >>> 0;
    t = Math.imul(rol16(t), 0xd38396ff) >>> 0;
    t = Math.imul(rol16(t), 0x7c932b89) >>> 0;
    state = Math.imul(rol16(t), 0xbfa49f69) >>> 0;
    acc = u32(acc + state);
  }
  return [u32(swapLast ^ state), u32(swapAcc ^ acc)];
}

export async function generateSecMsGec(unixSeconds = Date.now() / 1000) {
  let ticks = unixSeconds + WIN_EPOCH;
  ticks -= ticks % 300;
  ticks *= 1e9 / 100;
  const payload = new TextEncoder().encode(`${ticks.toFixed(0)}${TOKEN}`);
  const full = new Uint8Array(PREFIX.length + payload.length);
  full.set(PREFIX); full.set(payload, PREFIX.length);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", full));
  const [a, b] = cs64Digest(payload, digest);
  const cs = new Uint8Array(8), view = new DataView(cs.buffer);
  view.setUint32(0, a, true); view.setUint32(4, b, true);
  return `${hex(cs)}-${hex(digest)}`;
}

const stamp = () => {
  const n = new Date();
  const p = x => String(x).padStart(2, "0");
  return `${DAYS[n.getUTCDay()]} ${MONTHS[n.getUTCMonth()]} ${p(n.getUTCDate())} ${n.getUTCFullYear()} ${p(n.getUTCHours())}:${p(n.getUTCMinutes())}:${p(n.getUTCSeconds())} GMT+0000 (Coordinated Universal Time)`;
};
const xml = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
const cleanXml = s => String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g, " ");
const connectId = () => crypto.randomUUID().replace(/-/g, "");
const muid = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, "0")).join("").toUpperCase();

export function splitText(text, limit = MAX_BYTES) {
  const enc = new TextEncoder(), out = [];
  let buf = "";
  for (const part of String(text || "").split(/(?<=[.!?…])\s+/)) {
    const next = buf ? `${buf} ${part}` : part;
    if (buf && enc.encode(next).length > limit) { out.push(buf); buf = part; }
    else buf = next;
  }
  if (buf) {
    if (enc.encode(buf).length <= limit) out.push(buf);
    else {
      let cur = "";
      for (const word of buf.split(/\s+/)) {
        const next = cur ? `${cur} ${word}` : word;
        if (cur && enc.encode(next).length > limit) { out.push(cur); cur = word; }
        else cur = next;
      }
      if (cur) out.push(cur);
    }
  }
  return out.filter(Boolean);
}

function parseBinary(data) {
  const buf = data instanceof Uint8Array ? data : new Uint8Array(data);
  if (buf.length < 2) return null;
  const n = (buf[0] << 8) | buf[1];
  if (buf.length < 2 + n) return null;
  const headers = new TextDecoder().decode(buf.subarray(2, 2 + n));
  return { headers, body: buf.subarray(2 + n) };
}

async function asBytes(data) {
  if (typeof data === "string") return data;
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (data instanceof Uint8Array) return data;
  if (typeof Blob !== "undefined" && data instanceof Blob) return new Uint8Array(await data.arrayBuffer());
  return null;
}

function speakChunk(text, fetchFn, timeoutMs) {
  return new Promise(async (resolve, reject) => {
    let started = false, finished = false, audio = false, writer = null;
    const fail = err => {
      if (finished) return;
      finished = true;
      try { writer?.abort(err); } catch {}
      if (!started) reject(err instanceof Error ? err : new Error(String(err)));
    };
    try {
      const gec = await generateSecMsGec();
      const id = connectId();
      const url = `${WSS}?TrustedClientToken=${TOKEN}&ConnectionId=${id}&Sec-MS-GEC=${encodeURIComponent(gec)}&Sec-MS-GEC-Version=${GEC_VERSION}`;
      const ac = new AbortController(), timer = setTimeout(() => ac.abort(new DOMException("vaxt həddi", "TimeoutError")), timeoutMs);
      const res = await fetchFn(url, {
        headers: {
          Upgrade: "websocket", Connection: "Upgrade",
          "User-Agent": UA, Origin: "chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold",
          Pragma: "no-cache", "Cache-Control": "no-cache", "Accept-Language": "en-US,en;q=0.9",
          Cookie: `muid=${muid()};`,
        },
        signal: ac.signal,
      }).finally(() => clearTimeout(timer));
      const ws = res.webSocket;
      if (res.status !== 101 || !ws) return fail(new Error("edge " + res.status));
      const { readable, writable } = new TransformStream();
      writer = writable.getWriter();
      const done = async () => {
        if (finished) return;
        finished = true;
        try { ws.close(); } catch {}
        if (!audio) {
          try { writer?.abort(new Error("edge boş")); } catch {}
          if (!started) reject(new Error("edge boş"));
          return;
        }
        try { await writer.close(); } catch {}
        if (!started) { started = true; resolve(readable); }
      };
      const onMsg = async ev => {
        try {
          const data = await asBytes(ev.data);
          if (typeof data === "string") {
            if (/Path:\s*turn\.end/i.test(data)) await done();
            return;
          }
          if (!data) return;
          const frame = parseBinary(data);
          if (!frame || !/Path:\s*audio/i.test(frame.headers)) return;
          if (/Content-Type:\s*audio\/mpeg/i.test(frame.headers) && frame.body.length) {
            audio = true;
            // Yazını oxucu gözləyə bilər: əvvəl axını ver, yoxsa ilk write oxucusuz kilidlənir.
            if (!started) { started = true; resolve(readable); }
            await writer.write(frame.body);
          }
        } catch (e) { fail(e); }
      };
      ws.addEventListener("message", onMsg);
      ws.addEventListener("error", e => fail(e.error || e.message || "edge websocket"));
      ws.addEventListener("close", () => { if (!finished) done(); });
      ws.accept?.();
      const t = stamp();
      ws.send(`X-Timestamp:${t}\r\nContent-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n{"context":{"synthesis":{"audio":{"metadataoptions":{"sentenceBoundaryEnabled":"false","wordBoundaryEnabled":"true"},"outputFormat":"audio-24khz-48kbitrate-mono-mp3"}}}}\r\n`);
      const ssml = `<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='en-US'><voice name='${VOICE}'><prosody pitch='+0Hz' rate='${RATE}' volume='+0%'>${xml(cleanXml(text))}</prosody></voice></speak>`;
      ws.send(`X-RequestId:${connectId()}\r\nContent-Type:application/ssml+xml\r\nX-Timestamp:${t}Z\r\nPath:ssml\r\n\r\n${ssml}`);
    } catch (e) { fail(e); }
  });
}

export async function synthesize(text, fetchFn = fetch, timeoutMs = 8000) {
  const parts = splitText(text);
  if (!parts.length) return null;
  const first = await speakChunk(parts[0], fetchFn, timeoutMs);
  const body = parts.length === 1 ? first : new ReadableStream({
    async start(c) {
      const pump = async stream => { const r = stream.getReader(); for (;;) { const { done, value } = await r.read(); if (done) break; c.enqueue(value); } };
      await pump(first);
      for (const part of parts.slice(1)) await pump(await speakChunk(part, fetchFn, timeoutMs));
      c.close();
    },
  });
  return new Response(body, { status: 200, headers: { "Content-Type": "audio/mpeg" } });
}
