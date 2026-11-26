"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

export type PatternAccent = "teal" | "emerald" | "indigo" | "amber";

interface TopikPatternCardProps {
  href: string;
  badge: string;
  range: string;
  title: string;
  count: number;
  icons: string[];
  accent: PatternAccent;
}

const ACCENT_STYLES: Record<
  PatternAccent,
  {
    borderHover: string;
    glowBg: string;
    stageBg: string;
    badge: string;
    titleHover: string;
    arrowHover: string;
  }
> = {
  teal: {
    borderHover: "hover:border-teal-400/60 hover:shadow-teal-500/10",
    glowBg: "bg-teal-400/20 group-hover:bg-teal-400/35",
    stageBg: "from-teal-500/[0.12] via-slate-900/70 to-slate-950/90 border-teal-400/15",
    badge: "bg-teal-500/15 text-teal-300 border-teal-400/25",
    titleHover: "group-hover:text-teal-200",
    arrowHover: "group-hover:text-teal-300",
  },
  emerald: {
    borderHover: "hover:border-emerald-400/60 hover:shadow-emerald-500/10",
    glowBg: "bg-emerald-400/20 group-hover:bg-emerald-400/35",
    stageBg: "from-emerald-500/[0.12] via-slate-900/70 to-slate-950/90 border-emerald-400/15",
    badge: "bg-emerald-500/15 text-emerald-300 border-emerald-400/25",
    titleHover: "group-hover:text-emerald-200",
    arrowHover: "group-hover:text-emerald-300",
  },
  indigo: {
    borderHover: "hover:border-indigo-400/60 hover:shadow-indigo-500/10",
    glowBg: "bg-indigo-400/20 group-hover:bg-indigo-400/35",
    stageBg: "from-indigo-500/[0.14] via-slate-900/70 to-slate-950/90 border-indigo-400/15",
    badge: "bg-indigo-500/15 text-indigo-300 border-indigo-400/25",
    titleHover: "group-hover:text-indigo-200",
    arrowHover: "group-hover:text-indigo-300",
  },
  amber: {
    borderHover: "hover:border-amber-400/60 hover:shadow-amber-500/10",
    glowBg: "bg-amber-400/20 group-hover:bg-amber-400/35",
    stageBg: "from-amber-500/[0.13] via-slate-900/70 to-slate-950/90 border-amber-400/15",
    badge: "bg-amber-500/15 text-amber-300 border-amber-400/25",
    titleHover: "group-hover:text-amber-200",
    arrowHover: "group-hover:text-amber-300",
  },
};

export default function TopikPatternCard({
  href,
  badge,
  range,
  title,
  count,
  icons,
  accent,
}: TopikPatternCardProps) {
  const [iconIdx, setIconIdx] = useState(0);
  const style = ACCENT_STYLES[accent];
  const iconKey = icons.join("|");

  useEffect(() => {
    setIconIdx(0);
  }, [iconKey]);

  const currentSrc = icons[iconIdx];

  return (
    <Link
      href={href}
      className={`group relative overflow-hidden rounded-3xl bg-gradient-to-b from-slate-900/95 to-slate-950 border border-slate-800/90 p-4 flex flex-col justify-between gap-4 transition-all duration-300 hover:-translate-y-1.5 hover:shadow-2xl ${style.borderHover}`}
    >
      {/* 상단 메타 배지 */}
      <div className="flex items-center justify-between gap-2">
        <span
          className={`px-2.5 py-1 rounded-full border text-[11px] font-extrabold tracking-tight ${style.badge}`}
        >
          {badge}
        </span>
        <span className="text-[11px] font-bold text-slate-400">{count}문제</span>
      </div>

      {/* 중앙 투명 픽토그램 스테이지 (다크 글래스 + 화이트 실루엣) */}
      <div
        className={`relative h-28 rounded-2xl bg-gradient-to-br border flex items-center justify-center overflow-hidden px-4 ${style.stageBg}`}
      >
        {/* 배경 은은한 스포트라이트 */}
        <div
          className={`absolute w-24 h-24 rounded-full blur-2xl transition-all duration-300 pointer-events-none ${style.glowBg}`}
        />

        {currentSrc ? (
          <img
            src={currentSrc}
            alt={`${badge} - ${title}`}
            onError={() => setIconIdx((i) => i + 1)}
            className="relative z-10 max-h-14 max-w-[116px] w-auto h-auto object-contain brightness-0 invert opacity-90 group-hover:opacity-100 group-hover:scale-110 transition-all duration-300 drop-shadow-[0_2px_10px_rgba(255,255,255,0.22)]"
          />
        ) : (
          <span className="relative z-10 text-2xl font-black tracking-tight text-white/80">
            {badge}
          </span>
        )}
      </div>

      {/* 하단 타이틀 & 문항 범위 */}
      <div className="flex items-end justify-between gap-2 px-0.5">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold text-slate-500">{range}</p>
          <h2
            className={`text-sm font-bold text-slate-100 truncate mt-0.5 transition ${style.titleHover}`}
          >
            {title}
          </h2>
        </div>
        <ArrowUpRight
          className={`w-4 h-4 text-slate-600 shrink-0 transition-all duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 ${style.arrowHover}`}
        />
      </div>
    </Link>
  );
}