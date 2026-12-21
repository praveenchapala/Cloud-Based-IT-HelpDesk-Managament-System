import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity, AlertCircle, BarChart3, CheckCircle2, RefreshCw, Ticket
} from "lucide-react";
import {
  Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis
} from "recharts";
import { getMyAnalytics } from "../services/api";
import "./EmployeeAnalytics.css";

const PRESETS = [
  { label: "Last 7 days", days: 7 },
  { label: "Last 30 days", days: 30 },
  { label: "Last 90 days", days: 90 },
  { label: "Last 12 months", days: 365 }
];
const STATUS_COLORS = ["#3b82f6", "#8b5cf6", "#10b981", "#f59e0b", "#64748b"];
const number = (value) => new Intl.NumberFormat("en-IN").format(value ?? 0);
const duration = (ms) => {
  if (ms == null || !Number.isFinite(ms)) return "Not enough data";
  if (ms < 60_000) return "< 1 min";
  if (ms < 3_600_000) return `${Math.round(ms / 60_000)} min`;
  const hours = ms / 3_600_000;
  if (hours < 48) return `${hours.toFixed(1)} hrs`;
  return `${(hours / 24).toFixed(1)} days`;
};
const dateOnly = (date) => {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

function MetricCard({ label, value, note, icon: Icon, tone = "blue" }) {
  return (
    <article className="employee-analytics-kpi">
      <span className={`employee-analytics-kpi-icon tone-${tone}`}><Icon size={19} /></span>
      <div className="employee-analytics-kpi-copy">
        <span>{label}</span>
        <strong>{value}</strong>
        <small>{note}</small>
      </div>
    </article>
  );
}

function Panel({ title, subtitle, wide = false, children }) {
  return (
    <section className={`employee-analytics-panel${wide ? " employee-analytics-wide" : ""}`}>
      <div className="employee-analytics-panel-heading">
        <h3>{title}</h3>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {children}
    </section>
  );
}

function EmptyChart({ message = "No data available for this date range." }) {
  return <div className="employee-analytics-empty-chart">{message}</div>;
}

export default function EmployeeAnalytics() {
  const [range, setRange] = useState("30");
  const [custom, setCustom] = useState({ from: "", to: "" });
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const filters = useMemo(() => {
    if (range === "all") return {};
    if (range === "custom") return custom;
    const preset = PRESETS.find((item) => String(item.days) === range);
    if (!preset) return {};
    const to = new Date();
    const from = new Date(to);
    from.setUTCDate(from.getUTCDate() - (preset.days - 1));
    return { from: dateOnly(from), to: dateOnly(to) };
  }, [range, custom]);

  const load = useCallback(async () => {
    try {
      const params = Object.fromEntries(Object.entries(filters).filter(([, value]) => value));
      const result = await getMyAnalytics(params);
      setReport(result.data || null);
      setError("");
    } catch (err) {
      setError(err.response?.data?.message || "Unable to load your analytics. Please try again.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [filters]);

  useEffect(() => {
    const requestId = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(requestId);
  }, [load]);

  const data = report || {};
  const statusData = useMemo(
    () => Object.entries(data.statusCounts || {}).map(([name, value]) => ({ name, value })),
    [data.statusCounts]
  );
  const priorityData = useMemo(
    () => Object.entries(data.priorityCounts || {}).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value),
    [data.priorityCounts]
  );
  const categoryData = useMemo(
    () => Object.entries(data.categoryCounts || {}).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 8),
    [data.categoryCounts]
  );
  const monthlyData = useMemo(
    () => (data.monthlyTrend || []).map((item) => ({
      ...item,
      label: new Date(`${item.month}-01T00:00:00.000Z`).toLocaleDateString("en-IN", { month: "short", year: "2-digit", timeZone: "UTC" })
    })),
    [data.monthlyTrend]
  );

  const hasTickets = Number(data.total) > 0;

  return (
    <main className="employee-analytics-page">
      <header className="employee-analytics-heading">
        <div>
          <span className="employee-analytics-eyebrow">PERSONAL SERVICE INSIGHTS</span>
          <h2>My IT Support Analytics</h2>
          <p>A statistical view of your support requests and resolution history.</p>
        </div>
        <button className="employee-analytics-refresh" type="button" onClick={() => { setRefreshing(true); void load(); }} disabled={loading}>
          <RefreshCw size={15} className={refreshing ? "is-spinning" : ""} /> Refresh
        </button>
      </header>

      <section className="employee-analytics-filters" aria-label="Analytics date range">
        <label>
          Date range
          <select value={range} onChange={(event) => setRange(event.target.value)}>
            <option value="7">Last 7 days</option>
            <option value="30">Last 30 days</option>
            <option value="90">Last 90 days</option>
            <option value="365">Last 12 months</option>
            <option value="all">All time</option>
            <option value="custom">Custom range</option>
          </select>
        </label>
        {range === "custom" && (
          <>
            <label>From<input type="date" value={custom.from} max={custom.to || undefined} onChange={(event) => setCustom((value) => ({ ...value, from: event.target.value }))} /></label>
            <label>To<input type="date" value={custom.to} min={custom.from || undefined} onChange={(event) => setCustom((value) => ({ ...value, to: event.target.value }))} /></label>
          </>
        )}
        <span className="employee-analytics-filter-note">Metrics are calculated from your own tickets only.</span>
      </section>

      {error && <div className="employee-analytics-error" role="alert"><AlertCircle size={17} />{error}<button type="button" onClick={() => void load()}>Retry</button></div>}
      {loading && !report ? (
        <section className="employee-analytics-loading" role="status">
          <div className="employee-analytics-spinner" />
          <strong>Preparing your support statistics</strong>
          <span>Loading your ticket history…</span>
        </section>
      ) : report && hasTickets ? (
        <>
          <section className="employee-analytics-kpis" aria-label="Personal ticket statistics">
            <MetricCard label="Total tickets" value={number(data.total)} note="Tickets in selected period" icon={Ticket} />
            <MetricCard label="Resolved tickets" value={number(data.resolved)} note="Currently marked resolved" icon={CheckCircle2} tone="green" />
            <MetricCard label="Active tickets" value={number(data.active)} note="Open, in progress or waiting" icon={Activity} tone="purple" />
            <MetricCard label="Reopened tickets" value={number(data.reopened)} note="Tickets reopened at least once" icon={RefreshCw} tone="orange" />
          </section>

          <div className="employee-analytics-grid">
            <Panel title="Ticket activity" subtitle="Created and first resolved by month" wide>
              {monthlyData.length ? (
                <div className="employee-analytics-chart employee-analytics-chart-tall">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={monthlyData} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="created" name="Tickets created" fill="#5578e8" radius={[5, 5, 0, 0]} />
                      <Bar dataKey="resolved" name="Tickets resolved" fill="#16a37b" radius={[5, 5, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : <EmptyChart message="No dated tickets are available for the activity chart." />}
            </Panel>

            <Panel title="Ticket status distribution" subtitle="Current status of your tickets">
              {statusData.length ? (
                <div className="employee-analytics-chart">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={statusData} dataKey="value" nameKey="name" innerRadius="55%" outerRadius="78%" paddingAngle={3}>
                        {statusData.map((entry, index) => <Cell key={entry.name} fill={STATUS_COLORS[index % STATUS_COLORS.length]} />)}
                      </Pie>
                      <Tooltip formatter={(value) => number(value)} />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              ) : <EmptyChart />}
            </Panel>

            <Panel title="Tickets by priority" subtitle="Priority distribution">
              {priorityData.length ? (
                <div className="employee-analytics-chart">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={priorityData} layout="vertical" margin={{ top: 5, right: 12, left: 12, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                      <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                      <YAxis type="category" dataKey="name" width={70} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="value" name="Tickets" fill="#7c66d8" radius={[0, 5, 5, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : <EmptyChart />}
            </Panel>

            <Panel title="Top issue categories" subtitle="Based on ticket category, with department fallback">
              {categoryData.length ? (
                <div className="employee-analytics-chart">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={categoryData} layout="vertical" margin={{ top: 5, right: 12, left: 12, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                      <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                      <YAxis type="category" dataKey="name" width={95} tick={{ fontSize: 10 }} />
                      <Tooltip />
                      <Bar dataKey="value" name="Tickets" fill="#d18a38" radius={[0, 5, 5, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : <EmptyChart />}
            </Panel>

            <Panel title="Resolution statistics" subtitle="Based on valid creation and first-resolution timestamps" wide>
              <div className="employee-analytics-resolution-grid">
                <div><span>Average first response</span><strong>{duration(data.averageFirstResponseMs)}</strong><small>{number(data.responseSampleSize)} tickets included</small></div>
                <div><span>Average resolution</span><strong>{duration(data.averageResolutionMs)}</strong><small>{number(data.resolutionSampleSize)} tickets included</small></div>
                <div><span>Fastest resolution</span><strong>{duration(data.fastestResolutionMs)}</strong><small>First valid resolution duration</small></div>
                <div><span>Longest resolution</span><strong>{duration(data.longestResolutionMs)}</strong><small>First valid resolution duration</small></div>
              </div>
            </Panel>
          </div>
          <footer className="employee-analytics-footnote">
            Generated {report.generatedAt ? new Date(report.generatedAt).toLocaleString("en-IN") : "recently"} · Date filters use UTC calendar days. Resolution duration uses the first valid resolution event. {data.dataQuality?.missingCreationTimestamp ? `${number(data.dataQuality.missingCreationTimestamp)} ticket(s) without a valid creation date are excluded from date-based charts.` : ""}
          </footer>
        </>
      ) : report ? (
        <section className="employee-analytics-no-data">
          <BarChart3 size={30} />
          <h3>No ticket statistics yet</h3>
          <p>Your analytics will appear here after you submit support tickets.</p>
        </section>
      ) : null}
    </main>
  );
}
