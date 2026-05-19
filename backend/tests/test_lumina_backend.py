"""Backend tests for Lumina Reads.

Covers: auth, preferences, search (OpenLibrary), library CRUD, bulk import,
AI recommendations (Claude Sonnet 4.5 via emergentintegrations), series tracker.
"""
import time
import uuid
import requests
import pytest


# ---------------- Auth ----------------
class TestAuth:
    def test_signup(self, api_url, session):
        email = f"sa_{uuid.uuid4().hex[:8]}@example.com"
        r = session.post(f"{api_url}/auth/signup", json={"email": email, "name": "S", "password": "pw123456"})
        assert r.status_code == 200, r.text
        body = r.json()
        assert "token" in body and isinstance(body["token"], str)
        assert body["user"]["email"] == email.lower()
        assert body["user"]["onboarded"] is False
        assert "id" in body["user"]

    def test_signup_duplicate(self, api_url, session, new_user):
        r = session.post(f"{api_url}/auth/signup", json={
            "email": new_user["email"], "name": "x", "password": "pw123456"
        })
        assert r.status_code == 400

    def test_login_success(self, api_url, session, new_user):
        r = session.post(f"{api_url}/auth/login", json={
            "email": new_user["email"], "password": new_user["password"]
        })
        assert r.status_code == 200
        assert "token" in r.json()

    def test_login_invalid(self, api_url, session, new_user):
        r = session.post(f"{api_url}/auth/login", json={
            "email": new_user["email"], "password": "wrongpass"
        })
        assert r.status_code == 401

    def test_me(self, api_url, session, auth_headers, new_user):
        r = session.get(f"{api_url}/auth/me", headers=auth_headers)
        assert r.status_code == 200
        body = r.json()
        assert body["email"] == new_user["email"].lower()
        assert body["onboarded"] is False

    def test_me_no_token(self, api_url):
        r = requests.get(f"{api_url}/auth/me")
        assert r.status_code in (401, 403)


# ---------------- Preferences ----------------
class TestPreferences:
    def test_save_preferences(self, api_url, session, auth_headers):
        payload = {
            "genres": ["Fantasy", "Science Fiction"],
            "favorite_books": [
                {"google_id": "OL45804W", "title": "The Hobbit", "authors": ["J.R.R. Tolkien"], "thumbnail": None}
            ]
        }
        r = session.post(f"{api_url}/preferences", json=payload, headers=auth_headers)
        assert r.status_code == 200
        assert r.json().get("ok") is True

        # Verify onboarded flipped + saved
        r2 = session.get(f"{api_url}/auth/me", headers=auth_headers)
        assert r2.status_code == 200
        body = r2.json()
        assert body["onboarded"] is True
        assert "Fantasy" in body["genres"]
        assert len(body["favorite_books"]) == 1


# ---------------- Search ----------------
class TestSearch:
    def test_search_hobbit(self, api_url, session, auth_headers):
        r = session.get(f"{api_url}/books/search", params={"q": "hobbit"}, headers=auth_headers)
        assert r.status_code == 200, r.text
        books = r.json().get("books", [])
        assert len(books) > 0, "OpenLibrary should return results for 'hobbit'"
        b = books[0]
        for key in ("google_id", "title", "authors", "thumbnail"):
            assert key in b
        # Some result should mention Hobbit
        assert any("hobbit" in (x.get("title") or "").lower() for x in books)

    def test_search_empty(self, api_url, session, auth_headers):
        r = session.get(f"{api_url}/books/search", params={"q": "  "}, headers=auth_headers)
        assert r.status_code == 200
        assert r.json().get("books") == []


# ---------------- Library CRUD ----------------
class TestLibrary:
    def test_full_crud(self, api_url, session, auth_headers):
        payload = {
            "google_id": "OL45804W",
            "title": "The Hobbit",
            "authors": ["J.R.R. Tolkien"],
            "thumbnail": None,
            "series_name": "Middle-Earth",
            "rating": 5,
            "review": "Classic.",
            "status": "read",
        }
        r = session.post(f"{api_url}/library", json=payload, headers=auth_headers)
        assert r.status_code == 200, r.text
        item = r.json()
        assert "_id" not in item
        assert item["title"] == "The Hobbit"
        assert item["rating"] == 5
        entry_id = item["id"]

        # List
        r2 = session.get(f"{api_url}/library", headers=auth_headers)
        assert r2.status_code == 200
        items = r2.json()["items"]
        assert any(i["id"] == entry_id for i in items)
        for i in items:
            assert "_id" not in i

        # Update
        r3 = session.patch(f"{api_url}/library/{entry_id}", json={"rating": 4, "review": "Updated"}, headers=auth_headers)
        assert r3.status_code == 200
        updated = r3.json()
        assert updated["rating"] == 4
        assert updated["review"] == "Updated"

        # Verify persistence
        r4 = session.get(f"{api_url}/library", headers=auth_headers)
        match = next(i for i in r4.json()["items"] if i["id"] == entry_id)
        assert match["rating"] == 4

        # Delete
        r5 = session.delete(f"{api_url}/library/{entry_id}", headers=auth_headers)
        assert r5.status_code == 200

        # Verify removal
        r6 = session.get(f"{api_url}/library", headers=auth_headers)
        assert not any(i["id"] == entry_id for i in r6.json()["items"])

    def test_update_not_found(self, api_url, session, auth_headers):
        r = session.patch(f"{api_url}/library/nonexistent-id", json={"rating": 3}, headers=auth_headers)
        assert r.status_code == 404


