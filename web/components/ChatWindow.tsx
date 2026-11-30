"use client";

import { useEffect, useRef, useState } from "react";
import { Send, Loader2, Sparkles, RotateCcw, AlertTriangle } from "lucide-react";
import { askQuestion } from "@/lib/api";
import type { ChatMessage, SiteMeta } from "@/lib/types";
import { MessageBubble } from "./MessageBubble";

interface ChatWindowProps {
  ready: boolean;
  keyConfigured: boolean;
  site: SiteMeta | null;
}

const STARTER_QUESTIONS = [
  "Summarize what this website is about.",
  "What are the main features or topics covered?",
  "Are there any installation, pricing, or setup steps?",
];

export function ChatWindow({ ready, keyConfigured, site }: ChatWindowProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages, asking]);

  const sendMessage = async (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed || asking) return;

    setError(null);
    const userMsg: ChatMessage = {
      id: `${Date.now()}-u`,
      role: "user",
      text: trimmed,
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput("");
    setAsking(true);

    try {
      const res = await askQuestion(trimmed, messages);
      const botMsg: ChatMessage = {
        id: `${Date.now()}-b`,
        role: "bot",
        text: res.answer,
        sources: res.sources,
      };
      setMessages([...nextHistory, botMsg]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to get an answer.");
    } finally {
      setAsking(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  return (
    <section className="glass-panel rounded-3xl p-5 sm:p-6 flex flex-col h-[640px] lg:h-[700px]">
      <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-800">
        <div>
          <h2 className="text-lg font-semibold text-slate-100 flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-cyan-400" />
            <span>Website Q&A Assistant</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            {ready && site
              ? `Grounded in ${site.pages_crawled} page(s) from ${site.domain}`
              : "Crawl a website URL first to unlock grounded answers"}
          </p>
        </div>

        {messages.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setMessages([]);
              setError(null);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs bg-slate-900/80 hover:bg-slate-800 border border-slate-700 text-slate-300 transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>New chat</span>
          </button>
        )}
      </div>

      {!keyConfigured && (
        <div className="mt-4 rounded-xl bg-amber-500/10 border border-amber-500/30 px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-amber-200">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
          <span>
            <code className="font-mono">GOOGLE_API_KEY</code> is not set in the backend{" "}
            <code className="font-mono">.env</code>. Crawling works, and adding your Gemini key enables answers.
          </span>
        </div>
      )}

      {/* Messages area */}
      <div className="flex-1 overflow-y-auto custom-scrollbar py-5 space-y-4 pr-1">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-4">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-500/20 to-cyan-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-300 mb-4">
              <Sparkles className="w-6 h-6" />
            </div>
            <h3 className="text-base font-medium text-slate-200 mb-1.5">
              {ready ? "Ask anything about this website" : "Waiting for a website"}
            </h3>
            <p className="text-xs sm:text-sm text-slate-400 max-w-md mb-6">
              {ready
                ? "Follow-up questions use recent chat context. Every answer includes clickable page and section citations."
                : "Paste any public URL in the left panel to crawl, clean, and index its pages into Chroma."}
            </p>

            {ready && (
              <div className="flex flex-wrap justify-center gap-2 max-w-lg">
                {STARTER_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => void sendMessage(q)}
                    className="text-xs px-3 py-2 rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-slate-700/80 hover:border-emerald-500/40 text-slate-300 transition text-left"
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          messages.map((msg) => <MessageBubble key={msg.id} message={msg} />)
        )}

        {asking && (
          <div className="flex items-center gap-2 text-xs text-slate-400 pl-11">
            <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
            <span>Searching vector chunks & synthesizing answer…</span>
          </div>
        )}

        <div ref={endRef} />
      </div>

      {error && (
        <div className="mb-3 rounded-xl bg-rose-500/10 border border-rose-500/30 px-3 py-2 text-xs text-rose-200">
          {error}
        </div>
      )}

      {/* Input form */}
      <form onSubmit={handleSubmit} className="pt-3 border-t border-slate-800 flex gap-2.5">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            ready
              ? "Ask a question about the crawled pages..."
              : "Crawl a website first to start asking questions"
          }
          disabled={!ready || asking}
          className="flex-1 rounded-xl bg-slate-950/80 border border-slate-700/80 focus:border-cyan-400 focus:outline-none px-4 py-3 text-sm text-slate-100 placeholder:text-slate-500 disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={!ready || asking || !input.trim()}
          className="px-4 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 text-slate-950 font-medium text-sm hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed transition inline-flex items-center gap-1.5"
        >
          <Send className="w-4 h-4" />
          <span className="hidden sm:inline">Ask</span>
        </button>
      </form>
    </section>
  );
}
