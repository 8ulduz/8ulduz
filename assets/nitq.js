// Hecanın ucalığı və əvvəlki səsə nisbətən artımı. Aparıcının səsini
// dəyişmirik. MP3 əvvəlindəki kodlayıcı gecikməsi oxuducu ilə eynidir.
export const delay=.069;
export function stresses(samples,rate,lips) {
  const rms=(at,len)=>{
    const a=Math.max(0,Math.round((at/1000+delay)*rate));
    const b=Math.min(samples.length,a+Math.round(len*rate/1000));
    let sum=0;
    for(let i=a;i<b;i++) sum+=samples[i]*samples[i];
    return Math.sqrt(sum/Math.max(1,b-a));
  };
  const levels=lips.map(([at,ch])=>{
    if(!"aeəıioöuü".includes(ch)) return 0;
    const level=rms(at-38,85);
    return level+.48*Math.max(0,level-rms(at-138,75));
  });
  const voiced=levels.filter(Boolean).sort((a,b)=>a-b);
  const ref=voiced[Math.floor(voiced.length*.92)]||1;
  return levels.map(n=>Math.min(1.1,n/ref));
}

export async function analyse({audio,lips}) {
  if(!globalThis.OfflineAudioContext) return [];
  try {
    const bytes=Uint8Array.from(atob(audio),c=>c.charCodeAt(0));
    const ctx=new OfflineAudioContext(1,1,16000);
    const clip=await ctx.decodeAudioData(bytes.buffer);
    return stresses(clip.getChannelData(0),clip.sampleRate,lips);
  } catch {
    // Bəzi mobil brauzerlərdə yalnız audio elementi MP3 aça bilir.
    return [];
  }
}

// Bir dəfə, səs başlamazdan əvvəl. İrəli-geri keçiddə də eyni hərəkət alınır.
export function score({lips,cues},levels=[]) {
  const phrases=[], beats=[], blinks=[];
  let lastGesture=-2000, lastBlink=-1700, lastLook=-6000;
  const blink=at=>{
    if(at-lastBlink<2230) return;
    lastBlink=at;
    blinks.push(at);
  };
  for(const [i,[start,line]] of cues.entries()){
    const limit=cues[i+1]?.[0]??(lips.at(-1)?.[0]??start);
    const vowels=[];
    for(const [j,[at,ch]] of lips.entries()){
      if(at<start || at>=limit || !"aeəıioöuü".includes(ch)) continue;
      const gap=at-(vowels.at(-1)?.at??start);
      vowels.push({at,power:levels[j]??.61,gap});
    }
    const last=vowels.at(-1)?.at;
    const end=last && last>limit-820 ? Math.min(limit,last+150) : limit;
    const span=end-start;
    if(span<=0) continue;
    const news=line.toLocaleLowerCase("az");
    const serious=/həlak|ölüb|xəsarət|faciə|qəza|vəfat/.test(news);
    const visual=news.search(/görüntü|kadr|video|foto|şəkil|xəritə|görünür/);
    const num=line.search(/\d/);
    const point=!serious && (i===0 || visual>=0) && start-lastLook>4100 && span>900;
    const strength=serious?.38:1;
    const pivot=start+(visual>=0?Math.min(span*.5,span*visual/line.length):Math.min(780,span*.24));
    if(point) { lastLook=pivot; blink(pivot+95); }
    phrases.push({start,end,point,pivot,strength,side:i%2?-1:1});

    // Bir yaxın sait seçilir. Hecadan əvvəlki sükut, rəqəm və səsin
    // gücü seçimə təsir edir. Qısa sözlərin hamısına jest düşmür.
    const numberAt=num<0?-Infinity:start+span*num/line.length;
    const near=target=>{
      let best=-Infinity, pick;
      for(const v of vowels){
        const distance=Math.abs(v.at-target);
        if(distance>540 || v.at<start+260 || v.at>end-175) continue;
        const n=Math.max(0,1-Math.abs(v.at-numberAt)/470);
        const value=v.power+.36*n+.24*Math.min(1,v.gap/300)-distance/820;
        if(value>best) { best=value; pick=v; }
      }
      return pick;
    };
    let target=start+Math.min(760,span*.31);
    if(numberAt>start+350 && numberAt<start+1300) target=numberAt;
    for(let k=0;target<end-180;k++){
      const hit=near(target);
      const at=hit?.at??target;
      const power=strength*(.59+.41*(hit?.power??.82));
      const pause=(hit?.gap??0)>235;
      const accent=at-lastGesture>1220 && !(point && at>pivot+300 && at<pivot+2010);
      if(accent) lastGesture=at;
      beats.push({at,power,accent,left:point && k>0 ? k%2===1 : (i+k)%2===0,pause,number:Math.abs(at-numberAt)<430});
      if(at-lastBlink>4300 || (pause && at-lastBlink>3000)) blink(at-138);
      // Sıx nitqdə fasiləyə qədər təxminən on iki sait. Vaxt işarələri az
      // olanda yalnız cümlənin müddətindən istifadə edə bilirik.
      const next=hit && vowels[vowels.indexOf(hit)+12];
      target=next ? Math.max(at+1480,next.at) : at+[1700,2180,1910,2510][(k+i)%4];
      if(target>=end-180 && vowels.length>5 && end-at>1790) target=end-580;
    }
    if(end-lastBlink>2400) blink(end+50);
  }
  return {phrases,beats,blinks};
}

const pulse=(d,width)=>Math.exp(-(d*d)/(width*width));
export const clamp=x=>Math.min(1,Math.max(0,x));
// Minimum jerk — həm sürət, həm də təcil hər iki ucdan sıfıra yaxınlaşır.
export function ease(q) {
  const x=clamp(q);
  return x*x*x*(10+x*(-15+6*x));
}
export const arc=(d,rise,fall)=>pulse(d,rise+(fall-rise)*ease(.5+d/(rise+fall)));

export function articulation(ms,lips) {
  let open=0,round=0,closed=0;
  for(const [at,ch] of lips) {
    const d=ms-at;
    if(d < -240) break;
    if(d > 240) continue;
    if("mbp".includes(ch)) closed=Math.max(closed,arc(d,52,39));
    else {
      const o="aeə".includes(ch) ? 1 : "ouöü".includes(ch) ? .77 : .48;
      open+=(1-open)*arc(d,79,68)*o;
      if ("ouöüşç".includes(ch)) round+=(1-round)*arc(d,98,73);
    }
  }
  return [open*(1-closed),round];
}
