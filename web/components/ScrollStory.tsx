"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { ArrowDown, SkipForward, Globe, Filter, Layers, Cpu, MessageSquareQuote } from "lucide-react";
import { WebGraphCanvas } from "./WebGraphCanvas";

interface ScrollStoryProps {
  onSkip: () => void;
}

const STAGES = [
  {
    code: "01 / CRAWL",
    title: "Point to any public URL",
    subtitle: "Same-origin BFS crawler with built-in SSRF protection",
    detail:
      "SiteMind fetches your starting page and discovers internal links on the same domain—capped safely so you index the pages that matter.",
    icon: Globe,
  },
  {
    code: "02 / STRIP",
    title: "Keep knowledge, drop web clutter",
    subtitle: "BeautifulSoup boilerplate removal",
    detail:
      "Navbars, footers, scripts, and cookie banners fade away (the red nodes disappearing in the graph) while page titles and headings stay intact.",
    icon: Filter,
  },
  {
    code: "03 / CHUNK",
    title: "Section-aware recursive splitting",
    subtitle: "900-character chunks · 150-character overlap",
    detail:
      "Text is split along natural heading and paragraph boundaries so every chunk knows its exact Page Title, Section heading, and URL.",
    icon: Layers,
  },
  {
    code: "04 / VECTORIZE",
    title: "384-dimensional semantic map",
    subtitle: "all-MiniLM-L6-v2 + ChromaDB",
    detail:
      "Each chunk is embedded locally into Chroma vector space, turning unstructured web pages into fast, searchable semantic neighborhoods.",
    icon: Cpu,
  },
  {
    code: "05 / GROUND",
    title: "Answers tied to real URLs",
    subtitle: "Follow-up rewriting + Gemini strict grounding",
    detail:
      "Ask natural follow-ups. Gemini reads only the top matching chunks and attaches clickable source chips—or honestly tells you if the site doesn’t cover it.",
    icon: MessageSquareQuote,
  },
];

export function ScrollStory({ onSkip }: ScrollStoryProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const onScroll = () => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const total = Math.max(1, el.offsetHeight - window.innerHeight);
      const current = Math.min(Math.max(-rect.top, 0), total);
      setProgress(current / total);
    };

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const activeIdx = Math.min(
    STAGES.length - 1,
    Math.floor(progress * STAGES.length)
  );
  const activeStage = STAGES[activeIdx];
  const ActiveIcon = activeStage.icon;

  return (
    <section id="top" ref={containerRef} className="relative h-[340vh]">
      <div className="sticky top-0 h-screen overflow-hidden flex items-center justify-center">
        {/* Live Procedural Web Graph Canvas */}
        <div className="absolute inset-0">
          <WebGraphCanvas progress={progress} />
        </div>

        {/* Vignette overlay */}
        <div className="absolute inset-0 bg-gradient-to-b from-obsidian/70 via-transparent to-obsidian pointer-events-none" />

        {/* Foreground content */}
        <div className="relative z-10 max-w-4xl mx-auto px-5 w-full flex flex-col items-center text-center pt-14">
          <motion.div
            key={activeStage.code}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="glass-panel rounded-3xl p-6 sm:p-9 max-w-2xl w-full shadow-2xl shadow-black/50"
          >
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 text-xs font-mono mb-4">
              <ActiveIcon className="w-3.5 h-3.5" />
              <span>{activeStage.code}</span>
            </div>

            <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-slate-50 mb-2">
              {activeStage.title}
            </h1>
            <p className="text-sm sm:text-base font-medium text-cyan-300/90 mb-4">
              {activeStage.subtitle}
            </p>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
              {activeStage.detail}
            </p>

            {/* Stage progress pills */}
            <div className="mt-6 flex items-center justify-center gap-2">
              {STAGES.map((s, idx) => (
                <div
                  key={s.code}
                  className={`h-1.5 rounded-full transition-all duration-300 ${
                    idx === activeIdx
                      ? "w-8 bg-emerald-400"
                      : idx < activeIdx
                        ? "w-3 bg-cyan-400/70"
                        : "w-3 bg-slate-700"
                  }`}
                />
              ))}
            </div>
          </motion.div>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              onClick={onSkip}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-medium bg-slate-900/80 hover:bg-slate-800 border border-slate-700 text-slate-200 transition"
            >
              <SkipForward className="w-3.5 h-3.5 text-emerald-400" />
              <span>Skip intro & go to Chatbot</span>
            </button>
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-400 font-mono">
              <ArrowDown className="w-3.5 h-3.5 animate-bounce text-cyan-400" />
              Scroll to explore pipeline ({Math.round(progress * 100)}%)
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
