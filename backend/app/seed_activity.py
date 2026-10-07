"""
Fills the database with realistic activity so the app looks like it's really being used:
  * ~36 demo students (password Student@123)
  * 14 days of past visits (served / left / skipped) -> History, Admin stats, average wait times
  * live queues right now: someone being served + several waiting in every service
Run from the backend folder (venv active):   python -m app.seed_activity
Add --yes to skip the confirmation. WARNING: clears all existing queue entries, history and notifications.
"""
import random
import re
import sys
from datetime import timedelta

from . import db, queue_service as qs
from .security import hash_password
from .seed import seed_demo_data

DOMAIN = "demo.queueless.edu"
FIRST = ["Aarav", "Diya", "Rohan", "Ananya", "Vihaan", "Isha", "Kabir", "Meera", "Arjun", "Saanvi", "Aditya", "Priya",
         "Karan", "Neha", "Rahul", "Sneha", "Siddharth", "Pooja", "Yash", "Tanvi", "Nikhil", "Riya", "Manav", "Kavya",
         "Harsh", "Aditi", "Dev", "Shreya", "Omkar", "Nandini", "Tejas", "Pallavi", "Varun", "Mitali", "Sahil", "Ritu"]
LAST = ["Sharma", "Patil", "Deshmukh", "Iyer", "Verma", "Kulkarni", "Joshi", "Nair", "Gupta", "Reddy", "Shah", "Mehta",
        "Khan", "Singh", "Pawar", "Jadhav", "Rao", "Menon", "Bose", "Kapoor"]
# (min, max) completed visits per weekday and typical waiting-line size right now
VOLUME = {"C": (30, 48), "L": (14, 24), "S": (12, 20), "A": (10, 18)}
LIVE_QUEUE = {"C": 7, "L": 3, "S": 5, "A": 4}


def build_entry(rng, service, user_id, number, joined, wait, svc_min, outcome):
    called = joined + timedelta(minutes=wait)
    entry = {
        "user_id": user_id, "service_id": service["_id"], "token_number": number,
        "token": f"{service['code']}-{number:02d}", "active": False,
        "notified": {"approaching": True, "almost": True}, "joined_at": joined,
        "called_at": called, "completed_at": None, "service_minutes": None,
    }
    if outcome == "served":
        entry.update(status="served", completed_at=called + timedelta(minutes=svc_min), service_minutes=round(svc_min, 2))
    elif outcome == "skipped":
        entry.update(status="skipped", completed_at=called)
    else:  # left before being called
        entry.update(status="left", called_at=None, completed_at=joined + timedelta(minutes=wait))
    return entry


def history_for(entry, service, outcome):
    end = entry["completed_at"]
    wait = (entry["called_at"] or end) - entry["joined_at"]
    return {
        "user_id": entry["user_id"], "entry_id": entry["_id"], "service_id": service["_id"],
        "service_name": service["name"], "token": entry["token"], "outcome": outcome,
        "wait_minutes": round(wait.total_seconds() / 60, 1),
        "service_minutes": entry["service_minutes"] and round(entry["service_minutes"], 1),
        "joined_at": entry["joined_at"], "completed_at": end,
    }


