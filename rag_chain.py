"""Grounded RAG pipeline: follow-up condensation, retrieval, and citation extraction."""
from __future__ import annotations

from operator import itemgetter
from typing import Any

from langchain_core.output_parsers import StrOutputParser
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.runnables import RunnableLambda, RunnableParallel, RunnablePassthrough

from config import TOP_K

CONDENSE_PROMPT = ChatPromptTemplate.from_template(
    """Rewrite the user's latest question into a standalone search query using the conversation history.
Return ONLY the rewritten question, without commentary.

Conversation history:
{history}

Latest question: {question}

Standalone question:"""
)

RAG_PROMPT = ChatPromptTemplate.from_template(
    """You are SiteMind, a helpful assistant that answers questions strictly from the indexed website pages below.

Rules:
1. Use ONLY facts present in the provided website context. Do NOT use outside knowledge.
2. When citing facts, reference the page title or section naturally (e.g., [Pricing — Plans]).
3. If the provided context does not contain enough information to answer, reply clearly:
   "I couldn't find that in the indexed website pages."
4. Keep the answer concise, structured, and accurate.

Website context:
{context}

Question: {question}

Answer:"""
)


def format_docs(docs: list[Any]) -> str:
    """Format retrieved chunks with URL, title, and section headers."""
    formatted: list[str] = []
    for doc in docs:
        meta = doc.metadata or {}
        title = meta.get("title", "Web Page")
        section = meta.get("section", "Overview")
        url = meta.get("url", "")
        formatted.append(
            f"[Title: {title} | Section: {section} | URL: {url}]\n{doc.page_content}"
        )
    return "\n\n---\n\n".join(formatted)


def extract_sources(docs: list[Any]) -> list[dict[str, str]]:
    """Deduplicate retrieved sources by (url, section) and return clean snippets."""
    sources: list[dict[str, str]] = []
    seen: set[tuple[str, str]] = set()
    for doc in docs:
        meta = doc.metadata or {}
        url = str(meta.get("url", ""))
        section = str(meta.get("section", "Overview"))
        title = str(meta.get("title", url or "Web Page"))
        key = (url, section)
        if key in seen:
            continue
        seen.add(key)
        snippet = " ".join(doc.page_content.split())[:180]
        sources.append(
            {
                "url": url,
                "title": title,
                "section": section,
                "snippet": snippet,
            }
        )
    return sources


def _message_to_text(msg: Any) -> str:
    """Safely extract plain text from a string or LangChain AIMessage (including block lists)."""
    if isinstance(msg, str):
        return msg.strip()
    content = getattr(msg, "content", msg)
    if isinstance(content, str):
        return content.strip()
    if isinstance(content, list):
        parts = [
            block.get("text", "")
            for block in content
            if isinstance(block, dict) and block.get("type") == "text"
        ]
        if parts:
            return "\n".join(p for p in parts if p).strip()
    return StrOutputParser().invoke(msg).strip()


_TEXT_PARSER = RunnableLambda(_message_to_text)


def answer_question(
    db: Any,
    llm: Any,
    question: str,
    history: list[dict[str, str]] | None = None,
    k: int = TOP_K,
) -> dict[str, Any]:
    """Run follow-up condensation + grounded retrieval + answer generation."""
    clean_q = question.strip()
    recent = (history or [])[-4:]
    if recent:
        lines = "\n".join(
            f"{'User' if m.get('role') == 'user' else 'Assistant'}: {m.get('text', '')}"
            for m in recent
        )
        condense_chain = CONDENSE_PROMPT | llm | _TEXT_PARSER
        rewritten = condense_chain.invoke({"history": lines, "question": clean_q}).strip()
        if rewritten:
            clean_q = rewritten

    retriever = db.as_retriever(search_kwargs={"k": k})
    answer_chain = (
        {
            "context": itemgetter("docs") | RunnableLambda(format_docs),
            "question": itemgetter("question"),
        }
        | RAG_PROMPT
        | llm
        | _TEXT_PARSER
    )
    rag_chain = RunnableParallel(
        docs=retriever,
        question=RunnablePassthrough(),
    ).assign(answer=answer_chain)

    result = rag_chain.invoke(clean_q)
    return {
        "answer": result["answer"],
        "sources": extract_sources(result["docs"]),
        "standalone_question": clean_q,
    }
