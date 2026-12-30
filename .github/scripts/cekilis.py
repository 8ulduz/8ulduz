"""Bir dəfə çəkilmiş, istifadəsinə icazə verilən aparıcını studiya üçün hazırla."""
import argparse
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
import shutil

import cv2
import mediapipe as mp
import numpy as np

FPS, W, H = 25, 550, 900
SIZE = (366, 600)


def matte(frame, segmenter):
    if segmenter:
        rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
        probability = segmenter.process(rgb).segmentation_mask
        mask = np.clip((probability - .26) / .48, 0, 1)
        # Bircins divarda modelin saxladığı fon halqasını və barmaqlar
        # arasındakı boşluğu eyni sıranın iki kənarına görə dəqiqləşdir.
        edges = frame[:, [35, 42, 48, W-49, W-43, W-36]].astype(np.float32)
        background = np.median(edges, axis=1, keepdims=True)
        uniform = np.max(np.abs(edges-background), axis=(1, 2)) < 16
        diff = np.max(np.abs(frame.astype(np.float32)-background), axis=2)
        mask[uniform] *= np.clip((diff[uniform]-8) / 19, 0, 1)
    else:
        b, g, r = cv2.split(frame.astype(np.float32))
        mask = np.clip((55 - g + np.maximum(r, b)) / 43, 0, 1)
        frame[:, :, 1] = np.minimum(g, np.maximum(r, b) + 5)
    return cv2.GaussianBlur(mask, (5, 5), 1.1)


def mouth(frame, detector):
    # Tam boy kadrda üz kiçikdir. Yalnız başın yerləşdiyi yuxarı hissə.
    roi = frame[:265, 80:470]
    result = detector.process(cv2.cvtColor(roi, cv2.COLOR_BGR2RGB))
    if not result.multi_face_landmarks:
        return None
    points = result.multi_face_landmarks[0].landmark

    def xy(i):
        return np.array([80 + points[i].x * roi.shape[1], points[i].y * roi.shape[0]])

    eyes = xy(263) - xy(33)
    scale = np.linalg.norm(eyes)
    if scale < 15:
        return None
    # İki gözə görə bucağı saxla. Dodağın açıqlığı mərkəzi oynatmasın.
    pos = (xy(61) + xy(291)) / 2
    a = np.arctan2(eyes[1], eyes[0])
    width = np.linalg.norm(xy(61)-xy(291)) / scale
    gap = np.linalg.norm(xy(13)-xy(14)) / scale
    yaw = np.dot(xy(1) - (xy(33)+xy(263))/2, eyes) / (scale*scale)
    transform = cv2.getRotationMatrix2D(tuple(pos), np.degrees(a), 80/scale)
    transform[:, 2] += [48, 32] - pos
    patch = cv2.warpAffine(frame, transform, (96, 64))
    return [*pos, scale, a, yaw], gap, width, patch


def bank(faces, path):
    valid = [f for f in faces if f is not None]
    if len(valid) < len(faces)*.90:
        raise ValueError("Üz kadrların ən azı 90%-ində aydın görünməlidir.")
    gaps = np.array([f[1] for f in valid])
    low, high = np.percentile(gaps, [4, 96])
    if high-low < .026:
        raise ValueError("Dodaq hərəkəti seçilmir. Kameraya baxaraq aydın danışın.")
    narrow, normal = np.percentile([f[2] for f in valid], [8, 68])
    atlas = []
    for yaw in [-.19, 0, .19]:
        row = []
        for opening, rounded in [(0, False), (.36, False), (.68, False), (1, False), (.48, True)]:
            def cost(f):
                return (abs(f[1]-(low+(high-low)*opening))*4 +
                        abs(f[2]-(narrow if rounded else normal)) +
                        abs(f[0][4]-yaw)*1.5)
            row.append(min(valid, key=cost)[3])
        atlas.append(np.hstack(row))
    if not cv2.imwrite(str(path / "ses.webp"), np.vstack(atlas), [cv2.IMWRITE_WEBP_QUALITY, 96]):
        raise OSError("Dodaq kadrları yazılmadı.")
    return [[round(float(x), 4) for x in f[0]] if f else None for f in faces]


def prepare(args, path):
    ff = ["ffmpeg", "-nostdin", "-v", "error", "-protocol_whitelist", "file"]
    pad = "black" if args.plain else "0x00ff00"
    filters = f"fps={FPS},scale=-2:{H},pad=max(iw\\,{W}):ih:(ow-iw)/2:0:{pad},crop={W}:{H}"
    read = ff + ["-i", str(args.source.resolve()), "-t", "65", "-an", "-vf", filters,
                 "-f", "rawvideo", "-pix_fmt", "bgr24", "-"]
    write = ["ffmpeg", "-nostdin", "-v", "error", "-f", "rawvideo", "-pix_fmt", "bgr24",
             "-s", f"{2*SIZE[0]}x{SIZE[1]}", "-r", str(FPS), "-i", "-", "-an",
             "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "17", "-preset", "fast",
             "-g", "12", "-movflags", "+faststart", str(path / "kadr.mp4")]
    cv2.setNumThreads(1)
    faces = []
    with mp.solutions.face_mesh.FaceMesh(max_num_faces=1, min_detection_confidence=.4) as face, \
            subprocess.Popen(read, stdout=subprocess.PIPE) as src, \
            subprocess.Popen(write, stdin=subprocess.PIPE) as dst:
        segmenter = mp.solutions.selfie_segmentation.SelfieSegmentation() if args.plain else None
        try:
            while raw := src.stdout.read(W*H*3):
                frame = np.frombuffer(raw, np.uint8).reshape(H, W, 3).copy()
                faces.append(mouth(frame, face))
                mask = matte(frame, segmenter)
                rgb = cv2.resize(frame, SIZE, interpolation=cv2.INTER_AREA)
                alpha = cv2.resize(mask, SIZE, interpolation=cv2.INTER_AREA)
                rgb[alpha < .008] = 0
                gray = cv2.cvtColor((alpha * 255).astype(np.uint8), cv2.COLOR_GRAY2BGR)
                dst.stdin.write(np.hstack((rgb, gray)).tobytes())
        finally:
            dst.stdin.close()
            src.stdout.close()
            if segmenter:
                segmenter.close()
        if src.wait() or dst.wait():
            raise ValueError("FFmpeg çəkilişi oxuya və ya yaza bilmədi.")
    if len(faces) < FPS*2 or not 0 <= args.point < len(faces)/FPS:
        raise ValueError("Çəkiliş müddətini və işarə anını yoxlayın.")
    plan = dict(point=args.point, frames=bank(faces, path))
    (path / "plan.json").write_text(json.dumps(plan, separators=(",", ":")), encoding="utf8")


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("source", type=Path)
    cli.add_argument("output", type=Path)
    cli.add_argument("--plain", action="store_true", help="Yaşıl fon əvəzinə sadə fon")
    cli.add_argument("--point", type=float, default=0, help="Ekrana işarə anı, saniyə ilə")
    options = cli.parse_args()
    if options.output.exists():
        cli.error("Çıxış qovluğu artıq mövcuddur.")
    with TemporaryDirectory() as tmp:
        prepare(options, Path(tmp))
        shutil.copytree(tmp, options.output)
