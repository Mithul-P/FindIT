import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { KeyRound, LockKeyhole, Mail, MailCheck, TriangleAlert, UserPlus } from "lucide-react";

const RESEND_SECONDS = 60;

// After login / sign-up: either we're signed in, or the email still needs its code.
function useAfterAuth() {
  const nav = useNavigate();
  const loc = useLocation();
  return (r) => {
    if (r.verification_required) {
      nav(`/verify-email?email=${encodeURIComponent(r.email)}`, {
        state: { from: loc.state?.from, sent: r.email_sent },
      });
    } else {
      nav(loc.state?.from || "/");
    }
  };
}

export function Login() {
  const { login } = useAuth();
  const after = useAfterAuth();
  const [form, setForm] = useState({ email: "", password: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setErr("");
    setBusy(true);
    try {
      after(await login(form));
    } catch (ex) {
      setErr(ex.message);
      setBusy(false);
    }
  };
  return (
    <AuthBox icon={<KeyRound className="w-5 h-5" strokeWidth={1.75} />} title="Welcome back" onSubmit={submit} err={err} footer={<>No account? <Link className="text-brand-600 font-medium" to="/register">Sign up</Link></>}>
      <input className="input" type="email" autoComplete="email" placeholder="Email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
      <input className="input" type="password" autoComplete="current-password" placeholder="Password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
      <div className="text-right -mt-1">
        <Link to={`/forgot-password${form.email ? `?email=${encodeURIComponent(form.email)}` : ""}`} className="text-sm font-medium text-brand-600 hover:text-brand-700">
          Forgot password?
        </Link>
      </div>
      <button className="btn-primary w-full" disabled={busy}>{busy ? "Logging in…" : "Log in"}</button>
    </AuthBox>
  );
}

export function Register() {
  const { register } = useAuth();
  const after = useAfterAuth();
  const [form, setForm] = useState({ name: "", email: "", phone: "", password: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setErr("");
    setBusy(true);
    try {
      after(await register({ ...form, phone: form.phone || null }));
    } catch (ex) {
      setErr(ex.message);
      setBusy(false);
    }
  };
  return (
    <AuthBox icon={<UserPlus className="w-5 h-5" strokeWidth={1.75} />} title="Create an account" subtitle="We'll email you a code to confirm it's really you." onSubmit={submit} err={err} footer={<>Already registered? <Link className="text-brand-600 font-medium" to="/login">Log in</Link></>}>
      <input className="input" autoComplete="name" placeholder="Full name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
      <input className="input" type="email" autoComplete="email" placeholder="Email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
      <input className="input" autoComplete="tel" placeholder="Phone (optional, shown only after an accepted claim)" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
      <input className="input" type="password" autoComplete="new-password" placeholder="Password (min 6 chars)" required minLength={6} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
      <button className="btn-primary w-full" disabled={busy}>{busy ? "Creating account…" : "Sign up"}</button>
    </AuthBox>
  );
}

export function VerifyEmail() {
  const { verifyEmail } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [params] = useSearchParams();
  const email = params.get("email") || "";
  const [code, setCode] = useState("");
  const [err, setErr] = useState(loc.state?.sent === false ? "We couldn't send the email just now. Tap “Send a new code” to try again." : "");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(loc.state?.sent === false ? 0 : RESEND_SECONDS);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  if (!email) {
    return (
      <AuthBox icon={<Mail className="w-5 h-5" strokeWidth={1.75} />} title="Verify your email" footer={<Link className="text-brand-600 font-medium" to="/login">Back to log in</Link>}>
        <p className="text-sm text-slate-600 text-center">Log in with your email and password and we'll send you a new code.</p>
      </AuthBox>
    );
  }

  const submit = async (e) => {
    e.preventDefault();
    setErr("");
    setNote("");
    setBusy(true);
    try {
      await verifyEmail(email, code);
      nav(loc.state?.from || "/", { replace: true });
    } catch (ex) {
      setErr(ex.message);
      setBusy(false);
    }
  };
  const resend = async () => {
    setErr("");
    setNote("");
    setWait(RESEND_SECONDS);
    try {
      await api.resendCode(email);
      setCode("");
      setNote("A new code is on its way. Only the newest code works.");
    } catch (ex) {
      setErr(ex.message);
    }
  };

  return (
    <AuthBox
      icon={<Mail className="w-5 h-5" strokeWidth={1.75} />}
      title="Check your email"
      subtitle={<>We sent a 6-digit code to <b className="text-slate-800 [overflow-wrap:anywhere]">{email}</b>. It expires in 15 minutes.</>}
      onSubmit={submit}
      err={err}
      note={note}
      footer={<>Wrong email? <Link className="text-brand-600 font-medium" to="/register">Sign up again</Link></>}
    >
      <input
        className="input code-input"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="\d{6}"
        maxLength={6}
        placeholder="••••••"
        aria-label="6-digit code"
        autoFocus
        required
        value={code}
        onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
      />
      <button className="btn-primary w-full" disabled={busy || code.length !== 6}>{busy ? "Checking…" : "Verify and continue"}</button>
      <p className="text-sm text-center text-slate-500">
        Didn't get it? Check spam, or{" "}
        {wait > 0 ? (
          <span className="text-slate-400">send a new code in {wait}s</span>
        ) : (
          <button type="button" onClick={resend} className="font-medium text-brand-600 hover:text-brand-700">Send a new code</button>
        )}
      </p>
    </AuthBox>
  );
}

export function ForgotPassword() {
  const [params] = useSearchParams();
  const [email, setEmail] = useState(params.get("email") || "");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setErr("");
    setBusy(true);
    try {
      await api.forgotPassword(email);
      setSent(true);
    } catch (ex) {
      setErr(ex.message);
    } finally {
      setBusy(false);
    }
  };
  if (sent) {
    return (
      <AuthBox icon={<MailCheck className="w-5 h-5" strokeWidth={1.75} />} title="Check your inbox" footer={<Link className="text-brand-600 font-medium" to="/login">Back to log in</Link>}>
        <p className="text-sm text-slate-600 text-center">
          If <b className="text-slate-800 [overflow-wrap:anywhere]">{email}</b> has a FindIt account, we've sent it a link to choose a new password. The link works once and expires in 30 minutes.
        </p>
        <button type="button" className="btn-ghost w-full" onClick={() => setSent(false)}>Use a different email</button>
      </AuthBox>
    );
  }
  return (
    <AuthBox icon={<LockKeyhole className="w-5 h-5" strokeWidth={1.75} />} title="Forgot your password?" subtitle="Enter your email and we'll send you a link to reset it." onSubmit={submit} err={err} footer={<>Remembered it? <Link className="text-brand-600 font-medium" to="/login">Log in</Link></>}>
      <input className="input" type="email" autoComplete="email" placeholder="Email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
      <button className="btn-primary w-full" disabled={busy}>{busy ? "Sending…" : "Send reset link"}</button>
    </AuthBox>
  );
}

export function ResetPassword() {
  const { resetPassword } = useAuth();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const token = params.get("token") || "";
  const [form, setForm] = useState({ password: "", confirm: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  if (!token) {
    return (
      <AuthBox icon={<TriangleAlert className="w-5 h-5" strokeWidth={1.75} />} title="Link not valid" footer={<Link className="text-brand-600 font-medium" to="/login">Back to log in</Link>}>
        <p className="text-sm text-slate-600 text-center">This reset link is incomplete. Open the link from the email again, or ask for a new one.</p>
        <Link to="/forgot-password" className="btn-primary w-full">Send a new link</Link>
      </AuthBox>
    );
  }
  const submit = async (e) => {
    e.preventDefault();
    setErr("");
    if (form.password !== form.confirm) return setErr("The two passwords don't match.");
    setBusy(true);
    try {
      await resetPassword(token, form.password);
      nav("/", { replace: true });
    } catch (ex) {
      setErr(ex.message);
      setBusy(false);
    }
  };
  return (
    <AuthBox
      icon={<KeyRound className="w-5 h-5" strokeWidth={1.75} />}
      title="Choose a new password"
      subtitle="You'll be logged in right after, and signed out everywhere else."
      onSubmit={submit}
      err={err}
      footer={err ? <Link className="text-brand-600 font-medium" to="/forgot-password">Send a new link</Link> : <Link className="text-brand-600 font-medium" to="/login">Back to log in</Link>}
    >
      <input className="input" type="password" autoComplete="new-password" placeholder="New password (min 6 chars)" required minLength={6} autoFocus value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
      <input className="input" type="password" autoComplete="new-password" placeholder="Repeat new password" required minLength={6} value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} />
      <button className="btn-primary w-full" disabled={busy}>{busy ? "Saving…" : "Save password and log in"}</button>
    </AuthBox>
  );
}

function AuthBox({ icon, title, subtitle, onSubmit, err, note, footer, children }) {
  const Tag = onSubmit ? "form" : "div";
  return (
    <Tag onSubmit={onSubmit} className="auth-card max-w-sm mx-auto card p-6 space-y-3 mt-8">
      {icon && <div className="auth-icon" aria-hidden="true">{icon}</div>}
      <h1 className="text-2xl font-semibold text-center">{title}</h1>
      {subtitle && <p className="text-sm text-slate-500 text-center -mt-1">{subtitle}</p>}
      {err && <div role="alert" className="rounded-lg bg-red-50 text-red-700 p-2 text-sm">{err}</div>}
      {note && <div role="status" className="auth-note">{note}</div>}
      {children}
      {footer && <p className="text-sm text-center text-slate-500">{footer}</p>}
    </Tag>
  );
}
