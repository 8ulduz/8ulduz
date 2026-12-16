"use strict";
// Saytın sürətli dövrəsindən ayrı proses. Hər cavab gələn kimi seçimə
// ötürülür. Hesabların açarları və botun mühiti bu prosesə verilməz.
const path=require("node:path");
const {spawn}=require("node:child_process");
const {createInterface}=require("node:readline");

function oxu({now,skip,signal,netice,baslat=spawn}) {
  if(signal.aborted) return Promise.resolve(false);
  return new Promise(resolve=>{
    const p=baslat("python3",["-B","-u",path.join(__dirname,"yerli_lent.py")],{
      cwd:path.resolve(__dirname,"../../.."),
      env:{PATH:process.env.PATH,HTTPS_PROXY:process.env.HTTPS_PROXY||process.env.https_proxy,
        SSL_CERT_FILE:process.env.SSL_CERT_FILE,LANG:"C.UTF-8",PYTHONIOENCODING:"utf-8"},
      stdio:["pipe","pipe","ignore"],signal,timeout:21500,killSignal:"SIGKILL"
    });
    p.once("error",()=>resolve(false));
    p.stdin.on("error",()=>{});
    p.once("close",code=>resolve(!signal.aborted && code===0));
    const oxucu=createInterface({input:p.stdout,crlfDelay:Infinity});
    oxucu.on("line",s=>{
      if(signal.aborted || s.length>131072) return;
      let r;
      try { r=JSON.parse(s); } catch { return; }
      if(typeof r?.ad!=="string" || !/^[\p{L}\p{N} .’'_-]{1,64}$/u.test(r.ad) ||
          !["ok","icaze","limit","xeta","vaxt","format"].includes(r.hal) || !Array.isArray(r.meqaleler)) return;
      netice(r.ad,r.hal,r.hal==="ok" ? r.meqaleler.filter(x=>x?.source===r.ad && x.lang==="az" &&
        typeof x.title==="string" && x.title && typeof x.sourceUrl==="string" && x.sourceUrl.startsWith("https://")) : []);
    });
    p.stdin.end(JSON.stringify({now,skip}));
  });
}
module.exports={oxu};
