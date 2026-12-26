import { useEffect, useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useTitle } from "../lib/ui";
import Field from "../components/Field";

const RESEND_SECONDS = 60;
const PHOTOS = ["dog-backpack-lost", "grey-cat-found", "sneaker-lost", "red-backpack-found", "teddy-bear-found", "sunglasses-lost"];

const CHECK = {
  name: (v) => (v.trim().length > 1 ? "" : "Enter your name"),
  email: (v) => (/^\S+@\S+\.\S+$/.test(v) ? "" : "Enter an email like name@college.edu"),
  password: (v) => (v.length > 5 ? "" : "Use at least 6 characters"),
  confirm: (v, all) => (v === all.password ? "" : "The two passwords don’t match"),
};

/** Form values, per-field messages, and one submit that checks, sends and reports what went wrong. */
function useForm(start, send) {
  const [values, setValues] = useState(start);
  const [errors, setErrors] = useState({});
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const bind = (k) => ({
    id: k, value: values[k], error: errors[k],
    onChange: (e) => { setValues({ ...values, [k]: e.target.value }); if (errors[k]) setErrors({ ...errors, [k]: "" }); },
  });
  const onSubmit = async (e) => {
    e.preventDefault();
    const bad = Object.fromEntries(Object.keys(values).map((k) => [k, CHECK[k]?.(values[k], values) || ""]));
    setErrors(bad); setErr("");
    const wrong = Object.keys(bad).find((k) => bad[k]);
    if (wrong) return document.getElementById(wrong).focus();
    setBusy(true);
    try { await send(values); } catch (ex) { setErr(ex.message); } finally { setBusy(false); }
  };
  return { values, bind, err, busy, onSubmit };
}

/** Send a new address on to the code page; anyone signed in goes back to where they were headed. */
function useGate() {
  const { user } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const from = loc.state?.from;
  return {
    state: from ? { from } : undefined,
    away: user ? <Navigate to={from || "/"} replace /> : null,
    next: (r) => r.verification_required && nav(`/verify-email?email=${encodeURIComponent(r.email)}`, { state: { from, sent: r.email_sent } }),
  };
}

export function Login() {
  const { login } = useAuth();
  const gate = useGate();
  const f = useForm({ email: "", password: "" }, async (v) => gate.next(await login(v)));
  const email = f.values.email.trim();
  return gate.away || (
    <Shell title="Log in to FindIt" form={f} foot={<>New here? <Link to="/register" state={gate.state}>Sign up</Link></>}>
      <Field label="Email" type="email" autoComplete="email" {...f.bind("email")} />
      <Field label="Password" type="password" autoComplete="current-password" {...f.bind("password")}
        aside={<Link className="forgot" to={`/forgot-password${email ? `?email=${encodeURIComponent(email)}` : ""}`}>Forgot password?</Link>} />
      <button className="btn wide" disabled={f.busy}>{f.busy ? "Logging in" : "Log in"}</button>
    </Shell>
  );
}

export function Register() {
  const { register } = useAuth();
  const gate = useGate();
  const f = useForm({ name: "", email: "", phone: "", password: "" }, async (v) => gate.next(await register({ ...v, phone: v.phone.trim() || null })));
  return gate.away || (
    <Shell title="Create your account" sub="We’ll email you a code to confirm it’s you." form={f} foot={<>Already have an account? <Link to="/login" state={gate.state}>Log in</Link></>}>
      <Field label="Full name" autoComplete="name" {...f.bind("name")} />
      <Field label="Email" type="email" autoComplete="email" {...f.bind("email")} />
      <Field label="Phone (optional)" type="tel" autoComplete="tel" help="Shown only after an accepted claim" {...f.bind("phone")} />
      <Field label="Password" type="password" autoComplete="new-password" {...f.bind("password")} />
      <button className="btn wide" disabled={f.busy}>{f.busy ? "Creating your account" : "Sign up"}</button>
    </Shell>
  );
}

