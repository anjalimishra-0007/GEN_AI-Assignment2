"use client";

import { Globe, Sparkles, ArrowDownRight } from "lucide-react";

interface NavbarProps {
  domain?: string | null;
  ready: boolean;
  onJumpToWorkspace: () => void;
}

export function Navbar({ domain, ready, onJumpToWorkspace }: NavbarProps) {
  return (
    <header className="fixed top-0 inset-x-0 z-50 px-4 sm:px-6 pt-3 pointer-events-none">
      <div className="max-w-7xl mx-auto glass-panel rounded-2xl px-4 sm:px-5 py-2.5 flex items-center justify-between pointer-events-auto shadow-lg shadow-black/30">
        <a href="#top" className="flex items-center gap-2.5 group">
          <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-emerald-400/20 to-cyan-400/20 border border-emerald-400/35 flex items-center justify-center text-emerald-300 group-hover:scale-105 transition-transform">
            <Globe className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-semibold tracking-tight text-slate-100 text-sm sm:text-base">
                SiteMind
              </span>
              <span className="text-[10px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/25">
                Web RAG
              </span>
            </div>
            <p className="text-[11px] text-slate-400 hidden sm:block">
              Crawl any URL · Grounded Gemini answers
            </p>
          </div>
        </a>

        <div className="flex items-center gap-3">
          <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-900/70 border border-slate-700/60 text-xs">
            <span
              className={`h-2 w-2 rounded-full ${
                ready ? "bg-emerald-400 shadow-[0_0_8px_#34d399]" : "bg-amber-400/80"
              }`}
            />
            <span className="text-slate-300 font-mono truncate max-w-[190px]">
              {ready && domain ? domain : "No site indexed"}
            </span>
          </div>

          <button
            onClick={onJumpToWorkspace}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium bg-gradient-to-r from-emerald-500 to-cyan-500 text-slate-950 hover:brightness-110 transition shadow-md shadow-emerald-500/20"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Open Chatbot</span>
            <ArrowDownRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </header>
  );
}
