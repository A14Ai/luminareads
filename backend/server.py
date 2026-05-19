from fastapi import FastAPI, APIRouter, HTTPException, Depends, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
import asyncpg
import os
import logging
import re
import json
from pathlib import Path
from pydantic import BaseModel, Field, EmailStr
from typing import List, Optional
import uuid
from datetime import datetime, timezone, timedelta
import bcrypt
import jwt as pyjwt
import httpx
from emergentintegrations.llm.chat import LlmChat, UserMessage

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

DATABASE_URL = os.environ.get("DATABASE_URL")
if not DATABASE_URL:
    raise RuntimeError("DATABASE_URL environment variable is required")

JWT_SECRET = os.environ.get("JWT_SECRET", "lumina-reads-default-secret-change-me")
JWT_ALGO = "HS256"
GROQ_API_KEY = os.environ.get("GROQ_API_KEY", "")
GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "")

def get_ai_key_and_provider():
    if GROQ_API_KEY:
        return GROQ_API_KEY, "groq", "llama-3.3-70b-versatile"
    if GEMINI_API_KEY:
        return GEMINI_API_KEY, "gemini", "gemini-2.0-flash"
    return None, None, None

OPENLIB_SEARCH_URL = "https://openlibrary.org/search.json"
OPENLIB_COVER_URL = "https://covers.openlibrary.org/b/id/{id}-M.jpg"

app = FastAPI(title="Lumina Reads API")
api_router = APIRouter(prefix="/api")
security = HTTPBearer()

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
logger = logging.getLogger(__name__)

# DB pool
_pool: asyncpg.Pool = None


async def get_pool() -> asyncpg.Pool:
    return _pool


async def init_db(pool: asyncpg.Pool):
    async with pool.acquire() as conn:
        await conn.execute("""
            CREATE TABLE IF NOT EXISTS users (
                id TEXT PRIMARY KEY,
                email TEXT UNIQUE NOT NULL,
                name TEXT NOT NULL,
                password_hash TEXT NOT NULL,
                onboarded BOOLEAN DEFAULT FALSE,
                genres JSONB DEFAULT '[]',
                favorite_books JSONB DEFAULT '[]',
                created_at TEXT NOT NULL
            )
        """)
        await conn.execute("""
            CREATE TABLE IF NOT EXISTS library (
                id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                google_id TEXT,
                title TEXT NOT NULL,
                authors JSONB DEFAULT '[]',
                thumbnail TEXT,
                description TEXT,
                series_name TEXT,
                rating INTEGER,
                review TEXT,
                status TEXT DEFAULT 'read',
                created_at TEXT NOT NULL
            )
        """)
        await conn.execute("""
            CREATE INDEX IF NOT EXISTS idx_library_user_id ON library(user_id)
        """)
        await conn.execute("""
            CREATE TABLE IF NOT EXISTS recommendations (
                user_id TEXT PRIMARY KEY,
                items JSONB DEFAULT '[]',
                generated_at TEXT
            )
        """)
        await conn.execute("""
            CREATE TABLE IF NOT EXISTS series_alerts (
                user_id TEXT NOT NULL,
                series_name TEXT NOT NULL,
                new_book JSONB,
                checked_at TEXT,
                PRIMARY KEY (user_id, series_name)
            )
        """)


def row_to_dict(row) -> dict:
    if row is None:
        return None
    return dict(row)


# ---------------- Models ----------------
class SignupReq(BaseModel):
    email: EmailStr
    name: str
    password: str


class LoginReq(BaseModel):
    email: EmailStr
    password: str


class UserOut(BaseModel):
    id: str
    email: str
    name: str
    onboarded: bool = False


class PreferencesReq(BaseModel):
    genres: List[str]
    favorite_books: List[dict]


class LibraryEntryReq(BaseModel):
    google_id: str
    title: str
    authors: List[str] = []
    thumbnail: Optional[str] = None
    description: Optional[str] = None
    series_name: Optional[str] = None
    rating: Optional[int] = None
    review: Optional[str] = None
    status: str = "read"


