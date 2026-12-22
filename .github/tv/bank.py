# Nümunədən ağız bankı: baş hərəkəti (ECC), ağız kadrları, səs əlamətləri
import cv2,numpy as np,subprocess,glob,sys
F=sorted(glob.glob("k/*.png")); fr=[cv2.imread(f) for f in F]; N=len(fr)
g=[cv2.GaussianBlur(cv2.cvtColor(x,cv2.COLOR_BGR2GRAY),(3,3),0).astype(np.float32) for x in fr]
R=60  # istinad kadrı
x0,y0,x1,y1=242,372,346,424   # qaş-burun
X,Y=200,340; T=np.array([[1,0,X],[0,1,Y],[0,0,1.]]); Ti=np.linalg.inv(T)
gc=[x[Y:480,X:390] for x in g]; m=np.zeros(gc[0].shape,np.uint8); m[y0-Y:y1-Y,x0-X:x1-X]=255
M=[None]*N
def ecc(i,init):
    try: cc,w=cv2.findTransformECC(gc[R],gc[i],init.copy(),cv2.MOTION_AFFINE,(3,60,1e-5),m,5); return cc,w
    except cv2.error: return 0,init
M[R]=np.eye(2,3,dtype=np.float32); cc=[1]*N
for rng in (range(R+1,N),range(R-1,-1,-1)):
    prev=M[R]
    for i in rng: cc[i],M[i]=ecc(i,prev); prev=M[i]
M=np.array([(T@np.vstack([a,[0,0,1]])@Ti)[:2] for a in M],np.float32); print("ecc min/median",min(cc),np.median(cc))
np.save("M.npy",M)
al=[cv2.warpAffine(f,M[i],(608,1080),flags=cv2.INTER_CUBIC|cv2.WARP_INVERSE_MAP) for i,f in enumerate(fr)]
s=np.vstack([np.hstack([cv2.resize(al[i][350:480,230:360],(200,200)) for i in range(r*10*2,r*10*2+20,2)]) for r in range(0,11)])
cv2.imwrite("hiza.png",s)
