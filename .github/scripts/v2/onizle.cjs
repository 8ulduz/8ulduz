"use strict";
// Sahibə önizləmə göndərilmir (sahibin qərarı). Adi element üçün Telegram mesajı yoxdur.
// Rədd cavabı sahib-bot.cjs bildir() ilə gedir; bu modul onu çağırmır.
async function gonder() {
  return { ok: false, sebeb: "önizləmə bağlıdır" };
}
module.exports = { gonder };