class LibraryUpdateReq(BaseModel):
    rating: Optional[int] = None
    review: Optional[str] = None
    status: Optional[str] = None


class ImportPreviewReq(BaseModel):
    text: str


class ImportAIParseReq(BaseModel):
    text: str


class SeriesExpandReq(BaseModel):
    series_name: str
    author: Optional[str] = None
    exclude_titles: List[str] = []


class ImportSaveItem(BaseModel):
    google_id: Optional[str] = None
    title: str
    authors: List[str] = []
    thumbnail: Optional[str] = None
    description: Optional[str] = None
    series_name: Optional[str] = None
    rating: Optional[int] = None
    review: Optional[str] = None


class ImportSaveReq(BaseModel):
    items: List[ImportSaveItem]
    status: str = "read"


# ---------------- Auth helpers ----------------
def hash_pw(pw: str) -> str:
    return bcrypt.hashpw(pw.encode(), bcrypt.gensalt()).decode()


def verify_pw(pw: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(pw.encode(), hashed.encode())
    except Exception:
        return False


def make_token(user_id: str) -> str:
    payload = {
        "sub": user_id,
        "exp": datetime.now(timezone.utc) + timedelta(days=30),
        "iat": datetime.now(timezone.utc),
    }
    return pyjwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGO)


async def current_user(creds: HTTPAuthorizationCredentials = Depends(security)) -> dict:
    try:
        payload = pyjwt.decode(creds.credentials, JWT_SECRET, algorithms=[JWT_ALGO])
        user_id = payload["sub"]
    except Exception:
        raise HTTPException(401, "Invalid token")
    pool = _pool
    async with pool.acquire() as conn:
        row = await conn.fetchrow(
            "SELECT id, email, name, onboarded, genres, favorite_books FROM users WHERE id = $1",
            user_id,
        )
    if not row:
        raise HTTPException(401, "User not found")
    d = dict(row)
    d["genres"] = d["genres"] or []
    d["favorite_books"] = d["favorite_books"] or []
    return d


# ---------------- OpenLibrary helpers ----------------
def parse_openlib_doc(doc: dict) -> dict:
    title = doc.get("title", "Untitled")
    authors = doc.get("author_name", []) or []
    cover_id = doc.get("cover_i")
    thumb = OPENLIB_COVER_URL.format(id=cover_id) if cover_id else None
    work_key = doc.get("key", "")
    ol_id = work_key.replace("/works/", "") if work_key else None
    year = doc.get("first_publish_year")
    subjects = (doc.get("subject") or [])[:6]
    series = None
    series_field = doc.get("series")
    if isinstance(series_field, list) and series_field:
        series = series_field[0]
    if not series:
        series = detect_series_name(title)
    return {
        "google_id": ol_id,
        "title": title,
        "authors": authors,
        "description": "",
        "thumbnail": thumb,
        "categories": subjects,
        "published_date": str(year) if year else None,
        "page_count": None,
        "average_rating": None,
        "series_name": series,
    }


def detect_series_name(title: str) -> Optional[str]:
    m = re.search(r"\(([^)]+?)(?:[,#\s]+(?:Book\s+)?#?\d+)\)", title)
    if m:
        return m.group(1).strip()
    return None


async def gbooks_search(query: str, max_results: int = 12) -> List[dict]:
    params = {
        "q": query,
        "limit": max_results,
        "fields": "key,title,author_name,cover_i,first_publish_year,subject,series",
    }
    try:
        async with httpx.AsyncClient(
            timeout=20.0, headers={"User-Agent": "LuminaReads/1.0"}
        ) as c:
            r = await c.get(OPENLIB_SEARCH_URL, params=params)
            r.raise_for_status()
            docs = r.json().get("docs", []) or []
            return [parse_openlib_doc(d) for d in docs[:max_results]]
    except (httpx.HTTPError, httpx.TimeoutException) as e:
        logger.warning(f"OpenLibrary search failed for query={query!r}: {e}")
        raise HTTPException(status_code=503, detail="The book service is temporarily unavailable.")


