"use client";

import { useEffect, useState, useCallback, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import GraphCanvas from "@/components/GraphCanvas";
import Sidebar from "@/components/Sidebar";
import HistoryView from "@/components/HistoryView";
import LoadingSteps from "@/components/LoadingSteps";
import ErrorBanner from "@/components/ErrorBanner";
import { analyzeRepo, fetchHistory } from "@/lib/api";
import type { AnalyzeResponse, HistoryResponse, FileNode, LoadingStep, Tab } from "@/lib/types";

function AnalyzePageInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const githubUrl = searchParams.get("url") || "";

  const [tab, setTab] = useState<Tab>("structure");
  const [loadingStep, setLoadingStep] = useState<LoadingStep>("fetching");
  const [error, setError] = useState("");
  const [analyzeData, setAnalyzeData] = useState<AnalyzeResponse | null>(null);
  const [historyData, setHistoryData] = useState<HistoryResponse | null>(null);
  const [selectedNode, setSelectedNode] = useState<FileNode | null>(null);

  useEffect(() => {
    if (!githubUrl) return;

    let cancelled = false;

    async function load() {
      setError("");
      setLoadingStep("fetching");

      try {
        await sleep(400);
        if (cancelled) return;

        setLoadingStep("fetching");
        const result = await analyzeRepo(githubUrl);
        if (cancelled) return;

        setLoadingStep("parsing");
        await sleep(300);
        if (cancelled) return;

        setLoadingStep("building");
        await sleep(300);
        if (cancelled) return;

        setAnalyzeData(result);
        setLoadingStep("done");
      } catch (err: any) {
        if (!cancelled) {
          setError(err.message || "Something went wrong.");
          setLoadingStep("done");
        }
      }

      try {
        const hist = await fetchHistory(githubUrl);
        if (!cancelled) setHistoryData(hist);
      } catch {
        // History is non-critical
      }
    }

    load();
    return () => { cancelled = true; };
  }, [githubUrl]);

  const handleNodeClick = useCallback(
    (nodeId: string) => {
      const node = analyzeData?.nodes.find((n) => n.id === nodeId);
      setSelectedNode(node || null);
    },
    [analyzeData]
  );

  const handleCloseSidebar = useCallback(() => {
    setSelectedNode(null);
  }, []);

  // ── Empty state: no URL ──
  if (!githubUrl) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-5">
        <div className="w-16 h-16 rounded-2xl bg-[#f5f3ed] flex items-center justify-center">
          <svg className="w-7 h-7 text-[#c5c1b8]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
        </div>
        <p className="text-[#5c5b57]">No repository URL provided.</p>
        <button
          onClick={() => router.push("/")}
          className="text-[14px] font-medium text-[#1e2d4a] hover:text-[#2d4170] transition-colors"
        >
          ← Back to search
        </button>
      </div>
    );
  }

  const entryPoint = analyzeData?.nodes.find((n) => n.type === "entry")?.id;

  return (
    <div className="h-screen flex flex-col bg-[#faf9f6]">
      {/* ── Top bar ── */}
      <header className="flex-shrink-0 bg-white border-b border-[#e8e5df] px-6 py-3 flex items-center gap-4 shadow-[0_1px_4px_rgba(0,0,0,0.03)]">
        {/* Back arrow */}
        <button
          onClick={() => router.push("/")}
          className="flex-shrink-0 w-8 h-8 flex items-center justify-center rounded-xl
                     text-[#9b9994] hover:text-[#1e2d4a] hover:bg-[#f5f3ed] transition-all"
        >
          <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polyline points="15 18 9 12 15 6" />
          </svg>
        </button>

        {/* Repo info */}
        <div className="flex items-center gap-3 min-w-0 flex-1">
          {analyzeData ? (
            <>
              <h1 className="text-[15px] font-semibold text-[#1a1a1a] font-serif italic truncate">
                {analyzeData.metadata.name}
              </h1>

              {/* Meta badges */}
              <div className="hidden sm:flex items-center gap-2 text-[12px]">
                <span className="flex items-center gap-1 text-[#9b9994]">
                  <svg className="w-3.5 h-3.5 text-[#c4962c]" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
                  </svg>
                  {analyzeData.metadata.stars.toLocaleString()}
                </span>

                {analyzeData.metadata.language && (
                  <span className="px-2 py-0.5 bg-[#f5f3ed] rounded-md text-[#5c5b57] font-mono">
                    {analyzeData.metadata.language}
                  </span>
                )}

                <span className="text-[#b5b1a9]">
                  {analyzeData.metadata.fileCount} files
                </span>
              </div>
            </>
          ) : (
            <div className="h-5 w-48 bg-[#f0ede6] rounded-md animate-pulse rounded-full" />
          )}
        </div>

        {/* Tab switcher — pill style */}
        <div className="flex-shrink-0 flex bg-[#f5f3ed] rounded-xl p-0.5 gap-0.5">
          {([
            { key: "structure" as Tab, label: "Graph", icon: "◇" },
            { key: "history" as Tab, label: "History", icon: "◷" },
          ]).map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`flex items-center gap-2 px-4 py-2 text-[13px] font-medium rounded-[10px]
                         transition-all duration-300
                ${
                  tab === t.key
                    ? "bg-white text-[#1a1a1a] shadow-[0_1px_3px_rgba(0,0,0,0.08)]"
                    : "text-[#9b9994] hover:text-[#5c5b57] hover:bg-white/50"
                }
              `}
            >
              <span className="text-[14px]">{t.icon}</span>
              {t.label}
            </button>
          ))}
        </div>
      </header>

      {/* ── Error banner ── */}
      {error && (
        <div className="flex-shrink-0 px-6 pt-4">
          <ErrorBanner message={error} onDismiss={() => setError("")} />
        </div>
      )}

      {/* ── Main content area ── */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* Loading overlay */}
        <LoadingSteps
          currentStep={loadingStep}
          fileCount={analyzeData?.metadata.fileCount}
        />

        {/* Left panel */}
        <div className="flex-1 h-full">
          {tab === "structure" && analyzeData && (
            <GraphCanvas
              nodes={analyzeData.nodes}
              edges={analyzeData.edges}
              onNodeClick={handleNodeClick}
              entryPoint={entryPoint}
              heatData={historyData?.file_heat}
            />
          )}
          {tab === "history" && historyData && <HistoryView data={historyData} />}
          {tab === "history" && !historyData && loadingStep === "done" && (
            <div className="flex flex-col items-center justify-center h-full gap-3">
              <div className="w-16 h-16 rounded-2xl bg-[#f5f3ed] flex items-center justify-center">
                <svg className="w-7 h-7 text-[#c5c1b8]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <circle cx="12" cy="12" r="10" />
                  <polyline points="12 6 12 12 16 14" />
                </svg>
              </div>
              <p className="text-[14px] text-[#9b9994]">No history data available.</p>
            </div>
          )}
          {tab === "history" && !historyData && loadingStep !== "done" && (
            <div className="flex items-center justify-center h-full">
              <div className="flex items-center gap-2 text-[14px] text-[#9b9994]">
                <div className="w-4 h-4 rounded-full border-2 border-[#1e2d4a] border-t-transparent animate-spin" />
                Loading history...
              </div>
            </div>
          )}
        </div>

        {/* Right sidebar */}
        {tab === "structure" && selectedNode && (
          <div className="w-[360px] flex-shrink-0 h-full">
            <Sidebar node={selectedNode} onClose={handleCloseSidebar} />
          </div>
        )}
      </div>
    </div>
  );
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export default function AnalyzePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center">
          <div className="flex items-center gap-3 text-[15px] text-[#9b9994]">
            <div className="w-5 h-5 rounded-full border-2 border-[#1e2d4a] border-t-transparent animate-spin" />
            Loading...
          </div>
        </div>
      }
    >
      <AnalyzePageInner />
    </Suspense>
  );
}
