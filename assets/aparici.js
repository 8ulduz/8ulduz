import { score } from "./nitq.js";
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
  p.y+=face.x*.27*oval((point-vec2(385.,274.))/vec2(64.,33.));
  p.y+=face.x*jaw*(smoothstep(-4.,5.,mouth.y+mouth.x*.08)-.28);
  p.x-=face.y*mouth.x*jaw*.41;
  p.z+=(4.*face.y-abs(face.x)*.16)*jaw;
  for(int i=0;i<2;i++){
    vec2 e=point-(i==0?vec2(349.,171.):vec2(417.,166.));
    p.y+=face.z*(3.-clamp(e.y,-8.,7.))*(1.-smoothstep(.46,1.,length(e/vec2(29.,19.))));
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
  // Çiyin və qoltuqaltı qolu üst tərəfdən örtür.
  p.z+=149.*smoothstep(481.,513.,x)*smoothstep(397.,480.,y)*(1.-smoothstep(540.,578.,y));
  gl_Position=vec4((p.x-460.)/550.,(900.-p.y)/900.,-p.z/900.,1.);
}`;

const pixel = `
precision highp float;
varying vec2 uv;
uniform sampler2D skin;
uniform vec4 palms;
// Kölgə əlin dəyişən mövqeyi ilə birgə hərəkət edir.
float shadow(vec2 center) {
  vec2 d=(vec2(gl_FragCoord.x,900.-gl_FragCoord.y)-center-vec2(8.,16.))/vec2(49.,32.);
  return exp(-dot(d,d));
}
void main() {
  vec2 p=uv;
  float x=p.x,y=p.y;
  // Paltarın yan xətləri. Əlin altında qalan parçanın fakturası eyni
  // səviyyədə, kəmərin o biri tərəfindən gəlir.
  float shade=1.;
  if(y>350. && y<950.) shade-=.34*(shadow(palms.xy)+shadow(palms.zw));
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
      gl_FragColor.rgb*=shade;
      return;
    }
  }
  gl_FragColor=texture2D(skin,p/vec2(887.,1774.));
  gl_FragColor.rgb*=shade;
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
  vec3 color=mix(vec3(.44,.213,.176),vec3(.989,.734,.600),clamp(.5+.52*key,0.,1.));
  color+=vec3(.114,.19,.385)*rim*rim+.061*pow(max(0.,dot(n,vec3(-.22,-.33,.918))),22.);
  gl_FragColor=vec4(color*value,1.);
}`;

const pulse=(d,width)=>Math.exp(-(d*d)/(width*width));
const clamp=x=>Math.min(1,Math.max(0,x));
// Minimum jerk — həm sürət, həm də təcil hər iki ucdan sıfıra yaxınlaşır.
function ease(q) {
  const x=clamp(q);
  return x*x*x*(10+x*(-15+6*x));
}
const arc=(d,rise,fall)=>pulse(d,rise+(fall-rise)*ease(.5+d/(rise+fall)));
const hold=(d,rise,end,fall)=>ease(d/rise)*ease((end+fall-d)/fall);

export function pose(t,timing,motion=score(timing)) {
  const ms=t*1000, {sin}=Math;
  let open=0,round=0,closed=0;
  for(const [at,ch] of timing.lips) {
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
  let blink=0,glance=0,inhale=0,attention=0,head=0,turn=0,shift=0,nod=0,brow=0;
  let reach=0,lift=0,sweep=0,twist=0,spread=0,extend=0;
  for(const at of motion.blinks) blink=Math.max(blink,arc(ms-at,53,82));
  for(const {start,end,point,pivot,strength,side} of motion.phrases) {
    if(ms<start-800 || ms>end+1250) continue;
    inhale+=arc(ms-start+95,332,538);
    shift+=side*strength*hold(ms-start+390,1570,end-start-160,1160);
    nod+=.039*arc(ms-end+105,223,320);
    if(!point) continue;
    const d=ms-pivot;
    const stop=Math.max(290,Math.min(1180,end-pivot-860));
    // Baxış başdan əvvəl keçir. Gövdə ələ dayaq olur, əl enəndə
    // əvvəlcə bilək boşalır, sonra dirsək içəri çəkilir.
    attention+=hold(d+130,206,stop-400,280);
    head+=hold(d+82,625,stop-275,678);
    turn+=hold(d+210,990,stop+80,1130);
    spread+=hold(d+230,935,stop+200,1110);
    reach+=hold(d+71,924,stop+112,1090);
    lift+=hold(d+196,798,stop-90,1050);
    sweep+=arc(d-733,334,470);
    twist+=hold(d-37,850,stop-18,1090);
    extend+=hold(d-108,880,stop+181,1100);
  }

  // Eyni jestin hazırlığı, vurğusu və buraxılması üçün ayrı trayektoriyalar.
  const left=[0,0,0,0],right=[0,0,0,0];
  for(const {at,power,accent,left:lead,pause,number} of motion.beats) {
    const d=ms-at;
    if(d < -1700 || d>2500) continue;
    nod+=power*((number?.083:.054)*arc(d-75,171,245)-.035*arc(d+186,221,131));
    brow+=power*arc(d+103,194,327);
    glance+=(lead?.10:-.093)*arc(d+243,82,273);
    if(!accent) continue;
    const a=lead?left:right, b=lead?right:left;
    const fall=pause?700:582;
    const weight=power*(number?1.07:.97);
    a[0]+=weight*arc(d+113,440,fall+165);
    a[1]+=weight*(.91*arc(d+41,402,fall)+.20*arc(d-403,243,347));
    a[2]+=weight*arc(d-98,329,fall+60);
    a[3]+=weight*arc(d-176,292,fall+110);
    b[0]+=.33*power*arc(d-129,370,630);
    b[1]+=.29*power*arc(d-213,347,516);
    b[2]+=.32*power*arc(d-302,373,430);
    b[3]+=.27*power*arc(d-319,303,534);
  }
  const [la,lb,lc,ld]=left.map(v=>clamp(v)*(1-.65*turn));
  const [ra,rb,rc,rd]=right.map(v=>clamp(v)*(1-.88*turn));
  const breath=.6*sin(t*1.48+.24*sin(t*1.03))+.87*inhale-.28;
  const weight=23*shift+21*turn-8*la+6*ra+3*breath;
  const yaw=.214*turn+.034*shift-.051*la+.038*ra;
  const roll=.026*turn+.039*la-.029*ra-.014*shift;
  return [
    [-10.7+17.7*open*(1-closed),round,blink,.287*head-.035*turn+.014*breath+.025*(rb-lb)],
    [weight,5.3*breath+5*la+3*ra+6*turn,nod-.039*head+.013*breath,brow],
    // azimut, yüksəklik, çiyin, ovuc, barmaq, biləyin iki oxu
    [.74-1.765*reach-.565*ra, -.056+.452*lift+.158*sweep+.432*rb+.018*breath,
     .40+.62*spread+.218*ra, .35+.59*twist+.115*sweep+.48*rc,
     .82-.51*extend-.31*rd, -.14+.175*twist+.102*sweep+.18*rc,
     .09*(reach-extend)-.15*rc+.042*breath],
    [.69-.397*la-.049*turn, -.172+.793*lb+.085*turn+.015*breath,
     .41+.31*la+.071*turn, .44+.401*lc+.073*turn,
     .87-.395*ld-.096*turn, -.09+.199*lc+.05*(ld-lb),
     .22*lc-.074*la-.031*breath],
    [yaw,roll,24*shift+9*turn+4*(rb-lb),attention+glance]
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

export function presenter(canvas,image,timing,motion=score(timing)) {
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
  const [face,body,torso,sleeves,palms]=["face","body","torso","sleeves","palms"].map(name=>gl.getUniformLocation(program,name));

  function cuff(side,channels,{shoulder,elbow}) {
    const [yaw,roll]=channels[4];
    const l=side<0, x=l?186:568, y=l?551:565;
    return [shoulder[0]+(elbow[0]-shoulder[0])*.55-x-channels[1][0]+(y-407)*roll-(x-380)*(Math.cos(yaw)-1),
            shoulder[1]+(elbow[1]-shoulder[1])*.55-y+channels[1][1]-(x-380)*roll];
  }
  const center=({wrist,forward})=>[(90+wrist[0]+56*forward[0])/2,(wrist[1]+56*forward[1])/2];
  return {
    draw(t) {
      const channels=pose(t,timing,motion);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER,coords);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,faces);
      gl.enableVertexAttribArray(point);
      gl.vertexAttribPointer(point,2,gl.FLOAT,false,0,0);
      gl.uniform4fv(face,channels[0]);
      gl.uniform4fv(body,channels[1]);
      gl.uniform4fv(torso,channels[4]);
      const left=joints(-1,channels),right=joints(1,channels);
      gl.uniform4fv(sleeves,[...cuff(-1,channels,left),...cuff(1,channels,right)]);
      gl.uniform4fv(palms,[...center(left),...center(right)]);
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