# ---------------- Routes: Auth ----------------
@api_router.post("/auth/signup")
async def signup(req: SignupReq):
    pool = _pool
    async with pool.acquire() as conn:
        existing = await conn.fetchrow(
            "SELECT id FROM users WHERE email = $1", req.email.lower()
        )
        if existing:
            raise HTTPException(400, "Email already registered")
        user_id = str(uuid.uuid4())
        await conn.execute(
            """INSERT INTO users (id, email, name, password_hash, onboarded, genres, favorite_books, created_at)
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8)""",
            user_id,
            req.email.lower(),
            req.name,
            hash_pw(req.password),
            False,
            json.dumps([]),
            json.dumps([]),
            datetime.now(timezone.utc).isoformat(),
        )
    token = make_token(user_id)
    return {
        "token": token,
        "user": {
            "id": user_id,
            "email": req.email.lower(),
            "name": req.name,
            "onboarded": False,
        },
    }


@api_router.post("/auth/login")
async def login(req: LoginReq):
    pool = _pool
    async with pool.acquire() as conn:
        row = await conn.fetchrow(
            "SELECT * FROM users WHERE email = $1", req.email.lower()
        )
    if not row or not verify_pw(req.password, row["password_hash"]):
        raise HTTPException(401, "Invalid credentials")
    token = make_token(row["id"])
    return {
        "token": token,
        "user": {
            "id": row["id"],
            "email": row["email"],
            "name": row["name"],
            "onboarded": row["onboarded"],
        },
    }


@api_router.get("/auth/me")
async def me(user: dict = Depends(current_user)):
    return {
        "id": user["id"],
        "email": user["email"],
        "name": user["name"],
        "onboarded": user.get("onboarded", False),
        "genres": user.get("genres", []),
        "favorite_books": user.get("favorite_books", []),
    }


# ---------------- Routes: Preferences/Onboarding ----------------
@api_router.post("/preferences")
async def save_prefs(req: PreferencesReq, user: dict = Depends(current_user)):
    pool = _pool
    async with pool.acquire() as conn:
        await conn.execute(
            "UPDATE users SET genres = $1, favorite_books = $2, onboarded = TRUE WHERE id = $3",
            json.dumps(req.genres),
            json.dumps(req.favorite_books),
            user["id"],
        )
    return {"ok": True}


# ---------------- Routes: Books search ----------------
@api_router.get("/books/search")
async def search_books(q: str, user: dict = Depends(current_user)):
    if not q.strip():
        return {"books": []}
    books = await gbooks_search(q, 16)
    return {"books": books}


# ---------------- Routes: Library ----------------
@api_router.post("/library")
async def add_library(req: LibraryEntryReq, user: dict = Depends(current_user)):
    entry_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    pool = _pool
    async with pool.acquire() as conn:
        await conn.execute(
            """INSERT INTO library
               (id, user_id, google_id, title, authors, thumbnail, description, series_name, rating, review, status, created_at)
               VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)""",
            entry_id,
            user["id"],
            req.google_id,
            req.title,
            json.dumps(req.authors),
            req.thumbnail,
            req.description,
            req.series_name,
            req.rating,
            req.review,
            req.status,
            now,
        )
    return {
        "id": entry_id,
        "user_id": user["id"],
        "google_id": req.google_id,
        "title": req.title,
        "authors": req.authors,
        "thumbnail": req.thumbnail,
        "description": req.description,
        "series_name": req.series_name,
        "rating": req.rating,
        "review": req.review,
        "status": req.status,
        "created_at": now,
    }


@api_router.get("/library")
async def list_library(user: dict = Depends(current_user)):
    pool = _pool
    async with pool.acquire() as conn:
        rows = await conn.fetch(
            "SELECT * FROM library WHERE user_id = $1 ORDER BY created_at DESC LIMIT 500",
            user["id"],
        )
    items = []
    for row in rows:
        d = dict(row)
        d["authors"] = d["authors"] or []
        items.append(d)
    return {"items": items}


