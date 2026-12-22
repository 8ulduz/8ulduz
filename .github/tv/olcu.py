import subprocess,numpy as np,asyncio,os
T="Sabahınız xeyir, hörmətli izləyicilər! Sizə 8ulduz.az xəbərlərini təqdim edirik. Bu gün Bakıda hava şəraiti yaxşılaşır, sabah isə bəzi rayonlarda yağış gözlənilir."
def pcm(f): return np.frombuffer(subprocess.run(["ffmpeg","-v","error","-i",f,"-f","s16le","-ac","1","-ar","16000","-"],capture_output=True).stdout,np.int16).astype(np.float32)/32768
def f0(x):
    F=[]
    for i in range(0,len(x)-1024,160):
        w=x[i:i+1024]*np.hanning(1024)
        if np.sqrt((w**2).mean())<.02: F.append(0); continue
        a=np.fft.irfft(np.abs(np.fft.rfft(w,4096))**2)[:400]; k=a[40:267].argmax()+40; F.append(16000/k if a[k]>.45*a[0] else 0)
    return np.array(F)
def mel(x):
    n=512; f=np.stack([x[i:i+n]*np.hanning(n) for i in range(0,len(x)-n,160)]); P=np.abs(np.fft.rfft(f))**2
    e=np.floor(513*(700*(10**(np.linspace(0,2595*np.log10(1+7000/700),42)/2595)-1))/16000).astype(int); M=np.stack([P[:,e[i]:max(e[i+2],e[i]+1)].mean(1) for i in range(40)],1); return np.log(M+1e-7)
def dtw(a,b):
    a=(a-a.mean(0))/a.std(0); b=(b-b.mean(0))/b.std(0); D=np.sqrt(((a[:,None]-b[None])**2).mean(2)); C=np.full((len(a)+1,len(b)+1),1e9); C[0,0]=0
    for i in range(len(a)):
        for j in range(len(b)): C[i+1,j+1]=D[i,j]+min(C[i,j],C[i,j+1],C[i+1,j])
    return C[-1,-1]/(len(a)+len(b))
def kes(x):
    e=np.where(np.abs(x)>.02)[0]; return x[e[0]:e[-1]]
