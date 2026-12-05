"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import {
  ArrowUpRight,
  Award,
  BookOpen,
  Check,
  Copy,
  Database,
  Dices,
  GraduationCap,
  QrCode,
  Smartphone,
  X,
  Zap,
  Waves,
} from "lucide-react";

const SIGNAL_HOMEPAGE_URL = "https://signalkorea.co.kr";

export default function HomePage() {
  const [showQrModal, setShowQrModal] = useState(false);
  const [siteUrl, setSiteUrl] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setSiteUrl(window.location.origin);
      sessionStorage.removeItem("admin_unlocked");
    }
  }, []);

  useEffect(() => {
    if (!showQrModal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowQrModal(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showQrModal]);

  const handleCopyUrl = async () => {
    if (!siteUrl) return;
    try {
      await navigator.clipboard.writeText(siteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      alert("Copy failed");
    }
  };

  return (
    <main className="relative min-h-screen bg-[#0B1222] text-white flex flex-col overflow-x-hidden">
      {/* 상단 글로우 */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 -top-36 h-[480px] flex justify-center overflow-hidden"
      >
        <div className="w-[740px] h-[360px] rounded-full bg-indigo-500/25 blur-[130px]" />
        <div className="w-[440px] h-[280px] -ml-40 rounded-full bg-teal-400/15 blur-[120px]" />
      </div>

      {/* 상단 바 */}
      <header className="relative z-20 max-w-5xl w-full mx-auto px-6 pt-6 pb-2 flex items-center justify-between gap-4">
        <a
          href={SIGNAL_HOMEPAGE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="group inline-flex items-center gap-2.5"
        >
          <div className="h-10 px-3 py-1.5 rounded-xl bg-white flex items-center justify-center shadow-md shadow-black/25 group-hover:scale-[1.03] transition">
            <img src="/logo.png" alt="SIGNAL KOREA" className="h-6 w-auto object-contain" />
          </div>
          <span className="hidden sm:inline-flex items-center gap-1 text-xs font-semibold text-slate-300 group-hover:text-white transition">
            signalkorea.co.kr
            <ArrowUpRight className="w-3.5 h-3.5 opacity-70 group-hover:opacity-100 transition" />
          </span>
        </a>

        <button
          type="button"
          onClick={() => setShowQrModal(true)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-indigo-500/25 hover:bg-indigo-500/40 active:scale-95 border border-indigo-300/50 text-xs sm:text-sm font-extrabold text-white shadow-lg shadow-indigo-950/50 backdrop-blur-md transition cursor-pointer"
        >
          <QrCode className="w-4 h-4 text-indigo-200" />
          <span>QR</span>
        </button>
      </header>

      {/* 본문 */}
      <div className="relative z-10 flex-1 flex flex-col justify-center px-6 py-9">
        <div className="max-w-5xl w-full mx-auto space-y-8">
          {/* 히어로 */}
          <section className="text-center space-y-3">
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-indigo-500/20 border border-indigo-400/35 text-[11px] font-extrabold tracking-widest uppercase text-indigo-200">
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-300 animate-pulse" />
              SIGNAL KOREA
            </div>
            <h1 className="text-4xl sm:text-5xl md:text-6xl font-black tracking-tight bg-gradient-to-b from-white via-white to-slate-300 bg-clip-text text-transparent">
              TOPIK & K-Quiz
            </h1>
          </section>

          {/* 메인 메뉴 버튼: 위(TOPIK) -> 중앙(Marble Roulette) -> 아래(Quiz 2종) */}
          <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* TOPIK I */}
            <Link
              href="/topik1"
              className="group relative rounded-3xl bg-gradient-to-br from-teal-500/25 via-slate-800/90 to-slate-900/95 hover:from-teal-500/35 hover:via-slate-800 hover:to-slate-900 border border-teal-400/45 hover:border-teal-300 p-6 flex flex-col justify-between gap-6 shadow-[0_10px_28px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.18)] hover:shadow-[0_14px_32px_rgba(20,184,166,0.22),inset_0_1px_0_rgba(255,255,255,0.25)] transition-all duration-200 hover:-translate-y-1 active:translate-y-0 active:scale-[0.985]"
            >
              <div className="flex items-center justify-between">
                <div className="w-12 h-12 rounded-2xl bg-teal-400/25 border border-teal-300/50 text-teal-200 flex items-center justify-center shadow-inner">
                  <GraduationCap className="w-6 h-6" />
                </div>
                <span className="px-3 py-1 rounded-full bg-teal-400/20 border border-teal-300/40 text-teal-100 text-[11px] font-extrabold">
                  1st Free
                </span>
              </div>
              <div className="flex items-end justify-between gap-3">
                <div>
                  <h2 className="text-2xl font-black text-white">TOPIK I</h2>
                  <p className="text-xs font-medium text-teal-100/75 mt-1">
                    Listening · Reading
                  </p>
                </div>
                <span className="w-10 h-10 rounded-full bg-teal-400 group-hover:bg-teal-300 text-slate-950 flex items-center justify-center shadow-md shadow-teal-500/30 transition shrink-0">
                  <ArrowUpRight className="w-5 h-5 stroke-[2.5] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition" />
                </span>
              </div>
            </Link>

            {/* TOPIK II */}
            <Link
              href="/topik2"
              className="group relative rounded-3xl bg-gradient-to-br from-amber-500/25 via-slate-800/90 to-slate-900/95 hover:from-amber-500/35 hover:via-slate-800 hover:to-slate-900 border border-amber-400/45 hover:border-amber-300 p-6 flex flex-col justify-between gap-6 shadow-[0_10px_28px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.18)] hover:shadow-[0_14px_32px_rgba(245,158,11,0.22),inset_0_1px_0_rgba(255,255,255,0.25)] transition-all duration-200 hover:-translate-y-1 active:translate-y-0 active:scale-[0.985]"
            >
              <div className="flex items-center justify-between">
                <div className="w-12 h-12 rounded-2xl bg-amber-400/25 border border-amber-300/50 text-amber-200 flex items-center justify-center shadow-inner">
                  <Award className="w-6 h-6" />
                </div>
                <span className="px-3 py-1 rounded-full bg-amber-400/20 border border-amber-300/40 text-amber-100 text-[11px] font-extrabold">
                  1st Free
                </span>
              </div>
              <div className="flex items-end justify-between gap-3">
                <div>
                  <h2 className="text-2xl font-black text-white">TOPIK II</h2>
                  <p className="text-xs font-medium text-amber-100/75 mt-1">
                    Listening · Reading · Writing
                  </p>
                </div>
                <span className="w-10 h-10 rounded-full bg-amber-400 group-hover:bg-amber-300 text-slate-950 flex items-center justify-center shadow-md shadow-amber-500/30 transition shrink-0">
                  <ArrowUpRight className="w-5 h-5 stroke-[2.5] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition" />
                </span>
              </div>
            </Link>

            {/* TOPIK Vocab (와이드 2칸) */}
            <Link
              href="/vocab"
              className="sm:col-span-2 group relative rounded-3xl bg-gradient-to-r from-emerald-500/25 via-teal-500/15 to-slate-800/95 hover:from-emerald-500/35 hover:via-teal-500/25 hover:to-slate-800 border border-emerald-400/45 hover:border-emerald-300 p-6 flex items-center justify-between gap-4 shadow-[0_10px_28px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.18)] hover:shadow-[0_14px_32px_rgba(16,185,129,0.22),inset_0_1px_0_rgba(255,255,255,0.25)] transition-all duration-200 hover:-translate-y-1 active:translate-y-0 active:scale-[0.99]"
            >
              <div className="flex items-center gap-4 min-w-0">
                <div className="w-12 h-12 rounded-2xl bg-emerald-400/25 border border-emerald-300/50 text-emerald-200 flex items-center justify-center shrink-0 shadow-inner">
                  <BookOpen className="w-6 h-6" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-2xl font-black text-white">TOPIK Vocab</h2>
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-400/20 border border-emerald-300/40 text-emerald-100 text-[11px] font-extrabold">
                      Level 1–6 · QR
                    </span>
                  </div>
                  <p className="text-xs font-medium text-emerald-100/75 mt-1 truncate">
                    TOPIK I · II Vocabulary Quiz
                  </p>
                </div>
              </div>
              <span className="w-10 h-10 rounded-full bg-emerald-400 group-hover:bg-emerald-300 text-slate-950 flex items-center justify-center shadow-md shadow-emerald-500/30 transition shrink-0">
                <ArrowUpRight className="w-5 h-5 stroke-[2.5] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition" />
              </span>
            </Link>

            {/* Marble Roulette (중앙 기준 · 와이드 2칸) */}
            <Link
              href="/roulette"
              className="sm:col-span-2 group relative rounded-3xl bg-gradient-to-r from-rose-500/25 via-fuchsia-500/20 to-slate-800/95 hover:from-rose-500/35 hover:via-fuchsia-500/30 hover:to-slate-800 border border-rose-400/50 hover:border-rose-300 p-6 flex items-center justify-between gap-4 shadow-[0_10px_28px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.18)] hover:shadow-[0_14px_32px_rgba(244,63,94,0.24),inset_0_1px_0_rgba(255,255,255,0.25)] transition-all duration-200 hover:-translate-y-1 active:translate-y-0 active:scale-[0.99]"
            >
              <div className="flex items-center gap-4 min-w-0">
                <div className="w-13 h-13 rounded-2xl bg-rose-400/25 border border-rose-300/50 text-rose-200 flex items-center justify-center shrink-0 shadow-inner">
                  <Dices className="w-7 h-7" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-2xl font-black text-white">Marble Roulette</h2>
                    <span className="px-2.5 py-0.5 rounded-full bg-rose-400/25 border border-rose-300/45 text-rose-100 text-[11px] font-extrabold">
                      Rank · Teams
                    </span>
                  </div>
                  <p className="text-xs font-medium text-rose-100/75 mt-1 truncate">
                    Random Picker · Team Divider
                  </p>
                </div>
              </div>

              <span className="w-10 h-10 rounded-full bg-rose-400 group-hover:bg-rose-300 text-slate-950 flex items-center justify-center shadow-md shadow-rose-500/30 transition shrink-0">
                <ArrowUpRight className="w-5 h-5 stroke-[2.5] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition" />
              </span>
            </Link>

            {/* K-Quiz (아래 좌측) */}
            <Link
              href="/kahoot"
              className="group relative rounded-3xl bg-gradient-to-br from-indigo-500/25 via-slate-800/90 to-slate-900/95 hover:from-indigo-500/35 hover:via-slate-800 hover:to-slate-900 border border-indigo-400/45 hover:border-indigo-300 p-6 flex flex-col justify-between gap-6 shadow-[0_10px_28px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.18)] hover:shadow-[0_14px_32px_rgba(99,102,241,0.26),inset_0_1px_0_rgba(255,255,255,0.25)] transition-all duration-200 hover:-translate-y-1 active:translate-y-0 active:scale-[0.985]"
            >
              <div className="flex items-center justify-between">
                <div className="w-12 h-12 rounded-2xl bg-indigo-400/25 border border-indigo-300/50 text-indigo-200 flex items-center justify-center shadow-inner">
                  <Zap className="w-6 h-6" />
                </div>
                <span className="px-3 py-1 rounded-full bg-indigo-400/20 border border-indigo-300/40 text-indigo-100 text-[11px] font-extrabold">
                  Live
                </span>
              </div>
              <div className="flex items-end justify-between gap-3">
                <div>
                  <h2 className="text-2xl font-black text-white">K-Quiz</h2>
                  <p className="text-xs font-medium text-indigo-100/75 mt-1">
                    Class Live Quiz
                  </p>
                </div>
                <span className="w-10 h-10 rounded-full bg-indigo-400 group-hover:bg-indigo-300 text-slate-950 flex items-center justify-center shadow-md shadow-indigo-500/30 transition shrink-0">
                  <ArrowUpRight className="w-5 h-5 stroke-[2.5] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition" />
                </span>
              </div>
            </Link>

            {/* Splash Quiz (아래 우측) */}
            <Link
              href="/trapdoor"
              className="group relative rounded-3xl bg-gradient-to-br from-cyan-500/25 via-slate-800/90 to-slate-900/95 hover:from-cyan-500/35 hover:via-slate-800 hover:to-slate-900 border border-cyan-400/45 hover:border-cyan-300 p-6 flex flex-col justify-between gap-6 shadow-[0_10px_28px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.18)] hover:shadow-[0_14px_32px_rgba(6,182,212,0.24),inset_0_1px_0_rgba(255,255,255,0.25)] transition-all duration-200 hover:-translate-y-1 active:translate-y-0 active:scale-[0.985]"
            >
              <div className="flex items-center justify-between">
                <div className="w-12 h-12 rounded-2xl bg-cyan-400/25 border border-cyan-300/50 text-cyan-200 flex items-center justify-center shadow-inner">
                  <Waves className="w-6 h-6" />
                </div>
                <span className="px-3 py-1 rounded-full bg-cyan-400/20 border border-cyan-300/40 text-cyan-100 text-[11px] font-extrabold">
                  A / B Drop
                </span>
              </div>
              <div className="flex items-end justify-between gap-3">
                <div>
                  <h2 className="text-2xl font-black text-white">Splash Quiz</h2>
                  <p className="text-xs font-medium text-cyan-100/75 mt-1">
                    2-Choice Trapdoor Game
                  </p>
                </div>
                <span className="w-10 h-10 rounded-full bg-cyan-400 group-hover:bg-cyan-300 text-slate-950 flex items-center justify-center shadow-md shadow-cyan-500/30 transition shrink-0">
                  <ArrowUpRight className="w-5 h-5 stroke-[2.5] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition" />
                </span>
              </div>
            </Link>
          </section>

          {/* 하단 도구 2열 */}
          <section className="grid grid-cols-2 gap-4">
            <Link
              href="/play"
              className="group rounded-2xl bg-slate-800/85 hover:bg-slate-700/90 border border-slate-600/70 hover:border-amber-300/70 px-5 py-4 flex items-center justify-between gap-3 shadow-[0_6px_18px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.12)] transition-all hover:-translate-y-0.5 active:scale-[0.985]"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-amber-400/20 border border-amber-300/40 text-amber-200 flex items-center justify-center shrink-0">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-extrabold text-sm text-white truncate">Join Quiz</h3>
                  <p className="text-[11px] text-slate-300 truncate">PIN</p>
                </div>
              </div>
              <span className="w-8 h-8 rounded-full bg-white/10 group-hover:bg-amber-400 text-slate-200 group-hover:text-slate-950 flex items-center justify-center transition shrink-0">
                <ArrowUpRight className="w-4 h-4 stroke-[2.5]" />
              </span>
            </Link>

            <Link
              href="/admin"
              className="group rounded-2xl bg-slate-800/85 hover:bg-slate-700/90 border border-slate-600/70 hover:border-slate-400 px-5 py-4 flex items-center justify-between gap-3 shadow-[0_6px_18px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.12)] transition-all hover:-translate-y-0.5 active:scale-[0.985]"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-slate-700 border border-slate-500/60 text-slate-100 flex items-center justify-center shrink-0">
                  <Database className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-extrabold text-sm text-white truncate">Admin</h3>
                  <p className="text-[11px] text-slate-300 truncate">DB · Users</p>
                </div>
              </div>
              <span className="w-8 h-8 rounded-full bg-white/10 group-hover:bg-white text-slate-200 group-hover:text-slate-950 flex items-center justify-center transition shrink-0">
                <ArrowUpRight className="w-4 h-4 stroke-[2.5]" />
              </span>
            </Link>
          </section>
        </div>
      </div>

      {/* 푸터 */}
      <footer className="relative z-10 max-w-5xl w-full mx-auto px-6 py-5 border-t border-white/10 flex items-center justify-between gap-2 text-xs text-slate-400">
        <span>© 2026 SIGNAL KOREA</span>
        <a
          href={SIGNAL_HOMEPAGE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 hover:text-white transition"
        >
          signalkorea.co.kr
          <ArrowUpRight className="w-3.5 h-3.5" />
        </a>
      </footer>

      {/* QR 모달 */}
      {showQrModal && (
        <div
          onClick={() => setShowQrModal(false)}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-sm bg-[#0E1525] border border-white/15 rounded-3xl p-7 text-center space-y-5 shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setShowQrModal(false)}
              aria-label="Close"
              className="absolute top-4 right-4 p-2 rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="space-y-2 pt-1">
              <div className="inline-flex items-center justify-center px-3 py-1 rounded-xl bg-white mx-auto">
                <img src="/logo.png" alt="SIGNAL KOREA" className="h-5 w-auto object-contain" />
              </div>
              <h2 className="text-xl font-black text-white">Scan QR</h2>
            </div>

            <div className="bg-white p-5 rounded-3xl inline-flex items-center justify-center">
              {siteUrl ? (
                <QRCodeSVG value={siteUrl} size={240} level="M" className="w-56 h-56" />
              ) : (
                <div className="w-56 h-56 flex items-center justify-center text-slate-400 text-sm">
                  ...
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 p-2 rounded-2xl bg-black/40 border border-white/15">
              <span className="flex-1 text-xs font-mono text-slate-200 truncate px-2 text-left">
                {siteUrl}
              </span>
              <button
                type="button"
                onClick={handleCopyUrl}
                className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1 shrink-0 cursor-pointer ${
                  copied ? "bg-emerald-500 text-slate-950" : "bg-indigo-500 hover:bg-indigo-400 text-white"
                }`}
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? "Copied" : "Copy"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}