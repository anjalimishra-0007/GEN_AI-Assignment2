"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Navbar } from "@/components/Navbar";
import { ScrollStory } from "@/components/ScrollStory";
import { CrawlPanel } from "@/components/CrawlPanel";
import { ChatWindow } from "@/components/ChatWindow";
import { fetchStatus } from "@/lib/api";
import type { SiteMeta, StatusResponse } from "@/lib/types";

export default function HomePage() {
  const [status, setStatus] = useState<StatusResponse | null>(null);
  const [backendOffline, setBackendOffline] = useState(false);
  const workspaceRef = useRef<HTMLElement | null>(null);

  const loadStatus = useCallback(async () => {
    try {
      const data = await fetchStatus();
      setStatus(data);
      setBackendOffline(false);
    } catch {
      setBackendOffline(true);
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const scrollToWorkspace = () => {
    workspaceRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  const handleIndexed = (site: SiteMeta) => {
    setStatus((prev) =>
      prev
        ? { ...prev, ready: true, site }
        : {
            ready: true,
            key_configured: false,
            site,
            config: {
              chunk_method: "Section-Aware Recursive Splitting",
              chunk_size: 900,
              chunk_overlap: 150,
              embedding_model: "all-MiniLM-L6-v2",
              dimensions: 384,
              llm_model: "gemini-3.5-flash-lite",
            },
          }
    );
  };

  const handleCleared = () => {
    setStatus((prev) => (prev ? { ...prev, ready: false, site: null } : prev));
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar
        domain={status?.site?.domain}
        ready={Boolean(status?.ready)}
        onJumpToWorkspace={scrollToWorkspace}
      />

      <ScrollStory onSkip={scrollToWorkspace} />

      <main
        ref={workspaceRef}
        id="workspace"
        className="relative z-10 max-w-7xl w-full mx-auto px-4 sm:px-6 py-16 sm:py-24"
      >
        <div className="mb-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-mono uppercase tracking-widest text-emerald-400 mb-2">
              Interactive Workspace
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-50 tracking-tight">
              Crawl a Website. Chat with Verified Citations.
            </h2>
          </div>

          {backendOffline && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/35 px-3.5 py-2 text-xs text-rose-200 font-mono">
              Backend API unreachable at localhost:8000 — start FastAPI first.
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-4">
            <CrawlPanel
              status={status}
              onIndexed={handleIndexed}
              onCleared={handleCleared}
            />
          </div>
          <div className="lg:col-span-8">
            <ChatWindow
              ready={Boolean(status?.ready)}
              keyConfigured={Boolean(status?.key_configured)}
              site={status?.site ?? null}
            />
          </div>
        </div>
      </main>
    </div>
  );
}
