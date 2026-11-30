"use client";

import { useEffect, useState } from "react";
import {
  Globe,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Trash2,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  Layers,
} from "lucide-react";
import { crawlWebsite, resetIndex } from "@/lib/api";
import type { SiteMeta, StatusResponse } from "@/lib/types";

interface CrawlPanelProps {
  status: StatusResponse | null;
  onIndexed: (site: SiteMeta) => void;
  onCleared: () => void;
}

const PIPELINE_STEPS = [
  "Fetch URL",
  "Parse HTML",
  "Strip Boilerplate",
  "Section Chunking",
  "Embed Vectors",
  "Chroma Ready",
];

const SAMPLE_SITES = [
  { label: "Python Tutorial", url: "https://docs.python.org/3/tutorial/introduction.html" },
  { label: "FastAPI Docs", url: "https://fastapi.tiangolo.com/" },
  { label: "MDN HTTP Overview", url: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Overview" },
];

export function CrawlPanel({ status, onIndexed, onCleared }: CrawlPanelProps) {
  const [url, setUrl] = useState("");
  const [maxPages, setMaxPages] = useState(5);
  const [crawling, setCrawling] = useState(false);
  const [activeStep, setActiveStep] = useState(-1);
  const [error, setError] = useState<string | null>(null);
  const [showPages, setShowPages] = useState(false);

  useEffect(() => {
    if (!crawling) return;
    setActiveStep(0);
    const id = window.setInterval(() => {
      setActiveStep((prev) => (prev < PIPELINE_STEPS.length - 2 ? prev + 1 : prev));
    }, 650);
    return () => window.clearInterval(id);
  }, [crawling]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim() || crawling) return;
    setError(null);
    setCrawling(true);
    try {
      const res = await crawlWebsite(url.trim(), maxPages);
      setActiveStep(PIPELINE_STEPS.length - 1);
      onIndexed(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to crawl website.");
      setActiveStep(-1);
    } finally {
      setCrawling(false);
    }
  };

  const handleReset = async () => {
    setError(null);
    try {
      await resetIndex();
      setActiveStep(-1);
      onCleared();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not clear index.");
    }
  };

  const site = status?.site ?? null;

  return (
    <aside className="glass-panel rounded-3xl p-5 sm:p-6 flex flex-col gap-5 h-full">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-100 flex items-center gap-2">
            <Globe className="w-5 h-5 text-emerald-400" />
            <span>Index a Website</span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Crawl a public page or multi-page docs site into ChromaDB.
          </p>
        </div>

        {site && (
          <button
            type="button"
            onClick={handleReset}
            className="p-2 rounded-xl bg-slate-900/80 hover:bg-rose-500/15 border border-slate-700 hover:border-rose-500/40 text-slate-400 hover:text-rose-300 transition"
            title="Clear indexed website"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </div>

      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label htmlFor="site-url" className="block text-xs font-mono text-slate-300 mb-1.5">
            Target URL
          </label>
          <input
            id="site-url"
            type="text"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://fastapi.tiangolo.com/"
            className="w-full rounded-xl bg-slate-950/80 border border-slate-700/80 focus:border-emerald-400 focus:outline-none px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 font-mono"
            disabled={crawling}
          />
        </div>

        <div className="flex items-center justify-between gap-3">
          <label className="text-xs text-slate-400 font-mono">Crawl Depth</label>
          <div className="flex gap-1.5">
            {[1, 3, 5, 10].map((count) => (
              <button
                key={count}
                type="button"
                onClick={() => setMaxPages(count)}
                disabled={crawling}
                className={`px-2.5 py-1 rounded-lg text-xs font-mono border transition ${
                  maxPages === count
                    ? "bg-emerald-500/20 border-emerald-400 text-emerald-200"
                    : "bg-slate-900/70 border-slate-700 text-slate-400 hover:text-slate-200"
                }`}
              >
                {count === 1 ? "1 pg" : `${count} pgs`}
              </button>
            ))}
          </div>
        </div>

        <button
          type="submit"
          disabled={crawling || !url.trim()}
          className="w-full py-2.5 px-4 rounded-xl font-medium text-sm bg-gradient-to-r from-emerald-500 to-cyan-500 text-slate-950 hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed transition flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/15"
        >
          {crawling ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Crawling & Embedding…</span>
            </>
          ) : (
            <span>Crawl & Index Website</span>
          )}
        </button>
      </form>

      {/* Quick try presets */}
      <div>
        <p className="text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-2">
          Try a sample site
        </p>
        <div className="flex flex-wrap gap-1.5">
          {SAMPLE_SITES.map((sample) => (
            <button
              key={sample.url}
              type="button"
              onClick={() => setUrl(sample.url)}
              disabled={crawling}
              className="text-xs px-2.5 py-1 rounded-lg bg-slate-900/80 hover:bg-slate-800 border border-slate-700/80 text-slate-300 transition"
            >
              {sample.label}
            </button>
          ))}
        </div>
      </div>

      {/* Live pipeline tracker */}
      <div className="rounded-2xl bg-slate-950/60 border border-slate-800/90 p-3.5">
        <p className="text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-2.5">
          Pipeline Status
        </p>
        <div className="grid grid-cols-2 gap-2">
          {PIPELINE_STEPS.map((label, idx) => {
            const done = (!crawling && site && activeStep === -1) || idx < activeStep || (!crawling && activeStep === PIPELINE_STEPS.length - 1);
            const active = crawling && idx === activeStep;
            return (
              <div
                key={label}
                className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs border ${
                  active
                    ? "bg-cyan-500/15 border-cyan-400/50 text-cyan-200"
                    : done
                      ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                      : "bg-slate-900/50 border-slate-800 text-slate-500"
                }`}
              >
                {active ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                ) : done ? (
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <span className="w-2 h-2 rounded-full bg-slate-700 ml-0.5 mr-1 shrink-0" />
                )}
                <span className="truncate">{label}</span>
              </div>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-rose-500/10 border border-rose-500/35 p-3 flex items-start gap-2 text-xs text-rose-200">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {/* Telemetry */}
      {site && (
        <div className="rounded-2xl bg-slate-900/60 border border-slate-800 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono text-emerald-300 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5" />
              Indexed Telemetry
            </span>
            <span className="text-[11px] font-mono text-slate-400 truncate max-w-[150px]">
              {site.domain}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800">
              <p className="text-slate-400">Pages Crawled</p>
              <p className="text-base font-semibold text-slate-100 font-mono">
                {site.pages_crawled}
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800">
              <p className="text-slate-400">Vector Chunks</p>
              <p className="text-base font-semibold text-slate-100 font-mono">
                {site.chunks}
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800">
              <p className="text-slate-400">Avg Chunk</p>
              <p className="text-sm font-semibold text-slate-200 font-mono">
                {site.avg_chunk_length ?? "—"} chars
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800">
              <p className="text-slate-400">Embeddings</p>
              <p className="text-sm font-semibold text-cyan-300 font-mono truncate">
                {status?.config.dimensions ?? 384}d MiniLM
              </p>
            </div>
          </div>

          {site.pages && site.pages.length > 0 && (
            <div>
              <button
                type="button"
                onClick={() => setShowPages((prev) => !prev)}
                className="w-full flex items-center justify-between text-xs text-slate-300 hover:text-emerald-300 transition pt-1"
              >
                <span>Crawled URLs ({site.pages.length})</span>
                {showPages ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
              {showPages && (
                <ul className="mt-2 space-y-1.5 max-h-40 overflow-y-auto custom-scrollbar pr-1">
                  {site.pages.map((p) => (
                    <li key={p.url}>
                      <a
                        href={p.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between gap-2 text-[11px] text-slate-400 hover:text-cyan-300 bg-slate-950/60 px-2.5 py-1.5 rounded-lg border border-slate-800/80"
                      >
                        <span className="truncate">{p.title}</span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}
    </aside>
  );
}
