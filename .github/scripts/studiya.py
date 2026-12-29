"""8ulduz studiyası. Yalnız yerli SARA (CPU). Giriş təsdiqlənmiş mətnlərdir."""
import base64
import json
import os
from pathlib import Path
import subprocess
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "ses-server"))
import az_text

REVISION = "8541c9d2a2ab8993d4fefaf9718038f95c95c8d8"
LIMIT = 40


def voice():
    import numpy as np
    import torch
    from transformers import AutoTokenizer, VitsModel

    torch.set_num_threads(min(3, os.cpu_count() or 1))
    opts = {"revision": REVISION, "local_files_only": True}
    model = os.environ.get("SES_MODEL", "BHOSAI/SARA_TTS")
    tok = AutoTokenizer.from_pretrained(model, **opts)
    vits = az_text.tune(VitsModel.from_pretrained(model, **opts).eval())
    rate = vits.config.sampling_rate

    # VITS-in məhz bu oxunuşda hər işarəyə ayırdığı kadr sayı, boşluqlar daxil.
    durations = []

    def timing(_layer, _args, output):
        durations[:] = torch.ceil(torch.exp(output[0, 0]) / vits.speaking_rate).tolist()

    vits.duration_predictor.register_forward_hook(timing)

    @torch.inference_mode()
    def speak(phrase):
        ids = tok(phrase, return_tensors="pt")
        waveform = vits(**ids).waveform[0].numpy()
        tokens = tok.convert_ids_to_tokens(ids.input_ids[0])
        step = len(waveform) / sum(durations)
        at = 0
        marks = []
        for letter, frames in zip(tokens, durations, strict=True):
            if letter in "aıoueəiöümbpfvşç" and frames:
                marks.append((round((at + frames / 2) * step), letter))
            at += frames
        return (np.clip(waveform, -1, 1) * 32767).astype("<i2").tobytes(), marks

    return rate, speak


def record(sentences, rate, speak):
    pcm = bytearray()
    cues, lips = [], []
    for sentence in sentences:
        segment = bytearray()
        marks = []
        start = len(pcm) // 2
        for phrase, pause in az_text.phrases(sentence):
            wave, times = speak(phrase)
            offset = start + len(segment) // 2
            marks.extend([round((offset + pos) * 1000 / rate), ch] for pos, ch in times)
            segment.extend(wave)
            segment.extend(bytes(2 * int(rate * pause)))
        if not segment or len(pcm) + len(segment) > LIMIT * rate * 2:
            break
        pcm.extend(segment)
        lips.extend(marks)
        cues.append([round(start * 1000 / rate), sentence])
    if not pcm:
        return None
    mp3 = subprocess.run(["ffmpeg", "-v", "error", "-f", "s16le", "-ar", str(rate), "-ac", "1",
                          "-i", "-", "-b:a", "48k", "-f", "mp3", "-"], input=pcm,
                         check=True, stdout=subprocess.PIPE, timeout=10).stdout
    return dict(audio=base64.b64encode(mp3).decode(), cues=cues, lips=lips)


if __name__ == "__main__":
    if sys.argv[1:] == ["--install"]:
        from huggingface_hub import snapshot_download
        snapshot_download("BHOSAI/SARA_TTS", revision=REVISION, allow_patterns=["*.json", "*.safetensors"])
        sys.exit(0)
    rate, speak = voice()
    for sentences in json.load(sys.stdin):
        try:
            result = record(sentences, rate, speak)
        except Exception as exc:
            print(type(exc).__name__, file=sys.stderr)
            result = None
        print(json.dumps(result, ensure_ascii=False, separators=(",", ":")), flush=True)
