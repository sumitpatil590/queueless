"""
Optional background "campus traffic" so the app always looks in use (DEMO_TRAFFIC=true).
Every few seconds, for each open service it:
  * tops the waiting line up with demo students so no queue ever shows 0
  * "autopilot": acts like a counter - demo students are served in 20-45 s each (DEMO_SERVE_*_SECONDS) so a real
    student who joins is called within a couple of minutes instead of waiting for realistic service times, and a real
    student's token is completed DEMO_REAL_SERVE_SECONDS after they are called (set 0 to leave real tokens to staff).
Uses the normal queue logic, so history, averages and notifications behave exactly like real use.
Run with a single backend process (the default for uvicorn).
"""
import random
import re
import threading

from fastapi import HTTPException

from . import config, db, queue_service as qs
from .security import hash_password
from .seed_activity import DOMAIN, FIRST, LAST

_stop = threading.Event()


def _demo_users():
    return list(db.users().find({"email": {"$regex": re.escape("@" + DOMAIN) + "$"}, "active": True}))


def ensure_students(minimum=30):
    if db.users().count_documents({"email": {"$regex": re.escape("@" + DOMAIN) + "$"}}) >= minimum:
        return
    pw = hash_password("Student@123")
    docs, seen = [], set()
    while len(docs) < minimum:
        f, l = random.choice(FIRST), random.choice(LAST)
        email = f"{f}.{l}{len(docs) + 1}@{DOMAIN}".lower()
        if (f, l) in seen:
            continue
        seen.add((f, l))
        docs.append({"name": f"{f} {l}", "email": email, "password_hash": pw, "role": "student",
                     "student_id": f"CS{random.randint(21, 25)}{random.randint(100, 999)}", "phone": None,
                     "assigned_service_id": None, "active": True, "created_at": qs.now()})
    try:
        db.users().insert_many(docs, ordered=False)
    except Exception:  # duplicate emails from an earlier run are fine
        pass


def tick():
    users = _demo_users()
    if not users:
        return
    demo_ids = {u["_id"] for u in users}
    for service in list(db.services().find({"active": True})):
        if service.get("paused"):
            continue
        sid = service["_id"]
        waiting = db.entries().count_documents({"service_id": sid, "status": "waiting"})
        want = 0
        if waiting < config.DEMO_MIN_WAITING:
            want = config.DEMO_MIN_WAITING - waiting
        elif waiting < config.DEMO_MIN_WAITING + 4 and random.random() < 0.25:
            want = 1
        if want:
            busy = {e["user_id"] for e in db.entries().find({"service_id": sid, "active": True}, {"user_id": 1})}
            free = [u for u in users if u["_id"] not in busy]
            random.shuffle(free)
            for u in free[:want]:
                try:
                    qs.join_queue(u, str(sid))
                except HTTPException:
                    break

        serving = db.entries().find_one({"service_id": sid, "status": "serving"})
        try:
            if serving:
                age = (qs.now() - (serving.get("called_at") or qs.now())).total_seconds()
                if serving["user_id"] in demo_ids:
                    if age >= random.uniform(config.DEMO_SERVE_MIN_SECONDS, config.DEMO_SERVE_MAX_SECONDS):
                        qs.serve_next(service)
                elif config.DEMO_REAL_SERVE_SECONDS > 0 and age >= config.DEMO_REAL_SERVE_SECONDS:
                    qs.serve_next(service)  # autopilot finishes a real student's visit, like a counter would
            else:
                nxt = db.entries().find_one({"service_id": sid, "status": "waiting"}, sort=[("token_number", 1)])
                if nxt and (nxt["user_id"] in demo_ids or config.DEMO_REAL_SERVE_SECONDS > 0):
                    qs.serve_next(service)
        except HTTPException:
            pass


def start():
    if not config.DEMO_TRAFFIC:
        return
    ensure_students()
    try:
        tick()
    except Exception as exc:  # noqa: BLE001
        print(f"[QueueLess] demo traffic first tick failed: {exc}")

    def loop():
        while not _stop.wait(config.DEMO_TICK_SECONDS):
            try:
                tick()
            except Exception as exc:  # noqa: BLE001
                print(f"[QueueLess] demo traffic error: {exc}")

    threading.Thread(target=loop, daemon=True, name="demo-traffic").start()
    print(f"[QueueLess] Demo traffic ON (min {config.DEMO_MIN_WAITING} waiting per service, every {config.DEMO_TICK_SECONDS}s).")


def stop():
    _stop.set()
