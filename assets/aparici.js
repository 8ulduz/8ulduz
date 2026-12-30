import { arms, joints } from "./jest.js";

// İstinad pozasında paltarın qollarının sonu (186,551) və (568,565).
// Ayaqqabılar yerdə sabitdir, diz və çanaq ağırlıqla birlikdə hərəkət edir.
const vertex = `
attribute vec2 point;
varying vec2 uv;
uniform vec4 face; // çənə, dodağın yuvarlaqlığı, göz qırpma, başın dönməsi
uniform vec4 body; // ağırlıq, nəfəs, başın əyilməsi, vurğu
uniform vec4 torso; // gövdənin dönməsi, çiyin, çanaq, baxış
uniform vec4 sleeves;
mat2 turn(float a) { float c=cos(a),s=sin(a); return mat2(c,s,-s,c); }
float oval(vec2 p) { return sqrt(max(0.,1.-dot(p,p))); }
void main() {
  uv=point;
  float x=point.x,y=point.y;
  float head=1.-smoothstep(275.,350.,y);
  float left=(1.-smoothstep(198.,247.,x))*smoothstep(357.,550.,y);
  float right=smoothstep(523.,574.,x)*smoothstep(357.,550.,y);
  float sleeve=(left+right)*(1.-smoothstep(566.,624.,y));
  float chest=1.-smoothstep(445.,930.,y);
  vec3 p=vec3(point, 116.*oval((point-vec2(385.,625.))/vec2(207.,590.)));
  p.z=mix(p.z,112.*oval((point-vec2(380.,170.))/vec2(118.,162.)),head);
  p.z+=head*18.*oval((point-vec2(386.,207.))/vec2(24.,39.));
  vec2 mouth=point-vec2(389.,246.);
  float jaw=1.-smoothstep(0.,1.,length(mouth/vec2(63.,76.)));
  p.y+=face.x*jaw*(smoothstep(-4.,5.,mouth.y+mouth.x*.08)-.28);
  p.x-=face.y*mouth.x*jaw*.41;
  p.z+=(4.*face.y-abs(face.x)*.16)*jaw;
  for(int i=0;i<2;i++){
    vec2 e=point-(i==0?vec2(349.,171.):vec2(417.,166.));
    p.y+=face.z*(4.-clamp(e.y,-8.,7.))*(1.-smoothstep(.46,1.,length(e/vec2(29.,19.))));
    p.y-=body.w*3.5*oval((e+vec2(0.,20.))/vec2(39.,14.));
    p.x+=torso.w*6.*oval(e/vec2(19.,10.));
  }
  vec3 skull=p-vec3(384.,279.,8.);
  skull.yz=turn(-body.z)*skull.yz;
  skull.xz=turn(-face.w)*skull.xz;
  skull.xy=turn(.27*body.z-.5*torso.y)*skull.xy;
  p=mix(p,skull+vec3(384.,279.,8.),head);
  float yaw=torso.x*chest;
  p.xz=turn(-yaw)*(p.xz-vec2(380.,0.))+vec2(380.,0.);
  p.xy=turn(torso.y*chest)*(p.xy-vec2(380.,407.))+vec2(380.,407.);
  p.y-=body.y*(1.-smoothstep(400.,780.,y));
  p.x+=mix(torso.z,body.x,chest)*(1.-smoothstep(875.,1610.,y));
  p.xy+=sleeve*(x<380.?sleeves.xy:sleeves.zw);
  // Parça qolun üstündən keçir.
  p.z+=220.*sleeve;
  gl_Position=vec4((p.x-460.)/550.,(900.-p.y)/900.,-p.z/900.,1.);
}`;

const pixel = `
precision highp float;
varying vec2 uv;
uniform sampler2D skin;
void main() {
  vec2 p=uv;
  float x=p.x,y=p.y;
  // Paltarın yan xətləri. Əlin altında qalan parçanın fakturası eyni
  // səviyyədə, kəmərin o biri tərəfindən gəlir.
  if (y>526. && y<784.) {
    float edge=262.-.42*max(0.,y-665.)-.25*max(0.,665.-y);
    if (x<edge && y>542.+.21*(x-143.)) discard;
    float farEdge=505.+(y<663.?.30:.40)*abs(y-663.);
    if (x>farEdge && y>566.-.095*(x-537.)) discard;
    if (y>565. && x>480.) p.x=min(x,farEdge-6.);
    if (x<414. && y>620.) {
      vec4 c=texture2D(skin,p/vec2(887.,1774.));
      float cloth=smoothstep(621.,638.,y)*(1.-smoothstep(761.,784.,y));
      float cover=1.-smoothstep(358.,414.,x);
      if (c.r>c.b*.78 || c.a<.99) cover=1.;
      vec4 other=texture2D(skin,vec2(500.-.27*(x-edge),y)/vec2(887.,1774.));
      gl_FragColor=mix(c,other,cloth*cover);
      return;
    }
  }
  gl_FragColor=texture2D(skin,p/vec2(887.,1774.));
  if(gl_FragColor.a<.01) discard;
}`;

