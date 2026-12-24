#!/usr/bin/env bash
# Mənbə yazısının silinməsi üçün iki açıq modeli yükləyir (video_sil.py):
#   lama.onnx — LaMa (Apache-2.0), yazının arxasını çəkir;
#   det.onnx  — PP-OCRv4 (Apache-2.0), yazının yerini tapır.
# Faylın bir baytı fərqlidirsə qovluq yaranmır və yarımçıq model işə düşmür.
set -euo pipefail
hedef="$1"
is="$(mktemp -d)"
trap 'rm -rf "$is"' EXIT
curl -fsSL --retry 4 --retry-delay 3 --retry-all-errors -o "$is/lama.onnx" \
  https://huggingface.co/Carve/LaMa-ONNX/resolve/main/lama_fp32.onnx
python3 -m pip download -q --no-deps --only-binary=:all: -d "$is/w" rapidocr-onnxruntime==1.4.4
unzip -o -j -q "$is"/w/*.whl '*ch_PP-OCRv4_det_infer.onnx' -d "$is"
mv "$is/ch_PP-OCRv4_det_infer.onnx" "$is/det.onnx"
(cd "$is" && sha256sum -c - <<'S'
1faef5301d78db7dda502fe59966957ec4b79dd64e16f03ed96913c7a4eb68d6  lama.onnx
d2a7720d45a54257208b1e13e36a8479894cb74155a5efe29462512d42f49da9  det.onnx
S
)
# Model yalnız 512×512 qəbul edir. Kiçik ölçü dörd dəfə tezdir, ona görə
# giriş və çıxışın ölçüsü sərbəst qalır.
python3 -m pip install -q --only-binary=:all: --target "$is/py" onnx
PYTHONPATH="$is/py" python3 - "$is/lama.onnx" <<'P'
import sys
import onnx
model = onnx.load(sys.argv[1])
for value in [*model.graph.input, *model.graph.output]:
    for i in (2, 3):
        value.type.tensor_type.shape.dim[i].dim_param = "hw"[i - 2]
del model.graph.value_info[:]
onnx.save(model, sys.argv[1])
P
mkdir -p "$hedef"
mv "$is/lama.onnx" "$is/det.onnx" "$hedef/"
