import KnowledgeBase from "../components/KnowledgeBase";
import { useAuth } from "../context/AuthContext";

export default function KnowledgeBasePage() {
  const { user } = useAuth();
  return <main style={{ minHeight: "100vh", padding: "clamp(16px, 4vw, 48px)", background: "var(--app-bg, #f5f7fb)", color: "var(--text, #172033)" }}>
    <a href="/app" style={{ display: "inline-block", marginBottom: 18 }}>← Back to ResolveIT workspace</a>
    <KnowledgeBase role={user?.role} />
  </main>;
}
