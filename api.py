"""FastAPI server for the SiteMind Website RAG application."""
from __future__ import annotations

import json
import os
import threading
from contextlib import asynccontextmanager
from urllib.parse import urlparse

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from chunker import make_chunks
from config import (
    CHUNK_OVERLAP,
    CHUNK_SIZE,
    DATA_DIR,
    DEFAULT_MAX_PAGES,
    EMBEDDING_DIMENSIONS,
    EMBEDDING_MODEL,
    FALLBACK_LLM_MODELS,
    GOOGLE_API_KEY,
    LLM_MODEL,
    MAX_ALLOWED_PAGES,
    META_FILE,
)
from crawler import crawl_website
from extractor import extract_site_sections
from rag_chain import answer_question
from vectorstore import get_embeddings, open_vectorstore, replace_vectorstore

KEY_MISSING = (
    "GOOGLE_API_KEY is missing. Set it in .env (from https://aistudio.google.com/apikey) and restart."
)

state: dict = {"db": None, "llm": None}
crawl_lock = threading.Lock()


def key_ok() -> bool:
    """Return True if a non-placeholder Gemini API key is configured."""
    key = os.getenv("GOOGLE_API_KEY", GOOGLE_API_KEY)
    return bool(key) and key != "your_key_here"


def build_llm(model_name: str = LLM_MODEL):
    """Instantiate the Gemini chat model when configured."""
    from langchain_google_genai import ChatGoogleGenerativeAI

    return ChatGoogleGenerativeAI(model=model_name, temperature=0, timeout=25, max_retries=1)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Initialize embeddings, ChromaDB, and Gemini once on startup."""
    os.makedirs(DATA_DIR, exist_ok=True)
    embeddings = get_embeddings()
    state["db"] = open_vectorstore(embeddings)
    if key_ok():
        state["llm"] = build_llm()
    else:
        print(f"\n[WARN] {KEY_MISSING}\n")
    yield


app = FastAPI(title="SiteMind Website RAG API", version="0.1.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_methods=["*"],
    allow_headers=["*"],
)


def chunk_count() -> int:
    """Return total stored vectors in the active Chroma collection."""
    if state["db"] is None:
        return 0
    return state["db"]._collection.count()


def read_meta() -> dict | None:
    """Load persisted website metadata if vectors exist."""
    if chunk_count() == 0:
        return None
    if os.path.exists(META_FILE):
        with open(META_FILE, encoding="utf-8") as f:
            return json.load(f)
    return {"domain": "indexed-site", "pages_crawled": 0, "chunks": chunk_count(), "pages": []}


def write_meta(meta: dict) -> None:
    """Persist metadata about the currently indexed website."""
    os.makedirs(DATA_DIR, exist_ok=True)
    with open(META_FILE, "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2)


class CrawlBody(BaseModel):
    url: str = Field(..., min_length=3, description="Starting website URL to crawl")
    max_pages: int = Field(default=DEFAULT_MAX_PAGES, ge=1, le=MAX_ALLOWED_PAGES)


class Message(BaseModel):
    role: str
    text: str


class AskBody(BaseModel):
    question: str
    history: list[Message] = []


@app.get("/health")
def health() -> dict:
    """Basic readiness check."""
    return {
        "status": "ok",
        "key_configured": key_ok(),
        "indexed": chunk_count() > 0,
    }


@app.get("/status")
def status() -> dict:
    """Return currently indexed website stats and configuration."""
    return {
        "ready": chunk_count() > 0,
        "key_configured": key_ok(),
        "site": read_meta(),
        "config": {
            "chunk_method": "Section-Aware Recursive Splitting",
            "chunk_size": CHUNK_SIZE,
            "chunk_overlap": CHUNK_OVERLAP,
            "embedding_model": EMBEDDING_MODEL.split("/")[-1],
            "dimensions": EMBEDDING_DIMENSIONS,
            "llm_model": LLM_MODEL,
        },
    }


@app.post("/crawl")
def crawl(body: CrawlBody) -> dict:
    """Crawl a website URL, extract clean sections, chunk, embed, and store in Chroma."""
    if state["db"] is None:
        raise HTTPException(503, "Vector store is not initialized yet.")

    with crawl_lock:
        try:
            pages = crawl_website(body.url, max_pages=body.max_pages)
            sections = extract_site_sections(pages)
            chunks = make_chunks(sections)
        except ValueError as exc:
            raise HTTPException(400, str(exc)) from exc
        except Exception as exc:
            raise HTTPException(502, f"Failed to process website: {exc}") from exc

        replace_vectorstore(state["db"], chunks)

        # Build concise per-page summary from extracted sections
        title_by_url: dict[str, str] = {}
        for sec in sections:
            title_by_url.setdefault(sec.url, sec.title)

        avg_len = round(sum(len(c.page_content) for c in chunks) / len(chunks))
        root_domain = urlparse(pages[0].url).netloc
        page_list = [
            {"url": p.url, "title": title_by_url.get(p.url, p.url)}
            for p in pages
        ]
        meta = {
            "start_url": pages[0].url,
            "domain": root_domain,
            "pages_crawled": len(pages),
            "sections_extracted": len(sections),
            "chunks": len(chunks),
            "avg_chunk_length": avg_len,
            "pages": page_list,
        }
        write_meta(meta)

    return {
        **meta,
        "chunk_method": "Section-Aware Recursive Splitting",
        "chunk_size": CHUNK_SIZE,
        "chunk_overlap": CHUNK_OVERLAP,
        "embedding_model": EMBEDDING_MODEL.split("/")[-1],
        "dimensions": EMBEDDING_DIMENSIONS,
    }


@app.post("/ask")
def ask(body: AskBody) -> dict:
    """Answer a question strictly grounded in the indexed website pages."""
    question = body.question.strip()
    if not question:
        raise HTTPException(400, "Please enter a question.")
    if chunk_count() == 0:
        return {
            "answer": "No website is indexed yet. Paste a URL on the left to crawl a site first.",
            "sources": [],
        }

    llm = state["llm"]
    if llm is None:
        raise HTTPException(500, KEY_MISSING)

    try:
        history_dicts = [{"role": m.role, "text": m.text} for m in body.history]
        try:
            result = answer_question(state["db"], llm, question, history=history_dicts)
        except Exception as primary_exc:
            msg = str(primary_exc)
            retryable = any(
                code in msg
                for code in ("429", "404", "504", "RESOURCE_EXHAUSTED", "NOT_FOUND", "DEADLINE_EXCEEDED")
            )
            if not retryable:
                raise
            result = None
            last_exc = primary_exc
            current_model = getattr(llm, "model", LLM_MODEL)
            for candidate in FALLBACK_LLM_MODELS:
                if candidate == current_model:
                    continue
                try:
                    fallback_llm = build_llm(candidate)
                    result = answer_question(state["db"], fallback_llm, question, history=history_dicts)
                    state["llm"] = fallback_llm
                    break
                except Exception as exc:
                    last_exc = exc
            if result is None:
                raise last_exc
    except Exception as exc:
        raise HTTPException(502, f"Gemini error: {exc}") from exc

    return {
        "answer": result["answer"],
        "sources": result["sources"],
    }


@app.post("/reset")
def reset() -> dict:
    """Clear the vector database and current website metadata."""
    if state["db"] is None:
        raise HTTPException(503, "Vector store is not initialized yet.")
    with crawl_lock:
        state["db"].reset_collection()
        if os.path.exists(META_FILE):
            os.remove(META_FILE)
    return {"cleared": True}
