"""Unit and API integration tests for SiteMind Website RAG."""
from __future__ import annotations

import json
from unittest.mock import patch

import httpx
import pytest
from fastapi.testclient import TestClient
from langchain_core.documents import Document

import api
from chunker import make_chunks
from crawler import CrawledPage, crawl_website, normalize_url, validate_public_host
from extractor import extract_page_sections
from rag_chain import extract_sources


def test_normalize_url_adds_https():
    assert normalize_url("example.com/docs#intro") == "https://example.com/docs"
    with pytest.raises(ValueError):
        normalize_url("")
    with pytest.raises(ValueError):
        normalize_url("ftp://example.com")


def test_ssrf_guard_blocks_localhost_and_private_ips():
    with pytest.raises(ValueError):
        validate_public_host("http://localhost:8000")
    with pytest.raises(ValueError):
        validate_public_host("http://127.0.0.1/admin")
    with pytest.raises(ValueError):
        validate_public_host("http://169.254.169.254/latest/meta-data/")


def test_crawl_website_same_origin_bfs():
    pages_map = {
        "https://docs.example.com": """
            <html><head><title>Home Docs</title></head>
            <body>
                <nav><a href="/pricing">Pricing</a><a href="https://external.org/out">Out</a></nav>
                <main><h1>Welcome</h1><p>SiteMind crawls documentation cleanly and ignores navigation noise.</p></main>
            </body></html>
        """,
        "https://docs.example.com/pricing": """
            <html><head><title>Pricing</title></head>
            <body>
                <main><h1>Plans</h1><p>Starter tier is free for public open-source documentation sites.</p></main>
            </body></html>
        """,
    }

    def handler(request: httpx.Request) -> httpx.Response:
        html = pages_map.get(str(request.url))
        if not html:
            return httpx.Response(404, text="Not found")
        return httpx.Response(200, text=html, headers={"content-type": "text/html; charset=utf-8"})

    transport = httpx.MockTransport(handler)
    with httpx.Client(transport=transport) as client:
        crawled = crawl_website("https://docs.example.com", max_pages=5, client=client, skip_ssrf_check=True)

    assert len(crawled) == 2
    urls = {p.url for p in crawled}
    assert urls == {"https://docs.example.com", "https://docs.example.com/pricing"}


def test_extractor_and_chunker_preserve_sections_and_strip_noise():
    raw_html = """
    <html>
      <head><title>API Guide</title></head>
      <body>
        <nav>Home | About | Login</nav>
        <div class="cookie-banner">Accept cookies to continue browsing</div>
        <main>
          <h1>Getting Started</h1>
          <p>Install the SDK and configure your API key in the environment file before calling endpoints.</p>
          <h2>Rate Limits</h2>
          <p>Standard plans support up to 120 requests per minute across all workspace endpoints.</p>
        </main>
        <footer>Copyright 2026 Example Corp</footer>
      </body>
    </html>
    """
    sections = extract_page_sections(CrawledPage(url="https://example.com/guide", html=raw_html, status_code=200))
    assert len(sections) == 2
    assert sections[0].section == "Getting Started"
    assert sections[1].section == "Rate Limits"
    joined = " ".join(s.text for s in sections)
    assert "Accept cookies" not in joined
    assert "Copyright 2026" not in joined

    chunks = make_chunks(sections, chunk_size=200, chunk_overlap=20)
    assert len(chunks) >= 2
    assert all(c.metadata["url"] == "https://example.com/guide" for c in chunks)
    assert len({c.metadata["chunk_id"] for c in chunks}) == len(chunks)


def test_extract_sources_deduplicates_by_url_and_section():
    docs = [
        Document(page_content="First snippet text", metadata={"url": "https://a.com", "title": "A", "section": "Intro"}),
        Document(page_content="Duplicate section", metadata={"url": "https://a.com", "title": "A", "section": "Intro"}),
        Document(page_content="Second section", metadata={"url": "https://a.com", "title": "A", "section": "FAQ"}),
    ]
    sources = extract_sources(docs)
    assert len(sources) == 2
    assert sources[0]["section"] == "Intro"
    assert sources[1]["section"] == "FAQ"


class _FakeCollection:
    def __init__(self, docs_store: list[Document]):
        self._docs = docs_store

    def count(self) -> int:
        return len(self._docs)


class _FakeDB:
    def __init__(self):
        self.docs: list[Document] = []
        self._collection = _FakeCollection(self.docs)

    def reset_collection(self) -> None:
        self.docs.clear()

    def add_documents(self, docs: list[Document], ids: list[str] | None = None) -> None:
        self.docs.extend(docs)


def test_api_crawl_status_and_ask_endpoints(tmp_path):
    fake_db = _FakeDB()
    meta_file = tmp_path / "site_index.json"

    with (
        patch.object(api, "META_FILE", str(meta_file)),
        patch.object(api, "DATA_DIR", str(tmp_path)),
        patch.object(api, "open_vectorstore", return_value=fake_db),
        patch.object(api, "get_embeddings", return_value=object()),
        patch.object(api, "key_ok", return_value=True),
        patch.object(api, "build_llm", return_value=object()),
        patch.object(
            api,
            "crawl_website",
            return_value=[
                CrawledPage(
                    url="https://example.org/docs",
                    html="<html><head><title>Example Docs</title></head><body><main><h1>Overview</h1><p>FastAPI powers the backend with Chroma vector storage and Gemini answers.</p></main></body></html>",
                    status_code=200,
                )
            ],
        ),
        patch.object(
            api,
            "answer_question",
            return_value={
                "answer": "FastAPI powers the backend [Example Docs — Overview].",
                "sources": [
                    {
                        "url": "https://example.org/docs",
                        "title": "Example Docs",
                        "section": "Overview",
                        "snippet": "FastAPI powers the backend with Chroma vector storage...",
                    }
                ],
                "standalone_question": "What powers the backend?",
            },
        ),
    ):
        with TestClient(api.app) as client:
            health = client.get("/health")
            assert health.status_code == 200
            assert health.json()["status"] == "ok"

            crawl_res = client.post("/crawl", json={"url": "https://example.org/docs", "max_pages": 3})
            assert crawl_res.status_code == 200
            body = crawl_res.json()
            assert body["pages_crawled"] == 1
            assert body["chunks"] >= 1
            assert json.loads(meta_file.read_text())["domain"] == "example.org"

            status_res = client.get("/status")
            assert status_res.status_code == 200
            assert status_res.json()["ready"] is True

            ask_res = client.post("/ask", json={"question": "What powers the backend?", "history": []})
            assert ask_res.status_code == 200
            assert "FastAPI" in ask_res.json()["answer"]
            assert len(ask_res.json()["sources"]) == 1

            reset_res = client.post("/reset")
            assert reset_res.status_code == 200
            assert reset_res.json()["cleared"] is True
            assert fake_db._collection.count() == 0
