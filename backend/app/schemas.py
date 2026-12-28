"""Pydantic schemas: what the API accepts and returns."""
from datetime import date, datetime, timedelta
from typing import Literal, Optional

from pydantic import BaseModel, EmailStr, Field, field_validator

from .models import CATEGORIES


# --- Auth ------------------------------------------------------------------
class UserCreate(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=6, max_length=128)
    phone: Optional[str] = Field(default=None, max_length=40)

    @field_validator("name", mode="before")
    @classmethod
    def _strip_name(cls, v):
        return v.strip() if isinstance(v, str) else v


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class UserOut(BaseModel):
    id: int
    name: str
    email: EmailStr
    phone: Optional[str] = None
    is_admin: bool
    email_verified: bool = True
    created_at: datetime

    model_config = {"from_attributes": True}


class UserPublic(BaseModel):
    """What other users see about a poster (no contact details)."""
    id: int
    name: str

    model_config = {"from_attributes": True}


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class AuthResponse(BaseModel):
    """Login / sign-up result: either a token, or a request to enter the emailed code."""
    access_token: Optional[str] = None
    token_type: str = "bearer"
    user: Optional[UserOut] = None
    verification_required: bool = False
    email: Optional[str] = None
    email_sent: bool = False


class EmailIn(BaseModel):
    email: EmailStr


class VerifyEmailIn(BaseModel):
    email: EmailStr
    code: str = Field(min_length=6, max_length=6, pattern=r"^\d{6}$")


class ResetPasswordIn(BaseModel):
    token: str = Field(min_length=20, max_length=200)
    password: str = Field(min_length=6, max_length=128)


# --- Items -----------------------------------------------------------------
class PhotoOut(BaseModel):
    id: int
    url: str


class ItemBase(BaseModel):
    type: Literal["lost", "found"]
    title: str = Field(min_length=3, max_length=160)
    category: str
    description: str = Field(default="", max_length=4000)
    colour: Optional[str] = Field(default=None, max_length=60)
    brand: Optional[str] = Field(default=None, max_length=100)
    marks: Optional[str] = Field(default=None, max_length=2000)
    serial_number: Optional[str] = Field(default=None, max_length=120)
    event_date: Optional[date] = None
    location_text: Optional[str] = Field(default=None, max_length=255)
    campus_location: Optional[str] = Field(default=None, max_length=160)
    lat: Optional[float] = Field(default=None, ge=-90, le=90)
    lng: Optional[float] = Field(default=None, ge=-180, le=180)

    @field_validator("title", mode="before")
    @classmethod
    def _strip_title(cls, v):
        return v.strip() if isinstance(v, str) else v

    @field_validator("event_date")
    @classmethod
    def _not_future(cls, v: Optional[date]) -> Optional[date]:
        # one day of slack for time zones
        if v is not None and v > date.today() + timedelta(days=1):
            raise ValueError("date can't be in the future")
        return v

    @field_validator("category")
    @classmethod
    def _cat(cls, v: str) -> str:
        v = v.lower().strip()
        if v not in CATEGORIES:
            raise ValueError(f"category must be one of {CATEGORIES}")
        return v


class ItemOut(BaseModel):
    id: int
    type: str
    status: str
    title: str
    category: str
    description: str
    colour: Optional[str]
    brand: Optional[str]
    marks: Optional[str]
    has_serial: bool = False
    event_date: Optional[date]
    location_text: Optional[str]
    campus_location: Optional[str]
    lat: Optional[float]
    lng: Optional[float]
    owner: UserPublic
    photos: list[PhotoOut] = []
    created_at: datetime
    resolved_at: Optional[datetime]
    match_count: int = 0
    best_match_score: Optional[float] = None

    model_config = {"from_attributes": True}


class ItemList(BaseModel):
    items: list[ItemOut]
    total: int
    page: int
    page_size: int


# --- Matches ---------------------------------------------------------------
class MatchOut(BaseModel):
    id: int
    score: float
    semantic_score: float
    details_score: float
    breakdown: Optional[dict]
    lost_item: ItemOut
    found_item: ItemOut
    other_item: Optional[ItemOut] = None   # convenience: the item that is NOT `for_item`
    claim_status: Optional[str] = None
    last_message: Optional[dict] = None   # {sender_id, body, created_at}, only for the two people in the match
    last_claim: Optional[dict] = None     # {claimant_id, status, text}, only for the two people in the match
    contact: Optional[dict] = None        # revealed only after an accepted claim
    created_at: datetime

    model_config = {"from_attributes": True}


# --- Messages --------------------------------------------------------------
class MessageCreate(BaseModel):
    body: str = Field(min_length=1, max_length=4000)

    @field_validator("body", mode="before")
    @classmethod
    def _strip_body(cls, v):
        return v.strip() if isinstance(v, str) else v


class MessageOut(BaseModel):
    id: int
    match_id: int
    sender: UserPublic
    body: str
    created_at: datetime

    model_config = {"from_attributes": True}


# --- Claims ----------------------------------------------------------------
class ClaimCreate(BaseModel):
    verification_text: str = Field(default="", max_length=4000)
    serial_number: Optional[str] = Field(default=None, max_length=120)


class ClaimDecision(BaseModel):
    decision: Literal["accepted", "rejected"]
    note: Optional[str] = Field(default=None, max_length=2000)


class ClaimOut(BaseModel):
    id: int
    match_id: int
    claimant: UserPublic
    verification_text: str
    serial_matches: Optional[bool]
    status: str
    decision_note: Optional[str]
    created_at: datetime
    decided_at: Optional[datetime]

    model_config = {"from_attributes": True}


# --- Notifications ---------------------------------------------------------
class NotificationOut(BaseModel):
    id: int
    kind: str
    title: str
    body: str
    link: Optional[str]
    read: bool
    created_at: datetime

    model_config = {"from_attributes": True}


# --- Admin -----------------------------------------------------------------
class AdminStats(BaseModel):
    users: int
    items_lost_open: int
    items_found_open: int
    items_resolved: int
    matches: int
    claims_pending: int
    embedder: str
    device: str