@api_router.patch("/library/{entry_id}")
async def update_library(
    entry_id: str, req: LibraryUpdateReq, user: dict = Depends(current_user)
):
    update = {k: v for k, v in req.model_dump().items() if v is not None}
    if not update:
        raise HTTPException(400, "No fields to update")
    pool = _pool
    async with pool.acquire() as conn:
        # Check entry exists
        existing = await conn.fetchrow(
            "SELECT id FROM library WHERE id = $1 AND user_id = $2",
            entry_id,
            user["id"],
        )
        if not existing:
            raise HTTPException(404, "Entry not found")
        # Build dynamic SET clause
        set_parts = []
        values = []
        i = 1
        for k, v in update.items():
            set_parts.append(f"{k} = ${i}")
            values.append(v)
            i += 1
        values.extend([entry_id, user["id"]])
        await conn.execute(
            f"UPDATE library SET {', '.join(set_parts)} WHERE id = ${i} AND user_id = ${i + 1}",
            *values,
        )
        row = await conn.fetchrow("SELECT * FROM library WHERE id = $1", entry_id)
    d = dict(row)
    d["authors"] = d["authors"] or []
    return d


@api_router.delete("/library/{entry_id}")
async def delete_library(entry_id: str, user: dict = Depends(current_user)):
    pool = _pool
    async with pool.acquire() as conn:
        result = await conn.execute(
            "DELETE FROM library WHERE id = $1 AND user_id = $2", entry_id, user["id"]
        )
    if result == "DELETE 0":
        raise HTTPException(404, "Entry not found")
    return {"ok": True}


# ---------------- Routes: Bulk import ----------------
def parse_import_line(line: str) -> Optional[dict]:
    raw = line.strip().lstrip("-•*").strip()
    if not raw:
        return None

    rating = None
    review = None

    for sep in ["//", "|"]:
        if sep in raw:
            raw, review = raw.split(sep, 1)
            raw = raw.strip()
            review = review.strip() or None
            break

    m = re.search(r"\*\s*([1-5])\s*$", raw)
    if m:
        rating = int(m.group(1))
        raw = raw[: m.start()].strip()
    m = re.search(r"\(([1-5])(?:\s*\/\s*5)?\)\s*$", raw)
    if m and rating is None:
        rating = int(m.group(1))
        raw = raw[: m.start()].strip()

    title = raw
    author = None
    if " by " in raw.lower():
        idx = raw.lower().rfind(" by ")
        title = raw[:idx].strip()
        author = raw[idx + 4 :].strip()
    elif " - " in raw:
        parts = raw.rsplit(" - ", 1)
        title = parts[0].strip()
        author = parts[1].strip() if len(parts) > 1 else None

    title = title.strip(" \"'")
    if author:
        author = author.strip(" \"'")

    if not title:
        return None
    return {
        "title": title,
        "author": author,
        "rating": rating,
        "review": review,
        "raw": line.strip(),
    }


@api_router.post("/library/import-preview")
async def import_preview(req: ImportPreviewReq, user: dict = Depends(current_user)):
    lines = [l for l in req.text.splitlines() if l.strip()]
    parsed = [p for p in (parse_import_line(l) for l in lines) if p]
    results = await match_entries(parsed[:50])
    return {"results": results}


