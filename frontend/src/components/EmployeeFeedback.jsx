import { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, ChevronRight, ClipboardCheck, MessageSquareHeart, RefreshCw, Send, Star, ThumbsUp } from "lucide-react";
import { createFeedbackAction, getAdminFeedback, getFeedbackActions, getFeedbackInsights, getFeedbackOverview, getMyFeedback, getTickets, submitFeedbackFollowup, submitGeneralFeedback, submitTicketFeedback, updateFeedbackAction, updateFeedbackStatus } from "../services/api";
import "./feedback.css";

const formatDate = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};
const statusLabel = (value) => String(value || "NEW").replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());

function Stars({ value, onChange, label }) {
  return <div className="feedback-stars" role="radiogroup" aria-label={label}>{[1,2,3,4,5].map((star) => <button key={star} type="button" role="radio" aria-checked={value === star} aria-label={`${star} out of 5`} className={star <= value ? "is-active" : ""} onClick={() => onChange(star)}><Star size={22} fill={star <= value ? "currentColor" : "none"} /></button>)}</div>;
}

function FeedbackForm({ onSubmitted }) {
  const [category, setCategory] = useState("IT Support");
  const [comment, setComment] = useState("");
  const [anonymous, setAnonymous] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const submit = async (event) => {
    event.preventDefault(); setBusy(true); setError("");
    try { await submitGeneralFeedback({ category, comment, isAnonymous: anonymous }); setDone(true); setComment(""); onSubmitted(); }
    catch (err) { setError(err.response?.data?.message || "Could not submit feedback. Please try again."); }
    finally { setBusy(false); }
  };
  return <form className="feedback-form" onSubmit={submit}>
    <div className="feedback-form-heading"><div><span className="feedback-eyebrow">YOUR VOICE MATTERS</span><h3>Share an experience or idea</h3><p>Tell the IT team what is working and what needs to improve.</p></div><MessageSquareHeart size={27}/></div>
    {done && <div className="feedback-success" role="status"><CheckCircle2 size={18}/> Feedback submitted. Thank you for helping us improve.</div>}
    {error && <div className="feedback-error" role="alert">{error}</div>}
    <label>Feedback category<select value={category} onChange={(event) => setCategory(event.target.value)}><option>IT Support</option><option>Network & Connectivity</option><option>Hardware</option><option>Software & Access</option><option>IT Policies</option><option>Suggestion</option><option>Other</option></select></label>
    <label>Your feedback<textarea value={comment} onChange={(event) => setComment(event.target.value)} minLength={10} maxLength={1200} rows={5} placeholder="Describe your experience or suggest an improvement..." required /></label>
    <div className="feedback-form-foot"><span>{comment.length}/1,200 characters</span><label className="feedback-anonymous"><input type="checkbox" checked={anonymous} onChange={(event) => setAnonymous(event.target.checked)}/> Submit anonymously</label></div>
    <p className="feedback-privacy">{anonymous ? "Your name, email and employee ID are not stored with this submission. Avoid including identifying details in your comment." : "Your feedback is associated with your employee account so the team can follow up if needed."}</p>
    <button className="feedback-primary" disabled={busy || comment.trim().length < 10}>{busy ? "Submitting…" : "Submit feedback"} <Send size={16}/></button>
  </form>;
}

