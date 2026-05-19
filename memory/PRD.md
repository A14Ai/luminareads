# Lumina Reads — PRD

## Original problem statement
> Make me an app which can be my book guide, i can input genres i like and books i like and it can recommend me 5 books, it keeps track of book reviews and if a past book i read has a new book in the series it will remind me. Also let me paste in past book data (stuff I've read) to sync.

## User personas
- **The avid reader** — wants smart recommendations based on taste, a tidy log of past reads, and to be told when a sequel drops.

## Core requirements (static)
1. Capture user's favorite genres and books (onboarding).
2. AI-generated 5 personalized recommendations on demand.
3. Personal library with star rating + written review per book + status (read / reading / want).
4. Series tracker: detect series from titles shelved, surface new releases.
5. Bulk paste-in import of past reads (synced against an open book catalogue).
6. Email or in-app reminders for new series books.

## Architecture
- **Backend**: FastAPI · MongoDB (motor) · JWT auth (bcrypt) · OpenLibrary search API · Claude Sonnet 4.5 via `emergentintegrations` universal key
- **Frontend**: React 19 · React Router · Tailwind + shadcn · sonner for toasts · custom "Lumina Reads" design (warm sand/forest green/terracotta, Cormorant Garamond + Manrope)

## Implemented (2026-02-11)
- ✅ JWT signup/login/me
- ✅ Preferences (genres + favorite_books) onboarding endpoint
- ✅ Book search via Open Library (Google Books returned 403 for our server IP; switched)
- ✅ Library CRUD (add/list/update/delete) with rating, review, status, series_name detection
- ✅ Bulk import: paste list → match against Open Library → preview → save selected (dedupes by title+authors)
- ✅ AI recommendations: 5 books via Claude Sonnet 4.5, enriched with covers from Open Library
- ✅ Series tracker: groups library by detected series; "Check for new releases" queries Open Library
- ✅ Frontend pages: Landing, Login, Signup, Onboarding (2-step), Dashboard (bento), Library, Series, Search
- ✅ Graceful error handling on upstream API failures + LLM budget errors
- ✅ Dialog accessibility (DialogTitle/DialogDescription with sr-only)

## Deferred (P1 backlog)
- ❌ Email notifications via Resend (user chose in-app only for now)
- ❌ Emergent-managed Google OAuth (user accepted JWT-only initial pass)
- ❌ Scheduled/automatic series-check (currently user-triggered button)
- ❌ Sharing public reading lists / friend recommendations
- ❌ Reading goal/yearly target progress

## P2 backlog
- ❌ CSV export / Goodreads import format
- ❌ Personalised weekly digest emails
- ❌ Tag system (mood, length, vibe)
- ❌ Cover-based book detail page (separate route)
- ❌ AI-generated review drafts after rating

## Known notes
- `google_id` field on the wire actually stores Open Library work id (`OL...W`) — naming kept for forward compatibility if we re-enable Google Books later.
- Emergent LLM key budget is small; heavy testing exhausts it. Surface 429 with a clear message.
- JWT secret in .env is dev default — rotate before production.
