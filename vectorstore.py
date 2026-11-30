"""Embedding model and Chroma vector database helpers."""
from __future__ import annotations

from langchain_chroma import Chroma
from langchain_core.documents import Document
from langchain_huggingface import HuggingFaceEmbeddings

from config import CHROMA_DIR, COLLECTION_NAME, EMBEDDING_MODEL


def get_embeddings() -> HuggingFaceEmbeddings:
    """Load the local sentence-transformer embedding model."""
    return HuggingFaceEmbeddings(
        model_name=EMBEDDING_MODEL,
        model_kwargs={"device": "cpu"},
        encode_kwargs={"normalize_embeddings": True},
    )


def open_vectorstore(embeddings: HuggingFaceEmbeddings | None = None) -> Chroma:
    """Open or initialize the persistent Chroma vector store."""
    emb = embeddings or get_embeddings()
    return Chroma(
        collection_name=COLLECTION_NAME,
        embedding_function=emb,
        persist_directory=CHROMA_DIR,
    )


def replace_vectorstore(db: Chroma, chunks: list[Document]) -> None:
    """Clear previous site vectors and insert the newly crawled website chunks."""
    db.reset_collection()
    db.add_documents(chunks, ids=[c.metadata["chunk_id"] for c in chunks])
