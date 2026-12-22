const fs=require("fs");const b=f=>fs.readFileSync(f).toString("base64");const C=[];const md=s=>C.push({cell_type:"markdown",metadata:{},source:s}),py=s=>C.push({cell_type:"code",metadata:{trusted:true},execution_count:null,outputs:[],source:s});
md(`# 8ulduz TV: canlı hərəkət sınağı
**Başlamazdan əvvəl** sağdakı *Settings* bölməsində: Accelerator → **GPU T4 x2**, Internet → **On**.
Sonra yuxarıda **Save Version → Save & Run All (Commit)** seçin. Səhifəni bağlamaq olar, iş Kaggle-da davam edir.
Hazır olanda versiyanın **Output** bölməsində \`8ulduz-1.mp4\` (6 saniyə) və \`8ulduz-2.mp4\` (19 saniyə) olacaq.`);
py(`import os,sys,subprocess,time,json,base64,shutil,urllib.request
SINAQ=os.environ.get("SINAQ")=="1"            # GitHub-da yalnız quruluşun yoxlanması, modelsiz
KOK=os.environ.get("KOK","/kaggle/temp"); CIX=os.environ.get("CIX","/kaggle/working"); UI=f"{KOK}/ComfyUI"; os.makedirs(KOK,exist_ok=True); os.makedirs(CIX,exist_ok=True)
def sh(c): print("$",c[:160]); subprocess.run(c,shell=True,check=True)
if not SINAQ:
    g=subprocess.run("nvidia-smi --query-gpu=name,memory.total --format=csv,noheader",shell=True,capture_output=True,text=True).stdout.strip(); print(g or "GPU yoxdur")
    if not g: raise SystemExit("Settings bölməsində Accelerator: GPU T4 x2 seçin və yenidən başladın.")
if not os.path.exists(UI):
    sh(f"git clone -q --depth 1 -b v0.49.0 https://github.com/comfyanonymous/ComfyUI {UI}")
    W=f"{UI}/custom_nodes/ComfyUI-WanVideoWrapper"; sh(f"git clone -q https://github.com/kijai/ComfyUI-WanVideoWrapper {W} && git -C {W} checkout -q a7439db30bed0c5b5fa437d77ae8a7bb220dfd00")
    sh(f"grep -v -i -E '^(torch|torchvision|torchaudio)([^a-z]|$)' {UI}/requirements.txt > {KOK}/r.txt; {sys.executable} -m pip install -q -r {KOK}/r.txt -r {W}/requirements.txt huggingface_hub")`);
py(`# Modellər (təxminən 22 GB)
F=[("city96/Wan2.1-I2V-14B-480P-gguf","wan2.1-i2v-14b-480p-Q4_K_M.gguf","diffusion_models"),("Kijai/WanVideo_comfy_GGUF","InfiniteTalk/Wan2_1-InfiniteTalk_Single_Q4_K_M.gguf","diffusion_models"),
("Kijai/WanVideo_comfy","Lightx2v/lightx2v_I2V_14B_480p_cfg_step_distill_rank64_bf16.safetensors","loras"),("Kijai/WanVideo_comfy","Wan2_1_VAE_fp32.safetensors","vae"),
("Kijai/WanVideo_comfy","umt5-xxl-enc-fp8_e4m3fn.safetensors","text_encoders"),("Comfy-Org/Wan_2.1_ComfyUI_repackaged","split_files/clip_vision/clip_vision_h.safetensors","clip_vision")]
for r,f,d in F:
    q=f"{UI}/models/{d}/{os.path.basename(f)}"; os.makedirs(os.path.dirname(q),exist_ok=True)
    if os.path.exists(q): continue
    if SINAQ:
        from huggingface_hub import HfApi; assert HfApi().file_exists(r,f),f; open(q,"w").close(); continue
    from huggingface_hub import hf_hub_download; t=time.time(); p=hf_hub_download(r,f,local_dir=f"{KOK}/hf"); shutil.move(p,q); print(os.path.basename(f),round(os.path.getsize(q)/1e9,2),"GB",round(time.time()-t),"s")`);
