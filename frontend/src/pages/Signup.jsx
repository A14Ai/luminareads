import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { ONBOARDING_HERO } from "@/lib/api";
import { toast } from "sonner";

export default function Signup() {
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const { signup } = useAuth();
  const nav = useNavigate();

  const onSubmit = async (e) => {
    e.preventDefault();
    if (password.length < 6) return toast.error("Use at least 6 characters for your password");
    setBusy(true);
    try {
      await signup(email, name, password);
      toast.success("Welcome to Lumina Reads");
      nav("/onboarding");
    } catch (err) {
      toast.error(err.response?.data?.detail || "Signup failed");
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
          <div className="mt-24 max-w-sm">
            <p className="text-xs uppercase tracking-[0.25em] mb-3 text-sand-100/80">free · forever for one reader</p>
            <p className="font-serif text-4xl leading-tight">A library that learns who you are, one book at a time.</p>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-center p-8 lg:p-16 paper-grain">
        <form onSubmit={onSubmit} className="w-full max-w-md slide-up" data-testid="signup-form">
          <p className="text-xs uppercase tracking-[0.25em] text-[#8C837C] mb-3">begin</p>
          <h1 className="font-serif text-5xl tracking-tight text-espresso">Create your shelf</h1>

          <div className="mt-8 space-y-4">
            <div>
              <label className="text-xs uppercase tracking-[0.18em] text-[#8C837C]">Name</label>
              <input
                required value={name} onChange={(e) => setName(e.target.value)}
                data-testid="signup-name"
                className="mt-1.5 w-full rounded-lg border border-sand-300 bg-white px-4 py-3 focus:outline-none focus:border-forest focus:ring-1 focus:ring-forest"
                placeholder="Ada Lovelace"
              />
            </div>
            <div>
              <label className="text-xs uppercase tracking-[0.18em] text-[#8C837C]">Email</label>
              <input
                type="email" required value={email} onChange={(e) => setEmail(e.target.value)}
                data-testid="signup-email"
                className="mt-1.5 w-full rounded-lg border border-sand-300 bg-white px-4 py-3 focus:outline-none focus:border-forest focus:ring-1 focus:ring-forest"
                placeholder="you@example.com"
              />
            </div>
            <div>
              <label className="text-xs uppercase tracking-[0.18em] text-[#8C837C]">Password</label>
              <input
                type="password" required value={password} onChange={(e) => setPassword(e.target.value)}
                data-testid="signup-password"
                className="mt-1.5 w-full rounded-lg border border-sand-300 bg-white px-4 py-3 focus:outline-none focus:border-forest focus:ring-1 focus:ring-forest"
                placeholder="At least 6 characters"
              />
            </div>
          </div>

          <button
            type="submit" disabled={busy} data-testid="signup-submit"
            className="mt-8 w-full rounded-full bg-forest text-sand-100 py-3.5 font-medium hover:bg-forest-dark transition-colors disabled:opacity-60"
          >
            {busy ? "Creating…" : "Create account"}
          </button>

          <p className="mt-6 text-sm text-[#736B66] text-center">
            Have an account?{" "}
            <Link to="/login" data-testid="signup-to-login" className="text-forest font-medium hover:underline">Sign in</Link>
          </p>
        </form>
      </div>
    </div>
  );
}
