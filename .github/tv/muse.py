# MuseTalk 1.5 (MIT): aparıcının alt üzünü səsə görə yenidən çəkir. CPU-da işləyir; üzün yeri aparici M.npy-dən (sabit çərçivə).
import sys,json,math,time,cv2,numpy as np,torch,librosa,glob
from diffusers import UNet2DConditionModel,AutoencoderKL
from transformers import WhisperModel,AutoFeatureExtractor
from huggingface_hub import hf_hub_download
ses,k,n,out=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]),sys.argv[4]; torch.set_grad_enabled(False)
R="TMElyralab/MuseTalk"; un=UNet2DConditionModel(**{a:b for a,b in json.load(open(hf_hub_download(R,"musetalkV15/musetalk.json"))).items() if a[0]!="_"})
un.load_state_dict(torch.load(hf_hub_download(R,"musetalkV15/unet.pth"),map_location="cpu")); un.eval()
vae=AutoencoderKL.from_pretrained("stabilityai/sd-vae-ft-mse").eval(); sf=vae.config.scaling_factor
wh=WhisperModel.from_pretrained("openai/whisper-tiny").eval(); fe=AutoFeatureExtractor.from_pretrained("openai/whisper-tiny")
y,_=librosa.load(ses,sr=16000); T=int(len(y)/16000*25)
h=torch.cat([torch.stack(wh.encoder(fe(y[i:i+480000],return_tensors="pt",sampling_rate=16000).input_features,output_hidden_states=True).hidden_states,2) for i in range(0,len(y),480000)],1)[:,:int(len(y)/16000*50)]
h=torch.cat([torch.zeros_like(h[:,:4]),h,torch.zeros_like(h[:,:12])],1); A=torch.stack([h[0,2*i:2*i+10] for i in range(T)]).reshape(T,50,384)
p=torch.arange(50).float()[:,None]*torch.exp(torch.arange(0,384,2).float()*(-math.log(10000.)/384)); pe=torch.zeros(50,384); pe[:,0::2]=p.sin(); pe[:,1::2]=p.cos(); A=A+pe
M=np.load("M.npy"); c=cv2.VideoCapture("aparici.mp4"); fr=[]
while True:
    ok,f=c.read()
    if not ok: break
    fr.append(f)
N=min(len(fr),212)   # 212-dən sonra baş aşağı əyilir, model ağzı əyri çəkir
X0,Y0,X1,Y1=252,364,331,466   # istinad kadrında üz çərçivəsi; ortası burun, altı çənə
S=np.array([[(X1-X0)/256,0,X0],[0,(Y1-Y0)/256,Y0],[0,0,1.]])
q=np.array([(257,417),(327,417),(325,436),(316,449),(303,458),(290,460),(277,458),(264,449),(256,436)],np.float32); q=((q-[X0,Y0])/[(X1-X0)/256,(Y1-Y0)/256]).astype(np.int32)
ms=np.zeros((256,256),np.float32); cv2.fillPoly(ms,[q],1); ms=cv2.GaussianBlur(ms,(0,0),9)
# Nümunə üz hər kadrda eynidir və ağzı bağlıdır: kadrın öz üzü verilsə, köhnə sözün ağzı sızır, fasilədə ağız açıq qalır.
REF=126; IR=1   # IR: səs bir kadr qabaq verilir, ağız gecikməsin
nrm=lambda im:torch.from_numpy(im[...,::-1].copy()).permute(2,0,1)[None].float()/127.5-1
enc=lambda t:vae.encode(t).latent_dist.mode()*sf
a,b=T*k//n,T*(k+1)//n; t0=time.time()
bf="avx512_bf16" in open("/proc/cpuinfo").read(); print("bf16",bf)
with torch.autocast("cpu",dtype=torch.bfloat16,enabled=bf):
    er=enc(nrm(cv2.warpAffine(fr[REF],(np.vstack([M[REF],[0,0,1]])@S)[:2],(256,256),flags=cv2.INTER_CUBIC|cv2.WARP_INVERSE_MAP)))
    for i in range(a,b):
        z=i%(2*N-2); z=z if z<N else 2*N-2-z; W=np.vstack([M[z],[0,0,1]])@S
        f=fr[z].copy(); cr=cv2.warpAffine(f,W[:2],(256,256),flags=cv2.INTER_CUBIC|cv2.WARP_INVERSE_MAP); m=nrm(cr); m[:,:,128:]=-1
        l=torch.cat([enc(m),er],1); g=vae.decode(un(l,torch.tensor([0]),encoder_hidden_states=A[min(i+IR,T-1)][None]).sample/sf).sample
        g=((g[0].float()/2+.5).clamp(0,1)*255).permute(1,2,0).numpy()[...,::-1].copy()
        w=(608,1080); G=cv2.warpAffine(g,W[:2],w,flags=cv2.INTER_AREA); mm=cv2.warpAffine(ms,W[:2],w)[...,None]
        cv2.imwrite(f"{out}/{i:05d}.png",np.clip(f*(1-mm)+G*mm,0,255).astype(np.uint8)); cv2.imwrite(f"{out}/uz-{i:05d}.jpg",g)
print(f"{b-a} kadr, {(time.time()-t0)/(b-a):.2f} s/kadr")
