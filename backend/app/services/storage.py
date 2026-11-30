"""Photo storage (JPEG bytes in the database) + embedding of uploaded images."""
from __future__ import annotations

import io
import uuid

import numpy as np
from fastapi import HTTPException, UploadFile
from PIL import Image, ImageOps

from .. import config, models
from .embedder import get_embedder


def save_upload(file: UploadFile) -> tuple[str, bytes, Image.Image]:
    """Validate and normalise (EXIF rotate, cap at 1600px) an upload.

    Returns (filename, jpeg_bytes, image). The caller stores the bytes on a Photo row.
    """
    if file.content_type not in config.ALLOWED_IMAGE_TYPES:
        raise HTTPException(400, f"Unsupported image type {file.content_type}. Use JPEG, PNG or WebP.")
    data = file.file.read()
    if len(data) > config.MAX_UPLOAD_MB * 1024 * 1024:
        raise HTTPException(400, f"Image larger than {config.MAX_UPLOAD_MB} MB")
    try:
        img = Image.open(io.BytesIO(data))
        img = ImageOps.exif_transpose(img).convert("RGB")
    except Exception:
        raise HTTPException(400, "Could not read image")
    img.thumbnail((1600, 1600))
    return f"{uuid.uuid4().hex}.jpg", image_to_jpeg(img), img


def image_to_jpeg(img: Image.Image, quality: int = 85) -> bytes:
    buf = io.BytesIO()
    img.convert("RGB").save(buf, "JPEG", quality=quality, optimize=True)
    return buf.getvalue()


def photo_url(photo: models.Photo) -> str:
    return f"/api/photos/{photo.id}"


def embed_item(item: models.Item, images: list[Image.Image] | None = None) -> None:
    """Compute and attach text (+ optional averaged image) embeddings to an item."""
    from .embedder import item_text

    emb = get_embedder()
    item.embedder = emb.version
    item.text_embedding = emb.embed_text(
        item_text(item.title, item.category, item.description, item.colour, item.brand, item.marks)
    ).tolist()

    if images is None:
        images = []
        for p in item.photos:
            if p.data:
                images.append(Image.open(io.BytesIO(p.data)))
    if images:
        vecs = np.stack([emb.embed_image(im) for im in images])
        mean = vecs.mean(axis=0)
        mean = mean / (np.linalg.norm(mean) or 1.0)
        item.image_embedding = mean.astype(float).tolist()
    else:
        item.image_embedding = None
