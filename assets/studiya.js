// Yalnız «Videoxəbərə bax» basılanda. Səs saatdır — pauza və axtarışda da eyni poza.
import { analyse, delay, score } from "./nitq.js";
// Hazırlanmış çəkiliş assets/aparici/ qovluğunda olanda aktivləşdirilir.
const useRecording=false;

const style = `
.efir{box-sizing:border-box;width:min(100vw,1480px,calc((100dvh - 116px)*16/9));max-width:100vw;min-width:min(320px,100vw);max-height:100dvh;padding:0;border:0;border-radius:12px;background:#0b1426;color:white;overflow:auto;margin:auto;color-scheme:dark}
.efir::backdrop{background:#020914e6}
.efir .control{padding:5px 14px;display:flex;align-items:center;justify-content:space-between;gap:8px;font:600 14px system-ui}
.efir button{cursor:pointer;background:transparent;color:white;border:0;font:24px system-ui;min-width:36px;min-height:36px}
.efir audio{display:block;width:100%;height:46px}
.efir [role=status]{padding:12px 18px}.efir [role=status]:empty{display:none}
.efir-set{position:relative;isolation:isolate;aspect-ratio:16/9;overflow:hidden;background:#0b1426;container-type:inline-size}
.efir-set img,.efir-set canvas,.efir-set iframe{display:block;position:absolute;inset:0;width:100%;height:100%;max-width:none;max-height:none;object-fit:contain;border:0;margin:0;border-radius:0}
.efir-set .wall{position:absolute;left:34.42%;top:14.78%;width:62.36%;height:44.88%;overflow:hidden;display:grid;place-items:center;background:#071831;color:#fff;font:700 2.35cqw/1.26 system-ui;text-align:center}
.efir-set .wall span{margin:0 7%}
.efir-set .wall .ambient{object-fit:cover;filter:blur(1.25cqw) brightness(.55);transform:scale(1.14)}
.efir-set .wall iframe{pointer-events:none;opacity:0}
.efir-set .brand{position:absolute;top:63.75%;height:10.3%;left:35.4%;width:59.9%;display:flex;justify-content:center;align-items:center;gap:1.22cqw;font:750 3.55cqw/1 Arial,sans-serif;letter-spacing:-.13cqw;color:#fff}
.efir-set .brand strong{color:#f5a30a}
.efir-set .brand svg{height:90%;width:auto;filter:drop-shadow(0 .1cqw .2cqw #0008)}
.efir-set .brand:before,.efir-set .brand:after{content:"";width:10cqw;height:1px;background:linear-gradient(90deg,transparent,#71eaf5)}
.efir-set .brand:after{transform:scaleX(-1)}
.efir-set .shadow{position:absolute;left:8.75%;top:91.9%;width:20%;height:4.8%;background:radial-gradient(ellipse,#050915bf,transparent 70%)}
.efir-set canvas{inset:20.4% auto auto 8.55%;height:75%;width:25.78%;filter:drop-shadow(.08cqw .13cqw .14cqw #00152c70);-webkit-box-reflect:below -.95cqw linear-gradient(transparent 91%,#0004)}

/* Masa arxası çəkilişdə kadrın aşağı kənarı ön panelin altında qalır. */
.efir-set.desk canvas{inset:6.8% auto auto 2.1%;width:32.9%;height:auto;filter:drop-shadow(.1cqw .2cqw .24cqw #001d31a6);-webkit-box-reflect:none}
.efir-set.desk .shadow{display:none}
.efir-set .lectern{display:none}
.efir-set.desk .lectern{display:flex;position:absolute;inset:76.2% auto 0 -1%;width:39%;justify-content:center;align-items:center;background:linear-gradient(90deg,#304968,#09172b 8%,#0c2b4c 32%,#051325 70%,#102035 95%,#637889 96%,#092134 99%);border-right:1px solid #53b6cd;box-shadow:.55cqw .8cqw 1.5cqw #05111cb3}
.efir-set.desk .lectern:before{content:"";position:absolute;bottom:100%;left:0;width:104%;height:18%;transform:skewX(14deg);border-radius:0 1.1cqw .3cqw 0;background:linear-gradient(to bottom,#728595,#e4f2f6 9%,#93a8bf 13%,#d3dce4 21%,#eef3f7 27%,#364153 34%,#72869c 45%,#a9bcc8 60%,#33465a 85%,#10293b 89%);box-shadow:0 .22cqw 0 #61faff,0 .36cqw 1.15cqw #02ddff}
.efir-set.desk .lectern:after{content:"";position:absolute;top:0;left:0;height:100%;width:100%;background:linear-gradient(115deg,#fff0 31%,#d8ffff10 31.5%,#fff0 58%),linear-gradient(165deg,#fff0 57%,#61b1dd12 57.3%,#fff0)}
.efir-set.desk .lectern svg{width:18%;margin-right:4%}
.efir-set.desk .lectern b{font:700 2.15cqw/1.3 Arial,sans-serif;letter-spacing:.14cqw}
.efir-set.desk .lectern small{display:block;color:#b7e9f8;font:500 1.24cqw/1.5 Arial,sans-serif;letter-spacing:.02cqw}
.efir-set:fullscreen{margin:auto;max-height:100dvh;max-width:177.78dvh}
`;

