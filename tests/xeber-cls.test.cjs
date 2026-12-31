"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm"), fs = require("node:fs"), path = require("node:path");
const read = file => fs.readFileSync(path.join(__dirname,"..",file),"utf8").replace(/\r\n/g,"\n");
const id = "8bba7ec5b4f5a8dc";
function oxucu() {
  const els = {}, vaxt = {ms:0};
  const document = {
    documentElement:{dataset:{}}, addEventListener(){}, createElement(){return {};},
    querySelectorAll(){return [];},
    querySelector(s) {
      if (!/^#[\w-]+$/.test(s)) return null;
      return els[s] ||= {dataset:{},style:{},classList:{add(){},remove(){},toggle(){}}};
    }
  };
  const ctx = vm.createContext({document, location:{hash:"#/xeber/"+id+"?b=gundem&h=26123107"},
    window:{addEventListener(){}}, addEventListener(){}, navigator:{onLine:true},
    localStorage:{getItem:()=>null}, performance:{now:()=>vaxt.ms},
    matchMedia:()=>({matches:false}), URL, AbortController, setTimeout, clearTimeout});
  vm.runInContext(read("assets/app.js").split("\napplyPrefs();\n")[0],ctx);
  return {...vm.runInContext("({S,route,skeleton,articleView,renderTopbar})",ctx),els,vaxt};
}

test("Paylaşılan xəbərdə boş altlıq və gözləyən mətn ilk kadrda yer dəyişmir",()=>{
  const {S,route,skeleton,articleView}=oxucu();
  assert.equal(route().name,"article");
  assert.match(skeleton("article"),/^<div class="skel"/);
  S.archiveScanning=true;
  assert.match(articleView(id),/^<p class="empty">Xəbər axtarılır/);
  S.archiveScanning=false;
  S.sharedStory={id,row:{id,title:"Bakıda yeni yol açıldı",source:"APA",sourceUrl:"https://apa.az/"}};
  S.mt=()=>"";
  assert.match(articleView(id),/<div class="mt"><\/div>/);
  S.mt=()=>"<i hidden></i>";
  assert.match(articleView(id),/<div class="mt"><i hidden><\/i><\/div>/);
  const css=read("assets/app.css");
  assert.match(css,/#footer:empty\{display:none\}/);
  assert.match(css,/main:has\(#view>:is\(\.skel,p\.empty,\.article-detail\)\)\{min-height:100vh;min-height:100svh\}/);
  assert.match(css,/\.mt\{display:contents\}/);
  assert.match(css,/#tix-ani\{position:absolute;/);
  assert.match(read("index.html"),/<\/main>\s*<footer id="footer"><\/footer>/);
});

test("İlk yoxlamada keşin yaşı əlavə sətir açmır, real xəta və uzun gecikmə oxucuya görünür",()=>{
  const {S,renderTopbar,els,vaxt}=oxucu();
  const netice=()=>{renderTopbar();return els["#topbar"].innerHTML;};
  S.status={checkedAt:new Date(Date.now()-9*60000).toISOString(),ok:true};
  vaxt.ms=1200;
  assert.doesNotMatch(netice(),/sync-state/);
  S.status.ok=false;
  assert.match(netice(),/Mənbələr yoxlanmadı/);
  S.status.ok=true;
  S.error="xəta";
  assert.match(netice(),/Xəbərlər yenilənmədi/);
  S.error=null;
  S.offline=true;
  assert.match(netice(),/Oflayn/);
  S.offline=false;
  assert.doesNotMatch(netice(),/sync-state/);
  const timer = read("assets/app.js").match(/setTimeout\(renderTopbar, [^;]+;/)?.[0];
  assert.ok(timer);
  vm.runInNewContext(timer,{renderTopbar,nowMs:()=>vaxt.ms,setTimeout(fn,ms){
    vaxt.ms+=ms;
    assert.equal(vaxt.ms,20001);
    fn();
  }});
  assert.match(els["#topbar"].innerHTML,/Xəbər lenti köhnəlib/);
  S.status.checkedAt=new Date().toISOString();
  assert.doesNotMatch(netice(),/sync-state/);
});
