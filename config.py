"""Central configuration for SiteMind Website RAG."""
import os

from dotenv import load_dotenv

load_dotenv()

# Crawling defaults
DEFAULT_MAX_PAGES = int(os.getenv("DEFAULT_MAX_PAGES", "5"))
MAX_ALLOWED_PAGES = 15
REQUEST_TIMEOUT_SECONDS = 12.0
MAX_HTML_BYTES = 2 * 1024 * 1024  # 2 MB per page
USER_AGENT = "SiteMindRAGBot/1.0 (+https://localhost; Educational RAG Crawler)"

# Chunking settings
CHUNK_SIZE = 900       # characters per chunk
CHUNK_OVERLAP = 150    # ~16% overlap for context continuity

# Vector store & embeddings
EMBEDDING_MODEL = os.getenv("EMBEDDING_MODEL", "sentence-transformers/all-MiniLM-L6-v2")
EMBEDDING_DIMENSIONS = 384
CHROMA_DIR = os.getenv("CHROMA_DIR", "./chroma_db")
COLLECTION_NAME = "website_pages"
DATA_DIR = os.getenv("DATA_DIR", "./data")
META_FILE = os.path.join(DATA_DIR, "site_index.json")

# Retrieval & generation
TOP_K = 5
LLM_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite")
FALLBACK_LLM_MODELS = [
    m for m in dict.fromkeys([LLM_MODEL, "gemini-3.5-flash-lite", "gemini-3.5-flash", "gemini-3.8-flash"])
]
GOOGLE_API_KEY = os.getenv("GOOGLE_API_KEY", "")