function TicketFeedbackForm({ onSubmitted }) {
  const [tickets, setTickets] = useState([]);
  const [ticketId, setTicketId] = useState("");
  const [ratings, setRatings] = useState({ overallRating: 0, resolutionRating: 0, supportRating: 0 });
  const [resolutionConfirmed, setResolutionConfirmed] = useState("YES");
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [done, setDone] = useState(false);
  useEffect(() => { let active = true; getTickets().then((result) => { if (!active) return; const list = (result.tickets || result.data || []).filter((ticket) => String(ticket.status || "").toLowerCase() === "resolved"); setTickets(list); }).catch(() => { if (active) setError("Unable to load resolved tickets."); }); return () => { active = false; }; }, []);
  const submit = async (event) => { event.preventDefault(); if (!ticketId || Object.values(ratings).some((rating) => rating < 1)) return; setBusy(true); setError(""); try { await submitTicketFeedback(ticketId, { ...ratings, resolutionConfirmed, comment }); setDone(true); setTickets((list) => list.filter((ticket) => String(ticket.id) !== ticketId)); setTicketId(""); setRatings({ overallRating: 0, resolutionRating: 0, supportRating: 0 }); setComment(""); onSubmitted(); } catch (err) { setError(err.response?.data?.message || "Could not submit ticket feedback."); } finally { setBusy(false); } };
  return <section className="feedback-panel feedback-ticket-form"><div className="feedback-section-heading"><div><span className="feedback-eyebrow">AFTER RESOLUTION</span><h2>Rate a support request</h2></div><ThumbsUp size={23}/></div><p className="feedback-intro">Your feedback helps the team understand whether a resolved ticket was genuinely helpful.</p>{done && <div className="feedback-success"><CheckCircle2 size={17}/> Ticket feedback submitted.</div>}{error && <div className="feedback-error" role="alert">{error}</div>}{tickets.length ? <form onSubmit={submit}><label>Resolved ticket<select required value={ticketId} onChange={(event) => setTicketId(event.target.value)}><option value="">Choose a ticket</option>{tickets.map((ticket) => <option key={ticket.id} value={ticket.id}>#{ticket.id} · {ticket.title || "Support request"}</option>)}</select></label><div className="feedback-rating-field"><span>Overall satisfaction</span><Stars value={ratings.overallRating} onChange={(value) => setRatings((old) => ({...old,overallRating:value}))} label="Overall satisfaction"/></div><div className="feedback-rating-field"><span>Resolution quality</span><Stars value={ratings.resolutionRating} onChange={(value) => setRatings((old) => ({...old,resolutionRating:value}))} label="Resolution quality"/></div><div className="feedback-rating-field"><span>Support experience</span><Stars value={ratings.supportRating} onChange={(value) => setRatings((old) => ({...old,supportRating:value}))} label="Support experience"/></div><label>Was the issue resolved?<select value={resolutionConfirmed} onChange={(event) => setResolutionConfirmed(event.target.value)}><option value="YES">Yes, completely</option><option value="PARTIAL">Partially</option><option value="NO">No, the issue remains</option></select></label><label>Additional comments <textarea rows={3} maxLength={1200} value={comment} onChange={(event) => setComment(event.target.value)} placeholder="Optional context for the support team…"/></label><button className="feedback-primary" disabled={busy || !ticketId || Object.values(ratings).some((rating) => rating < 1)}>{busy ? "Submitting…" : "Send ticket feedback"} <Send size={15}/></button></form> : <div className="feedback-empty compact"><CheckCircle2 size={24}/><strong>You're all caught up</strong><span>No resolved tickets are currently waiting for feedback.</span></div>}</section>;
}

function EmployeeView() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(async () => { setError(""); try { const result = await getMyFeedback(); setItems(result.feedback || []); } catch (err) { setError(err.response?.data?.message || "Unable to load your feedback."); } finally { setLoading(false); } }, []);
  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void load();
    });
    return () => { cancelled = true; };
  }, [load]);
  return <main className="feedback-page">
    <header className="feedback-hero"><div><span className="feedback-eyebrow">EMPLOYEE EXPERIENCE</span><h1>Your voice shapes better IT support.</h1><p>Share feedback, highlight recurring friction and help make everyday technology work better.</p></div><div className="feedback-hero-mark"><MessageSquareHeart size={34}/><span>Listen · Improve · Verify</span></div></header>
    <div className="feedback-employee-grid"><div className="feedback-employee-forms"><TicketFeedbackForm onSubmitted={load}/><FeedbackForm onSubmitted={load}/></div><section className="feedback-panel feedback-history"><div className="feedback-section-heading"><div><span className="feedback-eyebrow">YOUR CONTRIBUTIONS</span><h2>Feedback history</h2></div><button className="feedback-icon-button" onClick={load} aria-label="Refresh feedback"><RefreshCw size={17}/></button></div>
      {loading ? <div className="feedback-loading">Loading your feedback…</div> : error ? <div className="feedback-error" role="alert">{error}<button onClick={load}>Retry</button></div> : items.length ? <div className="feedback-history-list">{items.map((item) => <article className="feedback-history-item" key={item.feedbackId}><div className="feedback-history-top"><strong>{item.feedbackType === "TICKET" ? `Ticket #${item.ticketId}` : item.category || "General feedback"}</strong><span className="feedback-status">{statusLabel(item.status)}</span></div><p>{item.comment || "Rating submitted"}</p><div className="feedback-history-meta"><span>{formatDate(item.createdAt)}</span>{item.overallRating && <span className="feedback-rating-inline"><Star size={13} fill="currentColor"/> {item.overallRating}/5</span>}</div>{["ADDRESSED","CLOSED"].includes(item.status) && !item.followUpStatus && <div className="feedback-followup"><span>Was your concern addressed?</span><button type="button" onClick={async () => { try { await submitFeedbackFollowup(item.feedbackId,"CONFIRMED"); await load(); } catch (err) { setError(err.response?.data?.message || "Unable to save follow-up."); } }}>Yes, resolved</button><button type="button" onClick={async () => { try { await submitFeedbackFollowup(item.feedbackId,"STILL_ISSUE"); await load(); } catch (err) { setError(err.response?.data?.message || "Unable to save follow-up."); } }}>Still an issue</button></div>}{item.followUpStatus && <small className="feedback-followup-result">Follow-up: {item.followUpStatus === "CONFIRMED" ? "Confirmed resolved" : "Needs further attention"}</small>}</article>)}</div> : <div className="feedback-empty"><MessageSquareHeart size={27}/><strong>No feedback submitted yet</strong><span>Your submissions and their review progress will appear here.</span></div>}
    </section></div>
  </main>;
}

