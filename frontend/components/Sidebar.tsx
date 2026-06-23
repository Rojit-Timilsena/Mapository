"use client";

import type { FileNode } from "@/lib/types";

interface SidebarProps {
  node: FileNode | null;
  onClose: () => void;
}

export default function Sidebar({ node, onClose }: SidebarProps) {
  if (!node) return null;

  const ext = node.id.split(".").pop() || "";
  const extUpper = ext.toUpperCase();

  return (
    <div className="animate-slide-in-right w-full h-full bg-white border-l border-[#e8e5df] flex flex-col shadow-[-4px_0_24px_rgba(0,0,0,0.04)]">
      {/* Header — with decorative top accent */}
      <div className="relative flex items-center justify-between px-6 py-4 border-b border-[#e8e5df]">
        {/* Accent bar */}
        <div className="absolute top-0 left-0 right-0 h-[2px] bg-[#1e2d4a]" />

        <div className="flex items-center gap-3 min-w-0">
          {/* File icon monogram */}
          <div className="w-8 h-8 rounded-lg bg-[#f5f3ed] flex items-center justify-center flex-shrink-0">
            <span className="text-[11px] font-bold font-mono text-[#1e2d4a]">
              {extUpper.slice(0, 3) || "?"}
            </span>
          </div>
          <div className="min-w-0">
            <h3 className="text-[15px] font-semibold text-[#1a1a1a] truncate font-mono">
              {node.label}
            </h3>
            <p className="text-[12px] text-[#9b9994] truncate">{node.type.toUpperCase()}</p>
          </div>
        </div>

        <button
          onClick={onClose}
          className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-[#f5f3ed] text-[#9b9994] hover:text-[#1a1a1a] transition-all flex-shrink-0"
        >
          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        {/* Full path */}
        <Section title="Path">
          <div className="bg-[#faf9f6] rounded-xl px-4 py-3 border border-[#f0ede6]">
            <p className="text-[13px] font-mono text-[#5c5b57] break-all leading-relaxed">
              {node.id}
            </p>
          </div>
        </Section>

        {/* Stats grid */}
        <Section title="File Details">
          <div className="grid grid-cols-2 gap-3">
            <StatBox label="Type" value={extUpper || "FILE"} />
            <StatBox label="Size" value={formatSize(node.size)} />
            <StatBox label="Imports" value={String(node.imports.length)} />
            <StatBox label="Imported by" value={String(node.importedBy.length)} />
          </div>
        </Section>

        {/* Imports list */}
        {node.imports.length > 0 && (
          <Section title={`Imports (${node.imports.length})`}>
            <ul className="space-y-1">
              {node.imports.slice(0, 30).map((imp) => (
                <li
                  key={imp}
                  className="text-[13px] font-mono text-[#5c5b57] truncate py-1.5 px-3 rounded-lg
                             hover:bg-[#faf9f6] hover:text-[#1e2d4a] transition-colors cursor-default"
                  title={imp}
                >
                  {imp}
                </li>
              ))}
              {node.imports.length > 30 && (
                <li className="text-[12px] text-[#9b9994] px-3 py-1">
                  + {node.imports.length - 30} more
                </li>
              )}
            </ul>
          </Section>
        )}

        {/* Imported by list */}
        {node.importedBy.length > 0 && (
          <Section title={`Imported By (${node.importedBy.length})`}>
            <ul className="space-y-1">
              {node.importedBy.slice(0, 30).map((by) => (
                <li
                  key={by}
                  className="text-[13px] font-mono text-[#5c5b57] truncate py-1.5 px-3 rounded-lg
                             hover:bg-[#faf9f6] hover:text-[#1e2d4a] transition-colors cursor-default"
                  title={by}
                >
                  {by}
                </li>
              ))}
              {node.importedBy.length > 30 && (
                <li className="text-[12px] text-[#9b9994] px-3 py-1">
                  + {node.importedBy.length - 30} more
                </li>
              )}
            </ul>
          </Section>
        )}

        {/* Empty state */}
        {node.imports.length === 0 && node.importedBy.length === 0 && (
          <div className="text-center py-8">
            <p className="text-[13px] text-[#b5b1a9]">
              No dependencies detected for this file.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

/* ── Reusable sub-components ── */

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h4 className="text-[10px] font-semibold text-[#9b9994] uppercase tracking-[0.12em] mb-3">
        {title}
      </h4>
      {children}
    </div>
  );
}

function StatBox({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-[#faf9f6] rounded-xl px-3.5 py-3 border border-[#f0ede6]">
      <p className="text-[10px] font-medium text-[#9b9994] uppercase tracking-wider mb-0.5">
        {label}
      </p>
      <p className="text-[14px] font-semibold font-mono text-[#1a1a1a]">{value}</p>
    </div>
  );
}

function formatSize(bytes: number): string {
  if (bytes === 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
