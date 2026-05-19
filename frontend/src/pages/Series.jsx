import React, { useEffect, useState } from "react";
import { api, DEFAULT_COVER } from "@/lib/api";
import { BellRing, RefreshCcw, Loader2 } from "lucide-react";
import { toast } from "sonner";

export default function SeriesPage() {
  const [series, setSeries] = useState([]);
  const [checking, setChecking] = useState(false);

  const load = async () => {
    try {
      const { data } = await api.get("/series");
      setSeries(data.series || []);
    } catch {
      toast.error("Could not load series");
    }
  };
  useEffect(() => { load(); }, []);

  const check = async () => {
    setChecking(true);
    try {
      const { data } = await api.post("/series/check");
      const found = data.new_alerts_for?.length || 0;
      toast.success(found ? `Found new books in ${found} series` : "All caught up — no new releases right now");
      await load();
    } catch {
      toast.error("Series check failed");
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="space-y-8" data-testid="series-page">
      <div className="flex items-end justify-between flex-wrap gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.25em] text-[#8C837C]">series tracker</p>
          <h1 className="font-serif text-5xl lg:text-6xl tracking-tight text-espresso mt-2">Series you follow</h1>
          <p className="mt-3 text-[#4A4440] max-w-2xl">Any book you've shelved with a series in its title appears here. Hit refresh to ask Google Books if a new entry has arrived.</p>
        </div>
        <button onClick={check} disabled={checking} data-testid="series-check-btn" className="inline-flex items-center gap-2 rounded-full bg-forest text-sand-100 px-5 py-2.5 text-sm font-medium hover:bg-forest-dark disabled:opacity-60">
          {checking ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCcw className="h-4 w-4" />}
          Check for new releases
        </button>
      </div>

      {series.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-sand-300 bg-white p-14 text-center" data-testid="series-empty">
          <BellRing className="h-8 w-8 text-forest mx-auto" />
          <p className="mt-4 font-serif text-2xl text-espresso">No series yet.</p>
          <p className="mt-2 text-sm text-[#736B66] max-w-md mx-auto">Shelve a book whose title includes a series (e.g. "Mistborn") and Lumina will keep watch for new entries.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {series.map((s) => (
            <article key={s.series_name} className="rounded-2xl bg-white border border-sand-300 p-6" data-testid={`series-card-${s.series_name}`}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs uppercase tracking-[0.18em] text-[#8C837C]">{s.authors.join(", ") || "series"}</p>
                  <h3 className="font-serif text-2xl text-espresso mt-0.5">{s.series_name}</h3>
                  <p className="text-xs text-[#736B66] mt-1">{s.books_read_count} read</p>
                </div>
                {s.new_book && (
                  <span className="inline-flex items-center gap-1.5 bg-terracotta/15 text-terracotta text-[10px] font-semibold uppercase tracking-wider rounded-full px-2.5 py-1">
                    <span className="h-1.5 w-1.5 rounded-full bg-terracotta animate-pulse"></span> New
                  </span>
                )}
              </div>

              <div className="mt-4 flex gap-2.5">
                {s.books_read.map((b, i) => (
                  <div key={i} className="h-20 w-14 bg-sand-200 rounded overflow-hidden border border-sand-300">
                    <img src={b.thumbnail || DEFAULT_COVER} alt="" className="h-full w-full object-cover" />
                  </div>
                ))}
              </div>

              {s.new_book && (
                <div className="mt-5 pt-5 border-t border-sand-300 flex items-center gap-4">
                  <img src={s.new_book.thumbnail || DEFAULT_COVER} alt="" className="h-20 w-14 object-cover rounded border border-sand-300" />
                  <div className="min-w-0">
                    <p className="text-[11px] uppercase tracking-wider text-terracotta font-semibold">Out now</p>
                    <p className="font-serif text-lg text-espresso truncate">{s.new_book.title}</p>
                    <p className="text-xs text-[#736B66]">{s.new_book.published_date || ""}</p>
                  </div>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