function AdminView() {
  const [overview, setOverview] = useState(null), [items, setItems] = useState([]), [actions, setActions] = useState([]), [insights, setInsights] = useState([]);
  const [loading, setLoading] = useState(true), [error, setError] = useState(""), [filter, setFilter] = useState("ALL");
  const [selected, setSelected] = useState(null), [actionForm, setActionForm] = useState({ title: "", description: "", priority: "MEDIUM", dueDate: "" }), [saving, setSaving] = useState(false);
  const load = useCallback(async () => { setError(""); try { const [o,f,a,i] = await Promise.all([getFeedbackOverview(),getAdminFeedback(),getFeedbackActions(),getFeedbackInsights()]); setOverview(o.data || {}); setItems(f.feedback || []); setActions(a.actions || []); setInsights(i.insights || []); } catch (err) { setError(err.response?.data?.message || "Unable to load feedback management."); } finally { setLoading(false); } }, []);
  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void load();
    });
    return () => { cancelled = true; };
  }, [load]);
  const visible = useMemo(() => items.filter((item) => filter === "ALL" || (filter === "NEGATIVE" ? item.overallRating <= 2 || item.resolutionConfirmed === "NO" : item.status === filter)), [items, filter]);
  const saveAction = async (event) => { event.preventDefault(); if (!selected) return; setSaving(true); try { await createFeedbackAction({ ...actionForm, feedbackIds: [selected.feedbackId] }); await updateFeedbackStatus(selected.feedbackId, "ACTION_REQUIRED"); setSelected(null); setActionForm({ title: "", description: "", priority: "MEDIUM", dueDate: "" }); await load(); } catch (err) { setError(err.response?.data?.message || "Unable to create improvement action."); } finally { setSaving(false); } };
  const setStatus = async (item, status) => { try { await updateFeedbackStatus(item.feedbackId, status); await load(); } catch (err) { setError(err.response?.data?.message || "Unable to update feedback status."); } };
  const updateActionStatus = async (action, status) => { try { await updateFeedbackAction(action.actionId, { status, completionSummary: action.completionSummary || "" }); if (status === "COMPLETED") { await Promise.all((action.feedbackIds || []).map((id) => updateFeedbackStatus(id, "ADDRESSED"))); } await load(); } catch (err) { setError(err.response?.data?.message || "Unable to update action."); } };
  if (loading) return <main className="feedback-page"><div className="feedback-loading">Preparing feedback insights…</div></main>;
  return <main className="feedback-page">
    <header className="feedback-admin-hero"><div><span className="feedback-eyebrow">SERVICE QUALITY INTELLIGENCE</span><h1>Feedback management</h1><p>Turn employee signals into visible service improvements.</p></div><button className="feedback-secondary" onClick={load}><RefreshCw size={16}/> Refresh data</button></header>
    {error && <div className="feedback-error" role="alert">{error}</div>}
    <section className="feedback-metrics">
      <article><span>Total responses</span><strong>{overview?.total || 0}</strong><small>All feedback submissions</small></article>
      <article><span>Average satisfaction</span><strong>{overview?.ratedResponses ? `${overview.averageRating}/5` : "—"}</strong><small>{overview?.ratedResponses || 0} rated responses</small></article>
      <article><span>Positive responses</span><strong>{overview?.positive || 0}</strong><small>Ratings of 4 or 5</small></article>
      <article className="is-alert"><span>Needs attention</span><strong>{overview?.needsReview || 0}</strong><small>New or action-required</small></article>
    </section>
    <div className="feedback-admin-grid"><section className="feedback-panel"><div className="feedback-section-heading"><div><span className="feedback-eyebrow">EMPLOYEE SIGNALS</span><h2>Feedback inbox</h2></div><select aria-label="Filter feedback" value={filter} onChange={(event) => setFilter(event.target.value)}><option value="ALL">All feedback</option><option value="NEW">New</option><option value="NEGATIVE">Negative</option><option value="REVIEWED">Reviewed</option><option value="ACTION_REQUIRED">Action required</option><option value="CLOSED">Closed</option></select></div>
      {visible.length ? <div className="feedback-inbox">{visible.map((item) => { const insight = insights.find((entry) => entry.feedbackId === item.feedbackId); return <article className="feedback-inbox-item" key={item.feedbackId}><div className="feedback-inbox-main"><div className="feedback-history-top"><strong>{item.isAnonymous ? "Anonymous employee" : item.employeeName || "Employee"} <span className="feedback-muted">· {item.category || `Ticket #${item.ticketId}`}</span></strong><span className="feedback-status">{statusLabel(item.status)}</span></div><p>{item.comment || "No written comment."}</p><div className="feedback-history-meta"><span>{formatDate(item.createdAt)}</span>{item.overallRating && <span className="feedback-rating-inline"><Star size={13} fill="currentColor"/> {item.overallRating}/5</span>}<span className={`feedback-sentiment sentiment-${(insight?.sentiment || "neutral").toLowerCase()}`}>{insight?.sentiment || "UNRATED"}</span></div>{insight?.themes?.length > 0 && <div className="feedback-tags">{insight.themes.map((theme) => <span key={theme}>{theme}</span>)}</div>}</div><div className="feedback-inbox-actions"><button onClick={() => setStatus(item,"REVIEWED")} disabled={item.status === "REVIEWED"}>Mark reviewed</button><button className="feedback-action-link" onClick={() => setSelected(item)}>Create action <ChevronRight size={14}/></button></div></article>; })}</div> : <div className="feedback-empty"><CheckCircle2 size={28}/><strong>No feedback in this view</strong><span>Try another filter or refresh the inbox.</span></div>}
    </section>
    <aside className="feedback-panel feedback-action-panel"><div className="feedback-section-heading"><div><span className="feedback-eyebrow">CLOSE THE LOOP</span><h2>Improvement actions</h2></div><ClipboardCheck size={22}/></div>{actions.length ? actions.map((action) => <article className="feedback-action-item" key={action.actionId}><div><strong>{action.title}</strong><span className={`feedback-priority priority-${action.priority?.toLowerCase()}`}>{action.priority}</span></div><p>{action.description || "No description provided."}</p><select aria-label={`Status for ${action.title}`} value={action.status} onChange={(event) => updateActionStatus(action,event.target.value)}><option value="OPEN">Open</option><option value="IN_PROGRESS">In progress</option><option value="UNDER_REVIEW">Under review</option><option value="COMPLETED">Completed</option></select></article>) : <div className="feedback-empty compact"><ClipboardCheck size={24}/><span>No improvement actions yet.</span></div>}</aside></div>
    {selected && <div className="feedback-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null); }}><form className="feedback-modal" onSubmit={saveAction}><div className="feedback-section-heading"><div><span className="feedback-eyebrow">IMPROVEMENT WORKFLOW</span><h2>Create an action</h2></div><button type="button" className="feedback-icon-button" onClick={() => setSelected(null)} aria-label="Close">×</button></div><p className="feedback-modal-context">Linked feedback: {selected.feedbackId}</p><label>Action title<input required minLength={4} maxLength={120} value={actionForm.title} onChange={(event) => setActionForm({...actionForm,title:event.target.value})} placeholder="e.g. Investigate recurring VPN disconnects"/></label><label>Description<textarea rows={3} maxLength={1200} value={actionForm.description} onChange={(event) => setActionForm({...actionForm,description:event.target.value})}/></label><div className="feedback-modal-row"><label>Priority<select value={actionForm.priority} onChange={(event) => setActionForm({...actionForm,priority:event.target.value})}><option>LOW</option><option>MEDIUM</option><option>HIGH</option><option>CRITICAL</option></select></label><label>Due date<input type="date" value={actionForm.dueDate} onChange={(event) => setActionForm({...actionForm,dueDate:event.target.value})}/></label></div><button className="feedback-primary" disabled={saving}>{saving ? "Creating…" : "Create improvement action"}</button></form></div>}
  </main>;
}

export default function EmployeeFeedback({ role }) { return role === "ADMIN" ? <AdminView/> : <EmployeeView/>; }
