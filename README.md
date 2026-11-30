# SiteMind RAG — Chat with Any Website

SiteMind is a full-stack **Website Retrieval-Augmented Generation (RAG)** application. Point it at any public website URL, and it crawls same-domain pages, strips HTML navigation/boilerplate, splits content by heading sections, indexes vectors in ChromaDB, and answers questions strictly from the crawled pages with clickable URL citations.

## Features

- **Same-origin BFS web crawler** (`crawler.py`): crawls 1 to 15 pages within the target domain with built-in SSRF protection against localhost/private IP ranges.
- **Boilerplate-free extraction** (`extractor.py`): removes `<nav>`, `<footer>`, `<script>`, cookie banners, and ads while keeping page titles and `h1`–`h4` section structure.
- **Section-aware chunking** (`chunker.py`): 900-character recursive splitting with 150-character overlap and deterministic SHA-256 chunk IDs.
- **Local embeddings + ChromaDB** (`vectorstore.py`): embeds chunks locally using `sentence-transformers/all-MiniLM-L6-v2` (384 dimensions).
- **Grounded Q&A + follow-ups** (`rag_chain.py`): rewrites follow-up questions using recent chat history and constrains Gemini (`gemini-3.5-flash-lite`) to answer strictly from retrieved website chunks.
- **Interactive Next.js UI** (`web/`): features a procedural scroll-driven HTML5 Canvas knowledge-graph intro, live 6-stage pipeline tracker, site telemetry, and expandable clickable source chips.
- **CLI workflow** (`cli_crawl.py`, `cli_chat.py`): crawl and chat directly from the terminal.

## Tech Stack

| Layer | Technologies |
| --- | --- |
| Frontend | Next.js 14 (App Router), TypeScript, Tailwind CSS, Framer Motion, HTML5 Canvas |
| Backend | Python, FastAPI, Uvicorn, BeautifulSoup4, httpx |
| RAG | LangChain, RecursiveCharacterTextSplitter, HuggingFace (`all-MiniLM-L6-v2`), ChromaDB, Gemini |

## Quick Start

### 1. Backend (Terminal 1)

```bash
cp .env.example .env    # Add your GOOGLE_API_KEY from https://aistudio.google.com/apikey
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn api:app --reload --port 8000
```

### 2. Frontend (Terminal 2)

```bash
cd web
cp .env.example .env.local   # Optional (defaults to http://localhost:8000)
npm install
npm run dev
```

Open `http://localhost:3000`, enter a URL (or pick a sample site), and start asking questions.

### Terminal-Only Usage

```bash
source .venv/bin/activate
python cli_crawl.py https://fastapi.tiangolo.com/ --max-pages 5
python cli_chat.py
```

### Run Tests

```bash
source .venv/bin/activate
pytest -v
```
