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
  GraduationCap,
  QrCode,
  Smartphone,
  X,
  Zap,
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
    <main className="relative min-h-screen bg-[#070B14] text-white flex flex-col overflow-x-hidden">
      {/* 상단 은은한 글로우 */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 -top-40 h-[460px] flex justify-center overflow-hidden"
      >
        <div className="w-[700px] h-[340px] rounded-full bg-indigo-600/20 blur-[130px]" />
        <div className="w-[400px] h-[260px] -ml-40 rounded-full bg-teal-500/10 blur-[120px]" />
      </div>

      {/* 상단 바 */}
      <header className="relative z-20 max-w-5xl w-full mx-auto px-6 pt-6 pb-2 flex items-center justify-between gap-4">
        <a
          href={SIGNAL_HOMEPAGE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="group inline-flex items-center gap-2.5"
        >
          <div className="h-10 px-3 py-1.5 rounded-xl bg-white/95 flex items-center justify-center shadow-md shadow-black/20 group-hover:scale-[1.02] transition">
            <img src="/logo.png" alt="SIGNAL KOREA" className="h-6 w-auto object-contain" />
          </div>
          <span className="hidden sm:inline-flex items-center gap-1 text-xs font-semibold text-slate-400 group-hover:text-white transition">
            signalkorea.co.kr
            <ArrowUpRight className="w-3.5 h-3.5 opacity-60 group-hover:opacity-100 transition" />
          </span>
        </a>

        <button
          type="button"
          onClick={() => setShowQrModal(true)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 hover:border-indigo-400/60 text-xs sm:text-sm font-bold text-white backdrop-blur-md transition cursor-pointer"
        >
          <QrCode className="w-4 h-4 text-indigo-300" />
          <span>QR</span>
        </button>
      </header>

      {/* 본문 */}
      <div className="relative z-10 flex-1 flex flex-col justify-center px-6 py-10">
        <div className="max-w-5xl w-full mx-auto space-y-10">
          {/* 심플 히어로 */}
          <section className="text-center space-y-3">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.05] border border-white/10 text-[11px] font-bold tracking-widest uppercase text-indigo-300">
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-pulse" />
              SIGNAL KOREA
            </div>
            <h1 className="text-4xl sm:text-5xl md:text-6xl font-black tracking-tight bg-gradient-to-b from-white via-white to-slate-400 bg-clip-text text-transparent">
              TOPIK & K-Quiz
            </h1>
          </section>

          {/* 2x2 메인 카드 */}
          <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Link
              href="/topik1"
              className="group rounded-3xl bg-white/[0.03] hover:bg-white/[0.07] border border-white/10 hover:border-teal-400/60 p-6 flex flex-col justify-between gap-6 transition-all duration-200 hover:-translate-y-0.5"
            >
              <div className="flex items-center justify-between">
                <div className="w-12 h-12 rounded-2xl bg-teal-500/15 border border-teal-400/25 text-teal-300 flex items-center justify-center">
                  <GraduationCap className="w-6 h-6" />
                </div>
                <span className="px-2.5 py-1 rounded-full bg-teal-500/15 text-teal-300 text-[11px] font-bold">
                  1st Free
                </span>
              </div>
              <div className="flex items-end justify-between gap-3">
                <div>
                  <h2 className="text-2xl font-black text-white group-hover:text-teal-200 transition">
                    TOPIK I
                  </h2>
                  <p className="text-xs text-slate-400 mt-1">Listening · Reading</p>
                </div>
                <ArrowUpRight className="w-5 h-5 text-teal-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition" />
              </div>
            </Link>

            <Link
              href="/topik2"
              className="group rounded-3xl bg-white/[0.03] hover:bg-white/[0.07] border border-white/10 hover:border-amber-400/60 p-6 flex flex-col justify-between gap-6 transition-all duration-200 hover:-translate-y-0.5"
            >
              <div className="flex items-center justify-between">
                <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-400/25 text-amber-300 flex items-center justify-center">
                  <Award className="w-6 h-6" />
                </div>
                <span className="px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-300 text-[11px] font-bold">
                  1st Free
                </span>
              </div>
              <div className="flex items-end justify-between gap-3">
                <div>
                  <h2 className="text-2xl font-black text-white group-hover:text-amber-200 transition">
                    TOPIK II
                  </h2>
                  <p className="text-xs text-slate-400 mt-1">Listening · Reading · Writing</p>
                </div>
                <ArrowUpRight className="w-5 h-5 text-amber-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition" />
              </div>
            </Link>

            <Link
              href="/vocab"
              className="group rounded-3xl bg-white/[0.03] hover:bg-white/[0.07] border border-white/10 hover:border-emerald-400/60 p-6 flex flex-col justify-between gap-6 transition-all duration-200 hover:-translate-y-0.5"
            >
              <div className="flex items-center justify-between">
                <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-400/25 text-emerald-300 flex items-center justify-center">
                  <BookOpen className="w-6 h-6" />
                </div>
                <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300 text-[11px] font-bold">
                  Auto · 10 Q
                </span>
              </div>
              <div className="flex items-end justify-between gap-3">
                <div>
                  <h2 className="text-2xl font-black text-white group-hover:text-emerald-200 transition">
                    TOPIK Vocab
                  </h2>
                  <p className="text-xs text-slate-400 mt-1">TOPIK I · II</p>
                </div>
                <ArrowUpRight className="w-5 h-5 text-emerald-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition" />
              </div>
            </Link>

            <Link
              href="/kahoot"
              className="group rounded-3xl bg-white/[0.03] hover:bg-white/[0.07] border border-white/10 hover:border-indigo-400/60 p-6 flex flex-col justify-between gap-6 transition-all duration-200 hover:-translate-y-0.5"
            >
              <div className="flex items-center justify-between">
                <div className="w-12 h-12 rounded-2xl bg-indigo-500/15 border border-indigo-400/25 text-indigo-300 flex items-center justify-center">
                  <Zap className="w-6 h-6" />
                </div>
                <span className="px-2.5 py-1 rounded-full bg-indigo-500/15 text-indigo-300 text-[11px] font-bold">
                  Live
                </span>
              </div>
              <div className="flex items-end justify-between gap-3">
                <div>
                  <h2 className="text-2xl font-black text-white group-hover:text-indigo-200 transition">
                    K-Quiz
                  </h2>
                  <p className="text-xs text-slate-400 mt-1">Class Live Quiz</p>
                </div>
                <ArrowUpRight className="w-5 h-5 text-indigo-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition" />
              </div>
            </Link>
          </section>

          {/* 하단 도구 2열 */}
          <section className="grid grid-cols-2 gap-4">
            <Link
              href="/play"
              className="group rounded-2xl bg-white/[0.02] hover:bg-white/[0.06] border border-white/[0.08] px-5 py-4 flex items-center justify-between gap-3 transition"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-300 flex items-center justify-center shrink-0">
                  <Smartphone className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-bold text-sm text-white truncate">Join Quiz</h3>
                  <p className="text-[11px] text-slate-500 truncate">PIN</p>
                </div>
              </div>
              <ArrowUpRight className="w-4 h-4 text-slate-500 group-hover:text-white shrink-0" />
            </Link>

            <Link
              href="/admin"
              className="group rounded-2xl bg-white/[0.02] hover:bg-white/[0.06] border border-white/[0.08] px-5 py-4 flex items-center justify-between gap-3 transition"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-slate-800 text-slate-300 flex items-center justify-center shrink-0">
                  <Database className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-bold text-sm text-white truncate">Admin</h3>
                  <p className="text-[11px] text-slate-500 truncate">DB · Users</p>
                </div>
              </div>
              <ArrowUpRight className="w-4 h-4 text-slate-500 group-hover:text-white shrink-0" />
            </Link>
          </section>
        </div>
      </div>

      {/* 푸터 */}
      <footer className="relative z-10 max-w-5xl w-full mx-auto px-6 py-5 border-t border-white/[0.06] flex items-center justify-between gap-2 text-xs text-slate-500">
        <span>© 2026 SIGNAL KOREA</span>
        <a
          href={SIGNAL_HOMEPAGE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 hover:text-slate-200 transition"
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
              className="absolute top-4 right-4 p-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-slate-300 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="space-y-2 pt-1">
              <div className="inline-flex items-center justify-center px-3 py-1 rounded-xl bg-white/95 mx-auto">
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

            <div className="flex items-center gap-2 p-2 rounded-2xl bg-black/40 border border-white/10">
              <span className="flex-1 text-xs font-mono text-slate-300 truncate px-2 text-left">
                {siteUrl}
              </span>
              <button
                type="button"
                onClick={handleCopyUrl}
                className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1 shrink-0 cursor-pointer ${
                  copied ? "bg-emerald-600 text-white" : "bg-indigo-600 hover:bg-indigo-500 text-white"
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