import Link from "next/link";
import {
  ArrowRight,
  Award,
  Database,
  GraduationCap,
  Smartphone,
  Sparkles,
  Zap,
} from "lucide-react";

export default function HomePage() {
  return (
    <main className="min-h-screen bg-slate-950 text-white px-6 py-12 md:py-16 flex flex-col justify-center">
      <div className="max-w-6xl w-full mx-auto space-y-10">
        {/* 상단 헤더 */}
        <header className="text-center space-y-3">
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
                  카훗 퀴즈의 급수·단원과 문제를 등록하거나 삭제합니다.
                </p>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-white group-hover:translate-x-1 transition shrink-0" />
          </Link>
        </section>
      </div>
    </main>
  );
}