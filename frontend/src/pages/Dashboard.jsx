import React, { useEffect, useState } from "react";
import { api, DEFAULT_COVER } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { toast } from "sonner";
import { Sparkles, Loader2, Plus, Star, BookOpen, BellRing, RefreshCcw } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import BookDetailDialog from "@/components/BookDetailDialog";

export default function Dashboard() {
  const { user } = useAuth();
  const [recs, setRecs] = useState([]);
  const [genAt, setGenAt] = useState(null);
  const [genLoading, setGenLoading] = useState(false);
  const [library, setLibrary] = useState([]);
  const [seriesAlerts, setSeriesAlerts] = useState([]);
  const [selectedBook, setSelectedBook] = useState(null);
  const nav = useNavigate();

  const loadAll = async () => {
    try {
      const [{ data: r }, { data: l }, { data: s }] = await Promise.all([
        api.get("/recommendations"),
        api.get("/library"),
        api.get("/series"),
      ]);
      setRecs(r.items || []);
      setGenAt(r.generated_at);
      setLibrary(l.items || []);
      setSeriesAlerts((s.series || []).filter((x) => x.new_book));
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => { loadAll(); }, []);

  const generate = async () => {
    setGenLoading(true);
    try {
      const { data } = await api.post("/recommendations/generate");
      setRecs(data.items || []);
      setGenAt(new Date().toISOString());
      toast.success("Fresh picks just for you");
    } catch (err) {
      const status = err.response?.status;
      const detail = err.response?.data?.detail || "AI is taking a breath, try again";
      if (status === 429) {
        toast.error(detail, { duration: 6000 });
      } else {
        toast.error(detail);
      }
    } finally {
      setGenLoading(false);
    }
  };

  const readCount = library.filter((b) => b.status === "read").length;
  const avgRating = (() => {
    const rated = library.filter((b) => b.rating);
    if (!rated.length) return null;
    return (rated.reduce((s, b) => s + b.rating, 0) / rated.length).toFixed(1);
  })();

  return (
    <div className="space-y-12" data-testid="dashboard">
      {/* Hero greeting */}
      <section>
        <p className="text-xs uppercase tracking-[0.25em] text-[#8C837C]">good to see you back</p>
        <h1 className="font-serif text-5xl lg:text-6xl tracking-tight text-espresso mt-2">
          Hello, <span className="italic font-light">{user?.name?.split(" ")[0]}</span>.
        </h1>
        <p className="mt-3 text-[#4A4440] max-w-2xl">Here's what Lumina has lined up for you today — five carefully picked reads, your library at a glance, and any new chapters waiting in your favorite series.</p>
      </section>

      {/* Recommendations hero block */}
      <section>
        <div className="flex items-end justify-between mb-6">
          <div>
            <p className="text-xs uppercase tracking-[0.25em] text-[#8C837C]">five for you</p>
            <h2 className="font-serif text-3xl lg:text-4xl tracking-tight text-espresso mt-1">AI recommendations</h2>
            {genAt && (
              <p className="text-xs text-[#736B66] mt-1">generated {new Date(genAt).toLocaleString()}</p>
            )}
          </div>
          <button
            onClick={generate}
            disabled={genLoading}
            data-testid="generate-recs-btn"
            className="inline-flex items-center gap-2 rounded-full bg-forest text-sand-100 px-5 py-2.5 text-sm font-medium hover:bg-forest-dark transition-colors disabled:opacity-60"
          >
            {genLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {recs.length ? "Refresh picks" : "Get my 5 picks"}
          </button>
        </div>

        {recs.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-sand-300 bg-white p-12 text-center" data-testid="recs-empty">
            <Sparkles className="h-8 w-8 text-forest mx-auto" />
            <p className="mt-4 font-serif text-2xl text-espresso">Your first picks await</p>
            <p className="mt-2 text-sm text-[#736B66] max-w-md mx-auto">Tap “Get my 5 picks” and we'll quietly read your preferences to surface five books we think you'll love.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-5" data-testid="recs-grid">
            {recs.map((r, i) => (
              <article
                key={i}
                onClick={() => setSelectedBook({
                  google_id: r.google_id,
                  title: r.title,
                  authors: [r.author].filter(Boolean),
                  thumbnail: r.thumbnail,
                  description: r.description,
                  reason: r.reason,
                  match_score: r.match_score,
                  series_name: r.series_name,
                })}
                data-testid={`rec-card-${i}`}
                className="group cursor-pointer rounded-xl bg-white border border-sand-300 overflow-hidden hover:border-forest/40 hover:shadow-md hover:-translate-y-1 transition-all duration-300"
              >
                <div className="aspect-[2/3] bg-sand-200 overflow-hidden relative">
                  <img src={r.thumbnail || DEFAULT_COVER} alt="" className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-500" />
                  <div className="absolute top-2 left-2 bg-forest text-sand-100 text-[10px] font-medium rounded-full px-2 py-0.5 uppercase tracking-wide">
                    {r.match_score}% match
                  </div>
                </div>
                <div className="p-4">
                  <div className="font-serif text-lg text-espresso leading-tight line-clamp-2">{r.title}</div>
                  <div className="text-xs text-[#736B66] mt-1 line-clamp-1">{r.author}</div>
                  <p className="text-xs text-[#4A4440] mt-3 line-clamp-3 leading-relaxed italic">"{r.reason}"</p>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Bento row */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Series alerts */}
        <div className="md:col-span-2 rounded-2xl bg-white border border-sand-300 p-7" data-testid="series-alerts">
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-full bg-terracotta/10 text-terracotta flex items-center justify-center"><BellRing className="h-4 w-4" /></div>
              <div>
                <p className="text-xs uppercase tracking-[0.18em] text-[#8C837C]">series tracker</p>
                <h3 className="font-serif text-2xl text-espresso">New in your series</h3>
              </div>
            </div>
            <Link to="/series" data-testid="series-view-all" className="text-sm text-forest hover:underline">View all →</Link>
          </div>
          {seriesAlerts.length === 0 ? (
            <div className="text-sm text-[#736B66] py-6">No new releases yet — add finished books with a series in your library and we'll check Google Books for sequels.</div>
          ) : (
            <ul className="space-y-3">
              {seriesAlerts.slice(0, 4).map((s, i) => (
                <li key={i} className="flex items-center gap-4 p-3 rounded-lg hover:bg-sand-200/60 transition-colors">
                  <img src={s.new_book?.thumbnail || DEFAULT_COVER} alt="" className="h-16 w-12 object-cover rounded" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="h-1.5 w-1.5 rounded-full bg-terracotta animate-pulse"></span>
                      <p className="text-[11px] uppercase tracking-wider text-terracotta font-semibold">New in {s.series_name}</p>
                    </div>
                    <div className="font-serif text-lg text-espresso mt-0.5 truncate">{s.new_book?.title}</div>
                    <div className="text-xs text-[#736B66] truncate">{(s.new_book?.authors || []).join(", ")}</div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Reading stats */}
        <div className="rounded-2xl bg-white border border-sand-300 p-7" data-testid="reading-stats">
          <p className="text-xs uppercase tracking-[0.18em] text-[#8C837C] mb-1">your shelf</p>
          <h3 className="font-serif text-2xl text-espresso">At a glance</h3>
          <div className="mt-6 space-y-5">
            <Stat label="Books read" value={readCount} icon={BookOpen} />
            <Stat label="Average rating" value={avgRating ? `${avgRating} / 5` : "—"} icon={Star} />
            <Stat label="Series followed" value={library.filter((b) => b.series_name).reduce((acc, b) => { acc.add(b.series_name); return acc; }, new Set()).size} icon={BellRing} />
          </div>
          <button onClick={() => nav("/search")} data-testid="quick-add-book" className="mt-7 w-full rounded-full border border-sand-300 px-4 py-2.5 text-sm font-medium text-espresso hover:bg-sand-200 transition-colors inline-flex items-center justify-center gap-2">
            <Plus className="h-4 w-4" /> Add a book
          </button>
        </div>
      </section>

      {/* Recent library */}
      <section>
        <div className="flex items-end justify-between mb-6">
          <div>
            <p className="text-xs uppercase tracking-[0.25em] text-[#8C837C]">your library</p>
            <h2 className="font-serif text-3xl lg:text-4xl tracking-tight text-espresso mt-1">Recently shelved</h2>
          </div>
          <Link to="/library" className="text-sm text-forest hover:underline" data-testid="library-view-all">Open library →</Link>
        </div>
        {library.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-sand-300 bg-white p-10 text-center" data-testid="library-empty">
            <p className="font-serif text-xl text-espresso">Your shelf is bare — for now.</p>
            <button onClick={() => nav("/search")} className="mt-4 inline-flex items-center gap-2 rounded-full bg-forest text-sand-100 px-5 py-2.5 text-sm">
              <Plus className="h-4 w-4" /> Add your first book
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-5" data-testid="library-recent">
            {library.slice(0, 6).map((b) => (
              <button key={b.id} onClick={() => setSelectedBook(b)} className="group text-left">
                <div className="aspect-[2/3] bg-sand-200 rounded-lg overflow-hidden border border-sand-300">
                  <img src={b.thumbnail || DEFAULT_COVER} alt="" className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-500" />
                </div>
                <div className="mt-2 font-serif text-sm text-espresso line-clamp-2 leading-tight">{b.title}</div>
                {b.rating && (
                  <div className="flex gap-0.5 mt-1">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star key={i} className={`h-3 w-3 ${i < b.rating ? "fill-ochre text-ochre" : "text-sand-300"}`} />
                    ))}
                  </div>
                )}
              </button>
            ))}
          </div>
        )}
      </section>

      <BookDetailDialog book={selectedBook} onClose={() => setSelectedBook(null)} onChanged={loadAll} />
    </div>
  );
}

const Stat = ({ label, value, icon: Icon }) => (
  <div className="flex items-center justify-between">
    <div className="flex items-center gap-3">
      <div className="h-8 w-8 rounded-full bg-forest/10 text-forest flex items-center justify-center"><Icon className="h-3.5 w-3.5" /></div>
      <span className="text-sm text-[#4A4440]">{label}</span>
    </div>
    <span className="font-serif text-xl text-espresso">{value}</span>
  </div>
);
