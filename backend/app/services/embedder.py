"""
Embedding service.

Turns an image or a piece of text into a fixed-length vector so that items can
be compared with cosine similarity.

Two implementations:

  ClipEmbedder   (default)  OpenAI CLIP ViT-B/32 via `open_clip`. Images and
                            text live in the SAME 512-d space, which means a
                            photo of a found wallet can be compared directly
                            against a text-only "lost brown leather wallet" post.
                            Weights (~350 MB) download once on first run and
                            are cached by open_clip / torch hub. Uses CUDA when
                            available, otherwise CPU.

  SimpleEmbedder (fallback) No deep learning. Images -> 512-bin HSV colour
                            histogram; text -> hashed bag-of-words. Image and
                            text vectors are NOT comparable with each other, so
                            the matcher falls back to text<->text for cross-modal
                            pairs. Chosen automatically if CLIP fails to load, or
                            with EMBEDDER=simple.

Both expose:
    name                       -> "clip" | "simple"
    device                     -> "cuda" | "cpu"
    cross_modal                -> can image and text vectors be compared?
    embed_image(PIL.Image)     -> np.ndarray (unit length)
    embed_text(str)            -> np.ndarray (unit length)
    image_weight               -> share of the photo comparison in the semantic score
    item_text(item)            -> the text this embedder wants for a post
    calib                      -> {"img_img": (lo, hi), "img_txt": (lo, hi), "txt_txt": (lo, hi)}
                                  raw cosine ranges that are mapped to 0..1
"""
from __future__ import annotations

import hashlib
import logging
import re
import threading

import numpy as np
from PIL import Image

from .. import config

log = logging.getLogger("findit.embedder")

DIM = 512
COLOUR_WORDS = frozenset(
    "black white grey gray silver brown red blue green yellow pink purple orange gold navy beige maroon".split())


def _unit(v: np.ndarray) -> np.ndarray:
    v = np.asarray(v, dtype=np.float32).ravel()
    n = np.linalg.norm(v)
    return v / n if n > 0 else v


# ---------------------------------------------------------------------------
class SimpleEmbedder:
    name = "simple"
    # Bump when embed_image/embed_text change, so stored vectors get recomputed.
    version = "simple-v3"
    device = "cpu"
    cross_modal = False
    # A colour histogram can't tell an umbrella from a backpack, so the photo is
    # only a hint here and the words decide.
    image_weight = 0.25
    calib = {"img_img": (0.35, 0.95), "img_txt": (0.0, 1.0), "txt_txt": (0.0, 0.5)}

    _token_re = re.compile(r"[a-z0-9]+")
    # Words that say nothing about WHICH item it is. Colours are left out because
    # details_score already compares them.
    _stopwords = frozenset(
        "a an and any are at been by for found from had has have he her his i if in inside is it its left lost me my "
        "near of on or our out please s she some someone that the their there they this to was were when while with".split()
    ) | COLOUR_WORDS
    _size = 128
    _yy, _xx = np.mgrid[0:_size, 0:_size]
    # Centre-weighted: the item is usually in the middle of the photo, the
    # background (table, floor, hand) around it.
    _weight = np.exp(-(((_xx - 63.5) / 64) ** 2 + ((_yy - 63.5) / 64) ** 2) / (2 * 0.35 ** 2)).ravel()

    def embed_image(self, img: Image.Image) -> np.ndarray:
        hsv = np.asarray(img.convert("RGB").resize((self._size, self._size)).convert("HSV"), dtype=np.float32)
        h, s, v = (hsv[..., i].ravel() for i in range(3))
        w = self._weight
        # Coloured pixels: hue x saturation only. Leaving brightness out makes
        # the same item match under different lighting.
        chroma = (s >= 50) & (v >= 40)
        hc, _, _ = np.histogram2d(h[chroma], s[chroma], bins=(18, 3), range=((0, 256), (50, 256)), weights=w[chroma])
        # Black / grey / white pixels have no reliable hue: bin them by brightness.
        gc, _ = np.histogram(v[~chroma], bins=4, range=(0, 256), weights=w[~chroma])
        hist = np.sqrt(np.concatenate([hc.ravel(), gc]))  # Hellinger: less dominated by big flat areas
        return _unit(hist)

    def embed_text(self, text: str) -> np.ndarray:
        vec = np.zeros(DIM, dtype=np.float32)
        tokens = [self._stem(t) for t in self._token_re.findall((text or "").lower()) if t not in self._stopwords]
        # unigrams + bigrams, hashed into 512 buckets
        grams = tokens + [f"{a}_{b}" for a, b in zip(tokens, tokens[1:])]
        for g in set(grams):
            idx = int(hashlib.md5(g.encode()).hexdigest(), 16) % DIM
            vec[idx] += 1.0
        return _unit(np.sqrt(vec))

    @staticmethod
    def _stem(t: str) -> str:
        """keys -> key, so singular and plural match."""
        return t[:-1] if len(t) > 3 and t.endswith("s") and not t.endswith("ss") else t

    @staticmethod
    def item_text(item) -> str:
        # Category, colour and brand are scored on their own in matching.py.
        return " ".join(filter(None, (item.title, item.description, item.marks)))