const armVertex=`
attribute vec3 pos, normal;
attribute float tint;
varying vec3 N;
varying float value;
void main(){
  gl_Position=vec4((pos.x-460.)/550.,(900.-pos.y)/900.,-pos.z/900.,1.);
  N=normal;
  value=tint;
}`;
const armPixel=`
precision mediump float;
varying vec3 N;
varying float value;
void main() {
  vec3 n=normalize(N);
  float key=dot(n,vec3(-.44,-.64,.63));
  float rim=max(dot(n,vec3(.91,-.32,-.23)),0.);
  vec3 color=mix(vec3(.46,.24,.19),vec3(1.,.763,.627),clamp(.5+.52*key,0.,1.));
  color+=vec3(.08,.16,.31)*rim*rim+.044*pow(max(0.,dot(n,vec3(-.22,-.33,.918))),22.);
  gl_FragColor=vec4(color*value,1.);
}`;

const pulse=(d,width)=>Math.exp(-(d*d)/(width*width));
const clamp=x=>Math.min(1,Math.max(0,x));
const smooth=q=>{const x=clamp(q);return x*x*(3-2*x);};
const hold=(t,rise,end,release)=>smooth(t/rise)*smooth((end+release-t)/release);

// Cümlə və vurğu yerləri oxunuşun öz vaxtına əsaslanır. Baxış qoldan əvvəl
// ekrana keçir, aparıcı son sözləri yenə kameraya deyir.
export function pose(t,{lips,cues}) {
  const ms=t*1000, {sin}=Math;
  let open=0,round=0,closed=0;
  for(const [at,ch] of lips) {
    const d=ms-at;
    if(d < -200) break;
    if(d > 200) continue;
    if("mbp".includes(ch)) closed=Math.max(closed,pulse(d,45));
    else {
      const o="aeə".includes(ch) ? 1 : "ouöü".includes(ch) ? .77 : .48;
      open=Math.max(open,pulse(d,65)*o);
      if ("ouöüşç".includes(ch)) round=Math.max(round,pulse(d,80));
    }
  }
  let show=0,sweep=0,look=0,raise=0,explain=0,nod=0,accent=0,blink=0,shift=0;
  for(const [i,[at,line]] of cues.entries()) {
    const d=ms-at;
    const span=(cues[i+1]?.[0] ?? lips.at(-1)?.[0] ?? at)-at;
    if(d < -900 || d>span+850) continue;
    const news=line.toLocaleLowerCase("az");
    const serious=/həlak|ölüb|xəsarət|faciə|qəza|vəfat/.test(news);
    const visual=news.search(/görüntü|kadr|video|foto|şəkil|xəritə|görünür/);
    const number=line.search(/\d/);
    const strength=serious?.38:1;
    const mark=number<0?Math.min(610,span*.32):Math.min(span*.88,Math.max(370,span*number/line.length));
    const end=smooth((span+170-d)/540);
    const first=i===0 || visual>=0;
    if(first && !serious) {
      const start=visual>=0?Math.min(span*.52,span*visual/line.length):Math.min(850,span*.28);
      const elapsed=d-start;
      const point=hold(elapsed,710,Math.min(1510,span*.46),810)*end;
      show+=point;
      sweep+=point*pulse(elapsed-810,358);
      look+=hold(elapsed+65,395,840,485)*end;
      blink+=pulse(elapsed,73)+pulse(elapsed-1070,66);
    }
    shift+=(i%2?-1:1)*hold(d+220,980,span-500,710)*strength;
    const beat=pulse(d-mark,360)*smooth((d+190)/410);
    nod+=.105*pulse(d-mark,175)-.047*pulse(d-mark-320,235)+.066*pulse(d-span+215,206);
    accent+=strength*beat;
    raise+=strength*(.84*beat+.24*pulse(d-mark-330,380))*end;
    if(!first || serious) explain+=strength*hold(d-80,580,Math.min(1450,span*.42),730)*end;
    blink+=pulse(d-span+65,65);
    // Uzun cümlədə də nitqin ortasında və sonrakı hissələrdə jestlər davam edir.
    for(let k=0;k*2500+1940<span;k++){
      const moment=1940+k*2500;
      const emphasis=strength*pulse(d-moment,442)*end;
      if(first ? k%2===1 : (k+i)%2===0) explain+=emphasis*.84;
      else raise+=emphasis*.85;
      nod+=.073*strength*pulse(d-moment-120,211);
    }
  }
  show=clamp(show); look=clamp(look); explain=clamp(explain);
  raise=clamp(raise)*(1-.67*show)*(1-.32*explain);
  const wrist=.045*sin(t*4.6)+.05*accent;
  shift=Math.max(-1,Math.min(1,shift));
  const weight=22*shift+32*show+7*sin(t*1.92);
  return [
    [-11+18*open*(1-closed),round,clamp(blink+pulse((t+.26)%4.15-3.26,64/1000)),.30*look+.022*sin(t*2.1)],
    [weight,5*sin(t*2.31)+7*raise+9*show,nod-.06*look+.025*sin(t*2.5),accent],
    // Hər qol üçün azimut, yüksəklik, çiyin, ovucun dönməsi, bükülmə və bilək.
    [.73-1.83*show-.55*explain,-.035+.56*show+.19*sweep+.41*explain+.08*accent,.41+.62*show+.24*explain,.33+.64*show+.13*sweep+.48*explain+wrist,.71-.42*show-.15*sweep-.28*explain,-.10+.14*show+.12*sweep+.17*explain+wrist],
    [.69-.39*raise-.27*explain,-.15+.78*raise+.34*explain+.13*show,.44+.34*raise+.24*explain,.46+.48*raise+.31*explain-wrist,.79-.40*raise-.24*explain,-.035+.23*raise+.065*explain-wrist],
    [.23*show+.047*shift-.055*raise,.042*show+.031*raise-.016*shift,22*shift+17*show,look]
  ];
}

