"""Demo data. Runs only on an empty database when SEED_DEMO_DATA=true."""
from . import config, db
from .queue_service import now
from .security import hash_password

DEMO_SERVICES = [
    ("College Canteen", "C", "canteen", "Meals, snacks and beverages. Join the line from your table.", "Main Block, Ground Floor", 3),
    ("Library Help Desk", "L", "library", "Book issue and returns, journal access and membership help.", "Central Library, Level 1", 4),
    ("Student Office", "S", "student-office", "Certificates, ID cards, bonafide letters and general enquiries.", "Admin Block, Room 104", 6),
    ("Accounts Office", "A", "accounts-office", "Fee payments, receipts, scholarships and refunds.", "Admin Block, Room 108", 5),
]

DEMO_USERS = [
    ("Admin", "admin@queueless.edu", "Admin@123", "admin", None),
    ("Canteen Staff", "staff.canteen@queueless.edu", "Staff@123", "staff", "C"),
    ("Library Staff", "staff.library@queueless.edu", "Staff@123", "staff", "L"),
    ("Office Staff", "staff.office@queueless.edu", "Staff@123", "staff", "S"),
    ("Accounts Staff", "staff.accounts@queueless.edu", "Staff@123", "staff", "A"),
    ("Demo Student", "student@queueless.edu", "Student@123", "student", None),
    ("Second Student", "student2@queueless.edu", "Student@123", "student", None),
    ("Third Student", "student3@queueless.edu", "Student@123", "student", None),
]


def seed_demo_data():
    if not config.SEED_DEMO_DATA:
        return
    if db.services().count_documents({}) == 0:
        for name, code, image, desc, loc, avg in DEMO_SERVICES:
            db.services().insert_one(
                {"name": name, "code": code, "image": image, "description": desc, "location": loc,
                 "avg_service_minutes": avg, "active": True, "paused": False, "created_at": now()}
            )
    if db.users().count_documents({}) == 0:
        for name, email, password, role, code in DEMO_USERS:
            service = db.services().find_one({"code": code}) if code else None
            db.users().insert_one(
                {"name": name, "email": email, "password_hash": hash_password(password), "role": role,
                 "student_id": None, "phone": None, "assigned_service_id": service["_id"] if service else None,
                 "active": True, "created_at": now()}
            )
        print("Seeded demo accounts (see README for credentials).")
