# Bir dəfəlik: nümunə video -> aparici.npz (kadr hərəkəti, ağız əlamətləri, səs əlamətləri)
import cv2,numpy as np,glob,subprocess
from muherrik import mfcc
fr=[cv2.imread(f) for f in sorted(glob.glob("k/*.png"))]; N=len(fr); M=np.load("M.npy")
g=[cv2.cvtColor(x[0:262],cv2.COLOR_BGR2GRAY).astype(np.float32) for x in fr]
B=[np.eye(2,3,dtype=np.float32)]
for i in range(1,N):
    try: _,w=cv2.findTransformECC(g[0],g[i],B[-1].copy(),cv2.MOTION_AFFINE,(3,40,1e-5),None,5)
    except cv2.error: w=B[-1]
    B.append(w)
al=[cv2.warpAffine(f,M[i],(608,1080),flags=cv2.INTER_LINEAR|cv2.WARP_INVERSE_MAP) for i,f in enumerate(fr)]
mo=np.array([cv2.resize(a[422:462,268:326],(29,20),interpolation=cv2.INTER_AREA).astype(np.float32).ravel() for a in al])
pcm=np.frombuffer(subprocess.run("ffmpeg -v error -i aparici.mp4 -f s16le -ac 1 -ar 16000 -".split(),capture_output=True).stdout,np.int16)
ft,en=mfcc(pcm,N)
np.savez_compressed("aparici.npz",M=M,B=np.array(B),agiz=mo.astype(np.uint8),ft=ft,en=en)
# açıqlıq ~ dodaq arası qaranlıq; səs ilə uyğunluq (gecikmə yoxlaması)
o=np.array([(a[432:450,280:314].min(axis=2)<70).mean() for a in al])
for l in range(-4,5): print(l,round(float(np.corrcoef(o[5:-5],np.roll(en,l)[5:-5])[0,1]),3))