export function VerifyEmail() {
  const { verifyEmail } = useAuth();
  const gate = useGate();
  const loc = useLocation();
  const [params] = useSearchParams();
  const email = params.get("email") || "", unsent = loc.state?.sent === false;
  const [code, setCode] = useState("");
  const [err, setErr] = useState(unsent ? "We couldn’t send the email just now. Send a new code to try again." : "");
  const [note, setNote] = useState("Didn’t get it? Check your spam folder.");
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(unsent ? 0 : RESEND_SECONDS);
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  if (gate.away) return gate.away;
  if (!email) return <Shell title="Check your email" sub="Log in with your email and password and we’ll send you a new code."><Link className="btn wide" to="/login">Log in</Link></Shell>;

  const onSubmit = async (e) => {
    e.preventDefault();
    if (code.length < 6) { setErr("Enter all 6 digits"); return document.getElementById("code").focus(); }
    setErr(""); setBusy(true);
    try { await verifyEmail(email, code); } catch (ex) { setErr(ex.message); setBusy(false); }
  };
  const resend = async () => {
    setErr(""); setWait(RESEND_SECONDS);
    try { await api.resendCode(email); setCode(""); setNote("A new code is on its way. Only the newest one works."); } catch (ex) { setErr(ex.message); setWait(0); }
  };
  return (
    <Shell title="Check your email" sub={<>We sent a 6-digit code to <b>{email}</b>. It expires in 15 minutes.</>} form={{ onSubmit }} foot={<>Wrong email? <Link to="/register">Sign up again</Link></>}>
      <div className="field">
        <label htmlFor="code">6-digit code</label>
        <div className="code">
          <input id="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} aria-invalid={err ? true : undefined} aria-describedby="code-help" value={code}
            onChange={(e) => { setCode(e.target.value.replace(/\D/g, "").slice(0, 6)); setErr(""); }} />
          <div aria-hidden="true">{Array.from({ length: 6 }, (_, i) => <span key={i} className={i === code.length ? "now" : ""}>{code[i]}</span>)}</div>
        </div>
        <p id="code-help" className={`help${err ? " err" : ""}`} role={err ? "alert" : "status"}>{err || note}</p>
      </div>
      <button className="btn wide" disabled={busy}>{busy ? "Checking" : "Verify and continue"}</button>
      <button type="button" className="link again" onClick={resend} disabled={wait > 0}>{wait > 0 ? `Send a new code in ${wait}s` : "Send a new code"}</button>
    </Shell>
  );
}

export function ForgotPassword() {
  const [params] = useSearchParams();
  const [sent, setSent] = useState("");
  const f = useForm({ email: params.get("email") || "" }, async (v) => { await api.forgotPassword(v.email); setSent(v.email); });
  const back = <Link to="/login">Back to log in</Link>;
  if (sent) {
    return (
      <Shell title="Check your inbox" sub={<>If <b>{sent}</b> has a FindIt account, we’ve sent it a link to choose a new password. It works once and expires in 30 minutes.</>} foot={back}>
        <button type="button" className="btn ghost wide" onClick={() => setSent("")}>Use a different email</button>
      </Shell>
    );
  }
  return (
    <Shell title="Forgot your password?" sub="Enter your email and we’ll send a link to reset it." form={f} foot={<>Remembered it? <Link to="/login">Log in</Link></>}>
      <Field label="Email" type="email" autoComplete="email" {...f.bind("email")} />
      <button className="btn wide" disabled={f.busy}>{f.busy ? "Sending" : "Send reset link"}</button>
    </Shell>
  );
}

export function ResetPassword() {
  const { resetPassword } = useAuth();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const token = params.get("token") || "";
  const f = useForm({ password: "", confirm: "" }, async (v) => { await resetPassword(token, v.password); nav("/", { replace: true }); });
  if (!token) {
    return (
      <Shell title="This link isn’t complete" sub="Open the link from the email again, or ask for a new one." foot={<Link to="/login">Back to log in</Link>}>
        <Link to="/forgot-password" className="btn wide">Send a new link</Link>
      </Shell>
    );
  }
  return (
    <Shell title="Choose a new password" sub="You’ll be logged in here and signed out everywhere else." form={f}
      foot={f.err ? <Link to="/forgot-password">Send a new link</Link> : <Link to="/login">Back to log in</Link>}>
      <Field label="New password" type="password" autoComplete="new-password" {...f.bind("password")} />
      <Field label="Repeat new password" type="password" autoComplete="new-password" {...f.bind("confirm")} />
      <button className="btn wide" disabled={f.busy}>{f.busy ? "Saving" : "Save password and log in"}</button>
    </Shell>
  );
}

function Shell({ title, sub, form, foot, children }) {
  useTitle(title);
  const Tag = form ? "form" : "div";
  return (
    <section className="auth">
      <div className="auth-pic" aria-hidden="true">{PHOTOS.map((p) => <img key={p} src={`/photos/${p}.webp`} alt="" />)}</div>
      <div className="auth-form">
        <Tag {...(form && { onSubmit: form.onSubmit, noValidate: true })}>
          <h1 tabIndex={-1}>{title}</h1>
          {sub && <p className="sub">{sub}</p>}
          {form?.err && <p className="help err" role="alert">{form.err}</p>}
          {children}
          {foot && <p className="foot">{foot}</p>}
        </Tag>
      </div>
    </section>
  );
}
