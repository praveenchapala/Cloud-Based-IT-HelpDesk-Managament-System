import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Headphones, Mail, ShieldCheck } from "lucide-react";
import "../styles/AuthLogoLink.css";
import { requestPasswordReset } from "../services/api";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    setLoading(true);
    setMessage("");
    setError("");
    try {
      const result = await requestPasswordReset(email.trim());
      setMessage(result.message);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to process the request. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="auth-login-page">
      <section className="auth-login-brand-panel" aria-label="ResolveIT introduction">
        <Link to="/" className="auth-login-brand">
          <span className="auth-login-brand-mark"><Headphones size={27} /></span>
          <span className="auth-login-brand-name">ResolveIT<small>IT SERVICE DESK</small></span>
        </Link>
        <div className="auth-login-story">
          <div className="auth-login-eyebrow">ACCOUNT RECOVERY</div>
          <h1>Back to<br /><span>better support.</span></h1>
          <p>Securely restore access to your ResolveIT workspace.</p>
        </div>
        <div className="auth-login-proof"><span><ShieldCheck size={15} /> Secure recovery link</span></div>
      </section>
      <section className="auth-login-form-panel" aria-label="Forgot password">
        <div className="auth-login-form-wrap">
          <Link to="/" className="auth-login-mobile-brand auth-login-mobile-brand-link">
            <span className="auth-login-brand-mark"><Headphones size={23} /></span>
            <span>ResolveIT<small>IT SERVICE DESK</small></span>
          </Link>
          <header className="auth-login-heading">
            <p className="auth-login-kicker">PASSWORD RECOVERY</p>
            <h2>Forgot your password?</h2>
            <p>Enter your account email. We’ll send a reset link if an account exists.</p>
          </header>
          {message && <div className="auth-login-security" role="status">{message}</div>}
          {error && <div className="auth-login-error" role="alert"><ShieldCheck size={17} /><span>{error}</span></div>}
          <form className="auth-login-form" onSubmit={handleSubmit}>
            <div className="auth-login-field">
              <label htmlFor="recovery-email">Work email</label>
              <div className="auth-login-input-wrap">
                <Mail className="auth-login-input-icon" size={18} />
                <input id="recovery-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@company.com" autoComplete="email" maxLength={254} required />
              </div>
            </div>
            <button type="submit" className="auth-login-submit" disabled={loading}>
              {loading ? "Sending..." : "Send reset link"} {!loading && <ArrowRight size={17} />}
            </button>
          </form>
          <p className="auth-login-register">Remembered your password? <Link to="/login">Return to sign in</Link></p>
        </div>
      </section>
    </main>
  );
}
