import pytest
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_health():
    r = client.get("/api/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"


def test_register_pipeline():
    r = client.post("/api/pipelines", json={"name": "pytest_pipeline", "description": "test"})
    assert r.status_code in (200, 400)


def test_submit_run_idempotent():
    client.post("/api/pipelines", json={"name": "pytest_pipeline", "description": "test"})
    payload = {
        "pipeline_name": "pytest_pipeline",
        "run_id": "pytest-run-001",
        "status": "SUCCESS",
        "started_at": "2026-12-12T10:00:00",
        "finished_at": "2026-12-12T10:05:00",
        "records_processed": 100,
        "missing_values": 5,
    }
    r1 = client.post("/api/runs", json=payload)
    r2 = client.post("/api/runs", json=payload)
    assert r1.status_code == 200
    assert r2.status_code == 200
    assert r2.json()["message"] == "Run already processed"


def test_analytics_structure():
    r = client.get("/api/analytics/summary")
    assert r.status_code == 200
    data = r.json()
    assert "total_runs" in data
    assert "reliability_pct" in data
    assert "open_alerts" in data


def test_pagination():
    r = client.get("/api/runs?limit=5&offset=0")
    assert r.status_code == 200
    body = r.json()
    assert body["limit"] == 5
    assert body["offset"] == 0
    assert isinstance(body["data"], list)