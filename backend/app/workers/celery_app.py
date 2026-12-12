from celery import Celery

celery_app = Celery(
    "pipeline_observer",
    broker="redis://127.0.0.1:6380/0",
    backend="redis://127.0.0.1:6380/0",
    include=["app.workers.tasks"]
)

celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    enable_utc=True,
)