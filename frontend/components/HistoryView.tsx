"use client";

import { useMemo } from "react";
import type { HistoryResponse } from "@/lib/types";

interface HistoryViewProps {
  data: HistoryResponse;
}

export default function HistoryView({ data }: HistoryViewProps) {
  const { commits, file_heat } = data;

  const maxHeat = useMemo(() => {
    const vals = Object.values(file_heat);
    return vals.length > 0 ? Math.max(...vals) : 0;
  }, [file_heat]);

  if (commits.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-3">
        <div className="w-16 h-16 rounded-2xl bg-[#f5f3ed] flex items-center justify-center">
          <svg className="w-7 h-7 text-[#c5c1b8]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
            <circle cx="12" cy="12" r="10" />
            <polyline points="12 6 12 12 16 14" />
          </svg>
        </div>
        <p className="text-[14px] text-[#9b9994]">
          No commit history available for this repository.
        </p>
      </div>
    );
  }

  const sortedCommits = [...commits].sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
  );

  return (
    <div className="w-full h-full overflow-y-auto animate-fade-in">
      {/* Summary bar */}
      <div className="sticky top-0 z-10 bg-white/90 backdrop-blur-sm border-b border-[#e8e5df] px-6 py-4">
        <div className="flex items-center gap-5">
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-[#1e2d4a]" />
            <span className="text-[14px] text-[#5c5b57]">
              <strong className="text-[#1a1a1a] font-semibold">{commits.length}</strong> commits
            </span>
          </div>
          {Object.keys(file_heat).length > 0 && (
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-[#c4962c]" />
              <span className="text-[14px] text-[#5c5b57]">
                <strong className="text-[#1a1a1a] font-semibold">
                  {Object.keys(file_heat).length}
                </strong>{" "}
                active files
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Commit timeline */}
      <div className="relative px-6">
        {/* Vertical connector line */}
        <div className="absolute left-[21px] top-0 bottom-0 w-px bg-[#e8e5df]" />

        <div className="divide-y divide-transparent">
          {sortedCommits.map((commit, i) => (
            <div
              key={commit.sha}
              className="relative py-4 hover:bg-[#faf9f6]/80 transition-colors -mx-6 px-6 group"
            >
              {/* Timeline node */}
              <div className="absolute left-[15px] top-[22px] w-3 h-3 rounded-full border-2 border-[#1e2d4a] bg-white group-hover:scale-125 transition-transform z-10" />

              <div className="ml-8">
                {/* Commit message */}
                <p className="text-[14px] font-medium text-[#1a1a1a] leading-snug mb-1.5">
                  {commit.message}
                </p>

                {/* Meta row */}
                <div className="flex items-center gap-3 text-[12px] font-mono">
                  <code className="px-1.5 py-0.5 bg-[#f5f3ed] rounded-md text-[#5c5b57] text-[11px]">
                    {commit.sha}
                  </code>
                  <span className="text-[#9b9994]">{formatDate(commit.date)}</span>
                  {Array.isArray(commit.filesChanged) && commit.filesChanged.length > 0 && (
                    <span className="text-[#9b9994]">
                      {commit.filesChanged.length} file
                      {commit.filesChanged.length !== 1 ? "s" : ""}
                    </span>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* File heat section */}
      {Object.keys(file_heat).length > 0 && (
        <div className="border-t border-[#e8e5df]">
          <div className="px-6 py-5">
            <h4 className="text-[10px] font-semibold text-[#9b9994] uppercase tracking-[0.12em] mb-4">
              File Change Frequency
            </h4>
            <div className="space-y-1 max-h-64 overflow-y-auto">
              {Object.entries(file_heat)
                .sort(([, a], [, b]) => b - a)
                .slice(0, 50)
                .map(([path, count]) => {
                  const intensity = maxHeat > 0 ? count / maxHeat : 0;
                  return (
                    <div
                      key={path}
                      className="flex items-center gap-3 text-[12px] font-mono group py-1 px-2 -mx-2 rounded-md hover:bg-[#faf9f6] transition-colors"
                    >
                      {/* Heat bar */}
                      <div className="w-10 h-1.5 bg-[#f0ede6] rounded-full overflow-hidden flex-shrink-0">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${Math.max(intensity * 100, 4)}%`,
                            backgroundColor: intensity > 0.5 ? "#1e2d4a" : "#c5c1b8",
                          }}
                        />
                      </div>
                      <span className="text-[#5c5b57] truncate flex-1">{path}</span>
                      <span className="text-[#9b9994] tabular-nums font-medium">{count}</span>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      {/* Bottom padding */}
      <div className="h-8" />
    </div>
  );
}

function formatDate(dateStr: string): string {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}
