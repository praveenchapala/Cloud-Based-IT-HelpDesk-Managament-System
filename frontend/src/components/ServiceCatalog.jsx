import { useCallback, useEffect, useMemo, useState } from "react";
import { createTicket, reviewServiceRequest as linkServiceTicket } from "../services/api";
import {
  ArrowLeft, ArrowRight, BadgeCheck, CheckCircle2, Clock3, Code2, FolderKey,
  Globe, Laptop, Mail, MonitorDown, RefreshCw, Search, ShieldCheck,
  UserPlus, X, ClipboardList, CircleAlert
} from "lucide-react";
import {
  getServiceCatalog, submitServiceRequest, getMyServiceRequests,
  getServiceRequestsQueue, reviewServiceRequest
} from "../services/api";
import "./ServiceCatalog.css";

const iconMap = { MonitorDown, Code2, FolderKey, Globe, Laptop, Mail, UserPlus };
const statusLabels = {
  PENDING_APPROVAL: "Pending approval", SUBMITTED: "Submitted",
  APPROVED: "Approved", REJECTED: "Rejected", IN_PROGRESS: "In progress",
  COMPLETED: "Completed", CANCELLED: "Cancelled"
};
const dateTime = value => value ? new Date(value).toLocaleString("en-IN", { dateStyle:"medium", timeStyle:"short" }) : "—";
const errorMessage = error => error?.response?.data?.message || error?.message || "Something went wrong. Please try again.";

