"""Section-aware recursive text chunking with deterministic IDs."""
from __future__ import annotations

import hashlib

from langchain_core.documents import Document
from langchain_text_splitters import RecursiveCharacterTextSplitter

from config import CHUNK_OVERLAP, CHUNK_SIZE
from extractor import ExtractedSection


def make_chunks(
    sections: list[ExtractedSection],
    chunk_size: int = CHUNK_SIZE,
    chunk_overlap: int = CHUNK_OVERLAP,
) -> list[Document]:
    """Split extracted website sections into overlapping LangChain Documents."""
    splitter = RecursiveCharacterTextSplitter(
        chunk_size=chunk_size,
        chunk_overlap=chunk_overlap,
        separators=["\n\n", "\n", ". ", " ", ""],
    )

    chunks: list[Document] = []
    seen_ids: set[str] = set()

    for sec in sections:
        pieces = splitter.split_text(sec.text)
        for idx, piece in enumerate(pieces):
            clean_piece = piece.strip()
            if not clean_piece:
                continue
            digest = hashlib.sha256(
                f"{sec.url}|{sec.section}|{clean_piece}".encode("utf-8")
            ).hexdigest()[:16]
            if digest in seen_ids:
                continue
            seen_ids.add(digest)

            chunks.append(
                Document(
                    page_content=clean_piece,
                    metadata={
                        "url": sec.url,
                        "title": sec.title,
                        "section": sec.section,
                        "chunk_index": idx,
                        "chunk_id": digest,
                    },
                )
            )

    if not chunks:
        raise ValueError("No non-empty text chunks could be created.")
    return chunks
