"""
Fetch the compact (8-bit, ONNX) CLIP model used on Vercel into backend/models.

    python download_model.py

Vercel runs this at build time (see vercel.json), so the files ship inside the
function. Files that are already present and intact are skipped.
"""
import hashlib
import sys
import urllib.request
from pathlib import Path

REPO = "https://huggingface.co/Xenova/clip-vit-base-patch32/resolve/{rev}/{path}"
REVISION = "6b7c523703ae26e39be4b03774966f8571c7f523"  # pinned, so a build never picks up a changed model
FILES = {
    # local name: (path in the repo, sha256)
    "vision.onnx": ("onnx/vision_model_quantized.onnx", "583fd1110a514667812fee7d684952aaf82a99b959760c8d7dca7e0ab9839299"),
    "text.onnx": ("onnx/text_model_quantized.onnx", "73baab855d406190da9faa498cfedf65f15cf309f4cc7385b7b032e6d08e5c3a"),
    "tokenizer.json": ("tokenizer.json", "f7f3b7af117d467b58374797691a6438d3e6b9e9cef800dfd5dced7f697a90cd"),
}
MODEL_DIR = Path(__file__).resolve().parent / "models"


def _sha256(path: Path) -> str:
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def main() -> None:
    MODEL_DIR.mkdir(exist_ok=True)
    for name, (path, sha) in FILES.items():
        dest = MODEL_DIR / name
        if dest.exists() and _sha256(dest) == sha:
            print(f"{name}: already downloaded")
            continue
        tmp = dest.with_suffix(".part")
        urllib.request.urlretrieve(REPO.format(rev=REVISION, path=path), tmp)
        if _sha256(tmp) != sha:
            tmp.unlink()
            sys.exit(f"{name}: checksum mismatch, not using it")
        tmp.replace(dest)
        print(f"{name}: {dest.stat().st_size / 1e6:.0f} MB")


if __name__ == "__main__":
    main()
