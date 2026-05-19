import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, GENRES, DEFAULT_COVER } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { toast } from "sonner";
import { Check, ChevronRight, Search, X, Loader2 } from "lucide-react";

export default function Onboarding() {
  const [step, setStep] = useState(1);
  const [selectedGenres, setSelectedGenres] = useState([]);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [favorites, setFavorites] = useState([]);
  const [saving, setSaving] = useState(false);
  const { refreshUser } = useAuth();
  const nav = useNavigate();

  const toggleGenre = (g) =>
    setSelectedGenres((s) => (s.includes(g) ? s.filter((x) => x !== g) : [...s, g]));

  const doSearch = async (e) => {
    e?.preventDefault();
    if (!query.trim()) return;
    setSearching(true);
    try {
      const { data } = await api.get("/books/search", { params: { q: query } });
      setResults(data.books || []);
    } catch (err) {
      toast.error("Book search is briefly unavailable — try again");
    } finally {
      setSearching(false);
    }
  };

  const toggleFav = (b) => {
    setFavorites((s) =>
      s.find((x) => x.google_id === b.google_id)
        ? s.filter((x) => x.google_id !== b.google_id)
        : [...s, { google_id: b.google_id, title: b.title, authors: b.authors, thumbnail: b.thumbnail }]
    );
  };

  const finish = async () => {
    if (selectedGenres.length < 1) return toast.error("Pick at least 1 genre");
    if (favorites.length < 1) return toast.error("Pick at least 1 favorite book");
    setSaving(true);
    try {
      await api.post("/preferences", { genres: selectedGenres, favorite_books: favorites });
      await refreshUser();
      toast.success("Preferences saved — generating your first picks");
      nav("/dashboard");
    } catch (err) {
      toast.error("Could not save preferences");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-sand-100 paper-grain">
      <div className="max-w-3xl mx-auto px-6 py-12 lg:py-20">
        <div className="flex items-center gap-2 mb-8">
          <StepDot active={step >= 1} done={step > 1}>1</StepDot>
          <div className={`h-px w-12 ${step > 1 ? "bg-forest" : "bg-sand-300"}`} />
          <StepDot active={step >= 2}>2</StepDot>
        </div>

        {step === 1 && (
          <div className="slide-up" data-testid="onboarding-step-1">
            <p className="text-xs uppercase tracking-[0.25em] text-[#8C837C] mb-3">step 1 of 2</p>
            <h1 className="font-serif text-5xl tracking-tight text-espresso">What do you love to read?</h1>
            <p className="mt-3 text-[#4A4440]">Pick any genres that draw you in. Choose as many as you like.</p>

            <div className="mt-10 flex flex-wrap gap-2.5">
              {GENRES.map((g) => {
                const on = selectedGenres.includes(g);
                return (
                  <button
                    key={g}
                    onClick={() => toggleGenre(g)}
                    data-testid={`genre-${g.toLowerCase().replace(/\s+/g, "-")}`}
                    className={`rounded-full px-4 py-2 text-sm font-sans transition-all ${
                      on
                        ? "bg-forest text-sand-100 border border-forest"
                        : "bg-white text-espresso border border-sand-300 hover:border-forest/40"
                    }`}
                  >
                    {on && <Check className="inline h-3.5 w-3.5 mr-1 -mt-px" />}
                    {g}
                  </button>
                );
              })}
            </div>

            <div className="mt-12 flex justify-between items-center">
              <span className="text-sm text-[#736B66]">{selectedGenres.length} selected</span>
              <button
                onClick={() => setStep(2)}
                disabled={selectedGenres.length === 0}
                data-testid="onboarding-next"
                className="inline-flex items-center gap-2 rounded-full bg-forest text-sand-100 px-7 py-3 font-medium hover:bg-forest-dark transition-colors disabled:opacity-50"
              >
                Continue <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="slide-up" data-testid="onboarding-step-2">
            <p className="text-xs uppercase tracking-[0.25em] text-[#8C837C] mb-3">step 2 of 2</p>
            <h1 className="font-serif text-5xl tracking-tight text-espresso">Pick a few books you love</h1>
            <p className="mt-3 text-[#4A4440]">Search and tap to mark favorites — at least one.</p>

            <form onSubmit={doSearch} className="mt-8 flex gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#8C837C]" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  data-testid="onboarding-search-input"
                  placeholder="e.g. The Name of the Wind"
                  className="w-full pl-10 pr-4 py-3 rounded-lg border border-sand-300 bg-white focus:outline-none focus:border-forest focus:ring-1 focus:ring-forest"
                />
              </div>
              <button data-testid="onboarding-search-btn" className="rounded-full bg-espresso text-sand-100 px-5 py-3 hover:bg-espresso/90 transition-colors">
                {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : "Search"}
              </button>
            </form>

            {favorites.length > 0 && (
              <div className="mt-6 flex flex-wrap gap-2">
                {favorites.map((b) => (
                  <span key={b.google_id} className="inline-flex items-center gap-2 bg-forest/10 text-forest text-xs rounded-full pl-3 pr-1.5 py-1.5">
                    {b.title}
                    <button onClick={() => toggleFav(b)} className="rounded-full hover:bg-forest/20 p-0.5">
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            <div className="mt-8 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-5">
              {results.map((b) => {
                const on = favorites.find((x) => x.google_id === b.google_id);
                return (
                  <button
                    key={b.google_id}
                    onClick={() => toggleFav(b)}
                    data-testid={`onboarding-book-${b.google_id}`}
                    className={`group text-left rounded-xl bg-white overflow-hidden border transition-all ${
                      on ? "border-forest ring-2 ring-forest/40" : "border-sand-300 hover:border-forest/40"
                    }`}
                  >
                    <div className="aspect-[2/3] bg-sand-200 overflow-hidden relative">
                      <img src={b.thumbnail || DEFAULT_COVER} alt="" className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-500" />
                      {on && (
                        <div className="absolute inset-0 bg-forest/30 flex items-center justify-center">
                          <div className="bg-forest text-sand-100 rounded-full p-2"><Check className="h-4 w-4" /></div>
                        </div>
                      )}
                    </div>
                    <div className="p-3">
                      <div className="text-sm font-medium text-espresso line-clamp-2 leading-tight">{b.title}</div>
                      <div className="text-xs text-[#736B66] mt-1 line-clamp-1">{(b.authors || []).join(", ")}</div>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="mt-12 flex justify-between items-center">
              <button onClick={() => setStep(1)} className="text-sm text-[#4A4440] hover:underline" data-testid="onboarding-back">← Back</button>
              <button
                onClick={finish}
                disabled={saving || favorites.length === 0}
                data-testid="onboarding-finish"
                className="inline-flex items-center gap-2 rounded-full bg-forest text-sand-100 px-7 py-3 font-medium hover:bg-forest-dark transition-colors disabled:opacity-50"
              >
                {saving ? "Saving…" : "Open my dashboard"} <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

const StepDot = ({ active, done, children }) => (
  <div className={`h-8 w-8 rounded-full flex items-center justify-center text-sm font-sans transition-colors ${
    done ? "bg-forest text-sand-100" : active ? "bg-forest text-sand-100" : "bg-sand-200 text-[#8C837C]"
  }`}>
    {done ? <Check className="h-4 w-4" /> : children}
  </div>
);
