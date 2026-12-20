import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowRight, Headphones, LockKeyhole, ShieldCheck } from "lucide-react";
import "../styles/AuthLogoLink.css";
import { resetPassword } from "../services/api";

export default function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get("token") || "";
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    if (password !== confirmPassword) {
      setError("The passwords do not match.");
      return;
    }
    if (password.length < 8 || new TextEncoder().encode(password).length > 72) {
      setError("Use at least 8 characters and no more than 72 UTF-8 bytes.");
      return;
    }
    setLoading(true);
    try {
      const result = await resetPassword({ token, password });
      setSuccess(result.message);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "This reset link is invalid or has expired.");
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
          <div className="auth-login-eyebrow">SECURE YOUR ACCOUNT</div>
          <h1>A fresh<br /><span>start.</span></h1>
          <p>Choose a new password to continue to your support workspace.</p>
        </div>
        <div className="auth-login-proof"><span><ShieldCheck size={15} /> Single-use recovery link</span></div>
      </section>
      <section className="auth-login-form-panel" aria-label="Set a new password">
        <div className="auth-login-form-wrap">
          <Link to="/" className="auth-login-mobile-brand auth-login-mobile-brand-link">
            <span className="auth-login-brand-mark"><Headphones size={23} /></span>
            <span>ResolveIT<small>IT SERVICE DESK</small></span>
          </Link>
          <header className="auth-login-heading">
            <p className="auth-login-kicker">RESET PASSWORD</p>
            <h2>Choose a new password</h2>
            <p>The reset link expires after 15 minutes and can only be used once.</p>
          </header>
          {!token && <div className="auth-login-error" role="alert"><ShieldCheck size={17} /><span>Reset token is missing. Request a new link.</span></div>}
          {success && <div className="auth-login-security" role="status">{success} <Link to="/login">Sign in</Link></div>}
          {error && <div className="auth-login-error" role="alert"><ShieldCheck size={17} /><span>{error}</span></div>}
          <form className="auth-login-form" onSubmit={handleSubmit}>
            <div className="auth-login-field">
              <label htmlFor="new-password">New password</label>
              <div className="auth-login-input-wrap">
                <LockKeyhole className="auth-login-input-icon" size={18} />
                <input id="new-password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" minLength={8} required />
              </div>
            </div>
            <div className="auth-login-field">
              <label htmlFor="confirm-password">Confirm new password</label>
              <div className="auth-login-input-wrap">
                <LockKeyhole className="auth-login-input-icon" size={18} />
                <input id="confirm-password" type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} autoComplete="new-password" minLength={8} required />
              </div>
            </div>
            <button type="submit" className="auth-login-submit" disabled={loading || !token || Boolean(success)}>
              {loading ? "Updating password..." : "Update password"} {!loading && <ArrowRight size={17} />}
            </button>
          </form>
          <p className="auth-login-register"><Link to="/forgot-password">Request another reset link</Link></p>
        </div>
      </section>
    </main>
  );
}