def main():
    db.init_db()
    seed_demo_data()
    if "--yes" not in sys.argv:
        ans = input("This CLEARS all queue entries, history and notifications and adds demo activity. Continue? (y/n) ")
        if ans.strip().lower() != "y":
            print("Cancelled.")
            return
    rng = random.Random()

    # ---- clean slate for activity data ----
    for col in (db.entries(), db.history(), db.notifications(), db.counters()):
        col.delete_many({})
    db.users().delete_many({"email": {"$regex": re.escape("@" + DOMAIN) + "$"}})
    db.services().update_many({}, {"$set": {"paused": False}})

    # ---- students ----
    pw = hash_password("Student@123")
    names = set()
    while len(names) < 36:
        names.add((rng.choice(FIRST), rng.choice(LAST)))
    docs = []
    for i, (f, l) in enumerate(sorted(names)):
        docs.append({
            "name": f"{f} {l}", "email": f"{f}.{l}{i + 1}@{DOMAIN}".lower(), "password_hash": pw, "role": "student",
            "student_id": f"{rng.choice(['CS', 'IT', 'ME', 'EC'])}{rng.randint(21, 25)}{rng.randint(100, 999)}",
            "phone": None, "assigned_service_id": None, "active": True,
            "created_at": qs.now() - timedelta(days=rng.randint(15, 120)),
        })
    ids = db.users().insert_many(docs).inserted_ids
    demo_ids = [u["_id"] for u in db.users().find({"role": "student", "email": {"$in": ["student@queueless.edu", "student2@queueless.edu", "student3@queueless.edu"]}})]
    shuffled = ids[:]
    rng.shuffle(shuffled)
    live_users = iter(shuffled)  # distinct students for the live queues (so nobody is in two lines at once)

    now = qs.now()
    today0 = qs.day_start()
    services = list(db.services().find())
    history_rows = []

    def pick_user():
        return rng.choice(demo_ids) if (demo_ids and rng.random() < 0.06) else rng.choice(ids)

    pending = []  # (entry, service, outcome)

    # ---- 14 days of history ----
    for service in services:
        lo, hi = VOLUME.get(service["code"], (8, 14))
        avg = float(service.get("avg_service_minutes", 5))
        for d in range(14, 0, -1):
            day0 = today0 - timedelta(days=d)
            weekday = day0.astimezone(qs._tz()).weekday()
            if weekday == 6:
                continue
            n = rng.randint(lo, hi) // (2 if weekday == 5 else 1)
            t = day0 + timedelta(hours=3, minutes=30)  # ~9:00 local for UTC+5:30; fine for demo data
            mean_gap = 8 * 60 / max(n, 1)
            for number in range(1, n + 1):
                t += timedelta(minutes=rng.expovariate(1 / mean_gap))
                r = rng.random()
                outcome = "served" if r < 0.9 else ("left" if r < 0.96 else "skipped")
                wait = max(0.5, rng.gauss(avg * rng.uniform(1.5, 4.5), 2))
                svc = max(0.8, rng.gauss(avg, avg * 0.3))
                e = build_entry(rng, service, pick_user(), number, t, wait, svc, outcome)
                pending.append((e, service, outcome))

    # ---- today: some already served, one being served, several waiting ----
    for service in services:
        code = service["code"]
        avg = float(service.get("avg_service_minutes", 5))
        served_today = rng.randint(4, 12)
        number = 0
        for k in range(served_today):
            number += 1
            completed = now - timedelta(minutes=(served_today - k) * rng.uniform(4, 9) + 3)
            svc = max(0.8, rng.gauss(avg, avg * 0.3))
            wait = max(0.5, rng.gauss(avg * 2.5, 2))
            called = max(today0, completed - timedelta(minutes=svc))
            joined = max(today0, called - timedelta(minutes=wait))
            e = build_entry(rng, service, pick_user(), number, joined, (called - joined).total_seconds() / 60, svc, "served")
            e["completed_at"] = max(completed, called + timedelta(seconds=30))
            pending.append((e, service, "served"))

        waiting_n = max(1, LIVE_QUEUE.get(code, 2) + rng.randint(-1, 1))
        number += 1
        serving_user = next(live_users)
        called = now - timedelta(minutes=rng.uniform(0.5, 3))
        serving = {
            "user_id": serving_user, "service_id": service["_id"], "token_number": number,
            "token": f"{code}-{number:02d}", "status": "serving", "active": True,
            "notified": {"approaching": True, "almost": True}, "joined_at": max(today0, called - timedelta(minutes=rng.uniform(6, 20))),
            "called_at": called, "completed_at": None, "service_minutes": None,
        }
        pending.append((serving, service, "serving"))
        for j in range(waiting_n):
            number += 1
            joined = now - timedelta(minutes=(waiting_n - j) * rng.uniform(1.5, 3.5))
            pending.append(({
                "user_id": next(live_users), "service_id": service["_id"], "token_number": number,
                "token": f"{code}-{number:02d}", "status": "waiting", "active": True,
                "notified": {"approaching": False, "almost": False}, "joined_at": max(today0, joined),
                "called_at": None, "completed_at": None, "service_minutes": None,
            }, service, "waiting"))
        db.counters().insert_one({"_id": f"{service['_id']}:{qs.day_key()}", "seq": number})
        # the student being served gets their "your turn" alert
        qs.notify(serving_user, "turn", "It's your turn!", f"Token {code}-{number - waiting_n:02d} - please go to {service.get('location') or service['name']} now.", None)

    # ---- write everything ----
    for i in range(0, len(pending), 500):
        chunk = pending[i:i + 500]
        res = db.entries().insert_many([c[0] for c in chunk])
        for (entry, service, outcome), _id in zip(chunk, res.inserted_ids):
            entry["_id"] = _id
            if outcome in ("served", "left", "skipped"):
                history_rows.append(history_for(entry, service, outcome))
    db.history().insert_many(history_rows)
    for service in services:
        qs.check_notifications(service)  # "approaching" / "almost up" alerts for people near the front

    print(f"Done: {len(ids)} demo students, {len(pending)} queue entries, {len(history_rows)} history records.")
    print("Log in as student@queueless.edu / Student@123 (not in any queue, so you can join), or any @demo.queueless.edu student with Student@123.")


if __name__ == "__main__":
    main()
