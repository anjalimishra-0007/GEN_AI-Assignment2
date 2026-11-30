"""Terminal chatbot for querying the currently indexed website."""
from __future__ import annotations

import os

from langchain_google_genai import ChatGoogleGenerativeAI

from config import GOOGLE_API_KEY, LLM_MODEL
from rag_chain import answer_question
from vectorstore import open_vectorstore


def main() -> None:
    key = os.getenv("GOOGLE_API_KEY", GOOGLE_API_KEY)
    if not key or key == "your_key_here":
        raise SystemExit("Missing GOOGLE_API_KEY in .env. Add your key and retry.")

    db = open_vectorstore()
    if db._collection.count() == 0:
        raise SystemExit("No website indexed yet. Run: python cli_crawl.py <url>")

    llm = ChatGoogleGenerativeAI(model=LLM_MODEL, temperature=0, timeout=25, max_retries=1)
    history: list[dict[str, str]] = []
    print("SiteMind CLI ready. Type 'exit' to quit.\n")

    while True:
        try:
            question = input("You: ").strip()
        except (EOFError, KeyboardInterrupt):
            print("\nGoodbye!")
            break
        if not question:
            continue
        if question.lower() in ("exit", "quit"):
            print("Goodbye!")
            break

        res = answer_question(db, llm, question, history=history)
        print(f"\nSiteMind: {res['answer']}")
        if res["sources"]:
            print("Sources:")
            for src in res["sources"]:
                print(f"  - {src['title']} ({src['section']}) -> {src['url']}")
        print()
        history.extend([{"role": "user", "text": question}, {"role": "bot", "text": res["answer"]}])


if __name__ == "__main__":
    main()
