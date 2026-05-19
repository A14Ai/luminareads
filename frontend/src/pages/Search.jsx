import React, { useState } from "react";
import { api, DEFAULT_COVER } from "@/lib/api";
import { Search, Loader2 } from "lucide-react";
import { toast } from "sonner";
import BookDetailDialog from "@/components/BookDetailDialog";

export default function SearchPage() {
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState([]);
  const [selected, setSelected] = useState(null);

  const doSearch = async (e) => {
    e.preventDefault();
    if (!q.trim()) return;
    setBusy(true);
    try {
      const { data } = await api.get("/books/search", { params: { q } });
      setResults(data.books || []);
      if ((data.books || []).length === 0) toast.info("No books found — try different keywords");
    } catch (err) {
      toast.error("Book search is temporarily unavailable. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-8" data-testid="search-page">
      <header>
        <p className="text-xs uppercase tracking-[0.25em] text-[#8C837C]">discover & shelve</p>
        <h1 className="font-serif text-5xl lg:text-6xl tracking-tight text-espresso mt-2">Find your next book</h1>
        <p className="mt-3 text-[#4A4440] max-w-2xl">Search the Google Books catalogue. Tap any cover to add it to your library, rate it, or jot down a review.</p>
      </header>

      <form onSubmit={doSearch} className="flex gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#8C837C]" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            data-testid="search-input"
            placeholder="Title, author, series…"
            className="w-full pl-10 pr-4 py-3.5 rounded-lg border border-sand-300 bg-white focus:outline-none focus:border-forest focus:ring-1 focus:ring-forest"
          />
        </div>
        <button data-testid="search-btn" disabled={busy} className="rounded-full bg-forest text-sand-100 px-6 py-3.5 font-medium hover:bg-forest-dark disabled:opacity-60">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Search"}
        </button>
      </form>

      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-6" data-testid="search-results">
        {results.map((b) => (
          <button key={b.google_id} onClick={() => setSelected(b)} data-testid={`search-result-${b.google_id}`} className="group text-left">
            <div className="aspect-[2/3] bg-sand-200 rounded-lg overflow-hidden border border-sand-300">
              <img src={b.thumbnail || DEFAULT_COVER} alt="" className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-500" />
            </div>
            <div className="mt-2.5">
              <div className="font-serif text-base text-espresso leading-tight line-clamp-2">{b.title}</div>
              <div className="text-xs text-[#736B66] line-clamp-1 mt-0.5">{(b.authors || []).join(", ")}</div>
            </div>
          </button>
        ))}
      </div>

      <BookDetailDialog book={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
