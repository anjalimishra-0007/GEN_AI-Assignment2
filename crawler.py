"""Safe same-origin website crawler with SSRF guards and BFS link discovery."""
from __future__ import annotations

import ipaddress
import socket
from collections import deque
from dataclasses import dataclass
from urllib.parse import urldefrag, urljoin, urlparse

import httpx
from bs4 import BeautifulSoup

from config import MAX_ALLOWED_PAGES, MAX_HTML_BYTES, REQUEST_TIMEOUT_SECONDS, USER_AGENT

SKIP_EXTENSIONS = (
    ".pdf", ".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg", ".ico",
    ".css", ".js", ".json", ".xml", ".zip", ".tar", ".gz", ".mp4", ".mp3",
    ".woff", ".woff2", ".ttf", ".eot",
)


@dataclass
class CrawledPage:
    """Raw fetched HTML page returned by the crawler."""

    url: str
    html: str
    status_code: int


def normalize_url(raw_url: str) -> str:
    """Validate and normalize a user-supplied URL, adding https:// if missing."""
    cleaned = raw_url.strip()
    if not cleaned:
        raise ValueError("Please enter a website URL.")
    if "://" not in cleaned:
        cleaned = f"https://{cleaned}"
    parsed = urlparse(cleaned)
    if parsed.scheme not in ("http", "https"):
        raise ValueError("Only http:// and https:// URLs are supported.")
    if not parsed.netloc:
        raise ValueError("Invalid URL: missing domain name.")
    clean_url, _ = urldefrag(parsed.geturl())
    return clean_url


def validate_public_host(url: str) -> None:
    """Block loopback, private, link-local, and reserved IP targets (SSRF guard)."""
    hostname = urlparse(url).hostname
    if not hostname:
        raise ValueError("Invalid URL: missing hostname.")
    if hostname.lower() in ("localhost", "127.0.0.1", "::1", "0.0.0.0"):
        raise ValueError("Crawling localhost or private network addresses is not allowed.")

    try:
        infos = socket.getaddrinfo(hostname, None)
    except socket.gaierror as exc:
        raise ValueError(f"Could not resolve domain '{hostname}'.") from exc

    for info in infos:
        ip_str = info[4][0].split("%")[0]
        ip_obj = ipaddress.ip_address(ip_str)
        if (
            ip_obj.is_private
            or ip_obj.is_loopback
            or ip_obj.is_link_local
            or ip_obj.is_multicast
            or ip_obj.is_reserved
            or ip_obj.is_unspecified
        ):
            raise ValueError("Crawling private or internal network addresses is not allowed.")


def is_crawlable_link(candidate: str, root_netloc: str) -> bool:
    """Return True if candidate is an HTTP(S) same-domain web page link."""
    parsed = urlparse(candidate)
    if parsed.scheme not in ("http", "https"):
        return False
    if parsed.netloc.lower() != root_netloc.lower():
        return False
    path_lower = parsed.path.lower()
    if any(path_lower.endswith(ext) for ext in SKIP_EXTENSIONS):
        return False
    return True


def discover_links(html: str, base_url: str, root_netloc: str) -> list[str]:
    """Extract normalized, same-origin links from an HTML document."""
    soup = BeautifulSoup(html, "lxml")
    links: list[str] = []
    seen: set[str] = set()
    for tag in soup.find_all("a", href=True):
        href = tag["href"].strip()
        if not href or href.startswith(("mailto:", "tel:", "javascript:", "#")):
            continue
        joined = urljoin(base_url, href)
        clean, _ = urldefrag(joined)
        if clean not in seen and is_crawlable_link(clean, root_netloc):
            seen.add(clean)
            links.append(clean)
    return links


def crawl_website(
    start_url: str,
    max_pages: int = 5,
    client: httpx.Client | None = None,
    skip_ssrf_check: bool = False,
) -> list[CrawledPage]:
    """Crawl a starting URL and up to max_pages same-domain pages using BFS."""
    normalized_start = normalize_url(start_url)
    if not skip_ssrf_check:
        validate_public_host(normalized_start)

    limit = max(1, min(int(max_pages), MAX_ALLOWED_PAGES))
    root_netloc = urlparse(normalized_start).netloc

    queue: deque[str] = deque([normalized_start])
    visited: set[str] = set()
    pages: list[CrawledPage] = []

    owns_client = client is None
    if owns_client:
        client = httpx.Client(
            timeout=REQUEST_TIMEOUT_SECONDS,
            follow_redirects=True,
            headers={"User-Agent": USER_AGENT, "Accept": "text/html,application/xhtml+xml"},
        )

    try:
        while queue and len(pages) < limit:
            current = queue.popleft()
            if current in visited:
                continue
            visited.add(current)

            try:
                resp = client.get(current)
            except httpx.HTTPError as exc:
                if not pages:
                    raise ValueError(f"Failed to fetch {current}: {exc}") from exc
                continue

            if resp.status_code >= 400:
                if not pages:
                    raise ValueError(f"Website returned HTTP {resp.status_code} for {current}.")
                continue

            final_url, _ = urldefrag(str(resp.url))
            if not skip_ssrf_check:
                validate_public_host(final_url)

            content_type = resp.headers.get("content-type", "").lower()
            if "text/html" not in content_type and "xhtml" not in content_type:
                if not pages:
                    raise ValueError("The URL did not return an HTML web page.")
                continue

            html_bytes = resp.content[: MAX_HTML_BYTES + 1]
            if len(html_bytes) > MAX_HTML_BYTES:
                html_bytes = html_bytes[:MAX_HTML_BYTES]
            html = html_bytes.decode(resp.encoding or "utf-8", errors="replace")

            pages.append(CrawledPage(url=final_url, html=html, status_code=resp.status_code))

            if len(pages) < limit:
                for link in discover_links(html, final_url, root_netloc):
                    if link not in visited:
                        queue.append(link)
    finally:
        if owns_client and client is not None:
            client.close()

    if not pages:
        raise ValueError("No readable HTML pages could be crawled from that URL.")
    return pages
