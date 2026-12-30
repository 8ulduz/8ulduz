// Aparıcının sağ və sol qolları. Koordinatlar kameraya görədir, +y aşağı, +z önə.
// Bucaqlar radianla, sümük uzunluqları 1774 vahidlik boy ölçüsündə verilir.
const {sin,cos,PI}=Math;
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const add=(a,b,k=1)=>[a[0]+k*b[0],a[1]+k*b[1],a[2]+k*b[2]];
const unit=a=>{const k=Math.hypot(...a)||1;return [a[0]/k,a[1]/k,a[2]/k];};
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const ray=(yaw,pitch)=>[sin(yaw)*cos(pitch),-sin(pitch),cos(yaw)*cos(pitch)];
const sides=16;
const circle=Array.from({length:sides},(_,i)=>[cos(2*PI*i/sides),sin(2*PI*i/sides)]);

// Sinənin dönüşü dirsəyin hündürlüyünü və çiyinin kameraya məsafəsini də dəyişir.
export function joints(side,channels) {
  const [,body,right,left,torso]=channels;
  const [az,elev,spread,twist,curl,bend,wristYaw=0]=side>0?right:left;
  const [yaw,roll]=torso;
  const x=side>0?159:-170;
  const shoulder=[380+body[0]+x*cos(yaw),407-body[1]+x*sin(roll),20-x*sin(yaw)];
  const elbow=add(shoulder,ray(side*spread,-1.29+.16*elev+.12*spread+(side>0?.06*(az+Math.hypot(az,.17)):0)),268);
  const wrist=add(elbow,ray(-side*az,elev),210);
  const forward=ray(-side*(az+wristYaw),bend+elev*.63);
  const down=ray(-side*(az+wristYaw),bend+elev*.63-PI/2);
  const across=add(add([0,0,0],down,cos(twist)),cross(forward,down),side*sin(twist));
  const palm=add([0,0,0],cross(forward,across),side);
  return {shoulder,elbow,wrist,forward,across,palm,curl};
}

// Tədricən daralan en kəsikləri. Hər halqa üçün səth normalı həndəsədən hesablanır.
// Eyni yaddaş hər kadrda yenidən istifadə olunur.
export function arms() {
  const floats=7, vertices=new Float32Array(6000*floats), indices=new Uint16Array(36000);
  let n=0, count=0;
  function tube(rows,ref) {
    let axis=ref;
    const start=n;
    for(let i=0;i<rows.length;i++) {
      const [p,width,height,light]=rows[i];
      const before=rows[Math.max(0,i-1)], after=rows[Math.min(rows.length-1,i+1)];
      const delta=sub(after[0],before[0]), along=unit(delta);
      const perp=unit(cross(along,axis));
      axis=cross(perp,along);
      const wSlope=(after[1]-before[1])/Math.max(1,Math.hypot(...delta));
      const hSlope=(after[2]-before[2])/Math.max(1,Math.hypot(...delta));
      for(let j=0;j<sides;j++) {
        const [c,s]=circle[j], off=n*floats;
        const taper=c*c*wSlope+s*s*hSlope;
        for(let k=0;k<3;k++){
          vertices[off+k]=p[k]+width*c*axis[k]+height*s*perp[k];
          vertices[off+3+k]=c*axis[k]+s*width/height*perp[k]-taper*along[k];
        }
        vertices[off+6]=light;
        if(i && n>start) {
          const next=j===sides-1?n-sides+1:n+1;
          indices[count++]=n-sides;indices[count++]=next-sides;indices[count++]=n;
          indices[count++]=n;indices[count++]=next-sides;indices[count++]=next;
        }
        n++;
      }
    }
  }

  function arm(side,pose) {
    const {shoulder,elbow,wrist,forward,across,palm,curl}=joints(side,pose);
    const up=unit(sub(shoulder,elbow)), fore=unit(sub(wrist,elbow));
    const hand=(x,y,z)=>add(add(add(wrist,forward,x),across,y),palm,z);
    // Qolun başlanğıcı paltarın qolunun içindədir. Dirsəyin xarici qövsü və
    // iç büküşü iki sümüyün ortaq kəsiyindən keçir.
    const outer=unit(add(up,fore));
    tube([
      [add(shoulder,up,-112),40,39,.65],
      [add(shoulder,up,-148),41,41,.81],
      [add(elbow,up,85),40,39,.95],
      [add(elbow,up,43),39,39,.98],
      [add(add(elbow,up,15),outer,-2),40,39,.97],
      [add(elbow,outer,4),43,39,.94],
      [add(elbow,fore,22),41,39,.96],
      [add(elbow,fore,58),39,37,1],
      [add(elbow,fore,105),35,33,1],
      [add(elbow,fore,157),29,27,1],
      [add(elbow,fore,193),26,23,.99],
      [hand(9,0,0),26,22,1],
      [hand(18,0,0),23,18,1]
    ],unit(cross(up,fore)));

    tube([
      [hand(-11,0,0),20,17,.96], [hand(0,0,0),25,21,1],
      [hand(24,-2,0),33,23,1.04], [hand(45,-1,1),39,21,1.04],
      [hand(67,0,0),39,16,1], [hand(78,-2,0),33,12,.99],
      [hand(83,-3,0),23,6,.96]
    ],across);
    // Dörd barmağın uzunluğu, arası, bükülməsi və oynaqları eyni deyil.
    for(const [i,len] of [71,78,72,58].entries()) {
      const lateral=(i-1.5)*18;
      const base=hand(66-(i===3?7:0),lateral,0);
      const bend=curl*(.74+i*.24);
      const finger=add(forward,across,(i-1.5)*(.072-.052*curl));
      const step=(p,l,a)=>add(add(p,finger,l*cos(a)),palm,l*sin(a));
      const a=step(base,len*.48,.14*bend), b=step(a,len*.30,.63*bend);
      const tip=step(b,len*.22,bend);
      const r=i===3?8.2:9.6;
      tube([[base,r,r+1,.94],[a,r,r,.99],[b,r*.85,r*.86,1.02],
        [tip,r*.75,r*.73,1.08],[step(tip,5,bend),r*.48,r*.48,1.09],
        [step(tip,7,bend),.5,.5,1.05]],across);
    }
    const spread=.90-.40*curl;
    tube([[hand(9,-14,1),12,13,1],[hand(25,-24,6),18,17,.99],
      [hand(43,-37*spread,16),15,14,.98],[hand(60,-56*spread,22),12,11,1.03],
      [hand(79,-66*spread,29),10,10,1.07],[hand(85,-69*spread,32),7,7,1.1],
      [hand(88,-70*spread,33),.8,.8,1.1]],palm);
  }
  return pose=>{
    n=0; count=0;
    arm(-1,pose); arm(1,pose);
    return {vertices:vertices.subarray(0,n*floats),indices:indices.subarray(0,count)};
  };
}
