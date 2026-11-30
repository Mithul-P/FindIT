"""
Seed the database with demo users and ~10 lost/found items (with generated
photos), then run the matcher so the site has matches the moment you open it.

    python seed.py            # adds demo data (skips if already seeded)
    python seed.py --reset    # wipes the database first

Demo users have a public password, so don't seed a public deployment unless
it's only a demo. Docker runs this only when SEED_DEMO=1.

Demo accounts (password for all: password123)
    alice@example.com   (lost a few things)
    bob@example.com     (found a few things)
    chen@example.com
Admin (from .env, defaults): admin@example.com / admin123
"""
import argparse
import random
from datetime import date, timedelta
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

from app import auth, config, models
from app.database import Base, SessionLocal, engine
from app.services.matching import run_matching
from app.services.storage import embed_item, image_to_jpeg

random.seed(7)

COLOURS = {
    "black": (30, 30, 34), "brown": (120, 72, 40), "blue": (40, 90, 200), "red": (200, 40, 50),
    "silver": (190, 195, 200), "white": (240, 240, 240), "green": (40, 150, 80), "pink": (235, 120, 170),
    "grey": (130, 130, 135), "yellow": (240, 200, 40), "gold": (212, 175, 55),
}

# (type, title, category, colour, brand, description, marks, serial, days_ago, campus_location, location_text, lat, lng, shape)
DEMO = [
    ("lost", "Brown leather wallet", "wallet", "brown", "Fossil",
     "Bifold wallet with a college ID and two cards inside.", "Initials 'A.R.' embossed on the front", None, 6,
     "Central Library", "Near the reading hall, 2nd floor", 12.9716, 79.9412, "wallet"),
    ("found", "Leather bifold wallet", "wallet", "brown", "Fossil",
     "Found a brown wallet on a study table. Has an ID inside.", "Some letters stamped on the front", None, 5,
     "Central Library", "Reading hall", 12.9718, 79.9410, "wallet"),

    ("lost", "iPhone 13 with blue case", "electronics", "blue", "Apple iPhone 13",
     "Lost my phone during the football match. Blue silicone case, cracked corner.", "Small crack bottom-left corner", "DNPX1234ABCD", 3,
     "Sports Ground", "Near the west stands", 12.9705, 79.9430, "phone"),
    ("found", "Blue smartphone", "electronics", "blue", "Apple",
     "Picked up a phone near the stands after the match. Blue case.", "Corner of the case is cracked", "DNPX1234ABCD", 3,
     "Sports Ground", "West stands", 12.9706, 79.9429, "phone"),

    ("lost", "Black backpack with laptop", "bag", "black", "Wildcraft",
     "Black backpack containing a laptop, charger and notebooks.", "Keychain of a small elephant on the zip", None, 10,
     "Canteen", "Left at a table near the counter", None, None, "bag"),
    ("found", "Black backpack", "bag", "black", "Wildcraft",
     "Someone left a black bag in the canteen. Heavy — probably a laptop inside.", "Elephant keychain", None, 9,
     "Canteen", "Table near the counter", None, None, "bag"),

    ("lost", "Silver house keys with red tag", "keys", "silver", None,
     "Bunch of three keys on a red plastic tag.", "Red tag says 'HOME'", None, 2,
     "Hostel Block C", "Somewhere between hostel and bus stop", 12.9690, 79.9400, "keys"),
    ("found", "Bunch of keys", "keys", "silver", None,
     "Found a set of keys on the footpath.", "Red keyring tag", None, 1,
     "Bus Stop", "Main gate bus stop", 12.9695, 79.9405, "keys"),

    ("lost", "Green water bottle", "sports", "green", "Milton",
     "1 litre steel bottle, green with a black cap.", "Sticker of a mountain on the side", None, 4,
     "Gym", "Near treadmill 4", None, None, "bottle"),
    ("found", "Student ID card - Priya S.", "documents", "white", None,
     "Found a student ID card near the admin block.", "Name on card: Priya S.", None, 2,
     "Admin Block", "Steps at the entrance", 12.9720, 79.9420, "card"),
    ("lost", "Red umbrella", "other", "red", None,
     "Compact folding umbrella, red.", "Handle has a scratch", None, 8,
     "Lecture Hall 2", "Under the seat, row 3", None, None, "umbrella"),
    ("found", "Gold ring", "jewellery", "gold", None,
     "Small gold-coloured ring found in the washroom.", "Tiny engraving inside", None, 1,
     "Library", "Ground floor washroom", 12.9716, 79.9413, "ring"),
]


# --- image generation --------------------------------------------------------
def _font(size):
    for p in ("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", "C:/Windows/Fonts/arialbd.ttf",
              "/System/Library/Fonts/Supplemental/Arial Bold.ttf"):
        if Path(p).exists():
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()