function compile(gl,vert,frag) {
  const program=gl.createProgram();
  for(const [type,src] of [[gl.VERTEX_SHADER,vert],[gl.FRAGMENT_SHADER,frag]]) {
    const shader=gl.createShader(type);
    gl.shaderSource(shader,src);
    gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  return program;
}

export function presenter(canvas,image,timing) {
  const gl=canvas.getContext("webgl",{alpha:true,antialias:true,preserveDrawingBuffer:true});
  if(!gl) throw Error("WebGL");
  const program=compile(gl,vertex,pixel), limbs=compile(gl,armVertex,armPixel);
  const build=arms();
  gl.enable(gl.DEPTH_TEST);
  const points=[], indices=[];
  // Sıx tor yalnız dodaq və gözlərin ətrafında lazımdır.
  const axis=(end,a,b,step)=>{
    const out=[];
    for(let i=0;i<end;i+=i>=a&&i<b?step:9) out.push(i);
    return [...out,end];
  };
  const xs=axis(887,300,465,3), ys=axis(1774,125,270,2);
  for(const [i,y] of ys.entries()) for(const [j,x] of xs.entries()) {
    const k=points.length/2, top=k-xs.length;
    if(i&&j) indices.push(top-1,top,k,top-1,k,k-1);
    points.push(x,y);
  }
  const coords=gl.createBuffer(), faces=gl.createBuffer();
  const moving=gl.createBuffer(), triangles=gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,coords);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(points),gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,faces);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW);
  const point=gl.getAttribLocation(program,"point");
  const parts=["pos","normal","tint"].map(name=>gl.getAttribLocation(limbs,name));
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
  const [face,body,torso,sleeves]=["face","body","torso","sleeves"].map(name=>gl.getUniformLocation(program,name));

  function cuff(side,channels) {
    const {shoulder,elbow}=joints(side,channels);
    const [yaw,roll]=channels[4];
    const l=side<0, x=l?186:568, y=l?551:565;
    return [shoulder[0]+(elbow[0]-shoulder[0])*.55-x-channels[1][0]+(y-407)*roll-(x-380)*(Math.cos(yaw)-1),
            shoulder[1]+(elbow[1]-shoulder[1])*.55-y+channels[1][1]-(x-380)*roll];
  }
  return {
    draw(t) {
      const channels=pose(t,timing);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER,coords);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,faces);
      gl.enableVertexAttribArray(point);
      gl.vertexAttribPointer(point,2,gl.FLOAT,false,0,0);
      gl.uniform4fv(face,channels[0]);
      gl.uniform4fv(body,channels[1]);
      gl.uniform4fv(torso,channels[4]);
      gl.uniform4fv(sleeves,[...cuff(-1,channels),...cuff(1,channels)]);
      gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0);
      gl.disableVertexAttribArray(point);

      const mesh=build(channels);
      gl.useProgram(limbs);
      gl.bindBuffer(gl.ARRAY_BUFFER,moving);
      gl.bufferData(gl.ARRAY_BUFFER,mesh.vertices,gl.DYNAMIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,triangles);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,mesh.indices,gl.DYNAMIC_DRAW);
      parts.forEach((loc,i)=>{
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc,i===2?1:3,gl.FLOAT,false,28,i*12);
      });
      gl.drawElements(gl.TRIANGLES,mesh.indices.length,gl.UNSIGNED_SHORT,0);
      for(const loc of parts) gl.disableVertexAttribArray(loc);
    },
    stop() { gl.getExtension("WEBGL_lose_context")?.loseContext(); }
  };
}
