import React from "react";
import { Link } from "react-router-dom";
import { ONBOARDING_HERO } from "@/lib/api";
import { ArrowRight, Sparkles, Bookmark, Bell } from "lucide-react";

export default function Landing() {
  return (
    <div className="min-h-screen grid lg:grid-cols-2">
      {/* Left visual */}
      <div className="relative hidden lg:block overflow-hidden">
        <img
          src={ONBOARDING_HERO}
          alt="Cozy reading nook"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-black/30 via-black/10 to-black/40" />
        <div className="relative z-10 h-full flex flex-col justify-between p-12 text-sand-100">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-sand-100 text-forest flex items-center justify-center font-serif text-xl font-bold">L</div>
            <span className="font-serif text-2xl">Lumina Reads</span>
          </div>
          <div className="max-w-md">
            <p className="text-xs uppercase tracking-[0.25em] mb-3 text-sand-100/80">since 2026</p>
            <h2 className="font-serif text-4xl xl:text-5xl leading-[1.05]">
              The shelf that remembers <em className="not-italic font-light italic">everything</em> you've loved.
            </h2>
          </div>
        </div>
      </div>

      {/* Right content */}
      <div className="relative flex flex-col paper-grain bg-sand-100">
        <div className="p-8 lg:p-12 flex items-center justify-between">
          <Link to="/" className="lg:hidden flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-forest text-sand-100 flex items-center justify-center font-serif text-xl font-bold">L</div>
            <span className="font-serif text-xl">Lumina Reads</span>
          </Link>
          <div className="ml-auto text-sm text-[#736B66]">
            Already have an account?{" "}
            <Link to="/login" data-testid="landing-login-link" className="text-forest font-medium hover:underline">Sign in</Link>
          </div>
        </div>

        <div className="flex-1 flex items-center px-8 lg:px-16 pb-16">
          <div className="max-w-xl slide-up">
            <p className="text-xs uppercase tracking-[0.25em] text-[#8C837C] mb-4">your personal book guide</p>
            <h1 className="font-serif text-5xl lg:text-6xl xl:text-7xl tracking-tight leading-[0.95] text-espresso">
              Read what
              <br />
              <span className="italic font-light">moves you</span>.
            </h1>
            <p className="mt-8 text-lg text-[#4A4440] leading-relaxed font-light">
              Tell Lumina a few genres and books you love. We'll line up five precisely-picked recommendations, track every series you start, and quietly let you know the moment a new chapter arrives.
            </p>

            <div className="mt-10 grid grid-cols-3 gap-4">
              <Feature icon={Sparkles} title="AI picks" body="Five books, tuned to your taste." />
              <Feature icon={Bookmark} title="Reviews" body="Rate and revisit your reads." />
              <Feature icon={Bell} title="Series alerts" body="Never miss a sequel." />
            </div>

            <div className="mt-10 flex gap-3">
              <Link
                to="/signup"
                data-testid="landing-cta-signup"
                className="inline-flex items-center gap-2 rounded-full bg-forest text-sand-100 px-7 py-3.5 font-medium hover:bg-forest-dark transition-colors"
              >
                Start your shelf <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/login"
                data-testid="landing-cta-login"
                className="inline-flex items-center rounded-full border border-sand-300 px-7 py-3.5 font-medium text-espresso hover:bg-sand-200 transition-colors"
              >
                I have an account
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

const Feature = ({ icon: Icon, title, body }) => (
  <div>
    <div className="h-10 w-10 rounded-full bg-forest/10 text-forest flex items-center justify-center mb-2.5">
      <Icon className="h-4 w-4" />
    </div>
    <div className="text-sm font-semibold text-espresso">{title}</div>
    <div className="text-xs text-[#736B66] mt-0.5 leading-relaxed">{body}</div>
  </div>
);
