from .celery_app import celery_app
from ..database import SessionLocal
from ..models import PipelineRun, AlertRule, Alert

@celery_app.task(name="process_run_event")
def process_run_event(run_id: str):
    db = SessionLocal()
    try:
        run = db.query(PipelineRun).filter_by(run_id=run_id).first()
        if not run:
            return {"error": "Run not found"}

        if run.started_at and run.finished_at:
            run.duration_seconds = (run.finished_at - run.started_at).total_seconds()

        rules = db.query(AlertRule).filter_by(pipeline_id=run.pipeline_id, is_active=True).all()
        triggered = []
        for rule in rules:
            value = None
            if rule.metric == "MISSING_VALUES":
                value = run.missing_values
            elif rule.metric == "DURATION":
                value = run.duration_seconds or 0
            elif rule.metric == "RECORDS_PROCESSED":
                value = run.records_processed

            if value is not None and value > rule.threshold:
                db.add(Alert(
                    rule_id=rule.id,
                    run_id=run.id,
                    message=f"Pipeline '{run.pipeline.name}' breached {rule.metric}: {value} > {rule.threshold}",
                    status="OPEN"
                ))
                triggered.append(rule.metric)

        if run.status == "FAILED":
            # rule_id=None for system-level failure alerts (no FK violation)
            db.add(Alert(
                rule_id=None,
                run_id=run.id,
                message=f"Pipeline '{run.pipeline.name}' run {run.run_id} FAILED",
                status="OPEN"
            ))
            triggered.append("FAILURE")

        db.commit()
        return {"run_id": run_id, "alerts_triggered": triggered}
    finally:
        db.close()