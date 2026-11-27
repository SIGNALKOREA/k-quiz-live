"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import {
  ArrowRight,
  Award,
  Check,
  Copy,
  Database,
  GraduationCap,
  QrCode,
  Smartphone,
  Sparkles,
  X,
  Zap,
} from "lucide-react";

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

  // ESC 키로 팝업 닫기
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
    <main className="min-h-screen bg-slate-950 text-white px-6 py-12 md:py-16 flex flex-col justify-center">
      <div className="max-w-6xl w-full mx-auto space-y-10">
        {/* 상단 헤더 */}
        <header className="text-center space-y-4">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 text-xs font-bold">
            <Sparkles className="w-3.5 h-3.5" />
            한국어 수업 · 시험 대비 통합 허브
          </div>

          <h1 className="text-4xl md:text-5xl font-black tracking-tight">
            K-Quiz & TOPIK
          </h1>

          <p className="text-slate-400 text-sm md:text-base max-w-xl mx-auto">
            실시간 교실 스피드 퀴즈부터 TOPIK I·II 기출 유형별 집중 연습까지 한 곳에서 바로 시작하세요.
          </p>

          {/* 교사용 QR 팝업 열기 버튼 */}
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setShowQrModal(true)}
              className="inline-flex items-center gap-2.5 px-5 py-2.5 rounded-2xl bg-slate-900 hover:bg-slate-800 border border-slate-700 hover:border-indigo-400 text-sm font-bold text-white shadow-lg transition cursor-pointer"
            >
              <QrCode className="w-4 h-4 text-indigo-300" />
              학생 접속용 QR 코드 크게 보기
            </button>
          </div>
        </header>

        {/* 메인 프로그램 3열 (동일 형식 카드) */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* 카드 1: 카훗 스피드 퀴즈 */}
          <Link
            href="/kahoot"
            className="group relative rounded-3xl bg-slate-900 border border-slate-800 hover:border-indigo-400 hover:-translate-y-1 transition-all duration-200 p-7 flex flex-col justify-between gap-6 shadow-xl"
          >
            <div className="space-y-5">
              <div className="flex items-center justify-between gap-3">
                <div className="w-12 h-12 rounded-2xl bg-indigo-500/20 border border-indigo-500/30 text-indigo-300 flex items-center justify-center">
                  <Zap className="w-6 h-6" />
                </div>
                <span className="px-3 py-1 rounded-full bg-indigo-500/20 text-indigo-300 text-xs font-extrabold">
                  실시간 수업 퀴즈
                </span>
              </div>

              <div className="space-y-2">
                <h2 className="text-2xl font-black text-white group-hover:text-indigo-300 transition">
                  카훗 스피드 퀴즈
                </h2>
                <p className="text-sm text-slate-400 leading-relaxed">
                  급수·단원별 단어와 문법 문제를 QR 코드로 열고, 학생들과 실시간 점수 대결을 진행합니다.
                </p>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-800 flex items-center justify-between text-sm font-bold text-indigo-300">
              <span>단원 선택하고 방 만들기</span>
              <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
            </div>
          </Link>

          {/* 카드 2: TOPIK I 기출 문제 */}
          <Link
            href="/topik1"
            className="group relative rounded-3xl bg-slate-900 border border-slate-800 hover:border-teal-400 hover:-translate-y-1 transition-all duration-200 p-7 flex flex-col justify-between gap-6 shadow-xl"
          >
            <div className="space-y-5">
              <div className="flex items-center justify-between gap-3">
                <div className="w-12 h-12 rounded-2xl bg-teal-500/20 border border-teal-500/30 text-teal-300 flex items-center justify-center">
                  <GraduationCap className="w-6 h-6" />
                </div>
                <span className="px-3 py-1 rounded-full bg-teal-500/20 text-teal-300 text-xs font-extrabold">
                  초급 · 560문제
                </span>
              </div>

              <div className="space-y-2">
                <h2 className="text-2xl font-black text-white group-hover:text-teal-300 transition">
                  TOPIK I 기출 문제
                </h2>
                <p className="text-sm text-slate-400 leading-relaxed">
                  듣기·읽기 16개 유형별 기출 문제를 MP3 음원, 듣기 대본, 7개국어 해설과 함께 연습합니다.
                </p>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-800 flex items-center justify-between text-sm font-bold text-teal-300">
              <span>유형 선택하고 바로 풀기</span>
              <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
            </div>
          </Link>

          {/* 카드 3: TOPIK II 기출 문제 */}
          <Link
            href="/topik2"
            className="group relative rounded-3xl bg-slate-900 border border-slate-800 hover:border-amber-400 hover:-translate-y-1 transition-all duration-200 p-7 flex flex-col justify-between gap-6 shadow-xl"
          >
            <div className="space-y-5">
              <div className="flex items-center justify-between gap-3">
                <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-500/30 text-amber-300 flex items-center justify-center">
                  <Award className="w-6 h-6" />
                </div>
                <span className="px-3 py-1 rounded-full bg-amber-500/20 text-amber-300 text-xs font-extrabold">
                  중·고급 · 832문제
                </span>
              </div>

              <div className="space-y-2">
                <h2 className="text-2xl font-black text-white group-hover:text-amber-300 transition">
                  TOPIK II 기출 문제
                </h2>
                <p className="text-sm text-slate-400 leading-relaxed">
                  듣기·읽기·쓰기 19개 유형별 기출 문제와 밑줄 강조, 글자 수 카운터, 모범답안을 제공합니다.
                </p>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-800 flex items-center justify-between text-sm font-bold text-amber-300">
              <span>유형 선택하고 바로 풀기</span>
              <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
            </div>
          </Link>
        </section>

        {/* 보조 메뉴 2열 */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Link
            href="/play"
            className="group rounded-2xl bg-slate-900/70 border border-slate-800 hover:border-slate-600 hover:bg-slate-900 transition p-5 flex items-center justify-between gap-4"
          >
            <div className="flex items-center gap-4 min-w-0">
              <div className="w-11 h-11 rounded-xl bg-slate-800 text-amber-300 flex items-center justify-center shrink-0">
                <Smartphone className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="font-bold text-base text-white">학생 퀴즈 입장</h3>
                <p className="text-xs text-slate-400 truncate">
                  6자리 PIN 번호를 입력해 실시간 퀴즈 방에 참여합니다.
                </p>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-white group-hover:translate-x-1 transition shrink-0" />
          </Link>

          <Link
            href="/admin"
            className="group rounded-2xl bg-slate-900/70 border border-slate-800 hover:border-slate-600 hover:bg-slate-900 transition p-5 flex items-center justify-between gap-4"
          >
            <div className="flex items-center gap-4 min-w-0">
              <div className="w-11 h-11 rounded-xl bg-slate-800 text-slate-300 flex items-center justify-center shrink-0">
                <Database className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="font-bold text-base text-white">교사용 DB 관리</h3>
                <p className="text-xs text-slate-400 truncate">
                  카훗 퀴즈의 급수·단원과 문제를 등록하거나 수정·삭제합니다.
                </p>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-white group-hover:translate-x-1 transition shrink-0" />
          </Link>
        </section>
      </div>

      {/* 대형 QR 코드 팝업 모달 */}
      {showQrModal && (
        <div
          onClick={() => setShowQrModal(false)}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-md bg-slate-900 border border-slate-700 rounded-3xl p-7 md:p-8 text-center space-y-6 shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setShowQrModal(false)}
              aria-label="닫기"
              className="absolute top-4 right-4 p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="space-y-1.5 pt-1">
              <p className="text-xs font-extrabold tracking-widest uppercase text-indigo-400">
                K-Quiz & TOPIK
              </p>
              <h2 className="text-2xl font-black text-white">
                카메라로 스캔해서 접속하세요
              </h2>
              <p className="text-xs text-slate-400">
                학생들이 메인 허브 페이지로 바로 들어올 수 있습니다.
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
            <div className="flex items-center gap-2 p-2.5 rounded-2xl bg-slate-950 border border-slate-800">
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
                    <Copy className="w-3.5 h-3.5" /> 주소 복사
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