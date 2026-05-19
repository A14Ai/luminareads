import React, { useState } from "react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { api, DEFAULT_COVER } from "@/lib/api";
import { Upload, Loader2, Check, Star, List, Sparkles } from "lucide-react";
import { toast } from "sonner";

const PLACEHOLDER_LIST = `The Hobbit by J.R.R. Tolkien *5 // cozy & whimsical
Mistborn by Brandon Sanderson *4
The Name of the Wind - Patrick Rothfuss
1984 by George Orwell
Dune *5`;

const PLACEHOLDER_AI = `Last year I devoured The Hobbit (loved it!) and 1984 — Orwell still hits hard, 4/5. Picked up Mistborn by Sanderson which was fantastic. Dune was just okay, maybe a 3. Also re-read The Great Gatsby and it's still a 5/5 for me. Started The Way of Kings, brilliant so far.`;

export default function ImportDialog({ open, onOpenChange, onImported }) {
  const [mode, setMode] = useState("list"); // "list" | "ai"
  const [text, setText] = useState("");
  const [previewing, setPreviewing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [results, setResults] = useState(null);
  const [selected, setSelected] = useState({});

  const reset = () => { setText(""); setResults(null); setSelected({}); };

  const handleClose = (o) => {
    onOpenChange(o);
    if (!o) reset();
  };

  const handlePreview = async () => {
    if (!text.trim()) return toast.error("Paste some books first");
    setPreviewing(true);
    try {
      const endpoint = mode === "ai" ? "/library/import-ai-parse" : "/library/import-preview";
      const { data } = await api.post(endpoint, { text });
      const r = data.results || [];
      setResults(r);
      const sel = {};
      r.forEach((row, i) => { if (row.match) sel[i] = true; });
      setSelected(sel);
      const matched = r.filter((row) => row.match).length;
      if (r.length === 0) {
        toast.info(mode === "ai" ? "Claude didn't find any books in that text" : "No books detected — try one per line");
      } else {
        toast.success(`Matched ${matched} of ${r.length}`);
      }
    } catch (err) {
      const status = err.response?.status;
      const detail = err.response?.data?.detail || "Could not parse";
      toast.error(status === 429 ? detail : detail, { duration: status === 429 ? 6000 : 3000 });
    } finally {
      setPreviewing(false);
    }
  };

  const handleSave = async () => {
    const chosen = (results || [])
      .map((r, i) => ({ r, i }))
      .filter(({ i, r }) => selected[i] && r.match);
    if (chosen.length === 0) return toast.error("Select at least one matched book");
    setSaving(true);
    try {
      const items = chosen.map(({ r }) => ({
        google_id: r.match.google_id,
        title: r.match.title,
        authors: r.match.authors || [],
        thumbnail: r.match.thumbnail,
        description: r.match.description,
        series_name: r.match.series_name,
        rating: r.rating || null,
        review: r.review || null,
      }));
      const { data } = await api.post("/library/import-save", { items, status: "read" });
      toast.success(`Added ${data.inserted} books${data.skipped ? `, skipped ${data.skipped} duplicates` : ""}`);
      onImported && onImported();
      handleClose(false);
    } catch (err) {
      toast.error(err.response?.data?.detail || "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const matchedCount = (results || []).filter((r) => r.match).length;
  const selectedCount = Object.values(selected).filter(Boolean).length;

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-3xl bg-sand-100 border-sand-300 max-h-[90vh] overflow-y-auto" data-testid="import-dialog">
        <DialogTitle className="sr-only">Bulk import books</DialogTitle>
        <DialogDescription className="sr-only">Paste a list or paragraph of books and let Lumina match them.</DialogDescription>

        <div className="pt-2">
          <p className="text-xs uppercase tracking-[0.18em] text-[#8C837C]">bulk import</p>
          <h2 className="font-serif text-3xl text-espresso mt-1">Sync your reading history</h2>

          {!results && (
            <>
              {/* Mode toggle */}
              <div className="mt-5 inline-flex rounded-full bg-sand-200 p-1" data-testid="import-mode-toggle">
                <button
                  onClick={() => setMode("list")}
                  data-testid="import-mode-list"
                  className={`rounded-full px-4 py-1.5 text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                    mode === "list" ? "bg-white text-espresso shadow-sm" : "text-[#736B66] hover:text-espresso"
                  }`}
                >
                  <List className="h-3.5 w-3.5" /> One per line
                </button>
                <button
                  onClick={() => setMode("ai")}
                  data-testid="import-mode-ai"
                  className={`rounded-full px-4 py-1.5 text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                    mode === "ai" ? "bg-white text-espresso shadow-sm" : "text-[#736B66] hover:text-espresso"
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5" /> Paste a paragraph (AI)
                </button>
              </div>

              <p className="mt-4 text-sm text-[#4A4440] leading-relaxed">
                {mode === "list" ? (
                  <>
                    One book per line. Optional bits:{" "}
                    <code className="text-xs bg-sand-200 px-1.5 py-0.5 rounded">Title by Author</code> ·{" "}
                    <code className="text-xs bg-sand-200 px-1.5 py-0.5 rounded">*5</code> for rating ·{" "}
                    <code className="text-xs bg-sand-200 px-1.5 py-0.5 rounded">// short review</code>
                  </>
                ) : (
                  <>Paste any free-form text — a long paragraph, a chat with a friend, a journal entry. Claude will pull out titles, authors and ratings automatically.</>
                )}
              </p>

              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={mode === "ai" ? 8 : 10}
                data-testid="import-textarea"
                placeholder={mode === "ai" ? PLACEHOLDER_AI : PLACEHOLDER_LIST}
                className="mt-4 w-full rounded-lg border border-sand-300 bg-white p-4 text-sm font-sans focus:outline-none focus:border-forest focus:ring-1 focus:ring-forest"
                style={mode === "list" ? { fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" } : {}}
              />

              <div className="mt-5 flex items-center justify-end gap-2">
                <button onClick={() => handleClose(false)} className="rounded-full border border-sand-300 px-4 py-2 text-sm hover:bg-sand-200">Cancel</button>
                <button
                  onClick={handlePreview}
                  disabled={previewing || !text.trim()}
                  data-testid="import-preview-btn"
                  className="inline-flex items-center gap-2 rounded-full bg-forest text-sand-100 px-5 py-2 text-sm font-medium hover:bg-forest-dark disabled:opacity-60"
                >
                  {previewing ? <Loader2 className="h-4 w-4 animate-spin" /> : (mode === "ai" ? <Sparkles className="h-4 w-4" /> : <Upload className="h-4 w-4" />)}
                  {mode === "ai" ? "Parse with AI" : "Match books"}
                </button>
              </div>
            </>
          )}

          {results && (
            <>
              <div className="mt-5 flex items-center justify-between text-sm">
                <p className="text-[#4A4440]">
                  <strong className="font-semibold text-espresso">{matchedCount}</strong> of {results.length} entries matched.
                  Untick anything you'd rather skip.
                </p>
                <button onClick={() => { setResults(null); setSelected({}); }} className="text-xs text-forest hover:underline" data-testid="import-edit-btn">← Edit</button>
              </div>

              <ul className="mt-4 space-y-2 max-h-[50vh] overflow-y-auto pr-2 scrollbar-thin">
                {results.map((r, i) => {
                  const hasMatch = !!r.match;
                  const on = !!selected[i];
                  return (
                    <li key={i} data-testid={`import-row-${i}`}
                        className={`flex items-center gap-3 rounded-lg border p-3 transition-colors ${
                          hasMatch ? (on ? "border-forest bg-white" : "border-sand-300 bg-white") : "border-dashed border-sand-300 bg-sand-200/40"
                        }`}>
                      <input
                        type="checkbox"
                        disabled={!hasMatch}
                        checked={on}
                        onChange={(e) => setSelected((s) => ({ ...s, [i]: e.target.checked }))}
                        data-testid={`import-check-${i}`}
                        className="h-4 w-4 accent-forest"
                      />
                      <div className="h-14 w-10 bg-sand-200 rounded overflow-hidden border border-sand-300 flex-shrink-0">
                        <img src={r.match?.thumbnail || DEFAULT_COVER} alt="" className="h-full w-full object-cover" />
                      </div>
                      <div className="flex-1 min-w-0">
                        {hasMatch ? (
                          <>
                            <div className="font-serif text-base text-espresso line-clamp-1">{r.match.title}</div>
                            <div className="text-xs text-[#736B66] line-clamp-1">{(r.match.authors || []).join(", ")}</div>
                          </>
                        ) : (
                          <>
                            <div className="text-sm text-espresso line-clamp-1">{r.parsed_title}</div>
                            <div className="text-xs text-terracotta">No match found</div>
                          </>
                        )}
                        <div className="text-[10px] text-[#8C837C] italic line-clamp-1 mt-0.5">from: "{r.raw}"</div>
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        {r.rating && (
                          <div className="flex gap-0.5">
                            {Array.from({ length: 5 }).map((_, k) => (
                              <Star key={k} className={`h-3 w-3 ${k < r.rating ? "fill-ochre text-ochre" : "text-sand-300"}`} />
                            ))}
                          </div>
                        )}
                        {hasMatch && on && <Check className="h-4 w-4 text-forest" />}
                      </div>
                    </li>
                  );
                })}
              </ul>

              <div className="mt-5 flex items-center justify-end gap-2 sticky bottom-0 bg-sand-100 pt-3 border-t border-sand-300">
                <button onClick={() => handleClose(false)} className="rounded-full border border-sand-300 px-4 py-2 text-sm hover:bg-sand-200">Cancel</button>
                <button
                  onClick={handleSave}
                  disabled={saving || selectedCount === 0}
                  data-testid="import-save-btn"
                  className="inline-flex items-center gap-2 rounded-full bg-forest text-sand-100 px-5 py-2 text-sm font-medium hover:bg-forest-dark disabled:opacity-60"
                >
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                  Add {selectedCount} {selectedCount === 1 ? "book" : "books"}
                </button>
              </div>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