# ---------------- Bulk import ----------------
class TestImport:
    PASTED = "The Hobbit by Tolkien *5 // great\n1984 by Orwell\nMistborn *4"

    def test_import_preview(self, api_url, session, auth_headers):
        r = session.post(f"{api_url}/library/import-preview", json={"text": self.PASTED}, headers=auth_headers)
        assert r.status_code == 200, r.text
        results = r.json()["results"]
        assert len(results) == 3
        # Validate parsing
        titles = [x["parsed_title"].lower() for x in results]
        assert "the hobbit" in titles
        assert "1984" in titles
        assert "mistborn" in titles
        hobbit = next(x for x in results if x["parsed_title"].lower() == "the hobbit")
        assert hobbit["rating"] == 5
        assert hobbit["review"] and "great" in hobbit["review"].lower()
        assert hobbit["parsed_author"] and "tolkien" in hobbit["parsed_author"].lower()
        mistborn = next(x for x in results if x["parsed_title"].lower() == "mistborn")
        assert mistborn["rating"] == 4
        # at least one match found
        assert any(r.get("match") for r in results)

    def test_import_save_and_dedup(self, api_url, session, auth_headers):
        items = [
            {"title": "Test Import Book A", "authors": ["Author One"], "rating": 5, "review": "ok"},
            {"title": "Test Import Book B", "authors": ["Author Two"], "rating": 3},
        ]
        r = session.post(f"{api_url}/library/import-save", json={"items": items, "status": "read"}, headers=auth_headers)
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["inserted"] == 2
        assert body["skipped"] == 0

        # Second call: should skip both as duplicates
        r2 = session.post(f"{api_url}/library/import-save", json={"items": items, "status": "read"}, headers=auth_headers)
        assert r2.status_code == 200
        body2 = r2.json()
        assert body2["inserted"] == 0
        assert body2["skipped"] == 2

        # Cleanup
        r3 = session.get(f"{api_url}/library", headers=auth_headers)
        for it in r3.json()["items"]:
            if it["title"].startswith("Test Import Book"):
                session.delete(f"{api_url}/library/{it['id']}", headers=auth_headers)


# ---------------- AI Recommendations ----------------
class TestRecommendations:
    def test_generate_5_recs(self, api_url, session, auth_headers):
        # Slow LLM call - allow longer timeout
        r = session.post(f"{api_url}/recommendations/generate", headers=auth_headers, timeout=120)
        assert r.status_code == 200, f"AI rec failed: {r.status_code} {r.text[:500]}"
        items = r.json()["items"]
        assert isinstance(items, list)
        assert len(items) == 5, f"Expected 5 recommendations, got {len(items)}"
        for it in items:
            assert it.get("title")
            assert it.get("author")
            assert "reason" in it
            assert isinstance(it.get("match_score"), int)

    def test_get_recommendations(self, api_url, session, auth_headers):
        r = session.get(f"{api_url}/recommendations", headers=auth_headers)
        assert r.status_code == 200
        body = r.json()
        assert "items" in body
        if body["items"]:
            assert len(body["items"]) == 5
            assert body.get("generated_at")


# ---------------- Series ----------------
class TestSeries:
    def test_list_series(self, api_url, session, auth_headers):
        # Add a book with series_name
        payload = {
            "google_id": "ol_test_series",
            "title": "Mistborn: The Final Empire",
            "authors": ["Brandon Sanderson"],
            "series_name": "Mistborn",
            "status": "read",
            "rating": 5,
        }
        r = session.post(f"{api_url}/library", json=payload, headers=auth_headers)
        assert r.status_code == 200
        entry_id = r.json()["id"]

        r2 = session.get(f"{api_url}/series", headers=auth_headers)
        assert r2.status_code == 200
        series = r2.json()["series"]
        names = [s["series_name"] for s in series]
        assert "Mistborn" in names

        # Cleanup
        session.delete(f"{api_url}/library/{entry_id}", headers=auth_headers)

    def test_series_check(self, api_url, session, auth_headers):
        # Add a book with series_name
        payload = {
            "google_id": "ol_test_chk",
            "title": "Mistborn: The Final Empire",
            "authors": ["Brandon Sanderson"],
            "series_name": "Mistborn",
            "status": "read",
        }
        add = session.post(f"{api_url}/library", json=payload, headers=auth_headers)
        entry_id = add.json()["id"]

        r = session.post(f"{api_url}/series/check", headers=auth_headers, timeout=60)
        assert r.status_code == 200, r.text
        body = r.json()
        assert "checked" in body and "new_alerts_for" in body
        assert "Mistborn" in body["checked"]

        # Cleanup
        session.delete(f"{api_url}/library/{entry_id}", headers=auth_headers)
