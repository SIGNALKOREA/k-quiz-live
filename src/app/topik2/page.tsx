"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import rawQuestions from "@/data/topik2.json";
import TopikPatternCard from "@/components/TopikPatternCard";
import { useAccess } from "@/components/AccessGuard";
import {
  TOPIK2_LISTENING_PATTERNS,
  TOPIK2_READING_PATTERNS,
  TOPIK2_WRITING_PATTERNS,
  Topik2Question,
  Topik2Section,
} from "@/types/topik2";
import {
  ArrowLeft,
  BookOpen,
  Headphones,
  ListOrdered,
  Lock,
  PenTool,
  Shuffle,
  Sparkles,
} from "lucide-react";

const allQuestions = rawQuestions as Topik2Question[];
const ROUNDS = Array.from(new Set(allQuestions.map((q) => q.round))).sort((a, b) => a - b);
const FREE_ROUND = ROUNDS[0] ?? null;

export default function Topik2HubPage() {
  const { hasAccess, openAuthModal } = useAccess();
  const [section, setSection] = useState<Topik2Section>("listening");
  const [selectedRound, setSelectedRound] = useState<string>("all");
  const [shuffleMode, setShuffleMode] = useState<boolean>(false);

  const patterns =
    section === "listening"
      ? TOPIK2_LISTENING_PATTERNS
      : section === "reading"
      ? TOPIK2_READING_PATTERNS
      : TOPIK2_WRITING_PATTERNS;

  const countByPattern = useMemo(() => {
    const map: Record<number, number> = {};
    allQuestions.forEach((q) => {
      if (q.section !== section) return;
      if (selectedRound !== "all" && q.round !== Number(selectedRound)) return;
      map[q.pattern] = (map[q.pattern] || 0) + 1;
    });
    return map;
  }, [section, selectedRound]);

  const totalCount = Object.values(countByPattern).reduce((a, b) => a + b, 0);

  const sectionLabel =
    section === "listening" ? "Listening" : section === "reading" ? "Reading" : "Writing";
  const accent =
    section === "listening" ? "indigo" : section === "reading" ? "emerald" : "amber";

  return (
    <main className="min-h-screen bg-[#070B14] text-white px-5 py-7 md:px-8 md:py-9">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* 상단 네비게이션 */}
        <div className="flex items-center justify-between gap-3">
          <Link
            href="/"
            className="px-3 py-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.1] border border-white/10 text-slate-300 hover:text-white flex items-center gap-1.5 text-xs font-bold transition"
          >
            <ArrowLeft className="w-4 h-4" /> Main
          </Link>
          <span className="px-3 py-1 rounded-full bg-amber-500/15 border border-amber-400/25 text-amber-300 text-xs font-bold">
            {ROUNDS.length} Rounds · {allQuestions.length} Q
          </span>
        </div>

        {/* 타이틀 & 영역 탭 */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <h1 className="text-3xl md:text-4xl font-black tracking-tight">TOPIK II</h1>

          <div className="inline-grid grid-cols-3 p-1.5 rounded-2xl bg-slate-900 border border-slate-800 w-full md:w-auto md:min-w-[360px]">
            <button
              type="button"
              onClick={() => setSection("listening")}
              className={`px-3.5 py-2.5 rounded-xl font-bold text-sm flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                section === "listening"
                  ? "bg-indigo-500 text-white shadow-lg shadow-indigo-500/25"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <Headphones className="w-4 h-4" /> Listening
            </button>
            <button
              type="button"
              onClick={() => setSection("reading")}
              className={`px-3.5 py-2.5 rounded-xl font-bold text-sm flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                section === "reading"
                  ? "bg-emerald-500 text-slate-950 shadow-lg shadow-emerald-500/20"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <BookOpen className="w-4 h-4" /> Reading
            </button>
            <button
              type="button"
              onClick={() => setSection("writing")}
              className={`px-3.5 py-2.5 rounded-xl font-bold text-sm flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                section === "writing"
                  ? "bg-amber-500 text-slate-950 shadow-lg shadow-amber-500/20"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <PenTool className="w-4 h-4" /> Writing
            </button>
          </div>
        </div>

        {/* 회차 필터 & 순서 토글 */}
        <div className="p-3 rounded-2xl bg-slate-900/60 border border-slate-800/80 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {hasAccess && (
              <button
                type="button"
                onClick={() => setSelectedRound("all")}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                  selectedRound === "all"
                    ? "bg-white text-slate-950 shadow"
                    : "text-slate-400 hover:bg-slate-800 hover:text-white"
                }`}
              >
                All ({totalCount})
              </button>
            )}

            {ROUNDS.map((r) => {
              const isFree = r === FREE_ROUND;
              const locked = !hasAccess && !isFree;
              const active =
                selectedRound === String(r) || (!hasAccess && selectedRound === "all" && isFree);

              return (
                <button
                  key={r}
                  type="button"
                  onClick={() => {
                    if (locked) {
                      openAuthModal();
                    } else {
                      setSelectedRound(String(r));
                    }
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1 transition cursor-pointer ${
                    locked
                      ? "bg-slate-950/70 border border-slate-800 text-slate-500 hover:border-indigo-400/50 hover:text-indigo-300"
                      : active
                      ? "bg-indigo-500/25 text-indigo-200 border border-indigo-400/40"
                      : "text-slate-400 hover:bg-slate-800 hover:text-white"
                  }`}
                >
                  {locked && <Lock className="w-3 h-3" />}
                  {!hasAccess && isFree && <Sparkles className="w-3 h-3 text-emerald-300" />}
                  <span>R{r}</span>
                  {!hasAccess && isFree && (
                    <span className="text-[10px] text-emerald-300 ml-0.5">Free</span>
                  )}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setShuffleMode((prev) => !prev)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition cursor-pointer ${
              shuffleMode
                ? "bg-amber-500/20 border-amber-400/50 text-amber-300"
                : "bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-600"
            }`}
          >
            {shuffleMode ? (
              <>
                <Shuffle className="w-3.5 h-3.5" /> Random
              </>
            ) : (
              <>
                <ListOrdered className="w-3.5 h-3.5" /> Order
              </>
            )}
          </button>
        </div>

        {/* 유형 카드 그리드 */}
        <div
          className={`grid gap-4 md:gap-5 ${
            section === "writing"
              ? "grid-cols-1 sm:grid-cols-3"
              : "grid-cols-2 md:grid-cols-4"
          }`}
        >
          {patterns.map((p) => {
            const cnt = countByPattern[p.pattern] || 0;
            const query = new URLSearchParams();
            if (selectedRound !== "all") query.set("round", selectedRound);
            if (shuffleMode) query.set("shuffle", "1");
            const href = `/topik2/${section}/${p.pattern}${
              query.toString() ? `?${query.toString()}` : ""
            }`;

            return (
              <TopikPatternCard
                key={`${section}-${p.pattern}`}
                href={href}
                badge={`${sectionLabel} ${p.pattern}`}
                range={p.badge}
                title={p.title}
                count={cnt}
                icons={p.icons}
                accent={accent}
              />
            );
          })}
        </div>
      </div>
    </main>
  );
}