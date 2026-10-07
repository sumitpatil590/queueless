import pytest

from app import queue_service as qs

pytestmark = pytest.mark.usefixtures("clean")


def join(client, user, service):
    return client.post("/api/queue/join", json={"service_id": service["id"]}, headers=user["headers"])


def staff_do(client, staff, action):
    return client.post(f"/api/staff/{action}", headers=staff["headers"])


def my_queue(client, user):
    return client.get("/api/queue/my", headers=user["headers"]).json()


def history(client, user):
    return client.get("/api/queue/history", headers=user["headers"]).json()


def test_tokens_and_positions_are_sequential(client, make_user, make_service):
    svc = make_service(code="C", avg=5)
    a, b = make_user(), make_user()
    r1, r2 = join(client, a, svc), join(client, b, svc)
    assert r1.status_code == 201 and r1.json()["token"] == "C-01"
    assert r1.json()["position"] == 1 and r1.json()["people_ahead"] == 0
    assert r2.json()["token"] == "C-02" and r2.json()["position"] == 2 and r2.json()["people_ahead"] == 1
    assert r2.json()["estimated_wait_minutes"] == 5  # 1 person ahead x 5 min


def test_cannot_join_same_queue_twice_but_can_join_another(client, make_user, make_service):
    s1, s2 = make_service(), make_service()
    a = make_user()
    assert join(client, a, s1).status_code == 201
    dup = join(client, a, s1)
    assert dup.status_code == 409 and "already" in dup.json()["detail"]
    assert join(client, a, s2).status_code == 201
    assert len(my_queue(client, a)) == 2


def test_database_blocks_duplicate_active_entries(client, make_user, make_service):
    """Even if the API check were bypassed, the unique partial index must refuse a second active entry."""
    from pymongo.errors import DuplicateKeyError
    from app import db

    svc, a = make_service(), make_user()
    join(client, a, svc)
    with pytest.raises(DuplicateKeyError):
        db.entries().insert_one({"user_id": a["doc"]["_id"], "service_id": svc["_id"], "token_number": 99, "token": "X-99", "status": "waiting", "active": True})


def test_leave_moves_everyone_up_and_logs_history(client, make_user, make_service):
    svc = make_service()
    a, b, c = make_user(), make_user(), make_user()
    entries = [join(client, u, svc).json() for u in (a, b, c)]
    r = client.post("/api/queue/leave", json={"entry_id": entries[0]["id"]}, headers=a["headers"])
    assert r.status_code == 200
    assert my_queue(client, a) == []
    assert my_queue(client, b)[0]["position"] == 1 and my_queue(client, c)[0]["position"] == 2
    assert history(client, a)[0]["outcome"] == "left"
    # can rejoin afterwards, at the back
    assert join(client, a, svc).json()["position"] == 3


def test_cannot_leave_someone_elses_entry(client, make_user, make_service):
    svc, a, b = make_service(), make_user(), make_user()
    entry = join(client, a, svc).json()
    assert client.post("/api/queue/leave", json={"entry_id": entry["id"]}, headers=b["headers"]).status_code == 404


def test_serve_next_advances_queue_and_writes_history(client, make_user, make_service):
    svc = make_service(code="C")
    staff = make_user("staff", service=svc)
    a, b = make_user(), make_user()
    join(client, a, svc), join(client, b, svc)

    r = staff_do(client, staff, "serve-next")
    assert r.status_code == 200 and r.json()["message"] == "Now serving C-01"
    assert my_queue(client, a)[0]["status"] == "serving"
    qb = my_queue(client, b)[0]
    assert qb["position"] == 1 and qb["people_ahead"] == 0 and qb["now_serving"] == "C-01"

    r = staff_do(client, staff, "serve-next")
    assert r.json()["message"] == "Now serving C-02"
    assert my_queue(client, a) == []
    h = history(client, a)
    assert h[0]["outcome"] == "served" and h[0]["token"] == "C-01"
    assert my_queue(client, b)[0]["status"] == "serving"
    view = r.json()["queue"]
    assert view["service"]["served_today"] == 1 and view["serving"]["token"] == "C-02"


def test_serve_next_sends_turn_notification(client, make_user, make_service):
    svc = make_service()
    staff, a = make_user("staff", service=svc), make_user()
    join(client, a, svc)
    staff_do(client, staff, "serve-next")
    items = client.get("/api/notifications", headers=a["headers"]).json()["items"]
    assert any(n["type"] == "turn" and n["title"] == "It's your turn!" for n in items)


def test_serve_next_on_empty_queue_is_harmless(client, make_user, make_service):
    svc = make_service()
    staff = make_user("staff", service=svc)
    r = staff_do(client, staff, "serve-next")
    assert r.status_code == 200 and "empty" in r.json()["message"].lower()


