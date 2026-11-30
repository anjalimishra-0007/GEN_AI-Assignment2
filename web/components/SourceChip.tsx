"use client";

import { useState } from "react";
import { ExternalLink, FileText, ChevronDown, ChevronUp } from "lucide-react";
import type { SourceCitation } from "@/lib/types";

interface SourceChipProps {
  source: SourceCitation;
}

export function SourceChip({ source }: SourceChipProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="inline-flex flex-col max-w-full">
      <div className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900/90 border border-slate-700/80 px-2.5 py-1 text-xs text-slate-200 hover:border-emerald-500/50 transition">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="inline-flex items-center gap-1.5 text-left"
          title="Toggle excerpt preview"
        >
          <FileText className="w-3 h-3 text-emerald-400 shrink-0" />
          <span className="truncate max-w-[180px] font-medium">
            {source.title}
          </span>
          <span className="text-slate-500">·</span>
          <span className="truncate max-w-[120px] text-cyan-300 font-mono text-[11px]">
            {source.section}
          </span>
          {expanded ? (
            <ChevronUp className="w-3 h-3 text-slate-400 shrink-0" />
          ) : (
            <ChevronDown className="w-3 h-3 text-slate-400 shrink-0" />
          )}
        </button>

        {source.url && (
          <a
            href={source.url}
            target="_blank"
            rel="noopener noreferrer"
            className="ml-1 pl-1.5 border-l border-slate-700 text-slate-400 hover:text-emerald-300 transition"
            title={`Open ${source.url}`}
            aria-label={`Open ${source.title}`}
          >
            <ExternalLink className="w-3 h-3" />
          </a>
        )}
      </div>

      {expanded && (
        <div className="mt-1.5 p-2.5 rounded-lg bg-slate-950/90 border border-slate-800 text-xs text-slate-300 leading-relaxed max-w-md shadow-lg">
          <p className="text-[11px] font-mono text-cyan-400 mb-1 truncate">
            {source.url}
          </p>
          <p>“{source.snippet}…”</p>
        </div>
      )}
    </div>
  );
}
