"use client";

import { FormEvent, useState } from "react";

export default function SignIn({ configured, expired }: { configured: boolean; expired: boolean }) {
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const signIn = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending || !configured) return;
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
        cache: "no-store"
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.authenticated !== true) {
        throw new Error(data.error || "Unable to sign in. Please try again.");
      }
      setPassword("");
      window.location.replace("/");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to sign in. Please try again.");
      setPending(false);
    }
  };
  return (
    <main className="login-shell">
      <form className="login-card" onSubmit={signIn}>
        <span className="brand-mark" aria-hidden="true">✳</span>
        <h1>Meeting<span>Copilot</span></h1>
        <p>Sign in to your private meeting workspace with the APP_PASSWORD you set in Vercel.</p>
        {!configured && <div className="error-box" role="alert">APP_PASSWORD is missing. Set it in Vercel → Settings → Environment Variables, then redeploy.</div>}
        {expired && configured && <p className="login-notice" role="status">Your session expired. Please sign in again.</p>}
        <label htmlFor="app-password" className="password-label">App password</label>
        <input id="app-password" type={showPassword ? "text" : "password"} value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password" placeholder="Enter your app password" required disabled={!configured || pending} />
        <label className="toggle-row password-toggle"><input type="checkbox" checked={showPassword} onChange={e => setShowPassword(e.target.checked)} /> Show password</label>
        <button className="primary-button full" type="submit" disabled={!configured || pending || !password}>{pending ? "Signing in…" : "Sign in →"}</button>
        {error && <div className="error-box" role="alert">{error}</div>}
        <small>Your Groq API key stays on the server.</small>
      </form>
    </main>
  );
}
