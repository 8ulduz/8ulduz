"use strict";
const VK = require("../video-kanal.cjs");
const Q = require("./qayda.cjs");

const HED = 256 * 1024;
async function pencere(id, f, signal) {
  const url = "https://t.me/" + id + "?embed=1";
  const r = await f(url, { signal, redirect:"error", headers:{accept:"text/html"} });
  if (!r?.ok || r.redirected || (r.url && r.url !== url) || Number(r.headers?.get("content-length")) > HED ||
      !/^text\/html\b/i.test(r.headers?.get("content-type") || "text/html")) {
    await r?.body?.cancel?.();
    return "";
  }
  if (!r.body?.[Symbol.asyncIterator]) return "";
  const data = [];
  let size = 0;
  for await (const chunk of r.body) {
    size += chunk.length;
    if (signal?.aborted || size > HED) return "";
    data.push(chunk);
  }
  return Buffer.concat(data).toString("utf8");
}

// Yalnız məqalənin içindəki rəsmi Telegram vidceti. Paylaş düyməsi,
// şərhdəki keçid və başqa JavaScript-in içindəki mətn ünvan sayılmır.
function vidcetler(html) {
  const ids = new Set();
  const s = html.replace(/<!--[\s\S]*?-->|<template\b[^>]*>[\s\S]*?<\/template>/gi, "");
  for (const tag of s.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    if (tag[2].trim()) continue;
    const attrs = new Map();
    for (const a of tag[1].matchAll(/\s+([\w:-]+)\s*=\s*(["'])(.*?)\2/gs)) attrs.set(a[1].toLowerCase(),a[3]);
    const id = attrs.get("data-telegram-post");
    if (/^(?:https:)?\/\/telegram\.org\/js\/telegram-widget\.js(?:\?\d+)?$/i.test(attrs.get("src")) &&
        /^[a-z][a-z0-9_]{3,31}\/[1-9]\d{0,9}$/i.test(id)) ids.add(id.toLowerCase());
  }
  return ids;
}

function uygun(post, frame, m, x, now) {
  if (!post.video || post.fwd || !post.ad || !post.at || !Q.tezePenceresinde(now-post.at)) return false;
  const owner = frame.match(/<a\s+class="tgme_widget_message_owner_name"\s+href="https:\/\/t\.me\/([\w]+)"/i)?.[1];
  if (owner?.toLowerCase() !== m.kanal.toLowerCase() ||
      (m.basliq ? post.ad !== m.basliq : VK.norm(post.ad) !== VK.norm(m.ad))) return false;
  if (VK.muxalifet([post.kanal,post.ad]) || VK.muxalifetMetn([post.text,...post.links].join(" "))) return false;
  const adlar = [post.text.trim().split(/\r?\n/)[0],Q.menbeSetri(post.text).basliq];
  const numbers = s => (s.match(/\d+/g) || []).join(" ");
  return adlar.some(title => title.length >= 16 && Q.eyniBasliq(x.title,title) && numbers(title) === numbers(x.title));
}

async function oxu(html, x, { f = globalThis.fetch, signal, kanallar = [], now = Date.now() } = {}) {
  if (!html || !x?.title || signal?.aborted || !Q.tezePenceresinde(now-Date.parse(x.publishedAt))) return null;
  const policy = VK.qayda();
  let u;
  try { u = new URL(x.sourceUrl); } catch { return null; }
  const eyni = d => u.hostname === d || u.hostname.endsWith("."+d);
  if (u.protocol !== "https:" || u.username || u.password || u.port || !policy.azSources[x.source]?.some(eyni) ||
      policy.blockedHosts.some(eyni) || VK.muxalifetMetn(x.title)) return null;
  const jobs = [];
  for (const id of vidcetler(html)) {
    const m = kanallar.find(k => k.aktiv !== false && k.ad === x.source && k.kanal?.toLowerCase() === id.split("/")[0]);
    if (!m || VK.muxalifet([m.ad,m.kanal])) continue;
    jobs.push((async () => {
      const frame = await pencere(id,f,signal);
      const posts = VK.tgPostlar(" "+frame);
      const post = posts[0];
      if (posts.length === 1 && post.post.toLowerCase() === id && uygun(post,frame,m,x,now)) return {post,m};
    })());
    if (jobs.length === 3) break;
  }
  const results = await Promise.allSettled(jobs);
  // Yenilənən məqalədə ilk uyğun paylaşımın tarixi əsasdır.
  if (signal?.aborted) return null;
  return results.map(r=>r.value).filter(Boolean).sort((a,b)=>a.post.at-b.post.at)[0] || null;
}
module.exports = { oxu };
