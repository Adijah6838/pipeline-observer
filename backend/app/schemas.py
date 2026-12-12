from pydantic import BaseModel
from datetime import datetime
from typing import Optional, Dict, Any

class PipelineCreate(BaseModel):
    name: str
    description: Optional[str] = None

class PipelineResponse(BaseModel):
    id: int
    name: str
    description: Optional[str]
    created_at: datetime
    class Config:
        from_attributes = True

class RunEvent(BaseModel):
    pipeline_name: str
    run_id: str
    status: str # SUCCESS, FAILED, RUNNING
    started_at: datetime
    finished_at: Optional[datetime] = None
    records_processed: int = 0
    missing_values: int = 0
    schema_changed: bool = False
    metadata_json: Optional[Dict[str, Any]] = None

class AlertRuleCreate(BaseModel):
    pipeline_id: int
    metric: str # FAILURES, MISSING_VALUES, DURATION
    threshold: float

class AlertResponse(BaseModel):
    id: int
    message: str
    status: str
    created_at: datetime
    class Config:
        from_attributes = True