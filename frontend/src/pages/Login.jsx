import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { ONBOARDING_HERO } from "@/lib/api";
import { toast } from "sonner";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const { login } = useAuth();
  const nav = useNavigate();

  const onSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const user = await login(email, password);
      toast.success(`Welcome back, ${user.name}`);
      nav(user.onboarded ? "/dashboard" : "/onboarding");
    } catch (err) {
      toast.error(err.response?.data?.detail || "Login failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-sand-100">
      <div className="relative hidden lg:block overflow-hidden">
        <img src={ONBOARDING_HERO} alt="" className="absolute inset-0 w-full h-full object-cover" />
        <div className="absolute inset-0 bg-black/30" />
        <div className="relative z-10 p-12 text-sand-100">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-sand-100 text-forest flex items-center justify-center font-serif text-xl font-bold">L</div>
            <span className="font-serif text-xl">Lumina Reads</span>
          </Link>
        </div>
      </div>

      <div className="flex items-center justify-center p-8 lg:p-16 paper-grain">
        <form onSubmit={onSubmit} className="w-full max-w-md slide-up" data-testid="login-form">
          <p className="text-xs uppercase tracking-[0.25em] text-[#8C837C] mb-3">welcome back</p>
          <h1 className="font-serif text-5xl tracking-tight text-espresso">Sign in</h1>
          <p className="mt-3 text-[#4A4440]">Continue your reading journey.</p>

          <div className="mt-8 space-y-4">
            <div>
              <label className="text-xs uppercase tracking-[0.18em] text-[#8C837C]">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                data-testid="login-email"
                className="mt-1.5 w-full rounded-lg border border-sand-300 bg-white px-4 py-3 focus:outline-none focus:border-forest focus:ring-1 focus:ring-forest"
                placeholder="you@example.com"
              />
            </div>
            <div>
              <label className="text-xs uppercase tracking-[0.18em] text-[#8C837C]">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                data-testid="login-password"
                className="mt-1.5 w-full rounded-lg border border-sand-300 bg-white px-4 py-3 focus:outline-none focus:border-forest focus:ring-1 focus:ring-forest"
                placeholder="••••••••"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            data-testid="login-submit"
            className="mt-8 w-full rounded-full bg-forest text-sand-100 py-3.5 font-medium hover:bg-forest-dark transition-colors disabled:opacity-60"
          >
            {busy ? "Signing in…" : "Sign in"}
          </button>

          <p className="mt-6 text-sm text-[#736B66] text-center">
            New here?{" "}
            <Link to="/signup" data-testid="login-to-signup" className="text-forest font-medium hover:underline">Create an account</Link>
          </p>
        </form>
      </div>
    </div>
  );
}
