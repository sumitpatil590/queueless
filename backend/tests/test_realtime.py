import pytest

pytestmark = pytest.mark.usefixtures("clean")


def next_of_type(ws, wanted, limit=12):
    for _ in range(limit):
        msg = ws.receive_json()
        if msg["type"] == wanted:
            return msg
    raise AssertionError(f"no '{wanted}' message received")


def test_anonymous_visitor_is_told_when_a_queue_changes(client, make_user, make_service):
    svc, student = make_service(), make_user()
    with client.websocket_connect("/ws") as ws:
        assert ws.receive_json() == {"type": "hello", "authenticated": False}
        client.post("/api/queue/join", json={"service_id": svc["id"]}, headers=student["headers"])
        msg = next_of_type(ws, "queue")
        assert msg["service_id"] == svc["id"]


def test_student_receives_their_own_notification_instantly(client, make_user, make_service):
    svc = make_service()
    staff, student = make_user("staff", service=svc), make_user()
    client.post("/api/queue/join", json={"service_id": svc["id"]}, headers=student["headers"])
    with client.websocket_connect(f"/ws?token={student['token']}") as ws:
        assert ws.receive_json()["authenticated"] is True
        client.post("/api/staff/serve-next", headers=staff["headers"])
        msg = next_of_type(ws, "notification")
        assert msg["ntype"] == "turn"


def test_notifications_are_private_to_the_user(client, make_user, make_service):
    svc = make_service()
    staff, a, b = make_user("staff", service=svc), make_user(), make_user()
    client.post("/api/queue/join", json={"service_id": svc["id"]}, headers=a["headers"])
    with client.websocket_connect(f"/ws?token={b['token']}") as ws_b:
        ws_b.receive_json()
        client.post("/api/staff/serve-next", headers=staff["headers"])  # only A is called
        client.post("/api/queue/join", json={"service_id": svc["id"]}, headers=b["headers"])  # B gets their own pings
        seen = []
        for _ in range(6):
            try:
                seen.append(ws_b.receive_json())
            except Exception:  # noqa: BLE001
                break
            if len(seen) >= 3:
                break
        assert all(m["type"] != "notification" or m.get("ntype") != "turn" for m in seen)


def test_bad_token_is_treated_as_anonymous(client):
    with client.websocket_connect("/ws?token=nonsense") as ws:
        assert ws.receive_json()["authenticated"] is False


def test_health_reports_database(client):
    r = client.get("/api/health")
    assert r.status_code == 200 and r.json()["database"] == "queueless_test"
