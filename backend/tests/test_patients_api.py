from .conftest import record


def post(client, n):
    return client.post("/patients", json=record(n))


def test_assignment_records_end_to_end(client):
    expected = {1: 201, 2: 422, 3: 201, 4: 422, 5: 201, 6: 409, 7: 201, 8: 422, 9: 201, 10: 201}
    got = {n: post(client, n) for n in expected}
    assert {n: r.status_code for n, r in got.items()} == expected

    assert [e["field"] for e in got[2].json()["errors"]] == ["email"]
    assert "calendar date" in got[4].json()["errors"][0]["message"]
    assert {e["field"] for e in got[8].json()["errors"]} == {"date_of_birth", "email"}
    dup = got[6].json()
    assert dup["code"] == "duplicate_patient" and dup["existing_patient_id"] == got[1].json()["id"]
    assert dup["matched_fields"] == ["full_name", "date_of_birth", "email"]

    # values are stored exactly as supplied (no range-based rejection: 18.6 haemoglobin, 7.6 haemoglobin)
    page = client.get("/patients").json()
    assert page["total"] == 6
    assert {p["full_name"] for p in page["items"]} == {"Robyn Pears", "Darryl Tim", "Sam Kerr", "Madison XI", "Tenille Singh", "Prem Kumar"}
    darryl = next(p for p in page["items"] if p["full_name"] == "Darryl Tim")
    assert (darryl["glucose"], darryl["haemoglobin"], darryl["cholesterol"]) == (240, 18.6, 326)
    assert darryl["date_of_birth"] == "1993-11-12"


def test_update_delete_and_persistence_of_changes(client):
    ids = {n: post(client, n).json()["id"] for n in (1, 3, 10)}
    prem = ids[10]
    body = {**record(10), "email": "gokul@infocare.com"}
    r = client.put(f"/patients/{prem}", json=body)
    assert r.status_code == 200 and r.json()["email"] == "gokul@infocare.com"
    assert client.get(f"/patients/{prem}").json()["email"] == "gokul@infocare.com"

    assert client.delete(f"/patients/{ids[3]}").status_code == 200
    assert client.get(f"/patients/{ids[3]}").status_code == 404
    assert client.delete(f"/patients/{ids[3]}").status_code == 404
    assert client.get("/patients").json()["total"] == 2


def test_update_cannot_create_duplicate(client):
    a = post(client, 1).json()["id"]
    post(client, 3)
    r = client.put(f"/patients/{a}", json={**record(1), "email": "timd@smh.com.au"})
    assert r.status_code == 409 and r.json()["matched_fields"] == ["email"]


def test_search_filter_pagination_and_stats(client):
    for n in (1, 3, 5, 7, 9, 10):
        post(client, n)
    assert client.get("/patients", params={"q": "robyn"}).json()["total"] == 1
    assert client.get("/patients", params={"q": "TELSTRA"}).json()["total"] == 1
    assert client.get("/patients", params={"page_size": 4, "page": 2}).json()["pages"] == 2
    assert client.get("/patients", params={"status": "unanalysed"}).json()["total"] == 6
    pid = client.get("/patients", params={"q": "robyn"}).json()["items"][0]["id"]
    assert client.post(f"/patients/{pid}/generate-remarks").status_code == 200
    stats = client.get("/stats").json()
    assert stats["total_patients"] == 6 and stats["analyses_generated"] == 1
    assert stats["requiring_attention"] == 1 and stats["pending_analysis"] == 5
    assert stats["recent_activity"][0]["type"] == "analysed"


def test_generate_remarks_persists_and_changed_values_clear_them(client):
    pid = post(client, 7).json()["id"]
    r = client.post(f"/patients/{pid}/generate-remarks")
    assert r.status_code == 200
    data = r.json()
    assert data["risk_status"] == "attention" and "Informational only" in data["remarks"]
    assert client.get(f"/patients/{pid}").json()["remarks"] == data["remarks"]

    same = client.put(f"/patients/{pid}", json={**record(7), "email": "new@example.com"}).json()
    assert same["remarks"] and same["remarks_cleared"] is False
    changed = client.put(f"/patients/{pid}", json={**record(7), "glucose": "99"}).json()
    assert changed["remarks"] is None and changed["remarks_cleared"] is True


def test_not_found_and_health(client):
    assert client.get("/patients/999").status_code == 404
    assert client.post("/patients/999/generate-remarks").status_code == 404
    assert client.get("/patients/abc").status_code == 422
    assert client.get("/health").json()["database"] == "connected"


def test_missing_and_malformed_fields(client):
    r = client.post("/patients", json={"full_name": "A B"})
    assert r.status_code == 422
    assert {e["field"] for e in r.json()["errors"]} == {"date_of_birth", "email", "glucose", "haemoglobin", "cholesterol"}
    assert client.post("/patients", json={**record(1), "glucose": "high"}).json()["errors"][0]["field"] == "glucose"
