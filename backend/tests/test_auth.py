import pytest

pytestmark = pytest.mark.usefixtures("clean")

VALID = {"name": "Asha Rao", "email": "asha@test.edu", "password": "Secret123"}


def test_register_creates_student_and_returns_token(client):
    r = client.post("/api/auth/register", json=VALID)
    assert r.status_code == 201
    body = r.json()
    assert body["user"]["role"] == "student" and body["token"]
    assert "password" not in str(body)


def test_register_cannot_choose_a_role(client):
    r = client.post("/api/auth/register", json={**VALID, "role": "admin"})
    assert r.status_code == 201 and r.json()["user"]["role"] == "student"


def test_register_rejects_duplicates_and_weak_passwords(client):
    assert client.post("/api/auth/register", json=VALID).status_code == 201
    assert client.post("/api/auth/register", json=VALID).status_code == 409
    assert client.post("/api/auth/register", json={**VALID, "email": "b@test.edu", "password": "short"}).status_code == 422
    assert client.post("/api/auth/register", json={**VALID, "email": "c@test.edu", "password": "nodigitshere"}).status_code == 422
    assert client.post("/api/auth/register", json={**VALID, "email": "not-an-email"}).status_code == 422


def test_login_success_and_failure(client):
    client.post("/api/auth/register", json=VALID)
    ok = client.post("/api/auth/login", json={"email": "ASHA@test.edu", "password": "Secret123"})
    assert ok.status_code == 200 and ok.json()["token"]
    assert client.post("/api/auth/login", json={"email": "asha@test.edu", "password": "wrong"}).status_code == 401
    assert client.post("/api/auth/login", json={"email": "nobody@test.edu", "password": "Secret123"}).status_code == 401


def test_password_is_stored_hashed(client):
    from app import db

    client.post("/api/auth/register", json=VALID)
    stored = db.users().find_one({"email": "asha@test.edu"})["password_hash"]
    assert stored != "Secret123" and stored.startswith("$2")


def test_protected_routes_need_a_token(client):
    assert client.get("/api/auth/me").status_code == 401
    assert client.get("/api/queue/my").status_code == 401
    assert client.get("/api/auth/me", headers={"Authorization": "Bearer garbage"}).status_code == 401


def test_role_based_access(client, make_user):
    student = make_user("student")
    assert client.get("/api/staff/queue", headers=student["headers"]).status_code == 403
    assert client.get("/api/admin/stats", headers=student["headers"]).status_code == 403
    staff = make_user("staff")
    assert client.get("/api/admin/stats", headers=staff["headers"]).status_code == 403
    assert client.post("/api/queue/join", json={"service_id": "x"}, headers=staff["headers"]).status_code == 403
    admin = make_user("admin")
    assert client.get("/api/admin/stats", headers=admin["headers"]).status_code == 200


def test_deactivated_account_is_locked_out(client, make_user):
    from app import db

    student = make_user("student")
    db.users().update_one({"_id": student["doc"]["_id"]}, {"$set": {"active": False}})
    assert client.get("/api/auth/me", headers=student["headers"]).status_code == 401
    assert client.post("/api/auth/login", json={"email": student["email"], "password": student["password"]}).status_code == 403


def test_change_password(client, make_user):
    u = make_user("student")
    assert client.post("/api/auth/change-password", json={"current_password": "bad", "new_password": "NewPass123"}, headers=u["headers"]).status_code == 400
    assert client.post("/api/auth/change-password", json={"current_password": u["password"], "new_password": "NewPass123"}, headers=u["headers"]).status_code == 200
    assert client.post("/api/auth/login", json={"email": u["email"], "password": "NewPass123"}).status_code == 200