export default function ServiceCatalog({ role, user }) {
  const isEmployee = role === "EMPLOYEE";
  const canProcess = role === "ADMIN" || role === "SUPPORT_ENGINEER";
  const [catalog, setCatalog] = useState([]);
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [answers, setAnswers] = useState({});
  const [extraDetails, setExtraDetails] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [filter, setFilter] = useState("ALL");
  const [tab, setTab] = useState("catalog");
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [processingId, setProcessingId] = useState(null);
  const [reviewComment, setReviewComment] = useState("");
  const [reviewAction, setReviewAction] = useState(null);

  const load = useCallback(async () => {
    try {
      const [catalogResult, requestResult] = await Promise.all([
        getServiceCatalog(),
        isEmployee ? getMyServiceRequests() : getServiceRequestsQueue(filter === "ALL" ? {} : { status: filter })
      ]);
      setCatalog(catalogResult.items || []);
      setRequests(requestResult.requests || []);
    } catch (err) { setError(errorMessage(err)); }
    finally { setLoading(false); }
  }, [isEmployee, filter]);
  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void load();
    });
    return () => { cancelled = true; };
  }, [load]);

  const filteredCatalog = useMemo(() => catalog.filter(item =>
    (!search || [item.name,item.description,item.category].join(" ").toLowerCase().includes(search.toLowerCase()))
  ), [catalog,search]);
  const counts = useMemo(() => ({
    total: requests.length,
    pending: requests.filter(r => r.requestStatus === "PENDING_APPROVAL").length,
    active: requests.filter(r => ["SUBMITTED","APPROVED","IN_PROGRESS"].includes(r.requestStatus)).length,
    completed: requests.filter(r => r.requestStatus === "COMPLETED").length
  }), [requests]);

  function startRequest(item) { setSelected(item); setAnswers({}); setExtraDetails(""); setTab("form"); setError(""); setNotice(""); }
  async function submit(event) {
    event.preventDefault(); setSubmitting(true); setError(""); setNotice("");
    try {
      const result = await submitServiceRequest({ catalogItemId:selected.id, answers, description:extraDetails });
      const created = result.request;
      let confirmation = "Your service request has been submitted. You can track its progress below.";
      if (!created.requiresApproval && created.requestStatus === "SUBMITTED") {
        try {
          const ticket = await createTicket({
            title: `Service request: ${created.catalogItemName}`,
            department: created.department || "IT",
            priority: created.priority || "Medium",
            description: [
              `Service Request ID: ${created.requestId}`,
              `Catalog service: ${created.catalogItemName}`,
              "Submitted details:",
              ...Object.entries(created.answers || {}).map(([key, value]) => `- ${key}: ${value}`),
              created.description ? `Additional details: ${created.description}` : ""
            ].filter(Boolean).join("\n")
          });
          const ticketId = ticket?.data?.id ?? ticket?.id ?? null;
          if (ticketId) {
            await linkServiceTicket(created.requestId, { action: "LINK_TICKET", ticketId });
            confirmation = `Request submitted and linked to support ticket #${ticketId}.`;
          }
        } catch {
          confirmation = "Your service request was saved, but ticket hand-off failed. It remains visible in My requests.";
        }
      }
      setSelected(null); setAnswers({}); setExtraDetails(""); setTab("requests");
      setNotice(confirmation);
      await load();
    } catch (err) { setError(errorMessage(err)); }
    finally { setSubmitting(false); }
  }
  async function process(request, action) {
    if (action === "REJECT" && reviewComment.trim().length < 5) { setError("Enter a rejection reason of at least 5 characters."); return; }
    setProcessingId(request.requestId); setError(""); setNotice("");
    try {
      await reviewServiceRequest(request.requestId, { action, comment:reviewComment.trim() });
      setReviewAction(null); setReviewComment(""); setNotice(`Request ${action.toLowerCase().replace("_"," ")} successful.`);
      await load();
    } catch (err) { setError(errorMessage(err)); }
    finally { setProcessingId(null); }
  }
  async function cancel(request) {
    if (!window.confirm("Cancel this service request?")) return;
    setProcessingId(request.requestId); setError("");
    try { await reviewServiceRequest(request.requestId,{action:"CANCEL"}); setNotice("Request cancelled."); await load(); }
    catch(err){setError(errorMessage(err));} finally{setProcessingId(null);}
  }

  return <section className="service-catalog-page">
    <div className="src-hero">
      <div><span className="src-eyebrow"><ClipboardList size={14}/> RESOLVEIT SERVICE CENTER</span><h2>{isEmployee ? "What can we help you with?" : "Service request workspace"}</h2><p>{isEmployee ? "Choose a service, tell us what you need, and track the request from submission to completion." : "Review approvals and process employee service requests in one place."}</p><div className="src-hero-trust"><span><ShieldCheck size={15}/> Secure requests</span><span><BadgeCheck size={15}/> Clear approval tracking</span></div></div>
      <div className="src-hero-art"><ClipboardList size={43}/><span>IT</span></div>
    </div>
    {error && <div className="src-message error" role="alert"><CircleAlert size={16}/>{error}<button onClick={()=>setError("")} aria-label="Dismiss"><X size={15}/></button></div>}
    {notice && <div className="src-message success" role="status"><CheckCircle2 size={16}/>{notice}<button onClick={()=>setNotice("")} aria-label="Dismiss"><X size={15}/></button></div>}
    <div className="src-tabs"><button className={tab==="catalog"||tab==="form"?"active":""} onClick={()=>{setTab("catalog");setSelected(null);}}>Service catalog</button><button className={tab==="requests"?"active":""} onClick={()=>{setTab("requests");setSelected(null);}}>{isEmployee?"My requests":"Request queue"} <span>{requests.length}</span></button></div>
    {tab==="catalog" && <>
      <div className="src-intro-row"><div><h3>Browse available services</h3><p>Select the service that best matches what you need.</p></div><div className="src-search"><Search size={17}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search services..."/></div></div>
      {loading ? <div className="src-grid">{[1,2,3,4].map(n=><div className="src-skeleton" key={n}/>)}</div> : <div className="src-grid">{filteredCatalog.map(item=>{const Icon=iconMap[item.icon]||ClipboardList;return <article className="src-service-card" key={item.id}><div className="src-card-top"><span className="src-icon"><Icon size={22}/></span>{item.approval?<span className="src-approval">Approval required</span>:<span className="src-direct">Direct request</span>}</div><span className="src-category">{item.category}</span><h3>{item.name}</h3><p>{item.description}</p><div className="src-card-footer"><span>{item.priority} priority</span><button onClick={()=>isEmployee && startRequest(item)} disabled={!isEmployee}>{isEmployee?"Request service":"Employee request"} <ArrowRight size={15}/></button></div></article>;})}</div>}
    </>}
    {tab==="form" && selected && <form className="src-form" onSubmit={submit}>
      <button type="button" className="src-back" onClick={()=>{setTab("catalog");setSelected(null);}}><ArrowLeft size={16}/> Back to catalog</button>
      <div className="src-form-heading"><span className="src-icon">{(()=>{const Icon=iconMap[selected.icon]||ClipboardList;return <Icon size={23}/>})()}</span><div><span className="src-category">{selected.category}</span><h3>{selected.name}</h3><p>{selected.description}</p></div></div>
      <div className="src-form-note">{selected.approval?<><ShieldCheck size={17}/> This request requires approval before IT processing begins.</>:<><CheckCircle2 size={17}/> This request can be sent directly to IT support.</>}</div>
      <div className="src-fields">{selected.fields.map(field=><label className={field.type==="textarea"?"src-field full":"src-field"} key={field.name}><span>{field.label}{field.required&&<i> *</i>}</span>{field.type==="textarea"?<textarea required={field.required} rows={4} value={answers[field.name]||""} onChange={e=>setAnswers({...answers,[field.name]:e.target.value})} placeholder={field.placeholder||"Provide details..."}/>:field.type==="select"?<select required={field.required} value={answers[field.name]||""} onChange={e=>setAnswers({...answers,[field.name]:e.target.value})}><option value="">Select an option</option>{field.options.map(option=><option key={option}>{option}</option>)}</select>:<input required={field.required} type={field.type||"text"} value={answers[field.name]||""} onChange={e=>setAnswers({...answers,[field.name]:e.target.value})} placeholder={field.placeholder||""}/>}</label>)}
        <label className="src-field full"><span>Additional details <small>(optional)</small></span><textarea rows={3} maxLength={2000} value={extraDetails} onChange={e=>setExtraDetails(e.target.value)} placeholder="Add any additional context that can help the IT team..."/></label>
      </div>
      <div className="src-requester"><strong>Requesting as</strong><span>{user?.name||"Signed-in employee"} · {user?.email||""}</span><small>Your identity is taken from your authenticated account.</small></div>
      <div className="src-form-actions"><button type="button" className="src-secondary" onClick={()=>setTab("catalog")}>Cancel</button><button className="src-primary" disabled={submitting}>{submitting?"Submitting…":"Submit service request"} <ArrowRight size={16}/></button></div>
    </form>}
    {tab==="requests" && <>
      <div className="src-stats"><div><span>Total requests</span><strong>{counts.total}</strong></div><div><span>{isEmployee?"Awaiting approval":"Pending approval"}</span><strong>{counts.pending}</strong></div><div><span>In progress</span><strong>{counts.active}</strong></div><div><span>Completed</span><strong>{counts.completed}</strong></div></div>
      {!isEmployee&&<div className="src-filter-row"><span>Filter requests</span><select value={filter} onChange={e=>setFilter(e.target.value)}><option value="ALL">All statuses</option>{Object.entries(statusLabels).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select><button className="src-secondary" onClick={()=>void load()} disabled={loading}><RefreshCw size={14}/> Refresh</button></div>}
      {loading?<div className="src-empty">Loading requests…</div>:requests.length===0?<div className="src-empty"><ClipboardList size={28}/><strong>No service requests yet</strong><p>{isEmployee?"Your submitted service requests will appear here.":"Employee requests will appear here when submitted."}</p><button className="src-primary" onClick={()=>setTab("catalog")}>Browse services</button></div>:<div className="src-request-list">{requests.map(request=><article className="src-request-card" key={request.requestId}><div className="src-request-main"><div className="src-request-icon"><ClipboardList size={20}/></div><div className="src-request-copy"><div className="src-request-kicker">{request.requestId} · {request.category}</div><h3>{request.catalogItemName}</h3><p>{isEmployee?"Submitted "+dateTime(request.createdAt):"Requested by "+request.requestedByName+" · "+request.requestedByEmail}</p><div className="src-request-meta"><span><Clock3 size={14}/>{dateTime(request.updatedAt)}</span><span className={`src-status ${request.requestStatus.toLowerCase()}`}>{statusLabels[request.requestStatus]||request.requestStatus}</span>{request.approvalStatus==="APPROVED"&&<span className="src-approved"><BadgeCheck size={13}/> Approved</span>}</div></div></div><details className="src-request-details"><summary>View request details</summary><div className="src-answer-list">{Object.entries(request.answers||{}).map(([key,value])=><div key={key}><span>{key.replace(/([A-Z])/g," $1")}</span><strong>{value}</strong></div>)}</div>{request.description&&<p>{request.description}</p>}<div className="src-history">{(request.approvalHistory||[]).map(entry=><p key={entry.eventId}><strong>{entry.action}</strong> by {entry.actorName} · {dateTime(entry.createdAt)} {entry.comment&&" — "+entry.comment}</p>)}{(request.comments||[]).map(entry=><p key={entry.eventId}><strong>{entry.actorName}</strong> · {dateTime(entry.createdAt)} — {entry.comment}</p>)}</div></details>
      {isEmployee&&["PENDING_APPROVAL","SUBMITTED","APPROVED"].includes(request.requestStatus)&&<button className="src-cancel" disabled={processingId===request.requestId} onClick={()=>cancel(request)}>Cancel request</button>}
      {canProcess&&<div className="src-staff-actions">{request.requestStatus==="PENDING_APPROVAL"&&<><button className="src-primary" disabled={processingId===request.requestId} onClick={()=>process(request,"APPROVE")}>Approve</button><button className="src-danger" disabled={processingId===request.requestId} onClick={()=>{setReviewAction({request,action:"REJECT"});setReviewComment("");}}>Reject</button></>}{["SUBMITTED","APPROVED"].includes(request.requestStatus)&&<button className="src-primary" disabled={processingId===request.requestId} onClick={()=>process(request,"START")}>Start processing</button>}{request.requestStatus==="IN_PROGRESS"&&<button className="src-primary" disabled={processingId===request.requestId} onClick={()=>{setReviewAction({request,action:"COMPLETE"});setReviewComment("");}}>Mark completed</button>}</div>}
      </article>)}</div>}
    </>}
    {reviewAction&&<div className="src-modal-backdrop" role="presentation" onMouseDown={event=>{if(event.target===event.currentTarget)setReviewAction(null);}}><section className="src-modal" role="dialog" aria-modal="true" aria-labelledby="src-review-title"><button className="src-modal-close" onClick={()=>setReviewAction(null)} aria-label="Close"><X size={18}/></button><h3 id="src-review-title">{reviewAction.action==="REJECT"?"Reject request":"Complete request"}</h3><p>{reviewAction.request.catalogItemName} · {reviewAction.request.requestId}</p><label className="src-field"><span>{reviewAction.action==="REJECT"?"Reason for rejection":"Completion note"}</span><textarea rows={4} value={reviewComment} onChange={e=>setReviewComment(e.target.value)} placeholder="Add a note visible in the request history..."/></label><div className="src-form-actions"><button className="src-secondary" onClick={()=>setReviewAction(null)}>Cancel</button><button className="src-primary" onClick={()=>process(reviewAction.request,reviewAction.action)} disabled={processingId===reviewAction.request.requestId}>Confirm</button></div></section></div>}
  </section>;
}
