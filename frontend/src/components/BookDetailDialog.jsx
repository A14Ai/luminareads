import React, { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { api, DEFAULT_COVER } from "@/lib/api";
import { Star, BookOpen, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import SeriesExpandDialog from "@/components/SeriesExpandDialog";

/**
 * `book` props accepted shape:
 *  - Library entry (has id and user fields) → editable
 *  - Search result / recommendation (has google_id only) → can be added
 */
export default function BookDetailDialog({ book, onClose, onChanged }) {
  const [rating, setRating] = useState(0);
  const [review, setReview] = useState("");
  const [status, setStatus] = useState("read");
  const [busy, setBusy] = useState(false);
  const [seriesPrompt, setSeriesPrompt] = useState(null); // { name, author, excludeTitles }
  const isLibraryEntry = !!book?.id;

  useEffect(() => {
    if (book) {
      setRating(book.rating || 0);
      setReview(book.review || "");
      setStatus(book.status || "read");
    }
  }, [book]);

  if (!book) return null;

  const save = async () => {
    setBusy(true);
    try {
      if (isLibraryEntry) {
        await api.patch(`/library/${book.id}`, { rating, review, status });
        toast.success("Saved");
        onChanged && onChanged();
        onClose();
      } else {
        await api.post("/library", {
          google_id: book.google_id,
          title: book.title,
          authors: book.authors || (book.author ? [book.author] : []),
          thumbnail: book.thumbnail,
          description: book.description,
          series_name: book.series_name,
          rating: rating || null,
          review: review || null,
          status,
        });
        toast.success(`Added to ${status === "read" ? "your library" : status === "reading" ? "currently reading" : "want to read"}`);
        onChanged && onChanged();

        // If this book is part of a series, offer to pull in the rest.
        if (book.series_name) {
          const author = (book.authors || [book.author]).filter(Boolean)[0] || "";
          setSeriesPrompt({
            name: book.series_name,
            author,
            excludeTitles: [book.title],
          });
        } else {
          onClose();
        }
      }
    } catch (err) {
      toast.error(err.response?.data?.detail || "Save failed");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!confirm("Remove from library?")) return;
    setBusy(true);
    try {
      await api.delete(`/library/${book.id}`);
      toast.success("Removed");
      onChanged && onChanged();
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Failed to remove book");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
    <Dialog open={!!book && !seriesPrompt} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl bg-sand-100 border-sand-300" data-testid="book-dialog">
        <DialogTitle className="sr-only">{book.title}</DialogTitle>
        <DialogDescription className="sr-only">Book details, rating and review.</DialogDescription>
        <div className="grid md:grid-cols-[200px_1fr] gap-7 pt-4">
          <div>
            <div className="aspect-[2/3] bg-sand-200 rounded-lg overflow-hidden border border-sand-300">
              <img src={book.thumbnail || DEFAULT_COVER} alt="" className="h-full w-full object-cover" />
            </div>
            {book.match_score && (
              <div className="mt-3 rounded-full bg-forest/10 text-forest text-xs font-medium px-3 py-1.5 text-center">
                {book.match_score}% match for you
              </div>
            )}
          </div>

          <div className="min-w-0">
            <p className="text-xs uppercase tracking-[0.18em] text-[#8C837C]">{(book.authors || [book.author]).filter(Boolean).join(", ")}</p>
            <h2 className="font-serif text-3xl text-espresso mt-1 leading-tight">{book.title}</h2>
            {book.series_name && (
              <span className="inline-block mt-2 text-[11px] uppercase tracking-wider bg-forest/10 text-forest rounded-full px-2.5 py-1">{book.series_name}</span>
            )}

            {book.reason && (
              <p className="mt-4 text-sm text-[#4A4440] italic bg-white border border-sand-300 rounded-lg p-3 leading-relaxed" data-testid="book-reason">
                "{book.reason}"
              </p>
            )}

            {book.description && (
              <p className="mt-4 text-sm text-[#4A4440] leading-relaxed line-clamp-6">{book.description}</p>
            )}

            <div className="mt-6 space-y-4">
              <div>
                <p className="text-xs uppercase tracking-[0.18em] text-[#8C837C] mb-2">Status</p>
                <div className="flex flex-wrap gap-2">
                  {["read", "reading", "want"].map((s) => (
                    <button
                      key={s}
                      onClick={() => setStatus(s)}
                      data-testid={`status-${s}`}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                        status === s ? "bg-forest text-sand-100" : "bg-white border border-sand-300 text-espresso hover:bg-sand-200"
                      }`}
                    >
                      {s === "want" ? "Want to read" : s.charAt(0).toUpperCase() + s.slice(1)}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs uppercase tracking-[0.18em] text-[#8C837C] mb-2">Your rating</p>
                <div className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      onClick={() => setRating(rating === n ? 0 : n)}
                      data-testid={`star-${n}`}
                      className="p-1 hover:scale-110 transition-transform"
                    >
                      <Star className={`h-6 w-6 ${n <= rating ? "fill-ochre text-ochre" : "text-sand-400"}`} />
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs uppercase tracking-[0.18em] text-[#8C837C] mb-2">Your review</p>
                <textarea
                  value={review}
                  onChange={(e) => setReview(e.target.value)}
                  rows={3}
                  data-testid="review-textarea"
                  placeholder="What did you think?"
                  className="w-full rounded-lg border border-sand-300 bg-white p-3 text-sm focus:outline-none focus:border-forest focus:ring-1 focus:ring-forest"
                />
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-2">
              {isLibraryEntry && (
                <button onClick={remove} disabled={busy} data-testid="book-remove-btn" className="rounded-full px-4 py-2 text-sm text-terracotta hover:bg-terracotta/10 inline-flex items-center gap-2">
                  <Trash2 className="h-4 w-4" /> Remove
                </button>
              )}
              <button onClick={onClose} className="rounded-full border border-sand-300 px-4 py-2 text-sm hover:bg-sand-200">Cancel</button>
              <button onClick={save} disabled={busy} data-testid="book-save-btn" className="rounded-full bg-forest text-sand-100 px-5 py-2 text-sm font-medium hover:bg-forest-dark disabled:opacity-60 inline-flex items-center gap-2">
                {isLibraryEntry ? <Save className="h-4 w-4" /> : <BookOpen className="h-4 w-4" />}
                {isLibraryEntry ? "Save changes" : "Add to library"}
              </button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>

    {seriesPrompt && (
      <SeriesExpandDialog
        open={!!seriesPrompt}
        onOpenChange={(o) => {
          if (!o) {
            setSeriesPrompt(null);
            onClose();
          }
        }}
        seriesName={seriesPrompt.name}
        author={seriesPrompt.author}
        excludeTitles={seriesPrompt.excludeTitles}
        onAdded={onChanged}
      />
    )}
    </>
  );
}
