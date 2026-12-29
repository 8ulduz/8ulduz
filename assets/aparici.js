// 887×1774 fakturanın istinad pozası. Oynaqların mərkəzi və dərinlik eyni vahiddədir.
// Baş, çiyin, dirsək və bilək öz oxu ətrafında fırlanır. Ayaqlar döşəmədə qalır.
const vertex = `
attribute vec2 point;
varying vec2 uv;
uniform vec4 face; // çənə, dodağın yuvarlaqlığı, göz qırpma, başın dönməsi
uniform vec4 body; // ağırlıq, nəfəs, başın əyilməsi, vurğu
uniform vec3 arm;  // dirsək, bilək, çiyin
mat2 turn(float a) { float c=cos(a),s=sin(a); return mat2(c,s,-s,c); }
float oval(vec2 p) { return sqrt(max(0.,1.-dot(p,p))); }
void main() {
  uv=point/vec2(887.,1774.);
  float x=point.x,y=point.y;
  float head=1.-smoothstep(285.,355.,y);
  float right=smoothstep(510.,550.,x)*smoothstep(345.,540.,y)*(1.-smoothstep(708.,785.,y));
  float lift=1.-smoothstep(720.,1610.,y);
  vec3 p=vec3(point, 105.*oval((point-vec2(385.,630.))/vec2(222.,580.)));
  p.z=mix(p.z,112.*oval((point-vec2(380.,170.))/vec2(119.,155.)),head);
  // Ağız boşluğu və çənə. Dodaqlar birləşəndə yanaqlar eyni məsafəni getmir.
  vec2 mouth=point-vec2(389.,246.);
  float jaw=1.-smoothstep(0.,1.,length(mouth/vec2(63.,76.)));
  p.y+=face.x*jaw*(smoothstep(-4.,5.,mouth.y+mouth.x*.08)-.28);
  p.x-=face.y*mouth.x*jaw*.41;
  p.z+=(4.*face.y-abs(face.x)*.16)*jaw;
  for(int i=0;i<2;i++){
    vec2 e=point-(i==0?vec2(349.,171.):vec2(417.,166.));
    p.y+=face.z*(7.-clamp(e.y,-10.,8.))*(1.-smoothstep(.43,1.,length(e/vec2(31.,26.))));
  }
  vec3 skull=p-vec3(385.,279.,8.);
  skull.yz=turn(-body.z)*skull.yz;
  skull.xz=turn(-face.w)*skull.xz;
  skull.xy=turn(.2*face.w+.18*body.z)*skull.xy;
  p=mix(p,skull+vec3(385.,279.,8.),head);
  // Ön qolun istinad pozası kameraya tərəf 0.46 radian çevrilib.
  vec3 hand=vec3(point-vec2(576.,667.),0.);
  hand.z=.50*hand.x;
  float forearm=smoothstep(-38.,52.,hand.x-.35*hand.y)*max(smoothstep(560.,630.,y),smoothstep(610.,675.,x));
  vec2 wrist=vec2(156.,-43.);
  hand.xy=mix(hand.xy,turn(arm.y)*(hand.xy-wrist)+wrist,smoothstep(112.,184.,hand.x));
  hand.xz=turn(arm.x*forearm)*hand.xz;
  hand.xy=turn((arm.x*.46-.17*body.w)*forearm)*hand.xy;
  hand.xy=turn(arm.z)*(hand.xy+vec2(30.,255.))-vec2(30.,255.);
  p=mix(p,hand+vec3(576.,667.,60.),right);
  // Digər əl bel səviyyəsində qalır, vurğuda azca qalxır.
  float left=(1.-smoothstep(325.,440.,x))*smoothstep(500.,640.,y)*(1.-smoothstep(718.,811.,y));
  p.y-=left*body.w*14.;
  p.x+=left*body.w*6.;
  p.y-=body.y*(1.-smoothstep(400.,780.,y));
  p.x+=body.x*lift;
  gl_Position=vec4((p.x-460.)/550.,(900.-p.y)/900.,-p.z/800.,1.);
}`;
const pixel = `
precision mediump float;
varying vec2 uv;
uniform sampler2D skin;
void main() { gl_FragColor=texture2D(skin,uv); if(gl_FragColor.a<.01)discard; }
`;

// SARA-nın hərf vaxtlarından dodaq pozası. Sükutda dodaqlar bağlanır.
const pulse = (d, width) => Math.exp(-(d*d)/(width*width));
export function pose(t, { lips, cues }) {
  const ms = t*1000, { sin } = Math;
  let open=0, round=0, closed=0, beat=0;
  for (const [at,ch] of lips) {
    const d=ms-at;
    if (d < -900) break;
    if (d > 900) continue;
    if ("mbp".includes(ch)) closed=Math.max(closed,pulse(d,45));
    else {
      const o="aeə".includes(ch) ? 1 : "ouöü".includes(ch) ? .77 : .48;
      open=Math.max(open,pulse(d,65)*o);
      if ("ouöüşç".includes(ch)) round=Math.max(round,pulse(d,80));
      if(o===1) beat=Math.max(beat,pulse(d-80,180));
    }
  }
  let emphasis=0, screen=0, nod=0;
  for (const [i,[at,line]] of cues.entries()) {
    const d=ms-at;
    if(d < -1800 || d>16000) continue;
    const news=line.toLocaleLowerCase("az");
    const serious=/həlak|ölüb|xəsarət|faciə|qəza|vəfat/.test(news);
    const show=/görüntü|kadr|video|foto|şəkil|xəritə|görünür/.test(news);
    const number=line.search(/\d/);
    const span=(cues[i+1]?.[0] ?? lips.at(-1)?.[0] ?? at)-at;
    const accent=number<0 ? 580 : span*number/line.length;
    emphasis+=pulse(d-accent,435)*(serious?.24:number<0?.62:1);
    screen+=pulse(d-1120,870)*(serious?.12:show?1:i===0?.76:.28);
    nod+=pulse(d-300,230)-.45*pulse(d-660,310);
  }
  const blink=pulse((t+1.23)%3.97-3.23,.066)+pulse((t+.31)%7.43-4.78,.072);
  return [
    [-11+17*open*(1-closed),round,Math.min(1,blink),.155*screen+.032*sin(t*1.71)],
    [17*sin(t*1.16)+5*sin(t*2.25),4*sin(t*1.92),.065*nod+.036*emphasis+.022*sin(t*2.37),emphasis+.23*beat],
    [.60-.56*screen-.16*emphasis+.05*sin(t*3.1),-.18*emphasis+.074*sin(t*3.4),.05*emphasis-.058*screen]
  ];
}

export function presenter(canvas, image, timing) {
  const gl=canvas.getContext("webgl",{alpha:true,antialias:true, preserveDrawingBuffer:true});
  if (!gl) throw Error("WebGL");
  const program=gl.createProgram();
  for (const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,pixel]]) {
    const shader=gl.createShader(type);
    gl.shaderSource(shader,src);
    gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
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
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(points),gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW);
  const loc=gl.getAttribLocation(program,"point");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
  const [face,body,arm]=["face","body","arm"].map(name=>gl.getUniformLocation(program,name));
  return {
    draw(t) {
      const [f,b,a]=pose(t,timing);
      gl.uniform4fv(face,f); gl.uniform4fv(body,b); gl.uniform3fv(arm,a);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0);
    },
    stop() { gl.getExtension("WEBGL_lose_context")?.loseContext(); }
  };
}
