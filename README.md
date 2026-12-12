# Pipeline Observer

AI Data Pipeline Observability Platform — tracks the health, quality, and reliability of data pipelines powering AI applications.

## Architecture
- **API**: FastAPI (Python)
- **Workers**: Celery + Redis (async event processing)
- **Database**: PostgreSQL 15
- **Frontend**: React + TypeScript + Vite + Recharts

## Quick Start

### 1. Start Infrastructure
```bash
docker compose up -d