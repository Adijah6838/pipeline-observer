from fastapi import FastAPI, Depends, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from sqlalchemy import func
from datetime import datetime
from typing import Optional

from .database import SessionLocal
from .models import Pipeline, PipelineRun, AlertRule, Alert
from .schemas import PipelineCreate, PipelineResponse, RunEvent, AlertRuleCreate, AlertResponse
from .workers.tasks import process_run_event
from .logging_config import setup_logging

logger = setup_logging()

app = FastAPI(title="Pipeline Observer API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

# ---------- PIPELINES ----------
@app.post("/api/pipelines", response_model=PipelineResponse)
def register_pipeline(payload: PipelineCreate, db: Session = Depends(get_db)):
    existing = db.query(Pipeline).filter_by(name=payload.name).first()
    if existing:
        raise HTTPException(status_code=400, detail="Pipeline already exists")
    p = Pipeline(name=payload.name, description=payload.description)
    db.add(p)
    db.commit()
    db.refresh(p)
    return p

@app.get("/api/pipelines")
def list_pipelines(db: Session = Depends(get_db)):
    return db.query(Pipeline).all()

# ---------- RUNS ----------
@app.post("/api/runs")
def submit_run_event(event: RunEvent, db: Session = Depends(get_db)):
    pipeline = db.query(Pipeline).filter_by(name=event.pipeline_name).first()
    if not pipeline:
        raise HTTPException(status_code=404, detail="Pipeline not registered")

    # Idempotency: same run_id should not be inserted twice
    existing = db.query(PipelineRun).filter_by(run_id=event.run_id).first()
    if existing:
        return {"message": "Run already processed", "run_id": event.run_id}

    run = PipelineRun(
        pipeline_id=pipeline.id,
        run_id=event.run_id,
        status=event.status,
        started_at=event.started_at,
        finished_at=event.finished_at,
        records_processed=event.records_processed,
        missing_values=event.missing_values,
        schema_changed=event.schema_changed,
        metadata_json=event.metadata_json,
    )
    db.add(run)
    db.commit()
    db.refresh(run)

    # Fire background task (non-fatal if Redis/Celery is down)
    try:
        process_run_event.delay(run.run_id)
    except Exception as e:
        print(f"[WARN] Celery dispatch failed: {e}")

    return {"message": "Event received", "run_id": run.run_id, "id": run.id}

@app.get("/api/runs")
def list_runs(
    pipeline_id: Optional[int] = None,
    status: Optional[str] = None,
    limit: int = Query(20, le=100),
    offset: int = 0,
    db: Session = Depends(get_db)
):
    q = db.query(PipelineRun)
    if pipeline_id:
        q = q.filter(PipelineRun.pipeline_id == pipeline_id)
    if status:
        q = q.filter(PipelineRun.status == status)
    total = q.count()
    rows = q.order_by(PipelineRun.started_at.desc()).limit(limit).offset(offset).all()
    return {"total": total, "limit": limit, "offset": offset, "data": rows}

# ---------- ALERT RULES ----------
@app.post("/api/alert-rules")
def create_alert_rule(payload: AlertRuleCreate, db: Session = Depends(get_db)):
    rule = AlertRule(
        pipeline_id=payload.pipeline_id,
        metric=payload.metric,
        threshold=payload.threshold,
    )
    db.add(rule)
    db.commit()
    db.refresh(rule)
    return rule

# ---------- ALERTS ----------
@app.get("/api/alerts")
def list_alerts(
    status: Optional[str] = None,
    limit: int = Query(20, le=100),
    offset: int = 0,
    db: Session = Depends(get_db)
):
    q = db.query(Alert)
    if status:
        q = q.filter(Alert.status == status)
    total = q.count()
    rows = q.order_by(Alert.created_at.desc()).limit(limit).offset(offset).all()
    return {"total": total, "limit": limit, "offset": offset, "data": rows}

@app.patch("/api/alerts/{alert_id}/acknowledge")
def acknowledge_alert(alert_id: int, db: Session = Depends(get_db)):
    a = db.query(Alert).filter_by(id=alert_id).first()
    if not a:
        raise HTTPException(404, "Alert not found")
    a.status = "ACKNOWLEDGED"
    db.commit()
    return a

@app.patch("/api/alerts/{alert_id}/resolve")
def resolve_alert(alert_id: int, db: Session = Depends(get_db)):
    a = db.query(Alert).filter_by(id=alert_id).first()
    if not a:
        raise HTTPException(404, "Alert not found")
    a.status = "RESOLVED"
    a.resolved_at = datetime.utcnow()
    db.commit()
    return a

# ---------- ANALYTICS ----------
@app.get("/api/analytics/summary")
def analytics_summary(db: Session = Depends(get_db)):
    total_runs = db.query(func.count(PipelineRun.id)).scalar() or 0
    failed_runs = db.query(func.count(PipelineRun.id)).filter(PipelineRun.status == "FAILED").scalar() or 0
    open_alerts = db.query(func.count(Alert.id)).filter(Alert.status == "OPEN").scalar() or 0
    avg_duration = db.query(func.avg(PipelineRun.duration_seconds)).scalar() or 0
    reliability = ((total_runs - failed_runs) / total_runs * 100) if total_runs else 0

    return {
        "total_runs": total_runs,
        "failed_runs": failed_runs,
        "open_alerts": open_alerts,
        "avg_duration_seconds": round(float(avg_duration), 2),
        "reliability_pct": round(reliability, 2),
    }

@app.get("/api/health")
def health():
    return {"status": "ok"}