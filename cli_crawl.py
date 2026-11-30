"""Terminal website indexer: crawl a URL and populate the local Chroma vector DB."""
from __future__ import annotations

import argparse
import json
import os
from urllib.parse import urlparse

from chunker import make_chunks
from config import DATA_DIR, DEFAULT_MAX_PAGES, META_FILE
from crawler import crawl_website
from extractor import extract_site_sections
from vectorstore import open_vectorstore, replace_vectorstore


def main() -> None:
    parser = argparse.ArgumentParser(description="Crawl a website into SiteMind ChromaDB.")
    parser.add_argument("url", help="Starting website URL (e.g., https://docs.python.org/3/tutorial/)")
    parser.add_argument("--max-pages", type=int, default=DEFAULT_MAX_PAGES, help="Max pages to crawl (1-15)")
    args = parser.parse_args()

    print(f"Crawling {args.url} (max_pages={args.max_pages})...")
    pages = crawl_website(args.url, max_pages=args.max_pages)
    print(f"Fetched {len(pages)} HTML page(s). Extracting sections...")
    sections = extract_site_sections(pages)
    chunks = make_chunks(sections)
    print(f"Created {len(chunks)} chunks across {len(sections)} sections. Embedding into Chroma...")

    db = open_vectorstore()
    replace_vectorstore(db, chunks)

    os.makedirs(DATA_DIR, exist_ok=True)
    title_by_url = {sec.url: sec.title for sec in sections}
    meta = {
        "start_url": pages[0].url,
        "domain": urlparse(pages[0].url).netloc,
        "pages_crawled": len(pages),
        "sections_extracted": len(sections),
        "chunks": len(chunks),
        "avg_chunk_length": round(sum(len(c.page_content) for c in chunks) / len(chunks)),
        "pages": [{"url": p.url, "title": title_by_url.get(p.url, p.url)} for p in pages],
    }
    with open(META_FILE, "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2)

    print(f"Done! Indexed {meta['domain']} ({meta['chunks']} chunks). Run: python cli_chat.py")


if __name__ == "__main__":
    main()
