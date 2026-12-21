import { useEffect, useMemo, useState } from "react";
import { BookOpen, Search, Plus, ArrowLeft, ThumbsUp, ThumbsDown, Archive, Send } from "lucide-react";
import { getKnowledgeArticles, getKnowledgeArticle, createKnowledgeArticle, updateKnowledgeArticle, setKnowledgeArticleStatus, deleteKnowledgeArticle, rateKnowledgeArticle } from "../services/api";

const categories = ["Network", "Hardware", "Software", "Email", "Security", "VPN", "Accounts", "Other"];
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
  useEffect(() => { const id = window.setTimeout(() => void loadArticles(), 250); return () => window.clearTimeout(id); }, [query, category, manage]);

  useEffect(() => {
    if (initialArticleId) void openArticle(initialArticleId);
  }, [initialArticleId]);

  async function openArticle(id) {
    setError(""); setMessage("");
    try { const result = await getKnowledgeArticle(id); setSelected(result.article); }
    catch (err) { setError(err.response?.data?.message || "Unable to open article."); }
  }
  function startCreate() { setSelected(null); setEditing(true); setDraft(emptyDraft); setError(""); }
  function startEdit(article) {
    setDraft({ title: article.title, summary: article.summary, category: article.category, tags: (article.tags || []).join(", "), content: article.content || emptyDraft.content });
    setEditing(true);
  }
  async function saveArticle(event) {
    event.preventDefault(); setSaving(true); setError(""); setMessage("");
    const payload = { ...draft, tags: draft.tags.split(",").map(tag => tag.trim()).filter(Boolean), content: draft.content.map(section => ({ ...section, steps: section.steps.map(step => step.trim()).filter(Boolean) })) };
    try {
      const result = selected ? await updateKnowledgeArticle(selected.articleId, payload) : await createKnowledgeArticle(payload);
      setSelected(result.article); setEditing(false); setMessage("Article saved as a draft."); await loadArticles();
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
    try { await rateKnowledgeArticle(selected.articleId, helpful); setMessage("Thank you for your feedback."); }
    catch (err) { setError(err.response?.data?.message || "Unable to submit feedback."); }
  }

  const visibleArticles = useMemo(() => articles, [articles]);
  const fieldStyle = { width: "100%", padding: "11px 12px", border: "1px solid var(--border, #dce2ea)", borderRadius: 9, background: "var(--surface, #fff)", color: "inherit" };
  const buttonStyle = { border: "1px solid var(--border, #dce2ea)", borderRadius: 9, padding: "9px 13px", background: "var(--surface, #fff)", color: "inherit", cursor: "pointer" };

  return <section style={{ display: "grid", gap: 18 }}>
    <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
      <div><h2 style={{ margin: 0 }}>Knowledge Base</h2><p style={{ margin: "5px 0", color: "var(--muted, #64748b)" }}>Find practical solutions to common IT issues before raising a ticket.</p></div>
      {canManage && <div style={{ display: "flex", gap: 8 }}>
        <button style={buttonStyle} onClick={() => { setManage(v => !v); setSelected(null); }}>{manage ? "Employee view" : "Manage articles"}</button>
        <button className="button-primary" onClick={startCreate}><Plus size={16}/> New article</button>
      </div>}
    </header>
    {error && <div className="alert alert-error" role="alert">{error}</div>}
    {message && <div className="alert alert-success" role="status">{message}</div>}
    {editing ? <form className="panel" onSubmit={saveArticle} style={{ padding: 22, display: "grid", gap: 13 }}>
      <div style={{ display: "flex", justifyContent: "space-between" }}><h3>{selected ? "Edit article" : "Create article"}</h3><button type="button" style={buttonStyle} onClick={() => setEditing(false)}>Cancel</button></div>
      <label>Title<input style={fieldStyle} required minLength={5} maxLength={140} value={draft.title} onChange={e => setDraft({ ...draft, title: e.target.value })}/></label>
      <label>Summary<textarea style={fieldStyle} required minLength={10} maxLength={300} value={draft.summary} onChange={e => setDraft({ ...draft, summary: e.target.value })}/></label>
      <label>Category<select style={fieldStyle} value={draft.category} onChange={e => setDraft({ ...draft, category: e.target.value })}>{categories.map(item => <option key={item}>{item}</option>)}</select></label>
      <label>Tags (comma separated)<input style={fieldStyle} value={draft.tags} onChange={e => setDraft({ ...draft, tags: e.target.value })}/></label>
      {draft.content.map((section, index) => <div key={index} style={{ display: "grid", gap: 8 }}><label>Section heading<input style={fieldStyle} value={section.heading} onChange={e => setDraft({ ...draft, content: draft.content.map((s,i) => i === index ? { ...s, heading: e.target.value } : s) })}/></label><label>Steps (one per line)<textarea style={fieldStyle} rows={5} value={section.steps.join("\n")} onChange={e => setDraft({ ...draft, content: draft.content.map((s,i) => i === index ? { ...s, steps: e.target.value.split("\n") } : s) })}/></label></div>)}
      <button className="button-primary" disabled={saving}>{saving ? "Saving..." : "Save draft"}</button>
    </form> : selected ? <article className="panel" style={{ padding: 24, display: "grid", gap: 14 }}>
      <button style={{ ...buttonStyle, justifySelf: "start" }} onClick={() => setSelected(null)}><ArrowLeft size={15}/> Back to articles</button>
      <div><span>{selected.category} · {selected.articleId} · {selected.status}</span><h2>{selected.title}</h2><p>{selected.summary}</p></div>
      {(selected.content || []).map((section, index) => <section key={index}><h3>{section.heading}</h3><ol>{section.steps.map((step, i) => <li key={i} style={{ margin: "8px 0" }}>{step}</li>)}</ol></section>)}
      {selected.status === "PUBLISHED" && <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}><span>Was this helpful?</span><button style={buttonStyle} onClick={() => feedback(true)}><ThumbsUp size={15}/> Yes</button><button style={buttonStyle} onClick={() => feedback(false)}><ThumbsDown size={15}/> No</button><span>{selected.helpfulCount || 0} found helpful</span></div>}
      {canManage && <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}><button style={buttonStyle} onClick={() => startEdit(selected)}>Edit</button>{selected.status === "DRAFT" && <button className="button-primary" onClick={() => publish(selected, "PUBLISHED")}>Publish</button>}{selected.status === "PUBLISHED" && <button style={buttonStyle} onClick={() => publish(selected, "ARCHIVED")}><Archive size={15}/> Archive</button>}{selected.status === "ARCHIVED" && <button className="button-primary" onClick={() => publish(selected, "PUBLISHED")}>Republish</button>}<button style={buttonStyle} onClick={() => remove(selected)}>Delete</button></div>}
    </article> : <>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(220px, 1fr) minmax(160px, 220px)", gap: 10 }}>
        <div style={{ position: "relative" }}><Search size={17} style={{ position: "absolute", left: 12, top: 13, opacity: .6 }}/><input aria-label="Search knowledge articles" style={{ ...fieldStyle, paddingLeft: 38 }} placeholder="Search symptoms, solutions or keywords..." value={query} onChange={e => setQuery(e.target.value)}/></div>
        <select aria-label="Filter by category" style={fieldStyle} value={category} onChange={e => setCategory(e.target.value)}><option value="">All categories</option>{categories.map(item => <option key={item}>{item}</option>)}</select>
      </div>
      {loading ? <div className="panel" style={{ padding: 24 }}>Loading knowledge articles...</div> : visibleArticles.length ? <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 260px), 1fr))", gap: 14 }}>
        {visibleArticles.map(article => <button key={article.articleId} className="panel" onClick={() => openArticle(article.articleId)} style={{ padding: 18, textAlign: "left", color: "inherit", cursor: "pointer", display: "grid", gap: 9 }}><span style={{ color: "var(--muted, #64748b)", fontSize: 12 }}>{article.category} · {article.articleId}</span><strong>{article.title}</strong><span style={{ color: "var(--muted, #64748b)", fontSize: 13 }}>{article.summary}</span><span style={{ fontSize: 12 }}>{(article.tags || []).map(tag => `#${tag}`).join("  ")}</span></button>)}
      </div> : <div className="panel" style={{ padding: 28, textAlign: "center" }}><BookOpen size={30}/><h3>No matching articles</h3><p>Try another keyword or category.</p></div>}
    </>}
  </section>;
}
