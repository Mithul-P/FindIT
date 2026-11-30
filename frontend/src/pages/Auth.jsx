import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../lib/auth";

export function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [form, setForm] = useState({ email: "", password: "" });
  const [err, setErr] = useState("");
  const submit = async (e) => {
    e.preventDefault();
    setErr("");
    try {
      await login(form);
      nav(loc.state?.from || "/");
    } catch (ex) {
      setErr(ex.message);
    }
  };
  return (
    <AuthBox title="Welcome back" onSubmit={submit} err={err} footer={<>No account? <Link className="text-brand-600 font-medium" to="/register">Sign up</Link></>}>
      <input className="input" type="email" placeholder="Email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
      <input className="input" type="password" placeholder="Password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
      <button className="btn-primary w-full">Log in</button>
      <p className="text-xs text-slate-400 text-center">Demo: alice@example.com / bob@example.com (password123) · admin@example.com (admin123)</p>
    </AuthBox>
  );
}

export function Register() {
  const { register } = useAuth();
  const nav = useNavigate();
  const [form, setForm] = useState({ name: "", email: "", phone: "", password: "" });
  const [err, setErr] = useState("");
  const submit = async (e) => {
    e.preventDefault();
    setErr("");
    try {
      await register({ ...form, phone: form.phone || null });
      nav("/");
    } catch (ex) {
      setErr(ex.message);
    }
  };
  return (
    <AuthBox title="Create an account" onSubmit={submit} err={err} footer={<>Already registered? <Link className="text-brand-600 font-medium" to="/login">Log in</Link></>}>
      <input className="input" placeholder="Full name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
      <input className="input" type="email" placeholder="Email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
      <input className="input" placeholder="Phone (optional — shown only after an accepted claim)" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
      <input className="input" type="password" placeholder="Password (min 6 chars)" required minLength={6} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
      <button className="btn-primary w-full">Sign up</button>
    </AuthBox>
  );
}

function AuthBox({ title, onSubmit, err, footer, children }) {
  return (
    <form onSubmit={onSubmit} className="max-w-sm mx-auto card p-6 space-y-3 mt-8">
      <h1 className="text-2xl font-bold text-center">{title}</h1>
      {err && <div className="rounded-lg bg-red-50 text-red-700 p-2 text-sm">{err}</div>}
      {children}
      <p className="text-sm text-center text-slate-500">{footer}</p>
    </form>
  );
}
