import { useCallback, useEffect, useState } from "react";
import { Activity, AlertTriangle, CalendarCheck, CheckCircle2, Clock3, RefreshCw, Ticket, Users } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { getAnalyticsOverview } from "../services/api";
import "./analytics.css";

const initialFilters = { from: "", to: "", department: "", priority: "" };
const number = (value) => new Intl.NumberFormat("en-IN").format(value || 0);
const duration = (ms) => ms == null ? "Insufficient data" : ms < 3600000 ? `${Math.round(ms / 60000)} min` : `${(ms / 3600000).toFixed(1)} hrs`;

function Metric({ label, value, note, icon: Icon }) {
  return <article className="analytics-kpi"><span className="analytics-kpi-icon"><Icon size={19}/></span><div><p>{label}</p><strong>{value}</strong><small>{note}</small></div></article>;
}

function ChartPanel({ title, data, dataKey, nameKey = "name" }) {
  return <section className="analytics-panel"><h3>{title}</h3>{data.length ? <div className="analytics-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={data}><CartesianGrid strokeDasharray="3 3" vertical={false}/><XAxis dataKey={nameKey} tick={{fontSize:11}}/><YAxis allowDecimals={false} tick={{fontSize:11}}/><Tooltip/><Bar dataKey={dataKey} fill="#5578e8" radius={[5,5,0,0]}/></BarChart></ResponsiveContainer></div> : <p className="analytics-empty">No data available for this selection.</p>}</section>;
}

export default function AnalyticsDashboard() {
  const [filters, setFilters] = useState(initialFilters);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { const result = await getAnalyticsOverview(Object.fromEntries(Object.entries(filters).filter(([, value]) => value))); setReport(result.data); }
    catch (err) { setError(err.response?.data?.message || "Unable to load analytics. Check the backend deployment and your admin access."); }
    finally { setLoading(false); }
  }, [filters]);
  useEffect(() => { void load(); }, [load]);
  const data = report?.tickets;
  const statuses = data ? Object.entries(data.statusCounts).map(([name, count]) => ({name, count})) : [];
  const priorities = data ? Object.entries(data.priorityCounts).map(([name, count]) => ({name, count})) : [];
  const departments = data ? Object.entries(data.departmentCounts).map(([name, count]) => ({name, count})).sort((a,b)=>b.count-a.count).slice(0,8) : [];
  return <div className="analytics-page">
    <div className="analytics-heading"><div><span className="analytics-eyebrow">SERVICE INTELLIGENCE</span><h2>Analytics overview</h2><p>Operational performance across tickets, SLAs, incidents and support appointments.</p></div><button className="button-secondary" onClick={load} disabled={loading}><RefreshCw size={15}/> Refresh</button></div>
    <section className="analytics-filters">
      <label>From<input type="date" value={filters.from} onChange={e=>setFilters(p=>({...p,from:e.target.value}))}/></label>
      <label>To<input type="date" value={filters.to} onChange={e=>setFilters(p=>({...p,to:e.target.value}))}/></label>
      <label>Department<input value={filters.department} placeholder="All departments" onChange={e=>setFilters(p=>({...p,department:e.target.value}))}/></label>
      <label>Priority<select value={filters.priority} onChange={e=>setFilters(p=>({...p,priority:e.target.value}))}><option value="">All priorities</option>{["Critical","High","Medium","Low"].map(x=><option key={x}>{x}</option>)}</select></label>
      <button className="button-secondary" onClick={()=>setFilters(initialFilters)}>Clear</button>
    </section>
    {error && <div className="analytics-error" role="alert">{error}</div>}
    {loading && !report ? <div className="analytics-loading">Loading analytics from ResolveIT data…</div> : report && <>
      <div className="analytics-kpi-grid">
        <Metric label="Total tickets" value={number(data.total)} note="Tickets in selected creation-date range" icon={Ticket}/>
        <Metric label="Active tickets" value={number(data.active)} note="Open, in progress or waiting" icon={Activity}/>
        <Metric label="Resolved tickets" value={number(data.resolved)} note={`${data.resolutionRate}% of ticket cohort`} icon={CheckCircle2}/>
        <Metric label="Response SLA" value={data.response.complianceRate == null ? "N/A" : `${data.response.complianceRate}%`} note={`${data.response.eligible} eligible tickets`} icon={Clock3}/>
        <Metric label="Resolution SLA" value={data.resolution.complianceRate == null ? "N/A" : `${data.resolution.complianceRate}%`} note={`${data.resolution.eligible} eligible tickets`} icon={CheckCircle2}/>
        <Metric label="Incidents" value={number(report.incidents.total)} note={`${report.incidents.active} active`} icon={AlertTriangle}/>
        <Metric label="Appointments" value={number(report.appointments.total)} note={`${report.appointments.statusCounts.COMPLETED || 0} completed`} icon={CalendarCheck}/>
        <Metric label="Support engineers" value={number(report.engineers.total)} note="Registered support engineers" icon={Users}/>
      </div>
      <div className="analytics-chart-grid">
        <ChartPanel title="Tickets by status" data={statuses} dataKey="count"/>
        <ChartPanel title="Tickets by priority" data={priorities} dataKey="count"/>
        <ChartPanel title="Tickets by department" data={departments} dataKey="count"/>
        <section className="analytics-panel"><h3>Response and resolution</h3><div className="analytics-duration"><div><span>Average first response</span><strong>{duration(data.response.averageDurationMs)}</strong></div><div><span>Average first resolution</span><strong>{duration(data.resolution.averageDurationMs)}</strong></div><div><span>Reopened tickets</span><strong>{number(data.reopenedTickets)}</strong></div><div><span>Tickets missing creation date</span><strong>{number(data.dataQuality.missingCreationTimestamp)}</strong></div></div></section>
      </div>
      <section className="analytics-panel analytics-wide"><h3>Support engineer workload</h3>{report.engineers.workload.length ? <div className="analytics-table-wrap"><table className="analytics-table"><thead><tr><th>Engineer</th><th>Availability</th><th>Active</th><th>Resolved</th><th>Capacity</th></tr></thead><tbody>{report.engineers.workload.map(person=><tr key={person.userId}><td>{person.name}</td><td>{person.availabilityStatus}</td><td>{person.activeTickets}</td><td>{person.resolvedTickets}</td><td>{person.capacity ?? "Not set"}</td></tr>)}</tbody></table></div> : <p className="analytics-empty">No support engineers found.</p>}</section>
      <p className="analytics-footnote">Generated {new Date(report.generatedAt).toLocaleString("en-IN")} · SLA rates use records with stored completion timestamps and deadlines; missing observations are excluded.</p>
    </>}
  </div>;
}
