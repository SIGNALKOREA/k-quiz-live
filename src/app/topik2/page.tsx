"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import rawQuestions from "@/data/topik2.json";
import TopikPatternCard from "@/components/TopikPatternCard";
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
  PenTool,
  Shuffle,
} from "lucide-react";

const allQuestions = rawQuestions as Topik2Question[];
const ROUNDS = Array.from(new Set(allQuestions.map((q) => q.round))).sort((a, b) => a - b);

export default function Topik2HubPage() {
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
    section === "listening" ? "듣기" : section === "reading" ? "읽기" : "쓰기";
  const accent =
    section === "listening" ? "indigo" : section === "reading" ? "emerald" : "amber";

  return (
    <main className="min-h-screen bg-slate-950 text-white px-5 py-8 md:px-8 md:py-10">
      <div className="max-w-5xl mx-auto space-y-7">
        {/* 상단 네비게이션 */}
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="text-slate-400 hover:text-white flex items-center gap-2 text-sm font-semibold transition"
          >
            <ArrowLeft className="w-4 h-4" /> 메인 허브로
          </Link>
          <span className="px-3.5 py-1 rounded-full bg-indigo-500/15 border border-indigo-400/25 text-indigo-300 text-xs font-bold">
            기출 {ROUNDS.length}회분 · 총 {allQuestions.length}문제
          </span>
        </div>

        {/* 타이틀 & 세그먼트 탭 */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-5">
          <div>
            <p className="text-xs font-extrabold tracking-widest uppercase text-amber-400 mb-1.5">
              TOPIK II · 중·고급
            </p>
            <h1 className="text-3xl md:text-4xl font-black tracking-tight">
              유형별 집중 연습
            </h1>
          </div>

          <div className="inline-grid grid-cols-3 p-1.5 rounded-2xl bg-slate-900 border border-slate-800 w-full md:w-auto md:min-w-[360px]">
            <button
              onClick={() => setSection("listening")}
              className={`px-3.5 py-2.5 rounded-xl font-bold text-sm flex items-center justify-center gap-1.5 transition-all ${
                section === "listening"
                  ? "bg-indigo-500 text-white shadow-lg shadow-indigo-500/25"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <Headphones className="w-4 h-4" /> 듣기
            </button>
            <button
              onClick={() => setSection("reading")}
              className={`px-3.5 py-2.5 rounded-xl font-bold text-sm flex items-center justify-center gap-1.5 transition-all ${
                section === "reading"
                  ? "bg-emerald-500 text-slate-950 shadow-lg shadow-emerald-500/20"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <BookOpen className="w-4 h-4" /> 읽기
            </button>
            <button
              onClick={() => setSection("writing")}
              className={`px-3.5 py-2.5 rounded-xl font-bold text-sm flex items-center justify-center gap-1.5 transition-all ${
                section === "writing"
                  ? "bg-amber-500 text-slate-950 shadow-lg shadow-amber-500/20"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <PenTool className="w-4 h-4" /> 쓰기
            </button>
          </div>
        </div>

        {/* 회차 필터 & 랜덤 토글 바 */}
        <div className="p-3.5 rounded-2xl bg-slate-900/60 border border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={() => setSelectedRound("all")}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                selectedRound === "all"
                  ? "bg-white text-slate-950 shadow"
                  : "text-slate-400 hover:bg-slate-800 hover:text-white"
              }`}
            >
              전체 ({totalCount})
            </button>
            {ROUNDS.map((r) => (
              <button
                key={r}
                onClick={() => setSelectedRound(String(r))}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                  selectedRound === String(r)
                    ? "bg-indigo-500/25 text-indigo-200 border border-indigo-400/40"
                    : "text-slate-400 hover:bg-slate-800 hover:text-white"
                }`}
              >
                {r}회
              </button>
            ))}
          </div>

          <button
            onClick={() => setShuffleMode((prev) => !prev)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition ${
              shuffleMode
                ? "bg-amber-500/20 border-amber-400/50 text-amber-300"
                : "bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-600"
            }`}
          >
            {shuffleMode ? (
              <>
                <Shuffle className="w-3.5 h-3.5" /> 랜덤 섞기
              </>
            ) : (
              <>
                <ListOrdered className="w-3.5 h-3.5" /> 회차 순서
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