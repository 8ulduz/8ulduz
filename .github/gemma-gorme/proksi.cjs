// Gemma görmə ölçüsü (MÜVƏQQƏTİ — koordinator, 2026-12-06; birləşmədən əvvəl silinir). Gemini sorğularını bir modelə yönəldən fetch:
//   - generateContent yalnız hədəf modelə (GG_MODEL) gedir; başqa model (VS.gemini-nin ehtiyat sırası) — 429 «günlük limit»: kvota yeyilmir;
//   - model siyahısı saxtadır (boş — VS.gemini sırası GEMINI_MODEL-dən başlayır), Decision API (sərt qapı) bağlıdır: müqayisə yalnız modelindir;
//   - Gemma olmayan modelə sorğu sayılır: GG_HEDD (25) dolanda sorğu getmir (sərt hədd — istehsalın kvotası qorunur).
// --require ilə yüklənəndə globalThis.fetch-i əvəzləyir (video-ortuk.cjs CLI-si üçün); olc.cjs isə proksi(model)-i birbaşa işlədir.
"use strict";
const real = globalThis.fetch;
const HEDD = Number(process.env.GG_HEDD) > 0 ? Number(process.env.GG_HEDD) : 25;
const sayac = { gemini: 0, gemma: 0, bloklandi: 0, ms: [] };
const cavab = (status, j) => ({ ok: status < 300, status, headers: { get: () => null }, json: async () => j, text: async () => JSON.stringify(j) });
const GUNLUK = { error: { code: 429, message: "gemma-gorme: blok", details: [{ violations: [{ quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier", quotaValue: "0" }] }] } };

function proksi(model) {
  return async (url, o = {}) => {
    const u = String(url);
    if (/\/v1beta\/models\?pageSize/.test(u)) return cavab(200, { models: [] });
    // Decision (sərt qapı, ayrıca pay — modelin sınağı deyil): son qapının CLI-sində işləməlidir (GG_DECISION=1), qalan hallarda bağlıdır.
    if (/\/v1beta\/decisions/.test(u)) return process.env.GG_DECISION === "1" ? real(url, o) : cavab(429, { error: { message: "gemma-gorme: Decision bağlıdır" } });
    const m = u.match(/\/models\/([^:]+):generateContent/);
    if (!m) return real(url, o);
    if (m[1] !== model) { sayac.bloklandi++; return cavab(429, GUNLUK); }
    const gemma = /^gemma-/.test(model);
    if (!gemma && sayac.gemini >= HEDD) { sayac.bloklandi++; return cavab(429, { error: { message: `gemma-gorme: Gemini istinad həddi (${HEDD})` } }); }
    gemma ? sayac.gemma++ : sayac.gemini++;
    let body = o.body;
    if (gemma && body) { try { const b = JSON.parse(body); if (b.generationConfig) delete b.generationConfig.responseMimeType; body = JSON.stringify(b); } catch {} }
    const t0 = Date.now();
    try { return await real(url, { ...o, body }); } finally { sayac.ms.push({ model, ms: Date.now() - t0 }); }
  };
}

module.exports = { proksi, sayac, HEDD };
if (process.env.GG_MODEL && process.env.GG_PRELOAD === "1") globalThis.fetch = proksi(process.env.GG_MODEL);
