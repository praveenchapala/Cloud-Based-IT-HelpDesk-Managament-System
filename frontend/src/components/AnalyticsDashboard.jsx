import { useCallback, useEffect, useState } from "react";
import {
  Activity, AlertTriangle, CalendarCheck, CheckCircle2, Clock3,
  RefreshCw, Ticket, Users
} from "lucide-react";
import {
  Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer,
  Tooltip, XAxis, YAxis
} from "recharts";
import { getAnalyticsOverview } from "../services/api";
import "./analytics.css";

const initialFilters = { from: "", to: "", department: "", priority: "" };
const number = (value) => new Intl.NumberFormat("en-IN").format(value || 0);
const duration = (ms) => ms == null
  ? "Insufficient data"
  : ms < 3600000
    ? `${Math.round(ms / 60000)} min`
    : `${(ms / 3600000).toFixed(1)} hrs`;

function Metric({ label, value, note, icon: Icon }) {
  return (
    <article className="analytics-kpi">
      <span className="analytics-kpi-icon"><Icon size={19} /></span>
      <div>
        <p>{label}</p>
        <strong>{value}</strong>
        <small>{note}</small>
      </div>
    </article>
  );
}

function ChartPanel({ title, data, dataKey, nameKey = "name" }) {
  return (
    <section className="analytics-panel">
      <h3>{title}</h3>
      {data.length ? (
        <div className="analytics-chart">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey={nameKey} tick={{ fontSize: 11 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey={dataKey} fill="#5578e8" radius={[5, 5, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : <p className="analytics-empty">No data available for this selection.</p>}
    </section>
  );
}

function TrendPanel({ data }) {
  return (
    <section className="analytics-panel analytics-wide">
      <h3>Daily ticket creation trend (UTC)</h3>
      {data?.length ? (
        <div className="analytics-chart">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="date" tick={{ fontSize: 10 }} minTickGap={22} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Line type="monotone" dataKey="count" name="Tickets created" stroke="#5578e8" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : <p className="analytics-empty">No dated ticket records in this selection.</p>}
    </section>
  );
}

export default function AnalyticsDashboard() {
  const [filters, setFilters] = useState(initialFilters);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const params = Object.fromEntries(
        Object.entries(filters).filter(([, value]) => value)
      );
      const result = await getAnalyticsOverview(params);
      setReport(result.data);
    } catch (err) {
      setError(err.response?.data?.message || "Unable to load analytics. Check the backend deployment and your admin access.");
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void load();
    });
    return () => { cancelled = true; };
  }, [load]);

  const data = report?.tickets;
  const statuses = data ? Object.entries(data.statusCounts || {}).map(([name, count]) => ({ name, count })) : [];
  const priorities = data ? Object.entries(data.priorityCounts || {}).map(([name, count]) => ({ name, count })) : [];
  const departments = data
    ? Object.entries(data.departmentCounts || {}).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count).slice(0, 8)
    : [];
  const incidentSeverities = report?.incidents
    ? Object.entries(report.incidents.severityCounts || {}).map(([name, count]) => ({ name, count }))
    : [];
  const appointmentStatuses = report?.appointments
    ? Object.entries(report.appointments.statusCounts || {}).map(([name, count]) => ({ name, count }))
    : [];
  const appointmentCategories = report?.appointments
    ? Object.entries(report.appointments.categoryCounts || {}).map(([name, count]) => ({ name, count }))
    : [];

  return (
    <div className="analytics-page">
      <div className="analytics-heading">
        <div>
          <span className="analytics-eyebrow">SERVICE INTELLIGENCE</span>
          <h2>Analytics overview</h2>
          <p>Operational performance across tickets, SLAs, incidents and support appointments.</p>
        </div>
        <button className="button-secondary" onClick={load} disabled={loading}>
          <RefreshCw size={15} /> Refresh
        </button>
      </div>

      <section className="analytics-filters" aria-label="Analytics filters">
        <label>From<input type="date" value={filters.from} max={filters.to || undefined} onChange={(event) => setFilters((previous) => ({ ...previous, from: event.target.value }))} /></label>
        <label>To<input type="date" value={filters.to} min={filters.from || undefined} onChange={(event) => setFilters((previous) => ({ ...previous, to: event.target.value }))} /></label>
        <label>Ticket department<input value={filters.department} maxLength={100} placeholder="All departments" onChange={(event) => setFilters((previous) => ({ ...previous, department: event.target.value }))} /></label>
        <label>Priority
          <select value={filters.priority} onChange={(event) => setFilters((previous) => ({ ...previous, priority: event.target.value }))}>
            <option value="">All priorities</option>
            {["Critical", "High", "Medium", "Low"].map((priority) => <option key={priority} value={priority}>{priority}</option>)}
          </select>
        </label>
        <button className="button-secondary" onClick={() => setFilters(initialFilters)} disabled={loading && !report}>Clear</button>
      </section>

      {error && <div className="analytics-error" role="alert">{error}</div>}
      {loading && !report ? (
        <div className="analytics-loading" role="status">Loading analytics from ResolveIT data…</div>
      ) : report && data ? (
        <>
          <div className="analytics-kpi-grid">
            <Metric label="Total tickets" value={number(data.total)} note="Tickets in selected creation-date range" icon={Ticket} />
            <Metric label="Active tickets" value={number(data.active)} note="Open, in progress or waiting" icon={Activity} />
            <Metric label="Resolved tickets" value={number(data.resolved)} note={`${data.resolutionRate}% of ticket cohort`} icon={CheckCircle2} />
            <Metric label="Response SLA" value={data.response?.complianceRate == null ? "N/A" : `${data.response.complianceRate}%`} note={`${number(data.response?.eligible)} eligible tickets`} icon={Clock3} />
            <Metric label="Resolution SLA" value={data.resolution?.complianceRate == null ? "N/A" : `${data.resolution.complianceRate}%`} note={`${number(data.resolution?.eligible)} eligible tickets`} icon={CheckCircle2} />
            <Metric label="Incidents" value={number(report.incidents?.total)} note={`${number(report.incidents?.active)} active`} icon={AlertTriangle} />
            <Metric label="Appointments" value={number(report.appointments?.total)} note={`${number(report.appointments?.statusCounts?.COMPLETED)} completed`} icon={CalendarCheck} />
            <Metric label="Support engineers" value={number(report.engineers?.total)} note="Registered support engineers" icon={Users} />
          </div>

          <TrendPanel data={data.trend} />

          <div className="analytics-chart-grid">
            <ChartPanel title="Tickets by status" data={statuses} dataKey="count" />
            <ChartPanel title="Tickets by priority" data={priorities} dataKey="count" />
            <ChartPanel title="Tickets by department" data={departments} dataKey="count" />
            <section className="analytics-panel">
              <h3>Response and resolution</h3>
              <div className="analytics-duration">
                <div><span>Average first response</span><strong>{duration(data.response?.averageDurationMs)}</strong></div>
                <div><span>Average first resolution</span><strong>{duration(data.resolution?.averageDurationMs)}</strong></div>
                <div><span>Reopened tickets</span><strong>{number(data.reopenedTickets)}</strong></div>
                <div><span>Tickets missing creation date</span><strong>{number(data.dataQuality?.missingCreationTimestamp)}</strong></div>
              </div>
            </section>
            <ChartPanel title="Incidents by severity" data={incidentSeverities} dataKey="count" />
            <ChartPanel title="Appointments by status" data={appointmentStatuses} dataKey="count" />
            <ChartPanel title="Appointments by category" data={appointmentCategories} dataKey="count" />
            <ChartPanel
              title="Current SLA state"
              data={Object.entries(data.currentSla?.overall || {}).map(([name, count]) => ({ name, count }))}
              dataKey="count"
            />
          </div>
          <section className="analytics-panel analytics-wide">
            <h3>Current SLA risk and compliance</h3>
            <div className="analytics-duration">
              <div><span>At-risk tickets</span><strong>{number(data.currentSla?.atRisk)}</strong></div>
              <div><span>Breached tickets</span><strong>{number(data.currentSla?.breached)}</strong></div>
              <div><span>Paused tickets</span><strong>{number(data.currentSla?.paused)}</strong></div>
              <div><span>Response SLA met</span><strong>{number(data.currentSla?.response?.MET)}</strong></div>
              <div><span>Resolution SLA met</span><strong>{number(data.currentSla?.resolution?.MET)}</strong></div>
              <div><span>Tickets without SLA</span><strong>{number(data.currentSla?.overall?.NO_SLA)}</strong></div>
            </div>
          </section>

          <section className="analytics-panel analytics-wide">
            <h3>Appointment delivery</h3>
            <div className="analytics-duration">
              <div><span>Remote appointments</span><strong>{number(report.appointments?.remote)}</strong></div>
              <div><span>In-person appointments</span><strong>{number(report.appointments?.inPerson)}</strong></div>
              <div><span>Average scheduled duration</span><strong>{duration(report.appointments?.averageDurationMs)}</strong></div>
              <div><span>Tickets linked to incidents</span><strong>{number(report.incidents?.affectedTickets)}</strong></div>
            </div>
          </section>

          <section className="analytics-panel analytics-wide">
            <h3>Support engineer workload</h3>
            {report.engineers?.workload?.length ? (
              <div className="analytics-table-wrap">
                <table className="analytics-table">
                  <thead><tr><th>Engineer</th><th>Availability</th><th>Active</th><th>Resolved</th><th>Capacity</th><th>Utilization</th><th>Avg. response</th><th>Avg. resolution</th></tr></thead>
                  <tbody>
                    {report.engineers.workload.map((person, index) => (
                      <tr key={person.userId || person.name || index}>
                        <td>{person.name}</td>
                        <td>{person.availabilityStatus}</td>
                        <td>{number(person.activeTickets)}</td>
                        <td>{number(person.resolvedTickets)}</td>
                        <td>{person.capacity ?? "Not set"}</td>
                        <td>{person.utilizationRate == null ? "N/A" : `${person.utilizationRate}%`}</td>
                        <td>{duration(person.averageFirstResponseMs)}</td>
                        <td>{duration(person.averageFirstResolutionMs)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <p className="analytics-empty">No support engineers found.</p>}
          </section>

          <p className="analytics-footnote">
            Generated {report.generatedAt ? new Date(report.generatedAt).toLocaleString("en-IN") : "recently"} · Date filters use UTC calendar days. SLA compliance excludes tickets without both a valid completion timestamp and stored deadline. Engineer capacity is shown only when configured.
          </p>
        </>
      ) : !error ? <div className="analytics-empty">No analytics data returned.</div> : null}
    </div>
  );
}
