// Köməkçi (assistant.js) və sürücü rejiminin (reader.js) qoşulması. config.js-də assistant və driver hələlik false-dur (sahib: «true yazanda
// geri qayıdır»): bu fayl yalnız onlardan biri true olanda yüklənir (app.js: `if (ASSISTANT_ON || DRIVER_ON) afterNews(…)`). Kod app.js-dən
// olduğu kimi köçürülüb (2026-11-29: «ölü kodu silmədən yer aç») — heç bir oxucuya getməyən ~0,4 KB əsas koddan çıxdı, rejim açılanda işləyir.
export function start(d, load = file => import(file)) {
  const { S, CATS, CITIES, localRoadItems, fbLeagues, wxCode, savedList, storage, renderLangs, assistant, driver } = d;
  const jobs = [];
  if (assistant) jobs.push(load("./assistant.js").then(({ mountAssistant }) => mountAssistant({
    getSnapshot: () => ({ articles: S.data?.articles || [], newsAt: S.data?.updatedAt, categories: CATS, cities: CITIES, road: localRoadItems(S.data?.articles || []), sportsAt: S.sports?.updatedAt, leagues: fbLeagues().map(l => ({ ...l, updatedAt: l.world ? S.sports?.updatedAt : S.football?.updatedAt })) }),
    wxCode,
  })).catch(() => {}));
  if (driver) jobs.push(load("./reader.js").then(({ mountReader }) => mountReader({
    getArticles: () => [...(S.data?.articles || []), ...savedList()],
    driverEnabled: () => storage.getItem("8ulduz-driver") === "on",
    setDriver: on => { storage.setItem("8ulduz-driver", on ? "on" : "off"); renderLangs(); },
  })).catch(() => {}));
  return Promise.all(jobs);
}
