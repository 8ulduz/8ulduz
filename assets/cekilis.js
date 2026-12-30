// Kamera hərəkəti, mimika və bədən bütöv çəkilişdən qalır. Yalnız dodaq
// sahəsinə eyni çəkilişdən seçilən kiçik kadrlar tətbiq edilir.
import {delay, articulation} from "./nitq.js";

const fps=25;

export function section(plan,motion,duration) {
  const room=plan.frames.length/fps-duration;
  if(!Number.isFinite(room) || room<-.001) throw Error("Qısa çəkiliş");
  if(!plan.point) return 0;
  const cue=motion.phrases.find(p=>p.point);
  if(cue) return Math.max(0,Math.min(room,plan.point-(cue.pivot+800)/1000));
  // Təmkinli xəbərlərdə işarədən sonrakı neytral hissə.
  return plan.point+1.7<=room ? plan.point+1.7 : 0;
}

function ready(el,name,signal) {
  return new Promise((resolve,reject)=>{
    const cancel=new AbortController();
    const finish=ok=>{
      clearTimeout(timer);
      cancel.abort();
      signal.removeEventListener("abort",fail);
      if(ok) resolve(); else reject(Error("Çəkiliş açılmadı"));
    };
    const fail=()=>finish(false);
    const timer=setTimeout(fail,12000);
    el.addEventListener(name,()=>finish(true),{signal:cancel.signal});
    el.addEventListener("error",fail,{signal:cancel.signal});
    signal.addEventListener("abort",fail,{once:true});
    if(signal.aborted) fail();
  });
}

export async function recorded(canvas,audio,timing,motion,signal,offline) {
  const clip=document.createElement("video"), atlas=new Image();
  clip.muted=true;
  clip.playsInline=true;
  clip.preload="auto";
  // Bəzi HTTP serverləri Range sorğusuna bütöv faylla cavab verir.
  // Lokal Blob ünvanı həm saytda, həm də ixracda dəqiq keçidi təmin edir.
  let local;
  const stop=()=>{
    clip.pause();
    clip.removeAttribute("src");
    clip.load();
    if(local) URL.revokeObjectURL(local);
  };
  signal.addEventListener("abort",stop,{once:true});
  async function load(){
    const res=await fetch("/assets/aparici/kadr.mp4",{signal:AbortSignal.any([signal,AbortSignal.timeout(30000)])});
    if(!res.ok) throw Error("Çəkiliş tapılmadı");
    const file=await res.blob();
    signal.throwIfAborted();
    local=URL.createObjectURL(file);
    const loaded=ready(clip,"loadeddata",signal);
    clip.src=local;
    return loaded;
  }
  atlas.src="/assets/aparici/ses.webp";
  const [plan]=await Promise.all([
    fetch("/assets/aparici/plan.json",{signal:AbortSignal.any([signal,AbortSignal.timeout(12000)])})
      .then(r=>{if(!r.ok) throw Error("Çəkiliş planı");return r.json();}),
    load(),atlas.decode(),audio.readyState>=1 || ready(audio,"loadedmetadata",signal)
  ]);
  const w=plan.desk?550:366, h=plan.desk?620:600;
  if(plan.desk){
    canvas.height=620;
    canvas.closest(".efir-set").classList.add("desk");
  }
  if(clip.videoWidth!==2*w || clip.videoHeight!==h || atlas.width!==480 || atlas.height!==(plan.split?384:192) ||
     !Array.isArray(plan.frames) || Math.abs(clip.duration-plan.frames.length/fps)>.05)
    throw Error("Çəkiliş formatı");
  const start=section(plan,motion,audio.duration);
  const layer=(width,height)=>{
    const c=document.createElement("canvas");
    c.width=width;c.height=height;
    return c.getContext("2d",{willReadFrequently:true});
  };
  const source=layer(2*w,h), patch=layer(96,64), ctx=canvas.getContext("2d");
  const fade=patch.createRadialGradient(48,32,0,48,32,47);
  fade.addColorStop(0,"#fff");fade.addColorStop(.60,"#fff");fade.addColorStop(1,"#fff0");
  let previous=-1, pixels;
  function paint(time){
    if(signal.aborted || clip.readyState<2) return;
    const index=Math.min(plan.frames.length-1,Math.floor(clip.currentTime*fps+.0001));
    if(index!==previous){
      source.drawImage(clip,0,0);
      pixels=source.getImageData(0,0,w,h);
      const alpha=source.getImageData(w,0,w,h).data;
      for(let i=0;i<alpha.length;i+=4) pixels.data[i+3]=alpha[i]<5?0:alpha[i];
      source.putImageData(pixels,0,0);
      previous=index;
    }
    ctx.clearRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(source.canvas,0,0,w,h,0,0,canvas.width,canvas.height);
    const face=plan.frames[index];
    if(!face) return;
    const [x,y,scale,roll,yaw]=face;
    const [gap,round]=articulation((time-delay)*1000,timing.lips);
    const row=(yaw<-.095?0:yaw>.095?2:1)+(plan.split && scale>=plan.split?3:0);
    const opening=gap*3, col=Math.floor(opening);
    patch.clearRect(0,0,96,64);
    const stamp=(k,a)=>{
      patch.globalAlpha=a;
      patch.drawImage(atlas,k*96,row*64,96,64,0,0,96,64);
    };
    stamp(col,1);
    if(col<3) stamp(col+1,opening-col);
    stamp(4,round*Math.min(1,gap*2.8));
    patch.globalAlpha=1;
    patch.globalCompositeOperation="destination-in";
    patch.setTransform(1,0,0,.68,0,10.24);
    patch.fillStyle=fade;
    patch.fillRect(0,-16,96,96);
    patch.resetTransform();
    patch.globalCompositeOperation="source-over";
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(roll);
    ctx.scale(scale/80,scale/80);
    ctx.drawImage(patch.canvas,-48,-32);
    ctx.restore();
  }
  async function frame(time){
    const target=Math.min(clip.duration-.01,start+time+.001);
    if(Math.abs(clip.currentTime-target)>.0005){
      const done=ready(clip,"seeked",signal);
      clip.currentTime=target;
      await done;
      if(Math.abs(clip.currentTime-target)>.04) throw Error("Kadr tapılmadı");
    }
    paint(time);
  }
  await frame(0);
  if(offline) return {frame};
  const on=(name,fn)=>audio.addEventListener(name,fn,{signal});
  const sync=()=>{clip.currentTime=start+audio.currentTime;};
  on("playing",()=>{
    sync();
    clip.playbackRate=audio.playbackRate;
    clip.play().catch(()=>{ /* Avtomatik oynatma bağlıdırsa kadrlar səslə seçilir. */ });
  });
  on("ratechange",()=>{clip.playbackRate=audio.playbackRate;});
  for(const name of ["waiting","pause","seeking","ended"]) on(name,()=>clip.pause());
  on("seeked",sync);
  clip.addEventListener("seeked",()=>paint(audio.currentTime),{signal});
  return {draw(){
    if(!clip.seeking && Math.abs(clip.currentTime-start-audio.currentTime)>(clip.paused?.04:.14)) sync();
    paint(audio.currentTime);
  }};
}
