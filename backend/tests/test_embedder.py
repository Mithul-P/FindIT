from pathlib import Path

import numpy as np
import pytest
from PIL import Image

from app import config, models
from app.services import embedder
from app.services.embedder import ClipOnnxEmbedder, item_text

needs_model = pytest.mark.skipif(not (config.MODEL_DIR / "vision.onnx").exists(),
                                 reason="run `python download_model.py` first")


def _photo(name):
    return Image.open(Path(__file__).resolve().parent.parent / "demo_photos" / f"{name}.jpg")


def test_caption_leaves_out_colours():
    assert item_text("Black umbrella", "other", "Compact, red.", None, None) == "a photo of a umbrella, other. Compact,"


def test_falls_back_to_simple_when_the_model_is_missing(monkeypatch, tmp_path):
    monkeypatch.setattr(config, "MODEL_DIR", tmp_path)
    monkeypatch.setattr(config, "EMBEDDER", "clip-onnx")
    monkeypatch.setattr(embedder, "_embedder", None)
    assert embedder.get_embedder().name == "simple"


@needs_model
@pytest.mark.parametrize("item", ["red-backpack", "dog-backpack", "sunglasses", "grey-cat", "sneaker"])
def test_lost_photo_is_closest_to_the_same_item_found(item):
    emb = ClipOnnxEmbedder()
    lost = emb.embed_image(_photo(f"{item}-lost"))
    assert lost.shape == (512,) and np.isclose(np.linalg.norm(lost), 1, atol=1e-5)
    found = ["red-backpack", "dog-backpack", "sunglasses", "grey-cat", "sneaker", "teddy-bear"]
    assert max(found, key=lambda f: lost @ emb.embed_image(_photo(f"{f}-found"))) == item


@needs_model
def test_text_finds_the_right_photo():
    emb = ClipOnnxEmbedder()
    photo = emb.embed_image(_photo("sunglasses-found"))
    item = lambda t: emb.embed_text(emb.item_text(models.Item(title=t, category="other")))
    assert photo @ item("Sunglasses") > photo @ item("Passport")


@needs_model
def test_long_text_is_truncated():
    assert ClipOnnxEmbedder().embed_text("umbrella " * 500).shape == (512,)