def test_cannot_leave_while_being_served(client, make_user, make_service):
    svc = make_service()
    staff, a = make_user("staff", service=svc), make_user()
    entry = join(client, a, svc).json()
    staff_do(client, staff, "serve-next")
    assert client.post("/api/queue/leave", json={"entry_id": entry["id"]}, headers=a["headers"]).status_code == 409


def test_skip_then_recall(client, make_user, make_service):
    svc = make_service(code="C")
    staff, a = make_user("staff", service=svc), make_user()
    join(client, a, svc)
    staff_do(client, staff, "serve-next")
    assert staff_do(client, staff, "skip").json()["message"] == "Skipped C-01"
    assert history(client, a)[0]["outcome"] == "skipped"
    assert my_queue(client, a) == []
    assert staff_do(client, staff, "recall").json()["message"] == "Recalled C-01"
    assert my_queue(client, a)[0]["status"] == "serving"
    assert all(h["outcome"] != "skipped" for h in history(client, a))
    # nobody left to skip -> clear error, not a crash
    staff_do(client, staff, "serve-next")
    assert staff_do(client, staff, "skip").status_code == 409


def test_pause_blocks_joining_and_serving_until_resumed(client, make_user, make_service):
    svc = make_service()
    staff, a = make_user("staff", service=svc), make_user()
    assert staff_do(client, staff, "pause").json()["queue"]["service"]["status"] == "paused"
    assert join(client, a, svc).status_code == 409
    assert staff_do(client, staff, "serve-next").status_code == 409
    staff_do(client, staff, "resume")
    assert join(client, a, svc).status_code == 201


def test_closed_service_cannot_be_joined(client, make_user, make_service):
    svc = make_service(active=False)
    assert join(client, make_user(), svc).status_code == 409


def test_staff_only_control_their_own_service(client, make_user, make_service):
    mine, other = make_service(), make_service()
    staff, a = make_user("staff", service=mine), make_user()
    join(client, a, other)
    r = staff_do(client, staff, "serve-next")
    assert "empty" in r.json()["message"].lower()
    assert my_queue(client, a)[0]["status"] == "waiting"


def test_wait_estimate_uses_recent_real_service_times(client, make_user, make_service):
    from app import db

    svc = make_service(avg=10)  # configured default is 10 min...
    for i in range(3):  # ...but three real visits took 2 min each
        db.entries().insert_one({"service_id": svc["_id"], "status": "served", "active": False, "service_minutes": 2.0, "completed_at": qs.now()})
    a, b = make_user(), make_user()
    join(client, a, svc)
    assert join(client, b, svc).json()["estimated_wait_minutes"] == 2


def test_default_average_used_until_three_visits_exist(client, make_user, make_service):
    svc = make_service(avg=7)
    a, b = make_user(), make_user()
    join(client, a, svc)
    assert join(client, b, svc).json()["estimated_wait_minutes"] == 7


def test_alerts_are_sent_once_each(client, make_user, make_service):
    svc = make_service()
    users = [make_user() for _ in range(3)]
    for u in users:
        join(client, u, svc)
    # third in line (2 people ahead) -> "approaching"; first two -> "almost up"
    types = lambda u: [n["type"] for n in client.get("/api/notifications", headers=u["headers"]).json()["items"]]
    assert types(users[2]).count("approaching") == 1
    assert types(users[0]).count("almost") == 1
    qs.check_notifications(svc)  # running the check again must not duplicate alerts
    qs.check_notifications(svc)
    assert types(users[2]).count("approaching") == 1 and types(users[0]).count("almost") == 1


def test_people_ahead_alerts_follow_the_queue(client, make_user, make_service):
    svc = make_service()
    staff = make_user("staff", service=svc)
    users = [make_user() for _ in range(5)]
    for u in users:
        join(client, u, svc)
    staff_do(client, staff, "serve-next")  # user0 serving, user1 position 1, user4 position 4
    types = [n["type"] for n in client.get("/api/notifications", headers=users[4]["headers"]).json()["items"]]
    assert "approaching" in types  # 3 ahead after the first call


def test_notifications_read_flow(client, make_user, make_service):
    svc = make_service()
    a = make_user()
    join(client, a, svc)
    data = client.get("/api/notifications", headers=a["headers"]).json()
    assert data["unread"] >= 1
    client.post("/api/notifications/read-all", headers=a["headers"])
    assert client.get("/api/notifications", headers=a["headers"]).json()["unread"] == 0


def test_daily_token_counter_never_repeats(client, make_user, make_service):
    svc = make_service(code="Z")
    a = make_user()
    first = join(client, a, svc).json()
    client.post("/api/queue/leave", json={"entry_id": first["id"]}, headers=a["headers"])
    assert join(client, a, svc).json()["token"] == "Z-02"