@api_router.post("/library/import-save")
async def import_save(req: ImportSaveReq, user: dict = Depends(current_user)):
    pool = _pool
    async with pool.acquire() as conn:
        existing_rows = await conn.fetch(
            "SELECT title, authors FROM library WHERE user_id = $1", user["id"]
        )
    existing_keys = {
        (
            r["title"].lower().strip(),
            tuple(sorted([a.lower() for a in (r["authors"] or [])])),
        )
        for r in existing_rows
    }

    inserted = 0
    skipped = 0
    now = datetime.now(timezone.utc).isoformat()

    async with pool.acquire() as conn:
        for item in req.items:
            key = (
                item.title.lower().strip(),
                tuple(sorted([a.lower() for a in (item.authors or [])])),
            )
            if key in existing_keys:
                skipped += 1
                continue
            existing_keys.add(key)
            await conn.execute(
                """INSERT INTO library
                   (id, user_id, google_id, title, authors, thumbnail, description, series_name, rating, review, status, created_at)
                   VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)""",
                str(uuid.uuid4()),
                user["id"],
                item.google_id,
                item.title,
                json.dumps(item.authors or []),
                item.thumbnail,
                item.description,
                item.series_name,
                item.rating,
                item.review,
                req.status,
                now,
            )
            inserted += 1

    return {"inserted": inserted, "skipped": skipped}


async def match_entries(entries: List[dict]) -> List[dict]:
    import asyncio

    async def find(p):
        q = f"{p['title']} {p.get('author') or ''}".strip()
        matches = await gbooks_search(q, 1)
        if not matches:
            matches = await gbooks_search(p["title"], 1)
        return matches[0] if matches else None

    matches = await asyncio.gather(*(find(p) for p in entries), return_exceptions=True)

    results = []
    for p, m in zip(entries, matches):
        match = m if isinstance(m, dict) else None
        results.append(
            {
                "raw": p.get("raw") or p["title"],
                "parsed_title": p["title"],
                "parsed_author": p.get("author"),
                "rating": p.get("rating"),
                "review": p.get("review"),
                "match": match,
            }
        )
    return results


@api_router.post("/library/import-ai-parse")
async def import_ai_parse(req: ImportAIParseReq, user: dict = Depends(current_user)):
    if not GEMINI_API_KEY:
        raise HTTPException(
            503, "AI features are not configured — set GEMINI_API_KEY to enable them"
        )
    text = (req.text or "").strip()
    if not text:
        return {"results": []}
    if len(text) > 5000:
        text = text[:5000]

    prompt = f"""Extract every book mentioned in the following text. For each book return:
- "title": string (cleaned-up title only, no series prefix unless inseparable)
- "author": string or null (only if the user named the author)
- "rating": integer 1-5 or null (infer from words like "loved" (5), "great" (4), "okay" (3), "meh" (2), "hated" (1), or explicit n/5)
- "review": short string or null (a quoted snippet from the user's wording, max 120 chars)

Return ONLY a valid JSON array. No markdown fences. No commentary.

USER TEXT:
\"\"\"
{text}
\"\"\""""

    session_id = f"aiimport-{user['id']}-{uuid.uuid4().hex[:8]}"
    chat = LlmChat(
        api_key=GEMINI_API_KEY,
        session_id=session_id,
        system_message="You extract structured book data from free-form text. Always respond with only a JSON array.",
    ).with_model("gemini", "gemini-2.0-flash")

    try:
        response = await chat.send_message(UserMessage(text=prompt))
    except Exception as e:
        logger.exception("AI import parse failed")
        msg = str(e)
        if "budget" in msg.lower() or "quota" in msg.lower() or "429" in msg:
            raise HTTPException(
                429,
                "The free AI quota for today is used up — it resets at midnight. Try again tomorrow or add billing to your Google AI account.",
            )
        raise HTTPException(
            503, "AI service is briefly unavailable — please try again in a moment."
        )

    raw = response.strip()
    raw = re.sub(r"^```(?:json)?\s*", "", raw)
    raw = re.sub(r"\s*```$", "", raw)
    start = raw.find("[")
    end = raw.rfind("]")
    if start == -1 or end == -1:
        raise HTTPException(500, "AI returned an unexpected response")
    try:
        parsed_list = json.loads(raw[start : end + 1])
    except json.JSONDecodeError:
        raise HTTPException(500, "Could not parse AI response")

    entries = []
    for it in parsed_list[:50]:
        title = (it.get("title") or "").strip()
        if not title:
            continue
        entries.append(
            {
                "title": title,
                "author": (it.get("author") or "").strip() or None,
                "rating": it.get("rating")
                if isinstance(it.get("rating"), int) and 1 <= it.get("rating") <= 5
                else None,
                "review": (it.get("review") or "").strip() or None,
                "raw": f"{title}" + (f" by {it['author']}" if it.get("author") else ""),
            }
        )

    results = await match_entries(entries)
    return {"results": results}


