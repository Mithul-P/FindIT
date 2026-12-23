import numpy as np
import pytest
from PIL import Image, ImageDraw

from app import config, models
from app.services import embedder
from app.services.embedder import ClipOnnxEmbedder, item_text

needs_model = pytest.mark.skipif(not (config.MODEL_DIR / "vision.onnx").exists(),
                                 reason="run `python download_model.py` first")


def _shape(kind, bg):
    img = Image.new("RGB", (400, 300), bg)
    d = ImageDraw.Draw(img)
    if kind == "umbrella":
        d.pieslice((60, 40, 340, 320), 180, 360, fill="red")
        d.rectangle((197, 180, 203, 280), fill="black")
    else:
        d.rounded_rectangle((150, 20, 250, 280), 20, fill="red")
        d.rounded_rectangle((158, 40, 242, 260), 8, fill="black")
    return img


def test_caption_leaves_out_colours():
    assert item_text("Black umbrella", "other", "Compact, red.", None, None) == "a photo of a umbrella, other. Compact,"


def test_falls_back_to_simple_when_the_model_is_missing(monkeypatch, tmp_path):
    monkeypatch.setattr(config, "MODEL_DIR", tmp_path)
    monkeypatch.setattr(config, "EMBEDDER", "clip-onnx")
    monkeypatch.setattr(embedder, "_embedder", None)
    assert embedder.get_embedder().name == "simple"


@needs_model
def test_photos_match_by_content_not_colour():
    emb = ClipOnnxEmbedder()
    a, b = emb.embed_image(_shape("umbrella", "white")), emb.embed_image(_shape("umbrella", "lightblue"))
    phone = emb.embed_image(_shape("phone", "white"))
    assert a.shape == (512,) and np.isclose(np.linalg.norm(a), 1, atol=1e-5)
    assert a @ b > a @ phone


@needs_model
def test_text_finds_the_right_photo():
    emb = ClipOnnxEmbedder()
    photo = emb.embed_image(_shape("umbrella", "white"))
    item = lambda t: emb.embed_text(emb.item_text(models.Item(title=t, category="other")))
    assert photo @ item("Umbrella") > photo @ item("Passport")


@needs_model
def test_long_text_is_truncated():
    assert ClipOnnxEmbedder().embed_text("umbrella " * 500).shape == (512,)
