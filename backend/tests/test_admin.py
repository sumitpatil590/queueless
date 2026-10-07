import pytest

pytestmark = pytest.mark.usefixtures("clean")


def test_service_crud_and_duplicate_protection(client, make_user):
    admin = make_user("admin")
    h = admin["headers"]
    r = client.post("/api/admin/services", json={"name": "Hostel Office", "avg_service_minutes": 4}, headers=h)
    assert r.status_code == 201 and r.json()["code"] == "H"
    sid = r.json()["id"]
    assert client.post("/api/admin/services", json={"name": "Hostel Office"}, headers=h).status_code == 409
    up = client.patch(f"/api/admin/services/{sid}", json={"active": False}, headers=h)
    assert up.json()["status"] == "closed"
    assert client.delete(f"/api/admin/services/{sid}", headers=h).status_code == 200
    assert client.get("/api/services").json() == []


def test_cannot_delete_service_with_people_waiting(client, make_user, make_service):
    admin, student, svc = make_user("admin"), make_user(), make_service()
    client.post("/api/queue/join", json={"service_id": svc["id"]}, headers=student["headers"])
    assert client.delete(f"/api/admin/services/{svc['id']}", headers=admin["headers"]).status_code == 409


def test_services_list_is_public_and_live(client, make_user, make_service):
    svc, student = make_service(code="C"), make_user()
    client.post("/api/queue/join", json={"service_id": svc["id"]}, headers=student["headers"])
    rows = client.get("/api/services").json()  # no auth header
    assert rows[0]["waiting"] == 1 and rows[0]["status"] == "open"


def test_admin_creates_staff_who_can_work_their_service(client, make_user, make_service):
    admin, svc = make_user("admin"), make_service(code="L", name="Library")
    r = client.post("/api/admin/users", json={"name": "Lib Staff", "email": "lib@test.edu", "password": "Staff1234", "role": "staff", "assigned_service_id": svc["id"]}, headers=admin["headers"])
    assert r.status_code == 201
    login = client.post("/api/auth/login", json={"email": "lib@test.edu", "password": "Staff1234"}).json()
    q = client.get("/api/staff/queue", headers={"Authorization": f"Bearer {login['token']}"}).json()
    assert q["service"]["name"] == "Library"


def test_admin_cannot_lock_themselves_out(client, make_user):
    admin = make_user("admin")
    r = client.patch(f"/api/admin/users/{admin['id']}", json={"active": False}, headers=admin["headers"])
    assert r.status_code == 400
    assert client.delete(f"/api/admin/users/{admin['id']}", headers=admin["headers"]).status_code == 400


def test_deactivating_a_student_removes_them_from_queues(client, make_user, make_service):
    admin, student, svc = make_user("admin"), make_user(), make_service()
    client.post("/api/queue/join", json={"service_id": svc["id"]}, headers=student["headers"])
    client.patch(f"/api/admin/users/{student['id']}", json={"active": False}, headers=admin["headers"])
    assert client.get("/api/services").json()[0]["waiting"] == 0


def test_stats_and_analytics_reflect_real_activity(client, make_user, make_service):
    admin, svc = make_user("admin"), make_service(code="C", name="Canteen")
    staff, student = make_user("staff", service=svc), make_user()
    client.post("/api/queue/join", json={"service_id": svc["id"]}, headers=student["headers"])
    client.post("/api/staff/serve-next", headers=staff["headers"])
    client.post("/api/staff/serve-next", headers=staff["headers"])  # completes the visit

    stats = client.get("/api/admin/stats", headers=admin["headers"]).json()
    assert stats["served_today"] == 1 and stats["total_students"] == 1 and stats["total_staff"] == 1

    a = client.get("/api/admin/analytics?days=7", headers=admin["headers"]).json()
    assert a["kpis"]["visits"] == 1 and a["per_service"][0]["service"] == "Canteen"
    assert len(a["daily"]) == 7 and len(a["hourly"]) == 24
    assert client.get(f"/api/admin/analytics?days=7&service_id={svc['id']}", headers=admin["headers"]).status_code == 200


def test_csv_export(client, make_user, make_service):
    admin, svc = make_user("admin"), make_service(code="C", name="Canteen")
    staff, student = make_user("staff", service=svc), make_user(name="=HYPERLINK(1)")
    client.post("/api/queue/join", json={"service_id": svc["id"]}, headers=student["headers"])
    client.post("/api/staff/serve-next", headers=staff["headers"])
    client.post("/api/staff/serve-next", headers=staff["headers"])
    r = client.get("/api/admin/export/history.csv?days=7", headers=admin["headers"])
    assert r.status_code == 200 and r.headers["content-type"].startswith("text/csv")
    lines = r.text.strip().splitlines()
    assert lines[0].startswith("service,token,student,outcome")
    assert len(lines) == 2 and "C-01" in lines[1]
    assert "'=HYPERLINK" in lines[1]  # formula injection neutralised