// video-xeber.cjs / kompasGulu ilə eyni ölçülər, rənglər və şüa sırası.
function compass() {
  let svg='<svg viewBox="-62 -62 124 124" aria-hidden="true"><circle r="40" stroke="#d8dee7" stroke-width="2.5" fill="none"/>';
  for(const angle of [45,135,225,315,0,90,180,270]) {
    const main=angle%90===0, len=main?60:38, w=main?13:10;
    const [a,b]=angle===0?["f5a30a","b86f00"]:main?["fff","b9c3d0"]:["e4e9f0","a3afbf"];
    svg+=`<g transform="rotate(${angle})"><path fill="#${a}" d="M0 0V-${len}L${w} 0Z"/><path fill="#${b}" d="M0 0V-${len}L-${w} 0Z"/></g>`;
  }
  return svg+'<circle r="5" fill="#0b1426"/></svg>';
}

export function clipUrl(a) {
  const u=a.xv?.u || "";
  return /^https:\/\/video\.twimg\.com\/[\w/.-]+\.mp4(\?[\w=&.-]*)?$/.test(u) ? u : "";
}

function photo(wall, candidates) {
  const img=new Image();
  img.referrerPolicy="no-referrer";
  img.onload=()=>{
    const bg=img.cloneNode();
    bg.className="ambient";
    wall.prepend(bg);
    wall.querySelector("span").hidden=true;
    img.hidden=false;
  };
  const next=()=>{
    const src=candidates.shift();
    if(src) img.src=src;
    else img.remove();
  };
  img.onerror=next;
  if(candidates.length) {
    wall.append(img);
    next();
  }
}

function film(wall, src, audio) {
  // Eyni X çərçivəsi kimi Referer göndərmirik. Yalnız təsdiqlənmiş MP4, iframe-də skript yoxdur.
  const frame=document.createElement("iframe");
  frame.title="Xəbərin görüntüsü";
  frame.tabIndex=-1;
  frame.allow="autoplay";
  frame.srcdoc='<!doctype html><meta name="referrer" content="no-referrer"><style>html,body{margin:0;height:100%;overflow:hidden;background:#071831}video{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}</style><video muted playsinline></video>';
  frame.onload=()=>{
    const v=frame.contentDocument?.querySelector("video");
    if(!v) return;
    v.muted=true;
    v.onplaying=()=>{ frame.style.opacity="1"; };
    v.onerror=()=>frame.remove();
    const sync=()=>{
      if(Number.isFinite(v.duration)) v.currentTime=Math.min(audio.currentTime,Math.max(0,v.duration-.05));
    };
    const play=()=>{
      sync();
      if(audio.currentTime<v.duration) v.play().catch(error=>{
        // Səsi dərhal saxlamaq davam edən play() çağırışını da kəsir.
        if(error.name!=="AbortError") frame.remove();
      });
    };
    audio.addEventListener("playing",play);
    audio.addEventListener("pause",()=>v.pause());
    audio.addEventListener("waiting",()=>v.pause());
    audio.addEventListener("seeked",()=>{sync();if(!audio.paused) play();});
    v.onloadedmetadata=()=>{ if(!audio.paused) play(); };
    v.src=src;
  };
  wall.append(frame);
}

