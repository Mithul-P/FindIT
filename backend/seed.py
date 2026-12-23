"""
Seed the database with demo users and ~10 lost/found items (with real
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
     "Central Library", "Near the reading hall, 2nd floor", 12.9716, 79.9412, "red-backpack-lost"),
    ("found", "Red rucksack", "bag", "red", None,
     "Found a red bag under the trees behind the library.", "A few badges on the pocket", None, 5,
     "Central Library", "Garden behind the reading hall", 12.9718, 79.9410, "red-backpack-found"),

    ("lost", "Kids' backpack with a dog face", "bag", "grey", "Skip Hop",
     "Small grey school bag that looks like a puppy, with ears and a red tongue.", "Blue zip and piping", None, 3,
     "Canteen", "Left on a table by the window", 12.9705, 79.9430, "dog-backpack-lost"),
    ("found", "Small dog-shaped bag", "bag", "grey", None,
     "Child's backpack with a dog face, hanging on the fence.", "Blue trim", None, 2,
     "Canteen", "Fence outside the canteen", 12.9706, 79.9429, "dog-backpack-found"),

    ("lost", "Pink tinted sunglasses", "other", "pink", None,
     "Large cat-eye sunglasses with thin gold metal frames.", "Pink gradient lenses", None, 4,
     "Lecture Hall 2", "Under the seat, row 3", None, None, "sunglasses-lost"),
    ("found", "Sunglasses", "other", "pink", None,
     "Someone left a pair of sunglasses with a thin metal frame.", "Pinkish lenses", None, 3,
     "Lecture Hall 2", "Back row", None, None, "sunglasses-found"),

    ("lost", "Grey cat, answers to Misty", "pet", "grey", None,
     "Short-haired grey cat with yellow-green eyes. Friendly but shy.", "No collar", None, 2,
     "Hostel Block C", "Ran out of the ground floor window", 12.9690, 79.9400, "grey-cat-lost"),
    ("found", "Grey cat", "pet", "grey", None,
     "A calm grey cat walked into our room. We are looking after it.", "Yellow-green eyes, no collar", None, 1,
     "Hostel Block C", "Second floor", 12.9691, 79.9401, "grey-cat-found"),

    ("lost", "Shiny holographic sneaker", "clothing", "multi", None,
     "Left shoe of a pair. White chunky sole with shiny blue and purple panels.", None, None, 4,
     "Gym", "Near the changing room", None, None, "sneaker-lost"),
    ("found", "White and blue trainer", "clothing", "multi", None,
     "Single shoe found on the grass. Shiny, changes colour in the light.", None, None, 3,
     "Gym", "Lawn next to the gym", None, None, "sneaker-found"),

    ("lost", "Yellow alarm clock", "other", "yellow", None,
     "Round clock with two bells on top.", "Big number 3 on the dial", None, 8,
     "Hostel Block C", "Common room", None, None, "alarm-clock-lost"),
    ("found", "Brown teddy bear", "other", "brown", None,
     "Soft toy found sitting on the lawn.", "Blue party hat", None, 1,
     "Sports Ground", "Near the west stands", 12.9705, 79.9430, "teddy-bear-found"),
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
            fname = f"seed_{item.id}.jpg"
            db.add(models.Photo(item_id=item.id, filename=fname, data=(PHOTOS / f"{photo}.jpg").read_bytes()))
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
