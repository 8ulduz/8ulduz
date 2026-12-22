import numpy as np,cv2,glob
M=np.load("M.npy").astype(float); N=len(M); P=np.array([[252,364],[331,364],[331,466],[252,466],[290,440]],float)
q=np.einsum('nij,kj->nki',M,np.c_[P,np.ones(5)])  # kadrda nöqtələr
w=np.linalg.norm(q[:,1]-q[:,0],axis=1)/79; h=np.linalg.norm(q[:,3]-q[:,0],axis=1)/102; a=np.degrees(np.arctan2(q[:,1,1]-q[:,0,1],q[:,1,0]-q[:,0,0])); b=np.degrees(np.arctan2(-(q[:,3,0]-q[:,0,0]),q[:,3,1]-q[:,0,1]))
print("en",w.min().round(3),w.max().round(3),"hünd",h.min().round(3),h.max().round(3),"meyl",a.min().round(1),a.max().round(1),"skew",np.abs(a-b).max().round(1))
for i in range(214,236,2): print(i,w[i].round(3),h[i].round(3),a[i].round(1),b[i].round(1),q[i,4].round(1))
# Lucas-Kanade: burun, qulaq, saç xətti, çənə bucağı nöqtələri; qırpılan göz və ağız kənarda. Kadrdan istinada oxşarlıq (4 dərəcə).
G=[cv2.imread(f,0) for f in sorted(glob.glob("k/*.png"))]; R=60; m=np.zeros_like(G[0]); 
cv2.ellipse(m,(291,405),(46,62),0,0,360,255,-1); m[425:]=0; m[386:404,258:326]=0
p0=cv2.goodFeaturesToTrack(G[R],90,.01,4,mask=m); S=[None]*N
L=dict(winSize=(21,21),maxLevel=3,criteria=(3,40,.005))
for i in range(N):
    g=(M[i]@np.c_[p0[:,0],np.ones(len(p0))].T).T.astype(np.float32)[:,None]
    p1,s,_=cv2.calcOpticalFlowPyrLK(G[R],G[i],p0,g.copy(),flags=cv2.OPTFLOW_USE_INITIAL_FLOW,**L); p2,s2,_=cv2.calcOpticalFlowPyrLK(G[i],G[R],p1,p0.copy(),flags=cv2.OPTFLOW_USE_INITIAL_FLOW,**L)
    ok=(s[:,0]&s2[:,0]).astype(bool)&(np.linalg.norm(p2-p0,axis=2)[:,0]<.8); A,inl=cv2.estimateAffinePartial2D(p0[ok],p1[ok],ransacReprojThreshold=1.2); S[i]=A
S=np.array(S); k=np.exp(-.5*(np.arange(-3,4)/1.1)**2); k/=k.sum(); E=np.pad(S,((3,3),(0,0),(0,0)),mode="edge"); S=sum(k[j]*E[j:j+N] for j in range(7))
qs=np.einsum('nij,kj->nki',S,np.c_[P,np.ones(5)]); d=np.linalg.norm(qs[:,4]-q[:,4],axis=1); print("ağız yerinin fərqi: orta",d.mean().round(2),"ən çox",d.max().round(2),"kadr",np.argsort(-d)[:15]); sc=np.hypot(S[:,0,0],S[:,1,0]); print("miqyas",sc.min().round(3),sc.max().round(3))
np.save("M2.npy",S.astype(np.float32))
o=[]
for i in list(range(0,239,12))+[222,224,226,228]:
    f=cv2.imread(f"k/{i+1:03d}.png"); c=qs[i,:4].astype(np.int32); cv2.polylines(f,[c],True,(0,255,0),1); cv2.polylines(f,[q[i,:4].astype(np.int32)],True,(0,0,255),1); cv2.circle(f,tuple(qs[i,4].astype(int)),1,(255,0,0),-1); o.append(cv2.resize(f[345:485,215:370],(310,280)))
cv2.imwrite("m2.png",np.vstack([np.hstack(o[r*6:r*6+6]) for r in range(4)]))