py(`# Aparıcının şəkli və səs
SEKIL="${b("ist.jpg")}"
SES="${b("alg.mp3")}"
os.makedirs(f"{UI}/input",exist_ok=True); open(f"{UI}/input/aparici.jpg","wb").write(base64.b64decode(SEKIL)); open(f"{UI}/input/tam.mp3","wb").write(base64.b64decode(SES))
sh(f"ffmpeg -v error -y -i {UI}/input/tam.mp3 -ar 48000 {UI}/input/ses2.wav && ffmpeg -v error -y -i {UI}/input/tam.mp3 -t 6.2 -ar 48000 {UI}/input/ses1.wav")`);
py(`# ComfyUI-ni işə salırıq
log=open(f"{CIX}/jurnal.txt","w"); srv=subprocess.Popen([sys.executable,"main.py","--port","8188","--disable-auto-launch"]+(["--cpu"] if SINAQ else []),cwd=UI,stdout=log,stderr=subprocess.STDOUT)
U="http://127.0.0.1:8188"
def al(p,d=None): return json.load(urllib.request.urlopen(urllib.request.Request(U+p,json.dumps(d).encode() if d is not None else None,{"Content-Type":"application/json"}),timeout=60))
def son(n=40): return "".join(open(f"{CIX}/jurnal.txt",errors="replace").readlines()[-n:])
for _ in range(150):
    if srv.poll() is not None: print(son(80)); raise SystemExit("ComfyUI açılmadı")
    try: INFO=al("/object_info"); break
    except OSError: time.sleep(2)
print(len(INFO),"node"); assert "WanVideoSampler" in INFO and "WanVideoImageToVideoMultiTalk" in INFO,son(80)`);
py(`METN=("A male TV news anchor in a dark blue suit sits at a studio desk and speaks to the camera. Natural live broadcast behaviour: small head nods on stressed words, "
"subtle eyebrow movement, natural blinking, relaxed shoulders with visible breathing, occasional calm hand gestures above the desk, hands return to the desk in pauses, lips closed in pauses. Static camera, sharp realistic footage.")
MENFI="bright tones, overexposed, blurred details, subtitles, worst quality, low quality, ugly, extra fingers, poorly drawn hands, deformed, disfigured, camera movement, zoom, exaggerated mouth, singing, looking away"
def qraf(ses,kadr,ad,addim=4,seed=8):
    G={"vae":("WanVideoVAELoader",dict(model_name="Wan2_1_VAE_fp32.safetensors",precision="fp32")),
    "clip":("CLIPVisionLoader",dict(clip_name="clip_vision_h.safetensors")),"img":("LoadImage",dict(image="aparici.jpg")),"aud":("LoadAudio",dict(audio=ses)),
    "ce":("WanVideoClipVisionEncode",dict(clip_vision=["clip",0],image_1=["img",0])),
    "w2v":("DownloadAndLoadWav2VecModel",dict(model="TencentGameMate/chinese-wav2vec2-base",base_precision="fp16",load_device="main_device")),
    "ae":("MultiTalkWav2VecEmbeds",dict(wav2vec_model=["w2v",0],audio_1=["aud",0],num_frames=kadr,fps=25.0,audio_scale=1.0,audio_cfg_scale=1.0,multi_audio_type="para",normalize_loudness=True)),
    "txt":("WanVideoTextEncodeCached",dict(model_name="umt5-xxl-enc-fp8_e4m3fn.safetensors",precision="bf16",quantization="fp8_e4m3fn",positive_prompt=METN,negative_prompt=MENFI,use_disk_cache=True,device="gpu")),
    "lora":("WanVideoLoraSelect",dict(lora="lightx2v_I2V_14B_480p_cfg_step_distill_rank64_bf16.safetensors",strength=1.0,merge_loras=False)),
    "bs":("WanVideoBlockSwap",dict(blocks_to_swap=30,offload_img_emb=True,offload_txt_emb=True,use_non_blocking=False)),
    "mt":("MultiTalkModelLoader",dict(model="Wan2_1-InfiniteTalk_Single_Q4_K_M.gguf")),
    "m":("WanVideoModelLoader",dict(model="wan2.1-i2v-14b-480p-Q4_K_M.gguf",base_precision="fp16",quantization="disabled",load_device="offload_device",attention_mode="sdpa",block_swap_args=["bs",0],lora=["lora",0],multitalk_model=["mt",0])),
    "i2v":("WanVideoImageToVideoMultiTalk",dict(vae=["vae",0],width=640,height=640,frame_window_size=81,motion_frame=9,force_offload=True,colormatch="disabled",start_image=["img",0],tiled_vae=False,clip_embeds=["ce",0],mode="infinitetalk",output_path="")),
    "s":("WanVideoSampler",dict(model=["m",0],image_embeds=["i2v",0],steps=addim,cfg=1.0,shift=11.0,seed=seed,force_offload=True,scheduler="dpm++_sde",riflex_freq_index=0,text_embeds=["txt",0],multitalk_embeds=["ae",0])),
    "p":("WanVideoPassImagesFromSamples",dict(samples=["s",0])),"o":("SaveImage",dict(images=["p",0],filename_prefix=f"{ad}/k"))}
    P={}
    for k,(c,v) in G.items():
        for n,x in INFO[c]["input"].get("required",{}).items():   # yazılmayan məcburi sahələr: öz standart qiyməti
            if n not in v and len(x)>1 and isinstance(x[1],dict) and "default" in x[1]: v[n]=x[1]["default"]
        P[k]={"class_type":c,"inputs":v}
    return P
def isle(ses,san,ad):
    n=int(san*25); t=time.time()
    try: r=al("/prompt",{"prompt":qraf(ses,n,ad)})
    except urllib.error.HTTPError as e: print(e.read().decode()[:3000]); raise SystemExit("qraf qəbul olunmadı")
    i=r["prompt_id"]; print(ad,"başladı",r.get("node_errors")); 
    if SINAQ: return
    while True:
        time.sleep(15); h=al(f"/history/{i}").get(i)
        if srv.poll() is not None: print(son(80)); raise SystemExit("ComfyUI dayandı (yəqin yaddaş çatmadı)")
        if h: break
    if h["status"].get("status_str")!="success": print(son(80)); raise SystemExit("xəta")
    sh(f"ffmpeg -v error -y -framerate 25 -start_number 1 -i {UI}/output/{ad}/k_%05d_.png -i {UI}/input/{ses} -c:v libx264 -crf 14 -preset slow -pix_fmt yuv420p -c:a aac -b:a 160k -shortest {CIX}/{ad}.mp4")
    print(f"{ad}.mp4 hazırdır: {san} s video, {(time.time()-t)/60:.1f} dəqiqə")
isle("ses1.wav",6.2,"8ulduz-1")`);
py(`isle("ses2.wav",19.2,"8ulduz-2")
if SINAQ: time.sleep(20); print(son(30))
srv.terminate()`);
fs.writeFileSync("8ulduz-canli-hereket.ipynb",JSON.stringify({nbformat:4,nbformat_minor:4,metadata:{kernelspec:{name:"python3",display_name:"Python 3",language:"python"},language_info:{name:"python"},kaggle:{accelerator:"nvidiaTeslaT4",isInternetEnabled:true,isGpuEnabled:true,language:"python",sourceType:"notebook",dataSources:[]}},cells:C.map(c=>({...c,source:c.source.split(/(?<=\n)/)}))}));
fs.writeFileSync("sinaq.py",C.filter(c=>c.cell_type=="code").map(c=>c.source).join("\n"));
