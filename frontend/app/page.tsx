"use client";

import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import ExampleRepos from "@/components/ExampleRepos";

export default function LandingPage() {
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  function normalizeGithubUrl(input: string): string | null {
    const trimmed = input.trim();
    if (!trimmed) return null;
    if (trimmed.includes("github.com/")) return trimmed;
    if (/^[\w.-]+\/[\w.-]+$/.test(trimmed)) {
      return `https://github.com/${trimmed}`;
    }
    return null;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    const normalized = normalizeGithubUrl(url);
    if (!normalized) {
      setError("Enter a valid GitHub URL or owner/repo (e.g. vercel/next.js)");
      return;
    }

    setLoading(true);

    try {
      const res = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"}/analyze`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ github_url: normalized }),
        }
      );
      if (!res.ok) {
        const err = await res.json();
        setError(err.detail || "Failed to analyze this repository.");
        setLoading(false);
        return;
      }
    } catch {
      setError("Could not connect to the backend. Is it running?");
      setLoading(false);
      return;
    }

    router.push(`/analyze?url=${encodeURIComponent(normalized)}`);
  }

  return (
    <main className="min-h-screen flex flex-col items-center justify-center px-6 relative overflow-hidden">
      {/* Background atmosphere */}
      <div className="absolute inset-0 -z-10">
        {/* Subtle radial glow */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[600px] bg-[#f0ede6] rounded-full blur-3xl opacity-50" />
        {/* Dot grid */}
        <div className="dot-grid absolute inset-0" />
      </div>

      <div className="max-w-2xl w-full text-center">
        {/* Hero text — staggered entrance */}
        <div className="space-y-5 mb-14">
          <h1 className="font-serif text-[52px] font-semibold leading-[1.15] tracking-[-0.015em] text-[#1a1a1a] animate-fade-up">
            Understand any
            <br />
            <span className="italic text-[#1e2d4a]">codebase</span>, instantly
          </h1>
          <p className="text-[17px] text-[#5c5b57] max-w-sm mx-auto animate-fade-up delay-100 leading-relaxed">
            Paste a GitHub URL. See how it works.
          </p>
        </div>

        {/* Input — framed, refined */}
        <form onSubmit={handleSubmit} className="space-y-4 animate-fade-up delay-200">
          <div
            className={`
              relative rounded-2xl transition-all duration-300
              ${focused
                ? "shadow-[0_0_0_3px_rgba(30,45,74,0.08),0_4px_24px_rgba(0,0,0,0.06)]"
                : "shadow-[0_2px_8px_rgba(0,0,0,0.04)]"
              }
            `}
          >
            {/* Decorative bracket */}
            <div className="absolute left-5 top-1/2 -translate-y-1/2 text-[#c5c1b8] select-none pointer-events-none font-mono text-[20px]">
              &#123;
            </div>

            <input
              ref={inputRef}
              type="text"
              value={url}
              onChange={(e) => {
                setUrl(e.target.value);
                setError("");
              }}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              placeholder="github.com/vercel/next.js"
              className="w-full h-[58px] pl-12 pr-16 text-[15px] bg-white border border-[#e8e5df] rounded-2xl
                         placeholder:text-[#b5b1a9] font-mono
                         focus:outline-none transition-all duration-300"
              autoFocus
            />

            {/* Decorative bracket */}
            <div className="absolute right-5 top-1/2 -translate-y-1/2 text-[#c5c1b8] select-none pointer-events-none font-mono text-[20px]">
              &#125;
            </div>
          </div>

          {/* Error */}
          {error && (
            <div className="animate-fade-in text-[13px] text-[#b8453a] bg-[#fdf5f4] border border-[#f5d6d4] rounded-xl px-4 py-2.5 text-left">
              {error}
            </div>
          )}

          {/* Submit button */}
          <button
            type="submit"
            disabled={loading || !url.trim()}
            className="group relative inline-flex items-center gap-2.5 h-[50px] px-9
                       bg-[#1e2d4a] text-white text-[15px] font-medium rounded-2xl
                       hover:bg-[#2d4170] disabled:opacity-30 disabled:cursor-not-allowed
                       transition-all duration-300 overflow-hidden"
          >
            <span className="relative z-10 flex items-center gap-2.5">
              {loading ? (
                <>
                  <Spinner />
                  Reading...
                </>
              ) : (
                <>
                  Analyze
                  <svg className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <polyline points="9 18 15 12 9 6" />
                  </svg>
                </>
              )}
            </span>
            {/* Subtle hover shimmer */}
            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-700" />
          </button>

          {/* Keyboard hint */}
          <p className="text-[12px] text-[#b5b1a9] animate-fade-in delay-500">
            Press <kbd className="px-1.5 py-0.5 text-[11px] bg-[#e8e5df] rounded font-mono text-[#5c5b57]">Enter</kbd> to analyze
          </p>
        </form>

        {/* Examples */}
        <div className="mt-16 animate-fade-up delay-400">
          <ExampleRepos />
        </div>
      </div>

      {/* Footer */}
      <footer className="absolute bottom-8 text-[12px] text-[#b5b1a9] animate-fade-in delay-700">
        No authentication required &middot; Built for clarity
      </footer>
    </main>
  );
}

function Spinner() {
  return (
    <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
    </svg>
  );
}
