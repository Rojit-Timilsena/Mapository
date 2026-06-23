"use client";

import { useRouter } from "next/navigation";

const EXAMPLES = [
  {
    owner: "vercel",
    repo: "next.js",
    label: "Next.js",
    description: "The React framework",
    icon: "▲",
  },
  {
    owner: "fastapi",
    repo: "fastapi",
    label: "FastAPI",
    description: "Python web framework",
    icon: "⬡",
  },
  {
    owner: "facebook",
    repo: "react",
    label: "React",
    description: "A UI library",
    icon: "⚛",
  },
];

export default function ExampleRepos() {
  const router = useRouter();

  return (
    <div className="space-y-4">
      <p className="text-[11px] font-medium text-[#9b9994] uppercase tracking-[0.12em]">
        Try an example
      </p>
      <div className="flex gap-3 justify-center flex-wrap">
        {EXAMPLES.map((ex, i) => (
          <button
            key={ex.repo}
            onClick={() =>
              router.push(
                `/analyze?url=${encodeURIComponent(
                  `https://github.com/${ex.owner}/${ex.repo}`
                )}`
              )
            }
            className="group relative px-5 py-4 bg-white border border-[#e8e5df] rounded-2xl text-left
                       hover:-translate-y-0.5 hover:shadow-[0_8px_30px_rgba(0,0,0,0.08)]
                       hover:border-[#d0ccc4] transition-all duration-300"
            style={{ animationDelay: `${0.5 + i * 0.1}s` }}
          >
            <div className="flex items-center gap-2.5">
              <span className="text-[18px]">{ex.icon}</span>
              <div>
                <div className="text-[15px] font-semibold text-[#1a1a1a] group-hover:text-[#1e2d4a] transition-colors">
                  {ex.label}
                </div>
                <div className="text-[12px] text-[#9b9994] font-mono">
                  {ex.owner}/{ex.repo}
                </div>
              </div>
            </div>

            {/* Subtle bottom accent that appears on hover */}
            <div className="absolute bottom-0 left-4 right-4 h-[2px] bg-[#1e2d4a] scale-x-0 group-hover:scale-x-100 transition-transform duration-400 rounded-full" />
          </button>
        ))}
      </div>
    </div>
  );
}