export async function openStudio(a, packet, pictures, offline=false, take=useRecording) {
  const box=document.createElement("dialog"), ctrl=new AbortController();
  const { signal }=ctrl;
  box.className="efir";
  box.setAttribute("aria-label","8ulduz.az videoxəbəri");
  box.innerHTML=`<style>${style}</style>
    <div class="control"><span>8ulduz.az · Virtual aparıcı</span>
    <div><button type="button" aria-label="Tam ekran">⛶</button><button type="button" aria-label="Bağla" autofocus>×</button></div></div>
    <div class="efir-set"><img alt="" src="/assets/studiya.webp">
      <div class="wall"><span></span></div>
      <div class="brand">${compass()}<div>8<strong>ulduz</strong>.az</div></div>
      <div class="shadow"></div><canvas width="550" height="900"></canvas>
    </div><div role="status">Videoxəbər yüklənir…</div><audio controls></audio>`;
  const stage=box.querySelector(".efir-set"), wall=box.querySelector(".wall");
  const audio=box.querySelector("audio"), status=box.querySelector("[role=status]");
  const [full,close]=box.querySelectorAll("button");
  let actor, raf;
  close.onclick=()=>box.close();
  full.hidden=!stage.requestFullscreen;
  full.onclick=()=>stage.requestFullscreen().catch(()=>{});
  box.onclose=()=>{
    ctrl.abort();
    cancelAnimationFrame(raf);
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
    actor?.stop?.();
    box.remove();
  };
  for(const event of ["hashchange","popstate","pagehide"]) window.addEventListener(event,()=>box.close(),{signal});
  document.body.append(box);
  box.showModal();
  wall.querySelector("span").textContent=a.title;
  photo(wall,pictures);
  const clip=clipUrl(a);
  if(clip) film(wall,clip,audio);
  const texture=take ? null : new Image();
  if(texture) texture.src="/assets/aparici.webp";
  try {
    const [timing,model]=await Promise.all([
      fetch(packet,{signal:AbortSignal.any([signal,AbortSignal.timeout(12000)])}).then(r=>{
        if(!r.ok) throw Error("Səs");
        return r.json();
      }),
      take?import("./cekilis.js"):import("./aparici.js"),
      texture?.decode(),stage.querySelector("img").decode()
    ]);
    if(signal.aborted) return;
    audio.onerror=()=>{ status.textContent="Səsi açmaq mümkün olmadı."; };
    audio.src="data:audio/mpeg;base64,"+timing.audio;
    const motion=score(timing,take ? [] : await analyse(timing));
    if(signal.aborted) return;
    const canvas=stage.querySelector("canvas");
    actor=take ? await model.recorded(canvas,audio,timing,motion,signal,offline)
               : model.presenter(canvas,texture,timing,motion);
    if(signal.aborted) return;
    if(stage.classList.contains("desk")){
      const desk=document.createElement("div");
      desk.className="lectern";
      desk.innerHTML=compass()+'<b>XƏBƏRLƏR<small>Süni səsləndirmə · Sınaq</small></b>';
      stage.append(desk);
    }
    const draw=()=>actor.draw(Math.max(0,audio.currentTime-delay));
    const tick=()=>{
      draw();
      if(!audio.paused) raf=requestAnimationFrame(tick);
    };
    if(!offline) draw();
    audio.onplay=()=>{ cancelAnimationFrame(raf);tick(); };
    audio.onseeked=draw;
    status.textContent="";
    if(offline) {
      if(audio.readyState<1) await new Promise((resolve,reject)=>{
        audio.onloadedmetadata=resolve;
        audio.onerror=reject;
      });
      return { duration:audio.duration, frame:take ? actor.frame : t=>actor.draw(Math.max(0,t-delay)) };
    }
    await audio.play().catch(()=>{ if(!signal.aborted) status.textContent="Başlamaq üçün ▶ düyməsinə basın."; });
    audio.onplaying=()=>{status.textContent="";};
  } catch(e) {
    if(!signal.aborted) status.textContent=take?"Aparıcı çəkilişi açılmadı. "+e.message:e.message==="WebGL"?"Bu cihazda WebGL aktiv deyil.":"Video hazırda açılmır. Bir az sonra yenidən sınayın.";
  }
}