# ---------------------------------------------------------------------------
class ClipEmbedder:
    name = "clip"
    version = "clip"
    image_weight = 0.7
    cross_modal = True
    # Typical cosine ranges for CLIP ViT-B/32; mapped linearly onto 0..1.
    calib = {"img_img": (0.50, 0.95), "img_txt": (0.16, 0.34), "txt_txt": (0.60, 0.98)}

    def __init__(self):
        import torch
        import open_clip

        if config.DEVICE == "auto":
            self.device = "cuda" if torch.cuda.is_available() else "cpu"
        else:
            self.device = config.DEVICE
        log.info("Loading CLIP %s/%s on %s ...", config.CLIP_MODEL, config.CLIP_PRETRAINED, self.device)
        self._torch = torch
        self._model, _, self._preprocess = open_clip.create_model_and_transforms(
            config.CLIP_MODEL, pretrained=config.CLIP_PRETRAINED, device=self.device
        )
        self._model.eval()
        self._tokenizer = open_clip.get_tokenizer(config.CLIP_MODEL)
        self._lock = threading.Lock()
        log.info("CLIP ready.")

    def embed_image(self, img: Image.Image) -> np.ndarray:
        t = self._preprocess(img.convert("RGB")).unsqueeze(0).to(self.device)
        with self._lock, self._torch.no_grad():
            feats = self._model.encode_image(t)
            feats = feats / feats.norm(dim=-1, keepdim=True)
        return _unit(feats[0].float().cpu().numpy())

    def embed_text(self, text: str) -> np.ndarray:
        text = (text or "").strip() or "an item"
        tok = self._tokenizer([text[:300]]).to(self.device)
        with self._lock, self._torch.no_grad():
            feats = self._model.encode_text(tok)
            feats = feats / feats.norm(dim=-1, keepdim=True)
        return _unit(feats[0].float().cpu().numpy())

    @staticmethod
    def item_text(item) -> str:
        return item_text(item.title, item.category, item.description, item.colour, item.brand, item.marks)


# ---------------------------------------------------------------------------
_embedder = None
_init_lock = threading.Lock()


def get_embedder():
    """Lazily build the embedder once per process."""
    global _embedder
    if _embedder is not None:
        return _embedder
    with _init_lock:
        if _embedder is not None:
            return _embedder
        if config.EMBEDDER == "clip":
            try:
                _embedder = ClipEmbedder()
            except Exception as exc:  # torch / open_clip missing, no internet for weights, etc.
                log.warning("CLIP unavailable (%s). Falling back to SimpleEmbedder.", exc)
                _embedder = SimpleEmbedder()
        else:
            _embedder = SimpleEmbedder()
        log.info("Embedder in use: %s (%s)", _embedder.name, _embedder.device)
    return _embedder


def item_text(title: str, category: str, description: str | None, colour: str | None,
              brand: str | None, marks: str | None) -> str:
    """Build one descriptive sentence for the text encoder.

    CLIP works best with natural photo-caption style text, so we phrase it as
    'a photo of a <colour> <brand> <title>, <category>. <description> <marks>'.
    """
    bits = ["a photo of a"]
    if colour:
        bits.append(colour)
    if brand:
        bits.append(brand)
    bits.append(title)
    s = " ".join(bits) + f", {category}."
    if description:
        s += " " + description.strip()
    if marks:
        s += " Marks: " + marks.strip()
    return s
