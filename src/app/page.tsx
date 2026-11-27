"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import {
  ArrowUpRight,
  Award,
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
      // 첫 화면으로 돌아오면 관리자 자동 통과 상태 초기화
      sessionStorage.removeItem("admin_unlocked");
    }
  }, []);

  // ESC 키로 QR 팝업 닫기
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
      alert("주소 복사에 실패했습니다.");
    }
  };

  return (
    <main className="relative min-h-screen bg-[#070B14] text-white flex flex-col overflow-x-hidden">
      {/* 은은한 상단 오로라 배경 글로우 */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 -top-40 h-[480px] flex justify-center overflow-hidden"
      >
        <div className="w-[720px] h-[360px] rounded-full bg-indigo-600/20 blur-[130px]" />
        <div className="w-[420px] h-[280px] -ml-40 rounded-full bg-teal-500/10 blur-[120px]" />
      </div>

      {/* 미니멀 상단 바: 좌측 로고(1곳) · 우측 QR 버튼(1곳) */}
      <header className="relative z-20 max-w-6xl w-full mx-auto px-6 pt-6 pb-2 flex items-center justify-between gap-4">
        <a
          href={SIGNAL_HOMEPAGE_URL}
          target="_blank"
          rel="noopener noreferrer"
          title="SIGNAL KOREA 공식 홈페이지"
          className="group inline-flex items-center gap-2.5"
        >
          {/* 로고가 흰색 글씨라면 아래 bg-white/95 px-3 py-1.5 rounded-xl 클래스를 지우면 투명 배경으로 표시됩니다 */}
          <div className="h-10 px-3 py-1.5 rounded-xl bg-white/95 flex items-center justify-center shadow-md shadow-black/20 group-hover:scale-[1.02] transition">
            <img
              src="/logo.png"
              alt="SIGNAL KOREA"
              className="h-6 w-auto object-contain"
            />
          </div>
          <span className="hidden sm:inline-flex items-center gap-1 text-xs font-semibold text-slate-400 group-hover:text-white transition">
            signalkorea.co.kr
            <ArrowUpRight className="w-3.5 h-3.5 opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition" />
          </span>
        </a>

        <button
          type="button"
          onClick={() => setShowQrModal(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 hover:border-indigo-400/60 text-xs sm:text-sm font-bold text-white backdrop-blur-md shadow-lg transition cursor-pointer"
        >
          <QrCode className="w-4 h-4 text-indigo-300" />
          <span>학생 접속 QR</span>
        </button>
      </header>

      {/* 메인 콘텐츠 */}
      <div className="relative z-10 flex-1 flex flex-col justify-center px-6 py-10 md:py-14">
        <div className="max-w-6xl w-full mx-auto space-y-12">
          {/* 히어로 타이틀 */}
          <section className="text-center space-y-4">
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-white/[0.05] border border-white/10 text-[11px] font-bold tracking-widest uppercase text-indigo-300">
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-pulse" />
              SIGNAL KOREAN LEARNING PLATFORM
            </div>

            <h1 className="text-4xl sm:text-5xl md:text-6xl font-black tracking-tight bg-gradient-to-b from-white via-white to-slate-400 bg-clip-text text-transparent">
              TOPIK & K-Quiz
            </h1>

            <p className="text-slate-400 text-sm md:text-base max-w-lg mx-auto leading-relaxed">
              TOPIK I·II 기출 유형별 집중 훈련부터 실시간 교실 스피드 퀴즈까지,
              한 번의 클릭으로 바로 시작하세요.
            </p>
          </section>

          {/* 메인 프로그램 3열 카드 (TOPIK I → TOPIK II → 카훗) */}
          <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* 카드 1: TOPIK I 기출 문제 */}
            <Link
              href="/topik1"
              className="group relative rounded-3xl bg-white/[0.03] hover:bg-white/[0.06] border border-white/10 hover:border-teal-400/60 p-7 flex flex-col justify-between gap-8 backdrop-blur-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-2xl hover:shadow-teal-500/10"
            >
              <div className="space-y-5">
                <div className="flex items-center justify-between">
                  <div className="w-12 h-12 rounded-2xl bg-teal-500/15 border border-teal-400/25 text-teal-300 flex items-center justify-center group-hover:scale-105 transition">
                    <GraduationCap className="w-6 h-6" />
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-teal-500/15 text-teal-300 text-[11px] font-bold">
                    초급 · 560문제
                  </span>
                </div>

                <div className="space-y-2">
                  <h2 className="text-2xl font-extrabold tracking-tight text-white group-hover:text-teal-200 transition">
                    TOPIK I 기출 문제
                  </h2>
                  <p className="text-sm text-slate-400 leading-relaxed">
                    듣기·읽기 16개 유형별 기출 문제를 음원, 대본, 7개국어 해설과 함께 학습합니다.
                  </p>
                </div>
              </div>

              <div className="pt-4 border-t border-white/[0.08] flex items-center justify-between text-sm font-bold text-teal-300">
                <span>유형 선택하고 풀기</span>
                <ArrowUpRight className="w-5 h-5 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
              </div>
            </Link>

            {/* 카드 2: TOPIK II 기출 문제 */}
            <Link
              href="/topik2"
              className="group relative rounded-3xl bg-white/[0.03] hover:bg-white/[0.06] border border-white/10 hover:border-amber-400/60 p-7 flex flex-col justify-between gap-8 backdrop-blur-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-2xl hover:shadow-amber-500/10"
            >
              <div className="space-y-5">
                <div className="flex items-center justify-between">
                  <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-400/25 text-amber-300 flex items-center justify-center group-hover:scale-105 transition">
                    <Award className="w-6 h-6" />
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-300 text-[11px] font-bold">
                    중·고급 · 832문제
                  </span>
                </div>

                <div className="space-y-2">
                  <h2 className="text-2xl font-extrabold tracking-tight text-white group-hover:text-amber-200 transition">
                    TOPIK II 기출 문제
                  </h2>
                  <p className="text-sm text-slate-400 leading-relaxed">
                    듣기·읽기·쓰기 19개 유형별 기출과 밑줄 강조, 글자 수 카운터, 모범답안을 제공합니다.
                  </p>
                </div>
              </div>

              <div className="pt-4 border-t border-white/[0.08] flex items-center justify-between text-sm font-bold text-amber-300">
                <span>유형 선택하고 풀기</span>
                <ArrowUpRight className="w-5 h-5 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
              </div>
            </Link>

            {/* 카드 3: 카훗 스피드 퀴즈 */}
            <Link
              href="/kahoot"
              className="group relative rounded-3xl bg-white/[0.03] hover:bg-white/[0.06] border border-white/10 hover:border-indigo-400/60 p-7 flex flex-col justify-between gap-8 backdrop-blur-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-2xl hover:shadow-indigo-500/10"
            >
              <div className="space-y-5">
                <div className="flex items-center justify-between">
                  <div className="w-12 h-12 rounded-2xl bg-indigo-500/15 border border-indigo-400/25 text-indigo-300 flex items-center justify-center group-hover:scale-105 transition">
                    <Zap className="w-6 h-6" />
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-indigo-500/15 text-indigo-300 text-[11px] font-bold">
                    실시간 퀴즈
                  </span>
                </div>

                <div className="space-y-2">
                  <h2 className="text-2xl font-extrabold tracking-tight text-white group-hover:text-indigo-200 transition">
                    카훗 스피드 퀴즈
                  </h2>
                  <p className="text-sm text-slate-400 leading-relaxed">
                    급수·단원별 단어와 문법을 QR 코드로 열고 실시간 점수 대결을 진행합니다.
                  </p>
                </div>
              </div>

              <div className="pt-4 border-t border-white/[0.08] flex items-center justify-between text-sm font-bold text-indigo-300">
                <span>단원 선택하고 시작</span>
                <ArrowUpRight className="w-5 h-5 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
              </div>
            </Link>
          </section>

          {/* 하단 빠른 도구 2열 */}
          <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Link
              href="/play"
              className="group rounded-2xl bg-white/[0.02] hover:bg-white/[0.05] border border-white/[0.08] hover:border-white/20 transition px-5 py-4 flex items-center justify-between gap-4"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-300 flex items-center justify-center shrink-0">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-bold text-sm text-white">학생 퀴즈 입장</h3>
                  <p className="text-xs text-slate-500 truncate">
                    6자리 PIN 번호로 실시간 퀴즈 방 참여
                  </p>
                </div>
              </div>
              <ArrowUpRight className="w-4 h-4 text-slate-500 group-hover:text-white transition shrink-0" />
            </Link>

            <Link
              href="/admin"
              className="group rounded-2xl bg-white/[0.02] hover:bg-white/[0.05] border border-white/[0.08] hover:border-white/20 transition px-5 py-4 flex items-center justify-between gap-4"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-slate-800 text-slate-300 flex items-center justify-center shrink-0">
                  <Database className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-bold text-sm text-white">교사용 DB · 회원 관리</h3>
                  <p className="text-xs text-slate-500 truncate">
                    단원·문제 편집 및 이용자 승인·기간 설정
                  </p>
                </div>
              </div>
              <ArrowUpRight className="w-4 h-4 text-slate-500 group-hover:text-white transition shrink-0" />
            </Link>
          </section>
        </div>
      </div>

      {/* 미니멀 푸터 */}
      <footer className="relative z-10 max-w-6xl w-full mx-auto px-6 py-6 border-t border-white/[0.06] flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
        <span>© 2026 SIGNAL KOREA. All rights reserved.</span>
        <a
          href={SIGNAL_HOMEPAGE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 hover:text-slate-200 transition"
        >
          Made by 시그널 (signalkorea.co.kr)
          <ArrowUpRight className="w-3.5 h-3.5" />
        </a>
      </footer>

      {/* 대형 QR 코드 팝업 모달 */}
      {showQrModal && (
        <div
          onClick={() => setShowQrModal(false)}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-md bg-[#0E1525] border border-white/15 rounded-3xl p-7 md:p-8 text-center space-y-6 shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setShowQrModal(false)}
              aria-label="닫기"
              className="absolute top-4 right-4 p-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-slate-300 hover:text-white transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="space-y-2 pt-1">
              <div className="inline-flex items-center justify-center px-3 py-1 rounded-xl bg-white/95 mx-auto">
                <img
                  src="/logo.png"
                  alt="SIGNAL KOREA"
                  className="h-5 w-auto object-contain"
                />
              </div>
              <h2 className="text-2xl font-black text-white pt-1">
                카메라로 스캔해서 접속하세요
              </h2>
              <p className="text-xs text-slate-400">
                학생들이 TOPIK & K-Quiz 메인 화면으로 바로 입장합니다.
              </p>
            </div>

            {/* 대형 고대비 QR 박스 */}
            <div className="bg-white p-6 rounded-3xl inline-flex items-center justify-center shadow-inner">
              {siteUrl ? (
                <QRCodeSVG
                  value={siteUrl}
                  size={280}
                  level="M"
                  className="w-60 h-60 sm:w-72 sm:h-72"
                />
              ) : (
                <div className="w-60 h-60 sm:w-72 sm:h-72 flex items-center justify-center text-slate-400 text-sm">
                  QR 생성 중...
                </div>
              )}
            </div>

            {/* URL 표시 & 복사 버튼 */}
            <div className="flex items-center gap-2 p-2 rounded-2xl bg-black/40 border border-white/10">
              <span className="flex-1 text-xs font-mono text-slate-300 truncate px-2 text-left">
                {siteUrl}
              </span>
              <button
                type="button"
                onClick={handleCopyUrl}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0 transition cursor-pointer ${
                  copied
                    ? "bg-emerald-600 text-white"
                    : "bg-indigo-600 hover:bg-indigo-500 text-white"
                }`}
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5" /> 복사됨
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" /> 복사
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}