@api_router.post("/series/expand")
async def expand_series(req: SeriesExpandReq, user: dict = Depends(current_user)):
    name = req.series_name.strip()
    if not name:
        return {"books": []}

    query = name if not req.author else f"{name} {req.author}".strip()
    try:
        candidates = await gbooks_search(query, 30)
    except Exception:
        candidates = []

    pool = _pool
    async with pool.acquire() as conn:
        own_rows = await conn.fetch(
            "SELECT title FROM library WHERE user_id = $1", user["id"]
        )
    own_titles = {r["title"].lower().strip() for r in own_rows}
    exclude_extra = {t.lower().strip() for t in (req.exclude_titles or [])}
    name_lower = name.lower()
    series_omnibus_titles = {name_lower, f"the {name_lower}"}

    author_lower = (req.author or "").lower().strip()
    seen = set()
    out = []
    for b in candidates:
        title = (b.get("title") or "").strip()
        if not title:
            continue
        lower = title.lower()
        if (
            lower in own_titles
            or lower in exclude_extra
            or lower in series_omnibus_titles
        ):
            continue
        if any(
            skip in lower
            for skip in [
                "appendices",
                "companion",
                "guide to",
                "atlas of",
                "watching the",
                "concordance",
            ]
        ):
            continue
        if lower in seen:
            continue

        if author_lower:
            authors_lower = [a.lower() for a in (b.get("authors") or [])]
            if not any(author_lower in a or a in author_lower for a in authors_lower):
                continue
        else:
            if name_lower not in lower:
                continue

        seen.add(lower)
        b["series_name"] = name
        out.append(b)
        if len(out) >= 12:
            break

    return {"books": out}


