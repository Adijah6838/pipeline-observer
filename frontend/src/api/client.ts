const API_BASE = "http://localhost:8000/api";

async function get<T>(path: string): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`);
  if (!res.ok) throw new Error(`GET ${path} failed: ${res.status}`);
  return res.json();
}

async function post<T>(path: string, body: any): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`POST ${path} failed: ${res.status}`);
  return res.json();
}

async function patch<T>(path: string): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, { method: "PATCH" });
  if (!res.ok) throw new Error(`PATCH ${path} failed: ${res.status}`);
  return res.json();
}

export type Summary = {
  total_runs: number;
  failed_runs: number;
  open_alerts: number;
  avg_duration_seconds: number;
  reliability_pct: number;
};

export type Pipeline = { id: number; name: string; description: string | null };
export type Run = {
  id: number; run_id: string; status: string;
  started_at: string; finished_at: string | null;
  duration_seconds: number | null;
  records_processed: number; missing_values: number;
};
export type Alert = {
  id: number; rule_id: number | null; run_id: number;
  message: string; status: string; created_at: string;
};

export const api = {
  getSummary: () => get<Summary>("/analytics/summary"),
  getPipelines: () => get<Pipeline[]>("/pipelines"),
  getRuns: (limit = 20) => get<{ data: Run[]; total: number }>(`/runs?limit=${limit}`),
  getAlerts: (limit = 20) => get<{ data: Alert[]; total: number }>(`/alerts?limit=${limit}`),
  createPipeline: (name: string, description: string) =>
    post<Pipeline>("/pipelines", { name, description }),
  submitRun: (payload: any) => post<any>("/runs", payload),
  ackAlert: (id: number) => patch<Alert>(`/alerts/${id}/acknowledge`),
  resolveAlert: (id: number) => patch<Alert>(`/alerts/${id}/resolve`),
};