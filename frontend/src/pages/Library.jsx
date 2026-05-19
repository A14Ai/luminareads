import React, { useEffect, useState } from "react";
import { api, DEFAULT_COVER } from "@/lib/api";
import { Star, Trash2, BookOpen, Search, Upload } from "lucide-react";
import { toast } from "sonner";
import BookDetailDialog from "@/components/BookDetailDialog";
import ImportDialog from "@/components/ImportDialog";
import { Link } from "react-router-dom";

export default function Library() {
  const [items, setItems] = useState([]);
  const [filter, setFilter] = useState("all");
  const [selected, setSelected] = useState(null);
  const [importOpen, setImportOpen] = useState(false);

  const load = async () => {
    try {
      const { data } = await api.get("/library");
      setItems(data.items || []);
    } catch {
      toast.error("Could not load library");
    }
  };
  useEffect(() => { load(); }, []);

  const remove = async (id) => {
    if (!confirm("Remove this book from your library?")) return;
    try {
      await api.delete(`/library/${id}`);
      toast.success("Removed");
      load();
    } catch {
      toast.error("Failed to remove");
    }
  };

  const filtered = items.filter((b) => filter === "all" || b.status === filter);

  return (
    <div className="space-y-8" data-testid="library-page">
      <header>
        <p className="text-xs uppercase tracking-[0.25em] text-[#8C837C]">everything you've shelved</p>
        <h1 className="font-serif text-5xl lg:text-6xl tracking-tight text-espresso mt-2">My library</h1>
      </header>

      <div className="flex flex-wrap gap-2 items-center">
        {[
          { k: "all", l: "All" },
          { k: "read", l: "Read" },
          { k: "reading", l: "Reading" },
          { k: "want", l: "Want to read" },
        ].map((t) => (
          <button
            key={t.k}
            onClick={() => setFilter(t.k)}
            data-testid={`filter-${t.k}`}
            className={`rounded-full px-4 py-1.5 text-sm transition-colors ${
              filter === t.k ? "bg-forest text-sand-100" : "bg-white border border-sand-300 text-espresso hover:bg-sand-200"
            }`}
          >
            {t.l}
          </button>
        ))}
        <Link to="/search" className="ml-auto inline-flex items-center gap-2 rounded-full bg-espresso text-sand-100 px-4 py-1.5 text-sm hover:opacity-90" data-testid="library-add-link">
          <Search className="h-3.5 w-3.5" /> Add a book
        </Link>
        <button onClick={() => setImportOpen(true)} data-testid="library-import-btn" className="inline-flex items-center gap-2 rounded-full border border-forest text-forest px-4 py-1.5 text-sm hover:bg-forest hover:text-sand-100 transition-colors">
          <Upload className="h-3.5 w-3.5" /> Import list
        </button>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-sand-300 bg-white p-14 text-center" data-testid="library-empty-state">
          <BookOpen className="h-8 w-8 text-forest mx-auto" />
          <p className="mt-4 font-serif text-2xl text-espresso">Nothing here — yet.</p>
          <p className="mt-2 text-sm text-[#736B66]">Use “Add a book” to start cataloging your reads.</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-6">
          {filtered.map((b) => (
            <div key={b.id} className="group" data-testid={`lib-card-${b.id}`}>
              <button onClick={() => setSelected(b)} className="w-full text-left">
                <div className="aspect-[2/3] bg-sand-200 rounded-lg overflow-hidden border border-sand-300 relative">
                  <img src={b.thumbnail || DEFAULT_COVER} alt="" className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-500" />
                  {b.series_name && (
                    <span className="absolute top-2 left-2 text-[10px] bg-sand-100/95 text-espresso px-2 py-0.5 rounded-full">series</span>
                  )}
                </div>
              </button>
              <div className="mt-2.5">
                <div className="font-serif text-base text-espresso leading-tight line-clamp-2">{b.title}</div>
                <div className="text-xs text-[#736B66] line-clamp-1 mt-0.5">{(b.authors || []).join(", ")}</div>
                <div className="flex items-center justify-between mt-2">
                  <div className="flex gap-0.5">
                    {b.rating ? Array.from({ length: 5 }).map((_, i) => (
                      <Star key={i} className={`h-3 w-3 ${i < b.rating ? "fill-ochre text-ochre" : "text-sand-300"}`} />
                    )) : <span className="text-[10px] text-[#8C837C] uppercase tracking-wider">{b.status}</span>}
                  </div>
                  <button
                    onClick={() => remove(b.id)}
                    data-testid={`lib-delete-${b.id}`}
                    className="opacity-0 group-hover:opacity-100 transition-opacity text-[#8C837C] hover:text-terracotta"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <BookDetailDialog book={selected} onClose={() => setSelected(null)} onChanged={load} />
      <ImportDialog open={importOpen} onOpenChange={setImportOpen} onImported={load} />
    </div>
  );
}