def draw_item(shape: str, colour: str, label: str) -> bytes:
    """Draw a simple stylised picture of the item so the demo has real images to embed."""
    W, H = 640, 480
    bg = tuple(random.randint(200, 235) for _ in range(3))
    img = Image.new("RGB", (W, H), bg)
    d = ImageDraw.Draw(img)
    c = COLOURS.get(colour, (90, 90, 90))
    dark = tuple(max(0, v - 50) for v in c)
    cx, cy = W // 2, H // 2 - 20

    if shape == "wallet":
        d.rounded_rectangle((cx - 150, cy - 90, cx + 150, cy + 90), 18, fill=c, outline=dark, width=4)
        d.rounded_rectangle((cx - 150, cy - 90, cx + 150, cy - 30), 18, fill=dark)
        d.rectangle((cx + 60, cy - 10, cx + 130, cy + 40), fill=(210, 210, 210))
    elif shape == "phone":
        d.rounded_rectangle((cx - 80, cy - 160, cx + 80, cy + 160), 30, fill=c, outline=dark, width=5)
        d.rounded_rectangle((cx - 68, cy - 140, cx + 68, cy + 140), 20, fill=(15, 15, 20))
        d.ellipse((cx - 55, cy - 130, cx - 25, cy - 100), fill=(60, 60, 70))
    elif shape == "bag":
        d.rounded_rectangle((cx - 120, cy - 120, cx + 120, cy + 150), 40, fill=c, outline=dark, width=4)
        d.arc((cx - 60, cy - 190, cx + 60, cy - 90), 180, 360, fill=dark, width=12)
        d.rounded_rectangle((cx - 80, cy + 30, cx + 80, cy + 120), 20, fill=dark)
    elif shape == "keys":
        for i, ang in enumerate((-30, 0, 30)):
            x = cx + i * 40 - 40
            d.ellipse((x - 25, cy - 110, x + 25, cy - 60), outline=c, width=10)
            d.rectangle((x - 8, cy - 60, x + 8, cy + 80), fill=c)
            d.rectangle((x + 8, cy + 30 + i * 10, x + 24, cy + 40 + i * 10), fill=c)
        d.rounded_rectangle((cx + 60, cy - 100, cx + 130, cy - 40), 8, fill=(200, 40, 50))
    elif shape == "bottle":
        d.rounded_rectangle((cx - 50, cy - 150, cx + 50, cy + 160), 30, fill=c, outline=dark, width=4)
        d.rounded_rectangle((cx - 30, cy - 190, cx + 30, cy - 150), 8, fill=(25, 25, 25))
        d.polygon([(cx - 30, cy + 40), (cx, cy - 10), (cx + 30, cy + 40)], fill=(240, 240, 240))
    elif shape == "card":
        d.rounded_rectangle((cx - 160, cy - 100, cx + 160, cy + 100), 16, fill=c, outline=(120, 120, 120), width=3)
        d.rectangle((cx - 140, cy - 70, cx - 60, cy + 30), fill=(170, 170, 180))
        for i in range(4):
            d.rectangle((cx - 40, cy - 70 + i * 30, cx + 130, cy - 58 + i * 30), fill=(120, 120, 130))
    elif shape == "umbrella":
        d.pieslice((cx - 170, cy - 120, cx + 170, cy + 220), 180, 360, fill=c, outline=dark, width=4)
        d.rectangle((cx - 4, cy + 50, cx + 4, cy + 180), fill=(60, 40, 20))
        d.arc((cx - 40, cy + 150, cx + 4, cy + 200), 0, 180, fill=(60, 40, 20), width=8)
    elif shape == "ring":
        d.ellipse((cx - 90, cy - 90, cx + 90, cy + 90), outline=c, width=28)
        d.polygon([(cx, cy - 130), (cx - 30, cy - 95), (cx + 30, cy - 95)], fill=(230, 230, 250))
    else:
        d.ellipse((cx - 100, cy - 100, cx + 100, cy + 100), fill=c)

    d.text((20, H - 50), label, fill=(40, 40, 40), font=_font(28))
    return image_to_jpeg(img)


# --- main ----------------------------------------------------------------------
def main(reset: bool):
    if reset:
        Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        if db.query(models.Item).count() and not reset:
            print("Database already has items — nothing to do (use --reset to start over).")
            return

        def user(name, email, phone=None, admin=False):
            u = db.query(models.User).filter_by(email=email).first()
            if not u:
                u = models.User(name=name, email=email, phone=phone, is_admin=admin,
                                password_hash=auth.hash_password("password123" if not admin else config.ADMIN_PASSWORD))
                db.add(u)
                db.flush()
            return u

        user(config.ADMIN_NAME, config.ADMIN_EMAIL.lower(), admin=True)
        alice = user("Alice Raman", "alice@example.com", "+91 90000 11111")
        bob = user("Bob Kumar", "bob@example.com", "+91 90000 22222")
        chen = user("Chen Wei", "chen@example.com", "+91 90000 33333")
        owners = {"lost": [alice, chen], "found": [bob, chen]}

        items = []
        for i, row in enumerate(DEMO):
            (typ, title, cat, colour, brand, desc, marks, serial, days_ago, campus, loc, lat, lng, shape) = row
            item = models.Item(
                type=typ, title=title, category=cat, colour=colour, brand=brand, description=desc,
                marks=marks, serial_number=serial, event_date=date.today() - timedelta(days=days_ago),
                campus_location=campus, location_text=loc, lat=lat, lng=lng,
                owner_id=owners[typ][i % 2].id,
            )
            db.add(item)
            db.flush()
            fname = f"seed_{item.id}.jpg"
            db.add(models.Photo(item_id=item.id, filename=fname, data=draw_item(shape, colour, title)))
            db.flush()
            db.refresh(item)
            embed_item(item)
            items.append(item)
            print(f"  + [{typ}] {title}")
        db.commit()

        print("Running matcher ...")
        total = 0
        for it in items:
            if it.type == "lost":
                total += len(run_matching(db, it))
        print(f"Done. {len(items)} items, {total} matches.")
        print("Login: alice@example.com / bob@example.com / chen@example.com  (password123)")
        print(f"Admin: {config.ADMIN_EMAIL} / {config.ADMIN_PASSWORD}")
    finally:
        db.close()


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--reset", action="store_true", help="drop all tables first")
    main(ap.parse_args().reset)
