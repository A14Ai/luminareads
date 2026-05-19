import React, { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { api, DEFAULT_COVER } from "@/lib/api";
import { Loader2, Check, Library as LibraryIcon } from "lucide-react";
import { toast } from "sonner";

/**
 * Prompts the user to add the rest of a series after they shelved one book.
 *
 * Props:
 *  - open: bool
 *  - onOpenChange: (open) => void
 *  - seriesName: string
 *  - author: string
 *  - excludeTitles: string[]  (titles already in user library, so we skip them)
 *  - onAdded: () => void (refresh library)
 */
export default function SeriesExpandDialog({ open, onOpenChange, seriesName, author, excludeTitles = [], onAdded }) {
  const [loading, setLoading] = useState(false);
  const [books, setBooks] = useState([]);
  const [selected, setSelected] = useState({});
  const [status, setStatus] = useState("want");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !seriesName) return;
    let cancelled = false;
    setLoading(true);
    setBooks([]);
    setSelected({});
    (async () => {
      try {
        const { data } = await api.post("/series/expand", {
          series_name: seriesName,
          author: author || null,
          exclude_titles: excludeTitles,
        });
        if (cancelled) return;
        const fetched = data.books || [];
        setBooks(fetched);
        const sel = {};
        fetched.forEach((b, i) => { sel[i] = true; });
        setSelected(sel);
      } catch (err) {
        if (!cancelled) toast.error("Couldn't look up the rest of the series");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [open, seriesName, author, excludeTitles]);

  const handleSave = async () => {
    const chosen = books.filter((_, i) => selected[i]);
    if (chosen.length === 0) {
      onOpenChange(false);
      return;
    }
    setSaving(true);
    try {
      const items = chosen.map((b) => ({
        google_id: b.google_id,
        title: b.title,
        authors: b.authors || [],
        thumbnail: b.thumbnail,
        description: b.description,
        series_name: seriesName,
      }));
      const { data } = await api.post("/library/import-save", { items, status });
      toast.success(`Added ${data.inserted} more from ${seriesName}`);
      onAdded && onAdded();
      onOpenChange(false);
    } catch (err) {
      toast.error("Could not save");
    } finally {
      setSaving(false);
    }
  };

  const selectedCount = Object.values(selected).filter(Boolean).length;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl bg-sand-100 border-sand-300 max-h-[90vh] overflow-y-auto" data-testid="series-expand-dialog">
        <DialogTitle className="sr-only">Add the rest of the series</DialogTitle>
        <DialogDescription className="sr-only">Other books in the series we found.</DialogDescription>

        <div className="pt-2">
          <p className="text-xs uppercase tracking-[0.18em] text-[#8C837C]">part of a series</p>
          <h2 className="font-serif text-3xl text-espresso mt-1">Add the rest of <span className="italic">{seriesName}</span>?</h2>
          <p className="mt-2 text-sm text-[#4A4440]">
            We searched Open Library for other entries in this series. Choose the ones to log alongside the book you just added.
          </p>

          {loading && (
            <div className="mt-8 flex items-center justify-center gap-2 text-sm text-[#736B66]">
              <Loader2 className="h-4 w-4 animate-spin" /> Looking up the series…
            </div>
          )}

          {!loading && books.length === 0 && (
            <div className="mt-8 text-sm text-[#736B66] bg-white border border-sand-300 rounded-lg p-5 text-center">
              We couldn't confidently find more books in this series right now. You can always add them manually from Discover.
            </div>
          )}

          {!loading && books.length > 0 && (
            <>
              <div className="mt-5 flex items-center gap-2">
                <span className="text-xs uppercase tracking-[0.18em] text-[#8C837C]">Add as</span>
                {["want", "read"].map((s) => (
                  <button
                    key={s}
                    onClick={() => setStatus(s)}
                    data-testid={`series-add-status-${s}`}
                    className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                      status === s ? "bg-forest text-sand-100" : "bg-white border border-sand-300 text-espresso hover:bg-sand-200"
                    }`}
                  >
                    {s === "want" ? "Want to read" : "Already read"}
                  </button>
                ))}
              </div>

              <ul className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
                {books.map((b, i) => {
                  const on = !!selected[i];
                  return (
                    <li key={b.google_id || b.title}
                        onClick={() => setSelected((s) => ({ ...s, [i]: !s[i] }))}
                        data-testid={`series-book-${i}`}
                        className={`flex items-center gap-3 rounded-lg border p-3 cursor-pointer transition-colors ${
                          on ? "border-forest bg-white" : "border-sand-300 bg-white hover:border-forest/40"
                        }`}>
                      <input type="checkbox" checked={on} onChange={() => {}} className="h-4 w-4 accent-forest" />
                      <div className="h-16 w-12 bg-sand-200 rounded overflow-hidden border border-sand-300 flex-shrink-0">
                        <img src={b.thumbnail || DEFAULT_COVER} alt="" className="h-full w-full object-cover" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-serif text-base text-espresso line-clamp-2 leading-tight">{b.title}</div>
                        <div className="text-xs text-[#736B66] line-clamp-1 mt-0.5">{(b.authors || []).join(", ")}</div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          )}

          <div className="mt-6 flex items-center justify-end gap-2 sticky bottom-0 bg-sand-100 pt-3 border-t border-sand-300">
            <button onClick={() => onOpenChange(false)} className="rounded-full border border-sand-300 px-4 py-2 text-sm hover:bg-sand-200" data-testid="series-expand-skip">Skip</button>
            {!loading && books.length > 0 && (
              <button
                onClick={handleSave}
                disabled={saving || selectedCount === 0}
                data-testid="series-expand-save"
                className="inline-flex items-center gap-2 rounded-full bg-forest text-sand-100 px-5 py-2 text-sm font-medium hover:bg-forest-dark disabled:opacity-60"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <LibraryIcon className="h-4 w-4" />}
                Add {selectedCount} to library
              </button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
