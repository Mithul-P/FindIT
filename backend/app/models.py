"""
SQLAlchemy models. One table per concept:

  users          -> people who post, message and claim
  items          -> a LOST or FOUND post (with its ML embeddings stored inline)
  photos         -> up to 3 images per item
  matches        -> a scored (lost item, found item) pair produced by the matcher
  messages       -> chat messages inside a match thread
  claims         -> "this is mine" requests with verification + owner decision
  notifications  -> in-app notification bell entries
  email_tokens   -> one-time email verification codes and password reset links
"""
from datetime import datetime, date

from sqlalchemy import (
    true,
    Boolean, Date, DateTime, Float, ForeignKey, Integer, LargeBinary, String, Text, JSON, UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base

CATEGORIES = [
    "id_card", "phone", "laptop", "electronics", "calculator", "bag", "wallet", "keys", "books",
    "stationery", "documents", "bottle", "accessories", "clothing", "other",
]
# Kinds people mix up. A phone filed under "electronics" is still compared with one under "phone".
RELATED_CATEGORIES = [
    {"phone", "laptop", "electronics"}, {"electronics", "calculator", "stationery"}, {"electronics", "accessories"},
    {"id_card", "documents", "wallet"}, {"books", "stationery", "documents"}, {"accessories", "clothing"},
]
ITEM_TYPES = ("lost", "found")
ITEM_STATUSES = ("open", "resolved", "removed")
CLAIM_STATUSES = ("pending", "accepted", "rejected")


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    phone: Mapped[str | None] = mapped_column(String(40))
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    is_admin: Mapped[bool] = mapped_column(Boolean, default=False)
    # Accounts that existed before verification was added are treated as verified
    # (see main._migrate); new sign-ups start unverified when email is configured.
    email_verified: Mapped[bool] = mapped_column(Boolean, default=True, server_default=true(), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    items: Mapped[list["Item"]] = relationship(back_populates="owner")


class Item(Base):
    __tablename__ = "items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    type: Mapped[str] = mapped_column(String(10), index=True, nullable=False)  # lost | found
    status: Mapped[str] = mapped_column(String(10), default="open", index=True)

    title: Mapped[str] = mapped_column(String(160), nullable=False)
    category: Mapped[str] = mapped_column(String(40), index=True, nullable=False)
    description: Mapped[str] = mapped_column(Text, default="")
    colour: Mapped[str | None] = mapped_column(String(60))
    brand: Mapped[str | None] = mapped_column(String(100))
    marks: Mapped[str | None] = mapped_column(Text)            # distinguishing marks (public)
    serial_number: Mapped[str | None] = mapped_column(String(120))  # PRIVATE: used to verify claims only

    event_date: Mapped[date | None] = mapped_column(Date)      # when it was lost / found
    location_text: Mapped[str | None] = mapped_column(String(255))     # free-text location
    campus_location: Mapped[str | None] = mapped_column(String(160))   # named place on campus
    lat: Mapped[float | None] = mapped_column(Float)           # optional map pin
    lng: Mapped[float | None] = mapped_column(Float)

    # ML embeddings (JSON lists of floats). Kept inline because the dataset is
    # small; swap for a vector DB (pgvector / FAISS) if you scale past ~50k items.
    image_embedding: Mapped[list | None] = mapped_column(JSON)
    text_embedding: Mapped[list | None] = mapped_column(JSON)
    embedder: Mapped[str | None] = mapped_column(String(20))

    owner_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime)

    owner: Mapped["User"] = relationship(back_populates="items")
    photos: Mapped[list["Photo"]] = relationship(back_populates="item", cascade="all, delete-orphan", order_by="Photo.id")


class Photo(Base):
    __tablename__ = "photos"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    item_id: Mapped[int] = mapped_column(ForeignKey("items.id"), index=True)
    filename: Mapped[str] = mapped_column(String(255), nullable=False)
    # JPEG bytes live in the database so the app works on serverless hosts
    # (Vercel) that have no persistent disk. Deferred: only loaded when served.
    content_type: Mapped[str] = mapped_column(String(50), default="image/jpeg")
    data: Mapped[bytes | None] = mapped_column(LargeBinary, deferred=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    item: Mapped["Item"] = relationship(back_populates="photos")


class Match(Base):
    __tablename__ = "matches"
    __table_args__ = (UniqueConstraint("lost_item_id", "found_item_id", name="uq_match_pair"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    lost_item_id: Mapped[int] = mapped_column(ForeignKey("items.id"), index=True)
    found_item_id: Mapped[int] = mapped_column(ForeignKey("items.id"), index=True)
    score: Mapped[float] = mapped_column(Float, nullable=False)          # 0..1 combined
    semantic_score: Mapped[float] = mapped_column(Float, default=0.0)    # image/text similarity
    details_score: Mapped[float] = mapped_column(Float, default=0.0)     # colour/brand/date/location
    breakdown: Mapped[dict | None] = mapped_column(JSON)                 # per-signal explanation
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    lost_item: Mapped["Item"] = relationship(foreign_keys=[lost_item_id])
    found_item: Mapped["Item"] = relationship(foreign_keys=[found_item_id])
    messages: Mapped[list["Message"]] = relationship(back_populates="match", cascade="all, delete-orphan", order_by="Message.id")
    claims: Mapped[list["Claim"]] = relationship(back_populates="match", cascade="all, delete-orphan", order_by="Claim.id")


class Message(Base):
    __tablename__ = "messages"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    match_id: Mapped[int] = mapped_column(ForeignKey("matches.id"), index=True)
    sender_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    body: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    match: Mapped["Match"] = relationship(back_populates="messages")
    sender: Mapped["User"] = relationship()


class Claim(Base):
    __tablename__ = "claims"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    match_id: Mapped[int] = mapped_column(ForeignKey("matches.id"), index=True)
    claimant_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    verification_text: Mapped[str] = mapped_column(Text, default="")  # marks / serial / proof
    serial_matches: Mapped[bool | None] = mapped_column(Boolean)      # auto-check against private serial
    status: Mapped[str] = mapped_column(String(10), default="pending")
    decision_note: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    decided_at: Mapped[datetime | None] = mapped_column(DateTime)

    match: Mapped["Match"] = relationship(back_populates="claims")
    claimant: Mapped["User"] = relationship()


class Notification(Base):
    __tablename__ = "notifications"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    kind: Mapped[str] = mapped_column(String(30))       # match | message | claim | claim_decision | system
    title: Mapped[str] = mapped_column(String(200))
    body: Mapped[str] = mapped_column(Text, default="")
    link: Mapped[str | None] = mapped_column(String(255))  # frontend route to open
    read: Mapped[bool] = mapped_column(Boolean, default=False, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class EmailToken(Base):
    """A hashed one-time secret sent by email: a 6-digit sign-up code or a reset link."""
    __tablename__ = "email_tokens"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    purpose: Mapped[str] = mapped_column(String(10), index=True)   # verify | reset
    token_hash: Mapped[str] = mapped_column(String(64), index=True)
    attempts: Mapped[int] = mapped_column(Integer, default=0)     # wrong guesses (codes only)
    expires_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    used_at: Mapped[datetime | None] = mapped_column(DateTime)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
