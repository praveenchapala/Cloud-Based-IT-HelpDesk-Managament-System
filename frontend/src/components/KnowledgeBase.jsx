import { useEffect, useMemo, useState } from "react";
import {
  Archive, ArrowLeft, BookOpen, CheckCircle2, ChevronRight, CircleHelp,
  Clock3, FileText, Filter, Lightbulb, Plus, Search, ShieldCheck,
  Sparkles, ThumbsDown, ThumbsUp, Trash2, Wrench, X
} from "lucide-react";
import {
  getKnowledgeArticles, getKnowledgeArticle, createKnowledgeArticle,
  updateKnowledgeArticle, setKnowledgeArticleStatus, deleteKnowledgeArticle,
  rateKnowledgeArticle
} from "../services/api";

const categories = ["Network", "Hardware", "Software", "Email", "Security", "VPN", "Accounts", "Other"];
const categoryIcons = { Network: "🌐", Hardware: "🖥️", Software: "💻", Email: "✉️", Security: "🛡️", VPN: "🔐", Accounts: "👤", Other: "🧩" };
const emptyDraft = { title: "", summary: "", category: "Network", tags: "", content: [{ heading: "Troubleshooting steps", steps: [""] }] };

export default function KnowledgeBase({ role, initialArticleId = null }) {
  const canManage = role === "ADMIN" || role === "SUPPORT_ENGINEER";
  const [articles, setArticles] = useState([]);
  const [selected, setSelected] = useState(null);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [manage, setManage] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(emptyDraft);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedbackSaving, setFeedbackSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function loadArticles() {
    setLoading(true); setError("");
    try {
      const result = await getKnowledgeArticles({ q: query, category, ...(canManage && manage ? { manage: "true" } : {}) });
      setArticles(result.articles || []);
    } catch (err) { setError(err.response?.data?.message || "Unable to load knowledge articles."); }
    finally { setLoading(false); }
  }
  useEffect(() => { const id = window.setTimeout(() => void loadArticles(), 250); return () => window.clearTimeout(id); }, [query, category, manage, canManage]);
  useEffect(() => { if (initialArticleId) void openArticle(initialArticleId); }, [initialArticleId]);

  async function openArticle(id) {
    setError(""); setMessage("");
    try { const result = await getKnowledgeArticle(id); setSelected(result.article); setEditing(false); }
    catch (err) { setError(err.response?.data?.message || "Unable to open article."); }
  }
  function startCreate() { setSelected(null); setEditing(true); setDraft({ ...emptyDraft, content: [{ heading: "Troubleshooting steps", steps: [""] }] }); setError(""); setMessage(""); }
  function startEdit(article) {
    setDraft({ title: article.title, summary: article.summary, category: article.category, tags: (article.tags || []).join(", "), content: article.content?.length ? article.content : emptyDraft.content });
    setEditing(true); setError(""); setMessage("");
  }
  async function saveArticle(event) {
    event.preventDefault(); setSaving(true); setError(""); setMessage("");
    const payload = { ...draft, tags: draft.tags.split(",").map(tag => tag.trim()).filter(Boolean), content: draft.content.map(section => ({ ...section, steps: section.steps.map(step => step.trim()).filter(Boolean) })).filter(section => section.heading.trim() && section.steps.length) };
    try {
      const result = selected ? await updateKnowledgeArticle(selected.articleId, payload) : await createKnowledgeArticle(payload);
      setSelected(result.article); setEditing(false); setMessage("Your article has been saved as a draft."); await loadArticles();
    } catch (err) { setError(err.response?.data?.message || "Unable to save article."); }
    finally { setSaving(false); }
  }
  async function publish(article, status) {
    try { const result = await setKnowledgeArticleStatus(article.articleId, status); setSelected(result.article); setMessage(`Article ${status.toLowerCase()}.`); await loadArticles(); }
    catch (err) { setError(err.response?.data?.message || "Unable to update publication status."); }
  }
  async function remove(article) {
    if (!window.confirm("Delete this knowledge article permanently?")) return;
    try { await deleteKnowledgeArticle(article.articleId); setSelected(null); setMessage("Article deleted."); await loadArticles(); }
    catch (err) { setError(err.response?.data?.message || "Unable to delete article."); }
  }
  async function feedback(helpful) {
    setFeedbackSaving(true);
    try {
      await rateKnowledgeArticle(selected.articleId, helpful);
      setMessage("Thank you. Your feedback helps improve this guide.");
    } catch (err) { setError(err.response?.data?.message || "Unable to submit feedback."); }
    finally { setFeedbackSaving(false); }
  }

  const publishedCount = articles.filter(article => article.status === "PUBLISHED").length;
  const visibleArticles = useMemo(() => articles, [articles]);
  const updateSection = (index, patch) => setDraft(current => ({ ...current, content: current.content.map((section, i) => i === index ? { ...section, ...patch } : section) }));

  return (
    <section className="kb-page">
      <div className="kb-hero">
        <div className="kb-hero-copy">
          <div className="kb-eyebrow"><Sparkles size={14}/> RESOLVEIT KNOWLEDGE HUB</div>
          <h2>{manage ? "Knowledge management" : "Find your answer. Get back to work."}</h2>
          <p>{manage ? "Create, maintain and publish trusted troubleshooting guidance for your team." : "Explore practical, step-by-step solutions to common workplace IT issues."}</p>
          <div className="kb-hero-meta"><span><ShieldCheck size={15}/> Verified support guidance</span><span><BookOpen size={15}/> Self-service resources</span></div>
        </div>
        <div className="kb-hero-art" aria-hidden="true"><div className="kb-art-orbit orbit-one"/><div className="kb-art-orbit orbit-two"/><div className="kb-art-icon"><BookOpen size={42}/></div><span className="kb-art-spark spark-one">✦</span><span className="kb-art-spark spark-two">✧</span></div>
      </div>

      {error && <div className="alert alert-error kb-alert" role="alert">{error}</div>}
      {message && <div className="alert alert-success kb-alert" role="status">{message}</div>}

      {editing ? (
        <form className="kb-editor panel" onSubmit={saveArticle}>
          <div className="kb-editor-heading"><div><span className="kb-eyebrow">ARTICLE WORKSPACE</span><h3>{selected ? "Update article" : "Create a knowledge article"}</h3><p>Write clear instructions that help colleagues solve issues independently.</p></div><button type="button" className="kb-icon-button" onClick={() => setEditing(false)} aria-label="Close editor"><X size={19}/></button></div>
          <div className="kb-form-grid">
            <label className="kb-field kb-field-wide">Article title<input required minLength={5} maxLength={140} value={draft.title} onChange={e => setDraft({ ...draft, title: e.target.value })} placeholder="e.g. Fix common Wi-Fi connection problems"/></label>
            <label className="kb-field kb-field-wide">Short summary<textarea required minLength={10} maxLength={300} rows={3} value={draft.summary} onChange={e => setDraft({ ...draft, summary: e.target.value })} placeholder="Explain the issue this guide helps resolve."/></label>
            <label className="kb-field">Category<select value={draft.category} onChange={e => setDraft({ ...draft, category: e.target.value })}>{categories.map(item => <option key={item}>{item}</option>)}</select></label>
            <label className="kb-field">Search tags<input value={draft.tags} onChange={e => setDraft({ ...draft, tags: e.target.value })} placeholder="wifi, network, connectivity"/></label>
          </div>
          <div className="kb-editor-section-title"><div><FileText size={18}/><strong>Solution instructions</strong></div><span>Break the fix into simple steps.</span></div>
          {draft.content.map((section, index) => <div className="kb-content-editor" key={index}><label className="kb-field">Section heading<input value={section.heading} onChange={e => updateSection(index, { heading: e.target.value })} placeholder="e.g. Check your connection"/></label><label className="kb-field">Steps <span className="kb-field-hint">One instruction per line</span><textarea rows={6} value={section.steps.join("\n")} onChange={e => updateSection(index, { steps: e.target.value.split("\n") })} placeholder={"Restart your device.\nCheck the network connection.\nTry signing in again."}/></label></div>)}
          <div className="kb-editor-footer"><span><ShieldCheck size={15}/> Saved as a draft until you publish it.</span><div><button type="button" className="kb-button kb-button-quiet" onClick={() => setEditing(false)}>Cancel</button><button className="kb-button kb-button-primary" disabled={saving}>{saving ? "Saving…" : "Save draft"}</button></div></div>
        </form>
      ) : selected ? (
        <article className="kb-article-view panel">
          <div className="kb-article-toolbar"><button className="kb-button kb-button-quiet" onClick={() => { setSelected(null); setMessage(""); }}><ArrowLeft size={16}/> All articles</button><span className={`kb-status-pill ${selected.status?.toLowerCase()}`}>{selected.status}</span></div>
          <div className="kb-article-heading"><div className="kb-category-label">{categoryIcons[selected.category] || "📘"} {selected.category} <span>·</span> {selected.articleId}</div><h2>{selected.title}</h2><p>{selected.summary}</p><div className="kb-article-meta"><span><BookOpen size={15}/> Knowledge article</span><span><Clock3 size={15}/> Step-by-step guide</span></div></div>
          <div className="kb-article-body">{(selected.content || []).map((section, index) => <section className="kb-instruction-section" key={index}><div className="kb-instruction-heading"><span>{String(index + 1).padStart(2, "0")}</span><h3>{section.heading}</h3></div><ol>{section.steps.map((step, i) => <li key={i}><span className="kb-step-number">{i + 1}</span><p>{step}</p></li>)}</ol></section>)}</div>
          {(selected.tags || []).length > 0 && <div className="kb-tags">{selected.tags.map(tag => <span key={tag}>#{tag}</span>)}</div>}
          {selected.status === "PUBLISHED" && <div className="kb-feedback"><div className="kb-feedback-copy"><strong>Did this solve your issue?</strong><span>Your feedback helps us improve these guides.</span></div><div className="kb-feedback-actions"><button disabled={feedbackSaving} className="kb-button kb-button-feedback" onClick={() => feedback(true)}><ThumbsUp size={16}/> Yes, helpful</button><button disabled={feedbackSaving} className="kb-button kb-button-feedback" onClick={() => feedback(false)}><ThumbsDown size={16}/> Not quite</button><span>{selected.helpfulCount || 0} found helpful</span></div></div>}
          {canManage && <div className="kb-management-bar"><div><strong>Article controls</strong><span>Manage this guide's content and visibility.</span></div><div className="kb-management-actions"><button className="kb-button kb-button-quiet" onClick={() => startEdit(selected)}>Edit article</button>{selected.status === "DRAFT" && <button className="kb-button kb-button-primary" onClick={() => publish(selected, "PUBLISHED")}>Publish</button>}{selected.status === "PUBLISHED" && <button className="kb-button kb-button-quiet" onClick={() => publish(selected, "ARCHIVED")}><Archive size={15}/> Archive</button>}{selected.status === "ARCHIVED" && <button className="kb-button kb-button-primary" onClick={() => publish(selected, "PUBLISHED")}>Republish</button>}<button className="kb-button kb-button-danger" onClick={() => remove(selected)}><Trash2 size={15}/> Delete</button></div></div>}
        </article>
      ) : (
        <>
          <div className="kb-toolbar"><div className="kb-search-wrap"><Search size={19}/><input aria-label="Search knowledge articles" placeholder="Search by issue, keyword or solution…" value={query} onChange={e => setQuery(e.target.value)}/>{query && <button onClick={() => setQuery("")} aria-label="Clear search"><X size={16}/></button>}<kbd>⌕</kbd></div><div className="kb-toolbar-actions">{canManage && <button className={`kb-button ${manage ? "kb-button-selected" : "kb-button-quiet"}`} onClick={() => { setManage(v => !v); setSelected(null); }}>{manage ? <><BookOpen size={16}/> Employee view</> : <><Wrench size={16}/> Manage articles</>}</button>}{canManage && <button className="kb-button kb-button-primary" onClick={startCreate}><Plus size={17}/> New article</button>}</div></div>
          <div className="kb-discovery-row"><div><span className="kb-section-kicker"><Filter size={14}/> BROWSE BY TOPIC</span><div className="kb-category-filters"><button className={!category ? "active" : ""} onClick={() => setCategory("")}>All topics</button>{categories.map(item => <button key={item} className={category === item ? "active" : ""} onClick={() => setCategory(category === item ? "" : item)}>{categoryIcons[item]} {item}</button>)}</div></div><div className="kb-result-count"><strong>{loading ? "…" : visibleArticles.length}</strong><span>{manage ? "articles found" : "guides available"}</span></div></div>
          {manage && <div className="kb-manage-note"><ShieldCheck size={17}/><span>Management view includes drafts and archived articles. Only published guides are visible to employees.</span></div>}
          {loading ? <div className="kb-loading-grid">{[1,2,3].map(i => <div className="kb-skeleton panel" key={i}><span/><span/><span/><span/></div>)}</div> : visibleArticles.length ? <div className="kb-card-grid">{visibleArticles.map(article => <button key={article.articleId} className="kb-article-card panel" onClick={() => openArticle(article.articleId)}><div className="kb-card-top"><span className="kb-card-category">{categoryIcons[article.category] || "📘"} {article.category}</span>{manage && <span className={`kb-status-pill ${article.status?.toLowerCase()}`}>{article.status}</span>}<span className="kb-card-arrow"><ChevronRight size={17}/></span></div><div className="kb-card-icon"><BookOpen size={21}/></div><h3>{article.title}</h3><p>{article.summary}</p><div className="kb-card-bottom"><span>{(article.tags || []).slice(0, 2).map(tag => `#${tag}`).join(" · ") || "Troubleshooting guide"}</span><span>Read guide <ArrowLeft size={14}/></span></div></button>)}</div> : <div className="kb-empty panel"><div className="kb-empty-icon">{query || category ? <Search size={27}/> : <BookOpen size={27}/>}</div><h3>{query || category ? "No matching guides found" : "Your knowledge hub is ready"}</h3><p>{query || category ? "Try a different keyword or clear the topic filter to see more results." : manage ? "Create your first troubleshooting article to help employees solve common issues." : "There are no published articles yet. Check back soon or contact your IT support team."}</p>{(query || category) && <button className="kb-button kb-button-quiet" onClick={() => { setQuery(""); setCategory(""); }}>Clear filters</button>}{manage && !query && !category && <button className="kb-button kb-button-primary" onClick={startCreate}><Plus size={16}/> Create first article</button>}</div>}
          <div className="kb-help-strip"><div className="kb-help-icon"><Lightbulb size={20}/></div><div><strong>Still need a hand?</strong><span>If these guides don't resolve your issue, our IT support team can help.</span></div><span className="kb-help-note"><CircleHelp size={16}/> Create a support ticket from the sidebar</span></div>
        </>
      )}
    </section>
  );
}