# ---------------- Routes: AI Recommendations ----------------
@api_router.post("/recommendations/generate")
async def generate_recommendations(user: dict = Depends(current_user)):
    ai_key, ai_provider, ai_model = get_ai_key_and_provider()
    if not ai_key:
        raise HTTPException(
            503, "AI features are not configured — set GROQ_API_KEY to enable them"
        )

    genres = user.get("genres", [])
    fav_books = user.get("favorite_books", [])

    pool = _pool
    async with pool.acquire() as conn:
        lib_rows = await conn.fetch(
            "SELECT title, authors, rating, status FROM library WHERE user_id = $1 LIMIT 100",
            user["id"],
        )
        prev_rec_row = await conn.fetchrow(
            "SELECT items FROM recommendations WHERE user_id = $1",
            user["id"],
        )
    lib = [dict(r) for r in lib_rows]

    # All titles in library (any status) — never recommend these
    all_lib_titles = [b["title"] for b in lib if b.get("title")]

    # Previously recommended titles — also exclude
    prev_rec_titles = []
    if prev_rec_row and prev_rec_row["items"]:
        try:
            prev_items = json.loads(prev_rec_row["items"]) if isinstance(prev_rec_row["items"], str) else prev_rec_row["items"]
            prev_rec_titles = [r.get("title", "") for r in prev_items if r.get("title")]
        except Exception:
            pass

    exclude_titles = list({t for t in (all_lib_titles + prev_rec_titles) if t})

    fav_summary = [
        (
            f"{b.get('title')} by {', '.join(b.get('authors', []))}"
            if isinstance(b, dict)
            else str(b)
        )
        for b in fav_books
    ]
    read_summary = [
        f"{b.get('title')} by {b.get('authors', [''])[0] if b.get('authors') else ''} ({b.get('rating') or 'unrated'}/5)"
        for b in lib
        if b.get("status") == "read"
    ][:20]

    exclude_block = "\n".join(f"- {t}" for t in exclude_titles[:60]) if exclude_titles else "none"

    prompt = f"""You are an expert book recommender. Recommend EXACTLY 5 books for this reader.

Favorite genres: {", ".join(genres) if genres else "none specified"}
Favorite books: {"; ".join(fav_summary) if fav_summary else "none"}
Books they have read (with ratings): {"; ".join(read_summary) if read_summary else "none"}

DO NOT recommend any of the following books (already in their library or previously suggested):
{exclude_block}

Return ONLY a valid JSON array (no markdown fences, no commentary), with exactly 5 objects each having keys:
- "title": string
- "author": string
- "reason": string (1-2 sentences, personal and specific to their taste)
- "match_score": integer 0-100

Example:
[{{"title": "...", "author": "...", "reason": "...", "match_score": 88}}, ...]"""

    session_id = f"rec-{user['id']}-{uuid.uuid4().hex[:8]}"
    chat = LlmChat(
        api_key=ai_key,
        session_id=session_id,
        system_message="You recommend books and respond with only valid JSON arrays.",
    ).with_model(ai_provider, ai_model)

    try:
        response = await chat.send_message(UserMessage(text=prompt))
    except Exception as e:
        logger.exception("LLM error")
        msg = str(e)
        if "quota" in msg.lower() or "429" in msg or "rate" in msg.lower():
            raise HTTPException(
                429,
                "The AI service is rate-limited right now — please wait a moment and try again.",
            )
        raise HTTPException(
            503, "AI service is briefly unavailable — please try again in a moment."
        )

    text = response.strip()
    text = re.sub(r"^```(?:json)?\s*", "", text)
    text = re.sub(r"\s*```$", "", text)
    start = text.find("[")
    end = text.rfind("]")
    if start == -1 or end == -1:
        raise HTTPException(500, "Could not parse AI recommendations")
    try:
        recs = json.loads(text[start : end + 1])
    except json.JSONDecodeError:
        raise HTTPException(500, "Invalid AI response format")

    enriched = []
    for r in recs[:5]:
        try:
            q = f"{r.get('title', '')} {r.get('author', '')}".strip()
            results = await gbooks_search(q, 1)
            book = results[0] if results else {}
        except Exception:
            book = {}
        enriched.append(
            {
                "title": r.get("title"),
                "author": r.get("author"),
                "reason": r.get("reason", ""),
                "match_score": int(r.get("match_score", 75)),
                "google_id": book.get("google_id"),
                "thumbnail": book.get("thumbnail"),
                "description": book.get("description", ""),
                "categories": book.get("categories", []),
                "series_name": book.get("series_name"),
            }
        )

    pool = _pool
    async with pool.acquire() as conn:
        await conn.execute(
            """INSERT INTO recommendations (user_id, items, generated_at)
               VALUES ($1, $2, $3)
               ON CONFLICT (user_id) DO UPDATE
               SET items = EXCLUDED.items, generated_at = EXCLUDED.generated_at""",
            user["id"],
            json.dumps(enriched),
            datetime.now(timezone.utc).isoformat(),
        )

    return {"items": enriched}


@api_router.get("/recommendations")
async def get_recommendations(user: dict = Depends(current_user)):
    pool = _pool
    async with pool.acquire() as conn:
        row = await conn.fetchrow(
            "SELECT items, generated_at FROM recommendations WHERE user_id = $1",
            user["id"],
        )
    if not row:
        return {"items": [], "generated_at": None}
    return {"items": row["items"] or [], "generated_at": row["generated_at"]}


