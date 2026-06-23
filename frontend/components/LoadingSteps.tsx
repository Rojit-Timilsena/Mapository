"use client";

import type { LoadingStep } from "@/lib/types";

interface LoadingStepsProps {
  currentStep: LoadingStep;
  fileCount?: number;
}

const STEPS: { key: LoadingStep; label: (count?: number) => string; detail: string }[] = [
  { key: "fetching", label: () => "Fetching repository", detail: "Reading the file tree from GitHub…" },
  { key: "parsing", label: (c) => `Parsing ${c ?? ""} files`, detail: "Scanning imports and exports…" },
  { key: "building", label: () => "Building graph", detail: "Laying out the dependency network…" },
  { key: "done", label: () => "Complete", detail: "" },
];

export default function LoadingSteps({ currentStep, fileCount }: LoadingStepsProps) {
  if (currentStep === "done") return null;

  return (
    <div className="absolute inset-0 flex items-center justify-center z-50">
      {/* Backdrop — frosted glass with warm tint */}
      <div className="absolute inset-0 bg-[#faf9f6]/70 backdrop-blur-[2px]" />

      <div className="relative bg-white rounded-2xl shadow-[0_8px_40px_rgba(0,0,0,0.08)] border border-[#e8e5df] p-8 w-80 overflow-hidden">
        {/* Top accent line */}
        <div className="absolute top-0 left-0 right-0 h-1 bg-[#1e2d4a] origin-left animate-[scaleX_2s_ease-in-out_infinite]" />

        <div className="space-y-6">
          {STEPS.filter((s) => s.key !== "done").map((step, i) => {
            const stepIdx = STEPS.findIndex((s) => s.key === currentStep);
            const isDone = i < stepIdx;
            const isCurrent = i === stepIdx;
            const isPending = i > stepIdx;

            return (
              <div
                key={step.key}
                className={`flex items-start gap-3.5 transition-all duration-500 ${
                  isPending ? "opacity-25" : "opacity-100"
                }`}
              >
                {/* Status indicator */}
                <div className="flex-shrink-0 mt-0.5">
                  {isDone && (
                    <div className="w-5 h-5 rounded-full bg-[#5c8f5e] flex items-center justify-center">
                      <svg className="w-3 h-3 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    </div>
                  )}
                  {isCurrent && (
                    <div className="w-5 h-5 rounded-full border-2 border-[#1e2d4a] border-t-transparent animate-spin" />
                  )}
                  {isPending && (
                    <div className="w-5 h-5 rounded-full border-2 border-[#d9d5cc]" />
                  )}
                </div>

                {/* Label + detail */}
                <div>
                  <p className={`text-[14px] font-medium transition-colors ${
                    isDone ? "text-[#5c5b57]" : isCurrent ? "text-[#1a1a1a]" : "text-[#c5c1b8]"
                  }`}>
                    {step.key === "parsing" && fileCount
                      ? step.label(fileCount)
                      : step.label()}
                  </p>
                  {isCurrent && (
                    <p className="text-[12px] text-[#9b9994] mt-0.5 animate-pulse-soft">
                      {step.detail}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Progress bar */}
        <div className="mt-6 h-1 bg-[#f0ede6] rounded-full overflow-hidden">
          <div
            className="h-full bg-[#1e2d4a] rounded-full transition-all duration-700 ease-out"
            style={{
              width: `${
                ((STEPS.findIndex((s) => s.key === currentStep)) / (STEPS.length - 1)) * 100
              }%`,
            }}
          />
        </div>
      </div>
    </div>
  );
}
