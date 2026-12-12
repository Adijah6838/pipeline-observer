import { useEffect, useState } from "react";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import { Activity, AlertTriangle, CheckCircle, Clock, RefreshCw, Play } from "lucide-react";
import { api, Summary, Run, Alert } from "./api/client";

export default function App() {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [runs, setRuns] = useState<Run[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [loading, setLoading] = useState(false);

  async function refresh() {
    setLoading(true);
    try {
      const [s, r, a] = await Promise.all([
        api.getSummary(),
        api.getRuns(20),
        api.getAlerts(20),
      ]);
      setSummary(s);
      setRuns(r.data);
      setAlerts(a.data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { refresh(); }, []);

  async function handleAck(id: number) { await api.ackAlert(id); refresh(); }
  async function handleResolve(id: number) { await api.resolveAlert(id); refresh(); }

  async function injectFakeRun() {
    const runId = `run-${Date.now()}`;
    await api.submitRun({
      pipeline_name: "sales_etl",
      run_id: runId,
      status: Math.random() > 0.5 ? "SUCCESS" : "FAILED",
      started_at: new Date(Date.now() - 120000).toISOString(),
      finished_at: new Date().toISOString(),
      records_processed: Math.floor(Math.random() * 2000),
      missing_values: Math.floor(Math.random() * 200),
    });
    setTimeout(refresh, 1000);
  }

  const trend = [...runs]
    .sort((a, b) => new Date(a.started_at).getTime() - new Date(b.started_at).getTime())
    .map((r) => ({
      run_id: r.run_id,
      duration: r.duration_seconds || 0,
      missing: r.missing_values,
    }));

  const card = { background: "#1e1e2e", padding: 20, borderRadius: 8, flex: 1, color: "#fff" };
  const kpiLabel = { fontSize: 13, color: "#a0a0b0", textTransform: "uppercase" as const, letterSpacing: "0.05em", display: "flex", alignItems: "center", gap: 6 };
  const kpiValue = { fontSize: 32, fontWeight: "bold" as const, margin: "8px 0" };

  return (
    <div style={{ minHeight: "100vh", background: "#0f0f1a", padding: 30, fontFamily: "system-ui", color: "#fff" }}>
      <div style={{ maxWidth: 1300, margin: "0 auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24 }}>
          <div>
            <h1 style={{ margin: 0 }}>Pipeline Observer</h1>
            <p style={{ margin: "4px 0 0 0", color: "#a0a0b0" }}>AI Data Pipeline Observability</p>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button onClick={injectFakeRun} style={{ background: "#22cc55", color: "#fff", border: "none", padding: "10px 18px", borderRadius: 6, cursor: "pointer", display: "flex", alignItems: "center", gap: 8 }}>
              <Play size={16} /> Inject Run
            </button>
            <button onClick={refresh} disabled={loading} style={{ background: "#4444ff", color: "#fff", border: "none", padding: "10px 18px", borderRadius: 6, cursor: "pointer", display: "flex", alignItems: "center", gap: 8 }}>
              <RefreshCw size={16} /> {loading ? "..." : "Refresh"}
            </button>
          </div>
        </div>

        {summary && (
          <div style={{ display: "flex", gap: 16, marginBottom: 24 }}>
            <div style={card}><div style={kpiLabel}><Activity size={14} /> Total Runs</div><div style={kpiValue}>{summary.total_runs}</div></div>
            <div style={card}><div style={kpiLabel}><AlertTriangle size={14} /> Failed</div><div style={{ ...kpiValue, color: "#ff5555" }}>{summary.failed_runs}</div></div>
            <div style={card}><div style={kpiLabel}><AlertTriangle size={14} /> Open Alerts</div><div style={{ ...kpiValue, color: "#ffaa00" }}>{summary.open_alerts}</div></div>
            <div style={card}><div style={kpiLabel}><CheckCircle size={14} /> Reliability</div><div style={{ ...kpiValue, color: summary.reliability_pct > 90 ? "#22cc55" : "#ff5555" }}>{summary.reliability_pct.toFixed(1)}%</div></div>
            <div style={card}><div style={kpiLabel}><Clock size={14} /> Avg Duration</div><div style={kpiValue}>{summary.avg_duration_seconds.toFixed(1)}s</div></div>
          </div>
        )}

        <div style={{ ...card, marginBottom: 24 }}>
          <h3 style={{ margin: "0 0 16px 0" }}>Run Trends</h3>
          {trend.length === 0 ? (
            <p style={{ color: "#666" }}>No runs yet. Click "Inject Run".</p>
          ) : (
            <div style={{ height: 260 }}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#333" />
                  <XAxis dataKey="run_id" stroke="#888" />
                  <YAxis stroke="#888" />
                  <Tooltip contentStyle={{ background: "#1e1e2e", border: "1px solid #444" }} />
                  <Line type="monotone" dataKey="duration" stroke="#4488ff" name="Duration (s)" />
                  <Line type="monotone" dataKey="missing" stroke="#ff5555" name="Missing" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div style={{ display: "flex", gap: 16 }}>
          <div style={{ ...card, flex: 2 }}>
            <h3 style={{ marginTop: 0 }}>Recent Runs</h3>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr>
                  <th style={{ textAlign: "left", padding: 10, borderBottom: "1px solid #333", fontSize: 13, color: "#a0a0b0" }}>Run ID</th>
                  <th style={{ textAlign: "left", padding: 10, borderBottom: "1px solid #333", fontSize: 13, color: "#a0a0b0" }}>Status</th>
                  <th style={{ textAlign: "left", padding: 10, borderBottom: "1px solid #333", fontSize: 13, color: "#a0a0b0" }}>Duration</th>
                  <th style={{ textAlign: "left", padding: 10, borderBottom: "1px solid #333", fontSize: 13, color: "#a0a0b0" }}>Records</th>
                  <th style={{ textAlign: "left", padding: 10, borderBottom: "1px solid #333", fontSize: 13, color: "#a0a0b0" }}>Missing</th>
                </tr>
              </thead>
              <tbody>
                {runs.map((r) => (
                  <tr key={r.id}>
                    <td style={{ padding: 10, borderBottom: "1px solid #2a2a3a" }}>{r.run_id}</td>
                    <td style={{ padding: 10, borderBottom: "1px solid #2a2a3a" }}>
                      <span style={{ padding: "2px 10px", borderRadius: 12, fontSize: 12, background: r.status === "SUCCESS" ? "#1a7f37" : "#b02020", color: "#fff" }}>{r.status}</span>
                    </td>
                    <td style={{ padding: 10, borderBottom: "1px solid #2a2a3a" }}>{r.duration_seconds ? `${r.duration_seconds.toFixed(1)}s` : "—"}</td>
                    <td style={{ padding: 10, borderBottom: "1px solid #2a2a3a" }}>{r.records_processed}</td>
                    <td style={{ padding: 10, borderBottom: "1px solid #2a2a3a", color: r.missing_values > 50 ? "#ff5555" : "#fff" }}>{r.missing_values}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div style={{ ...card, flex: 1 }}>
            <h3 style={{ marginTop: 0 }}>🚨 Active Alerts</h3>
            {alerts.length === 0 ? (
              <p style={{ color: "#666" }}>No alerts.</p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {alerts.map((a) => (
                  <div key={a.id} style={{ background: "#2a2a3a", padding: 12, borderRadius: 6, borderLeft: `4px solid ${a.status === "OPEN" ? "#ff5555" : a.status === "ACKNOWLEDGED" ? "#ffaa00" : "#22cc55"}` }}>
                    <div style={{ fontSize: 13, marginBottom: 6 }}>{a.message}</div>
                    <div style={{ fontSize: 11, color: "#888", marginBottom: 8 }}>{a.status} • {new Date(a.created_at).toLocaleString()}</div>
                    {a.status === "OPEN" && (
                      <div style={{ display: "flex", gap: 6 }}>
                        <button onClick={() => handleAck(a.id)} style={{ fontSize: 11, padding: "4px 8px", background: "#ffaa00", border: "none", borderRadius: 4, cursor: "pointer" }}>Acknowledge</button>
                        <button onClick={() => handleResolve(a.id)} style={{ fontSize: 11, padding: "4px 8px", background: "#22cc55", border: "none", borderRadius: 4, cursor: "pointer" }}>Resolve</button>
                      </div>
                    )}
                    {a.status === "ACKNOWLEDGED" && (
                      <button onClick={() => handleResolve(a.id)} style={{ fontSize: 11, padding: "4px 8px", background: "#22cc55", border: "none", borderRadius: 4, cursor: "pointer" }}>Resolve</button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}