# ---------------- Routes: Series tracker ----------------
@api_router.get("/series")
async def list_series(user: dict = Depends(current_user)):
    pool = _pool
    async with pool.acquire() as conn:
        rows = await conn.fetch(
            "SELECT * FROM library WHERE user_id = $1 AND series_name IS NOT NULL",
            user["id"],
        )
        alerts = await conn.fetch(
            "SELECT series_name, new_book FROM series_alerts WHERE user_id = $1",
            user["id"],
        )

    alerts_by_series = {a["series_name"]: a["new_book"] for a in alerts}

    series_map = {}
    for row in rows:
        s = row["series_name"]
        if not s:
            continue
        if s not in series_map:
            series_map[s] = {"series_name": s, "books_read": [], "authors": set()}
        authors = row["authors"] or []
        series_map[s]["books_read"].append(
            {"title": row["title"], "thumbnail": row.get("thumbnail")}
        )
        for a in authors:
            series_map[s]["authors"].add(a)

    result = []
    for s, data in series_map.items():
        result.append(
            {
                "series_name": s,
                "authors": list(data["authors"]),
                "books_read_count": len(data["books_read"]),
                "books_read": data["books_read"][:4],
                "new_book": alerts_by_series.get(s),
            }
        )
    return {"series": result}


@api_router.post("/series/check")
async def check_series(user: dict = Depends(current_user)):
    pool = _pool
    async with pool.acquire() as conn:
        rows = await conn.fetch(
            "SELECT title, authors, series_name FROM library WHERE user_id = $1 AND series_name IS NOT NULL",
            user["id"],
        )

    series_map = {}
    for row in rows:
        s = row["series_name"]
        if not s:
            continue
        if s not in series_map:
            series_map[s] = {"titles": set(), "authors": set()}
        series_map[s]["titles"].add(row["title"].lower())
        for a in row["authors"] or []:
            series_map[s]["authors"].add(a)

    new_alerts = []
    for series_name, data in series_map.items():
        author = next(iter(data["authors"]), "")
        query = f"{series_name} {author}".strip()
        try:
            results = await gbooks_search(query, 12)
        except Exception:
            continue
        candidates = []
        for b in results:
            title_lower = (b.get("title") or "").lower()
            if title_lower in data["titles"]:
                continue
            if series_name.lower() in title_lower or (
                b.get("series_name") and series_name.lower() in b["series_name"].lower()
            ):
                candidates.append(b)
        if candidates:
            candidates.sort(key=lambda x: x.get("published_date") or "", reverse=True)
            newest = candidates[0]
            async with pool.acquire() as conn:
                await conn.execute(
                    """INSERT INTO series_alerts (user_id, series_name, new_book, checked_at)
                       VALUES ($1, $2, $3, $4)
                       ON CONFLICT (user_id, series_name) DO UPDATE
                       SET new_book = EXCLUDED.new_book, checked_at = EXCLUDED.checked_at""",
                    user["id"],
                    series_name,
                    json.dumps(
                        {
                            "title": newest["title"],
                            "google_id": newest["google_id"],
                            "thumbnail": newest.get("thumbnail"),
                            "published_date": newest.get("published_date"),
                            "authors": newest.get("authors", []),
                        }
                    ),
                    datetime.now(timezone.utc).isoformat(),
                )
            new_alerts.append(series_name)

    return {"new_alerts_for": new_alerts, "checked": list(series_map.keys())}


@api_router.get("/")
async def root():
    return {"app": "Lumina Reads API", "status": "ok"}


app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get("CORS_ORIGINS", "*").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)

# Serve built React frontend in production
_frontend_build = Path(__file__).parent.parent / "frontend" / "build"
if _frontend_build.exists():
    app.mount(
        "/static", StaticFiles(directory=str(_frontend_build / "static")), name="static"
    )

    @app.get("/{full_path:path}")
    async def serve_spa(full_path: str):
        file_path = _frontend_build / full_path
        if file_path.exists() and file_path.is_file():
            return FileResponse(str(file_path))
        return FileResponse(str(_frontend_build / "index.html"))


@app.on_event("startup")
async def startup():
    global _pool
    _pool = await asyncpg.create_pool(DATABASE_URL, min_size=2, max_size=10)
    await init_db(_pool)
    logger.info("Database connected and tables initialized")


@app.on_event("shutdown")
async def shutdown():
    if _pool:
        await _pool.close()


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("server:app", host="0.0.0.0", port=8000, reload=True)
