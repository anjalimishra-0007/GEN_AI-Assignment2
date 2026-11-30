"""HTML boilerplate removal and section-structured text extraction."""
from __future__ import annotations

import re
from dataclasses import dataclass

from bs4 import BeautifulSoup, Tag

from crawler import CrawledPage

NOISE_TAGS = [
    "script", "style", "noscript", "svg", "iframe", "canvas",
    "nav", "footer", "aside", "form", "button", "input", "select", "textarea",
]
NOISE_CLASS_KEYWORDS = (
    "cookie", "banner", "popup", "modal", "sidebar", "breadcrumb",
    "navbar", "footer", "newsletter", "subscribe", "social-share", "advertisement",
)


@dataclass
class ExtractedSection:
    """Clean text belonging to a specific heading on a crawled web page."""

    url: str
    title: str
    section: str
    text: str


def _clean_whitespace(text: str) -> str:
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return "\n".join(line.strip() for line in text.splitlines() if line.strip())


def _is_noise_element(tag: Tag) -> bool:
    attrs = tag.attrs if isinstance(tag.attrs, dict) else {}
    classes = " ".join(attrs.get("class") or []).lower()
    el_id = str(attrs.get("id") or "").lower()
    role = str(attrs.get("role") or "").lower()
    if role in ("navigation", "banner", "contentinfo", "complementary"):
        return True
    combined = f"{classes} {el_id}"
    return any(kw in combined for kw in NOISE_CLASS_KEYWORDS)


def extract_page_sections(page: CrawledPage) -> list[ExtractedSection]:
    """Parse HTML, strip navigation/boilerplate, and group text under headings."""
    soup = BeautifulSoup(page.html, "lxml")

    title = ""
    if soup.title and soup.title.string:
        title = " ".join(soup.title.string.split())
    if not title:
        h1 = soup.find("h1")
        title = " ".join(h1.get_text(" ", strip=True).split()) if h1 else page.url

    for tag_name in NOISE_TAGS:
        for el in soup.find_all(tag_name):
            el.decompose()

    for el in list(soup.find_all(True)):
        if el.attrs is not None and _is_noise_element(el):
            el.decompose()

    root = soup.find("main") or soup.find("article") or soup.body or soup

    sections: list[ExtractedSection] = []
    current_heading = "Overview"
    buffer: list[str] = []

    def flush() -> None:
        joined = _clean_whitespace("\n".join(buffer))
        buffer.clear()
        if len(joined) >= 40:
            sections.append(
                ExtractedSection(
                    url=page.url,
                    title=title,
                    section=current_heading,
                    text=joined,
                )
            )

    content_tags = root.find_all(["h1", "h2", "h3", "h4", "p", "li", "pre", "blockquote", "td", "th"])
    for el in content_tags:
        # Skip nested items already inside another block we iterate over (e.g., p inside li)
        if el.name == "p" and el.find_parent("li") is not None:
            continue
        text = " ".join(el.get_text(" ", strip=True).split())
        if not text:
            continue

        if el.name in ("h1", "h2", "h3", "h4"):
            flush()
            current_heading = text[:120]
        elif el.name == "li":
            buffer.append(f"- {text}")
        else:
            buffer.append(text)

    flush()

    # Fallback if page used generic <div> blocks instead of semantic <p>/<li>
    if not sections:
        fallback_text = _clean_whitespace(root.get_text("\n", strip=True))
        if len(fallback_text) >= 40:
            sections.append(
                ExtractedSection(
                    url=page.url,
                    title=title,
                    section="Overview",
                    text=fallback_text,
                )
            )

    return sections


def extract_site_sections(pages: list[CrawledPage]) -> list[ExtractedSection]:
    """Extract clean sections across all crawled pages."""
    all_sections: list[ExtractedSection] = []
    for page in pages:
        all_sections.extend(extract_page_sections(page))
    if not all_sections:
        raise ValueError("Could not extract readable text from the crawled pages.")
    return all_sections
