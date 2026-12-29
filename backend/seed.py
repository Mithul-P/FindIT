"""
Seed the database with demo users and 13 lost/found items (with real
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
from datetime import date, timedelta
from pathlib import Path

from app import auth, config, models
from app.database import Base, SessionLocal, engine
from app.services.matching import run_matching
from app.services.storage import embed_item

PHOTOS = Path(__file__).resolve().parent / "demo_photos"  # real photos, see CREDITS.md there

# (type, title, category, colour, brand, description, marks, serial, days_ago, campus_location, location_text, lat, lng, photo)
DEMO = [
    ("lost", "Red backpack", "bag", "red", "Herschel",
     "Red rucksack with a front zip pocket. My notebooks are inside.", "Enamel pins on the front pocket", None, 6,
     "Library", "Near the reading hall, 2nd floor", 13.0083, 80.0033, "red-backpack-lost"),
    ("found", "Red rucksack", "bag", "red", None,
     "Found a red bag under the trees behind the library.", "A few badges on the pocket", None, 5,
     "Library", "Garden behind the reading hall", 13.0085, 80.0031, "red-backpack-found"),

    ("lost", "Pink tinted sunglasses", "accessories", "pink", None,
     "Large cat-eye sunglasses with thin gold metal frames.", "Pink gradient lenses", None, 4,
     "C Block", "Under the seat, row 3", None, None, "sunglasses-lost"),
    ("found", "Sunglasses", "accessories", "pink", None,
     "Someone left a pair of sunglasses with a thin metal frame.", "Pinkish lenses", None, 3,
     "C Block", "Back row", None, None, "sunglasses-found"),

    ("lost", "Shiny holographic sneaker", "clothing", "multi", None,
     "Left shoe of a pair. White chunky sole with shiny blue and purple panels.", None, None, 4,
     "Indoor Stadium", "Near the changing room", None, None, "sneaker-lost"),
    ("found", "White and blue trainer", "clothing", "multi", None,
     "Single shoe found on the grass. Shiny, changes colour in the light.", None, None, 3,
     "Indoor Stadium", "Lawn next to the stadium", None, None, "sneaker-found"),

    ("lost", "Casio scientific calculator", "calculator", "black", "Casio",
     "Needed for my exams. Slide-on cover is missing.", None, "FX-20418", 3,
     "Exam Hall", "Second row, near the door", None, None, None),
    ("found", "Scientific calculator", "calculator", "black", "Casio",
     "Left behind on a desk after the maths exam.", None, None, 2,
     "Exam Hall", "Handed to the invigilator", None, None, "calculator-found"),

    ("lost", "Sennheiser headphones", "electronics", "black", "Sennheiser",
     "Wired over-ear headphones with a long cable.", "Silver ring on each side", None, 2,
     "Computer Centre", "Desk by the printer", None, None, "headphones-lost"),
    ("found", "USB stick", "electronics", "silver", None,
     "Metal swivel pen drive on a small key ring.", None, None, 1,
     "Computer Centre", "Still plugged into a PC", None, None, "usb-stick-found"),
    ("found", "Dark leather wallet", "wallet", "brown", None,
     "Bifold wallet. Tell me what is inside to claim it.", None, None, 1,
     "HUT Cafe", "On a bench", 13.0072, 80.0051, "wallet-found"),
    ("lost", "Black Sony smartwatch", "accessories", "black", "Sony",
     "Square screen with a rubber strap.", None, None, 5,
     "Football Ground", "Near the west stands", 13.0072, 80.0051, "smartwatch-lost"),
    ("found", "Keys with orange beads", "keys", "orange", None,
     "Five small keys on a ring with an orange ribbon and beads.", None, None, 1,
     "Ladies Hostel", "Common room table", 13.0058, 80.0022, "keys-found"),
]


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
            (typ, title, cat, colour, brand, desc, marks, serial, days_ago, campus, loc, lat, lng, photo) = row
            item = models.Item(
                type=typ, title=title, category=cat, colour=colour, brand=brand, description=desc,
                marks=marks, serial_number=serial, event_date=date.today() - timedelta(days=days_ago),
                campus_location=campus, location_text=loc, lat=lat, lng=lng,
                owner_id=owners[typ][i % 2].id,
            )
            db.add(item)
            db.flush()
            if photo:
                db.add(models.Photo(item_id=item.id, filename=f"seed_{item.id}.jpg", data=(PHOTOS / f"{photo}.jpg").read_bytes()))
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
