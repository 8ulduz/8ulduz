import numpy as np
M=np.load("M.npy").astype(float)[:212]; N=212; P=np.array([[252,364],[331,364],[331,466],[252,466],[290,440]],float)
pt=lambda M:np.einsum('nij,kj->nki',M,np.c_[P,np.ones(5)]); q=pt(M); h=np.linalg.norm(q[:,3]-q[:,0],axis=1)/102; w=np.linalg.norm(q[:,1]-q[:,0],axis=1)/79; r=h/w
md=np.array([np.median(r[max(0,i-12):i+13]) for i in range(N)]); bad=np.abs(r-md)>.035; bad=np.convolve(bad,np.ones(5),"same")>0
print("nisbət",r.min().round(3),r.max().round(3)); B=np.where(bad)[0]; print("pis",B.tolist())
g=np.where(~bad)[0]; X=M.reshape(N,6).copy()
S=np.load("M2.npy").astype(float)[:212].reshape(N,6); Df=X-S
for c in range(6): X[bad,c]=S[bad,c]+np.interp(B,g,Df[g,c])
X=X.reshape(N,2,3); d=np.linalg.norm(pt(X)[:,4]-q[:,4],axis=1); print("düzəliş px",d[bad].round(1).tolist())
F=np.load("M.npy"); F[:212]=X; np.save("M3.npy",F.astype(np.float32))
per=2*N-2; T=[i for i in range(477) if bad[(i%per) if i%per<N else per-i%per]]; print(len(T)); open("siyahi.txt","w").write(" ".join(map(str,T)))
import cv2
o=[]
for i in (23,27,31,33,35,39,64,68,115,117,118,119,121,124,157,176,177,180):
    f=cv2.imread(f"k/{i+1:03d}.png"); a=pt(X[i:i+1])[0]; cv2.polylines(f,[a[:4].astype(np.int32)],True,(0,255,0),1); cv2.polylines(f,[q[i,:4].astype(np.int32)],True,(0,0,255),1); cv2.circle(f,tuple(a[4].astype(int)),1,(255,0,0),-1); cv2.putText(f,str(i),(220,360),0,.4,(0,0,0),1); o.append(cv2.resize(f[345:485,215:370],(310,280)))
cv2.imwrite("m3.png",np.vstack([np.hstack(o[r*6:r*6+6]) for r in range(3)]))
