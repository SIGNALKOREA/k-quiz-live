"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import rawQuestions from "@/data/topik2.json";
import { useAccess } from "@/components/AccessGuard";
import { sound } from "@/lib/sound";
import {
  TOPIK2_LISTENING_PATTERNS,
  TOPIK2_READING_PATTERNS,
  TOPIK2_WRITING_PATTERNS,
  Topik2Question,
  Topik2Section,
} from "@/types/topik2";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  FileText,
  Lock,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  XCircle,
} from "lucide-react";

const allQuestions = rawQuestions as Topik2Question[];
const CIRCLE_NUMS = ["①", "②", "③", "④"];

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function Topik2PracticeContent() {
  const params = useParams<{ section: string; pattern: string }>();
  const searchParams = useSearchParams();
  const { hasAccess, checking, openAuthModal } = useAccess();

  const section: Topik2Section =
    params?.section === "reading"
      ? "reading"
      : params?.section === "writing"
      ? "writing"
      : "listening";
  const patternNum = Number(params?.pattern || 1);
  const roundParam = searchParams.get("round");
  const requestedRoundNum = roundParam ? Number(roundParam) : null;
  const isShuffle = searchParams.get("shuffle") === "1";

  const sectionLabel =
    section === "listening" ? "듣기" : section === "reading" ? "읽기" : "쓰기";

  const patternMeta = useMemo(() => {
    const list =
      section === "listening"
        ? TOPIK2_LISTENING_PATTERNS
        : section === "reading"
        ? TOPIK2_READING_PATTERNS
        : TOPIK2_WRITING_PATTERNS;
    return list.find((p) => p.pattern === patternNum);
  }, [section, patternNum]);

  // 현재 유형의 전체 문제 & 회차 목록 계산
  const patternQuestions = useMemo(() => {
    return allQuestions.filter((q) => q.section === section && q.pattern === patternNum);
  }, [section, patternNum]);

  const availableRounds = useMemo(() => {
    return Array.from(new Set(patternQuestions.map((q) => q.round))).sort((a, b) => a - b);
  }, [patternQuestions]);

  // 최초 1회차만 무료 공개, 나머지 회차는 승인 필요
  const freeRound = availableRounds[0] ?? null;
  const lockedRounds = useMemo(
    () => availableRounds.filter((r) => r !== freeRound),
    [availableRounds, freeRound]
  );
  const lockedQuestionCount = useMemo(
    () => patternQuestions.filter((q) => q.round !== freeRound).length,
    [patternQuestions, freeRound]
  );

  const isLockedDirectRound =
    !hasAccess &&
    requestedRoundNum !== null &&
    freeRound !== null &&
    requestedRoundNum !== freeRound;

  const initialList = useMemo(() => {
    const filtered = patternQuestions.filter((q) => {
      if (requestedRoundNum !== null && q.round !== requestedRoundNum) return false;
      if (!hasAccess && freeRound !== null && q.round !== freeRound) return false;
      return true;
    });
    return isShuffle ? shuffleArray(filtered) : filtered;
  }, [patternQuestions, requestedRoundNum, hasAccess, freeRound, isShuffle]);

  const [quizList, setQuizList] = useState<Topik2Question[]>(initialList);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedChoice, setSelectedChoice] = useState<number | null>(null);
  const [answers, setAnswers] = useState<Record<number, { choice: number; correct: boolean }>>({});
  const [finished, setFinished] = useState(false);

  // 쓰기 연습용 답안 저장 및 모범답안 토글
  const [writingDrafts, setWritingDrafts] = useState<Record<number, string>>({});
  const [showSampleAnswer, setShowSampleAnswer] = useState(false);

  // 듣기 대본 & 효과음 상태
  const [showScript, setShowScript] = useState(false);
  const [sfxMuted, setSfxMuted] = useState(false);

  // 오디오 플레이어 상태 (3단계 폴백: 단일폴더 -> 회차하위폴더 -> Firebase)
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [audioStep, setAudioStep] = useState<0 | 1 | 2>(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [audioError, setAudioError] = useState(false);

  useEffect(() => {
    setQuizList(initialList);
    setCurrentIdx(0);
    setSelectedChoice(null);
    setAnswers({});
    setWritingDrafts({});
    setFinished(false);
  }, [initialList]);

  const currentQ = quizList[currentIdx];

  const currentAudioSrc = useMemo(() => {
    if (!currentQ || section !== "listening") return "";
    if (audioStep === 0) return currentQ.mp3;
    if (audioStep === 1) return currentQ.mp3Subdir;
    return currentQ.mp3Fallback;
  }, [currentQ, section, audioStep]);

  useEffect(() => {
    if (!currentQ) return;
    setShowScript(false);
    setShowSampleAnswer(false);
    setAudioStep(0);
    setAudioError(false);
    setIsPlaying(false);

    const saved = answers[currentIdx];
    setSelectedChoice(saved ? saved.choice : null);

    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
  }, [currentIdx, currentQ?.id]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate, currentAudioSrc]);

  const handleAudioError = () => {
    if (audioStep === 0 && currentQ?.mp3Subdir) {
      setAudioStep(1);
    } else if (audioStep <= 1 && currentQ?.mp3Fallback) {
      setAudioStep(2);
    } else {
      setAudioError(true);
    }
  };

  const togglePlayAudio = async () => {
    const el = audioRef.current;
    if (!el) return;
    if (isPlaying) {
      el.pause();
      setIsPlaying(false);
    } else {
      try {
        el.playbackRate = playbackRate;
        await el.play();
        setIsPlaying(true);
      } catch {
        setAudioError(true);
      }
    }
  };

  const replayAudio = async () => {
    const el = audioRef.current;
    if (!el) return;
    el.currentTime = 0;
    el.playbackRate = playbackRate;
    try {
      await el.play();
      setIsPlaying(true);
    } catch {
      setAudioError(true);
    }
  };

  const handleSelectChoice = async (choiceIdx: number) => {
    if (!currentQ || selectedChoice !== null || section === "writing") return;
    const isCorrect = choiceIdx === currentQ.answerIndex;
    setSelectedChoice(choiceIdx);
    setAnswers((prev) => ({
      ...prev,
      [currentIdx]: { choice: choiceIdx, correct: isCorrect },
    }));

    if (!sfxMuted) {
      await sound.unlock();
      if (isCorrect) {
        sound.playCorrect();
      } else {
        sound.playWrong();
      }
    }
  };

  const handleNext = () => {
    if (audioRef.current) {
      audioRef.current.pause();
    }
    if (currentIdx + 1 < quizList.length) {
      setCurrentIdx((i) => i + 1);
    } else {
      setFinished(true);
      if (!sfxMuted) {
        sound.unlock().then(() => sound.playFanfare());
      }
    }
  };

  const handlePrev = () => {
    if (audioRef.current) {
      audioRef.current.pause();
    }
    if (currentIdx > 0) {
      setCurrentIdx((i) => i - 1);
    }
  };

  const handleRetryWrongOnly = () => {
    const wrongList = quizList.filter((_, idx) => !answers[idx]?.correct);
    if (wrongList.length === 0) return;
    setQuizList(wrongList);
    setCurrentIdx(0);
    setSelectedChoice(null);
    setAnswers({});
    setFinished(false);
  };

  const handleRetryAll = () => {
    setQuizList(isShuffle ? shuffleArray(initialList) : initialList);
    setCurrentIdx(0);
    setSelectedChoice(null);
    setAnswers({});
    setWritingDrafts({});
    setFinished(false);
  };

  // 로그인된 승인 회원이 잠긴 회차 URL로 들어왔을 때 깜빡임 방지
  if (checking && requestedRoundNum !== null && requestedRoundNum !== freeRound) {
    return (
      <main className="min-h-screen bg-slate-950 text-slate-400 flex items-center justify-center text-sm">
        이용 권한을 확인하는 중...
      </main>
    );
  }

  // 잠긴 회차(?round=XX) 직접 진입 차단 화면
  if (isLockedDirectRound) {
    return (
      <main className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-8 text-center space-y-6 shadow-2xl">
          <div className="w-14 h-14 rounded-2xl bg-amber-500/20 text-amber-300 flex items-center justify-center mx-auto">
            <Lock className="w-7 h-7" />
          </div>
          <div className="space-y-2">
            <p className="text-xs font-bold text-amber-400">
              TOPIK II · {sectionLabel} 유형 {patternNum}
            </p>
            <h1 className="text-2xl font-black">제{requestedRoundNum}회는 승인 후 이용 가능합니다</h1>
            <p className="text-sm text-slate-400 leading-relaxed">
              승인 없이도 <b className="text-emerald-300">제{freeRound}회</b>는 무료로 체험할 수 있으며,
              나머지 {lockedRounds.length}회분은 로그인·승인 후 모두 열립니다.
            </p>
          </div>
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={openAuthModal}
              className="w-full py-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 font-bold text-sm cursor-pointer"
            >
              로그인 / 사용 승인 요청하기
            </button>
            {freeRound !== null && (
              <Link
                href={`/topik2/${section}/${patternNum}?round=${freeRound}`}
                className="block w-full py-3 rounded-xl bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 hover:bg-emerald-600/30 font-bold text-sm"
              >
                제{freeRound}회 무료 체험하러 가기
              </Link>
            )}
            <Link
              href="/topik2"
              className="block pt-2 text-xs text-slate-500 hover:text-slate-300"
            >
              ← 유형 목록으로 돌아가기
            </Link>
          </div>
        </div>
      </main>
    );
  }

  if (quizList.length === 0 || !currentQ) {
    return (
      <main className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-6 gap-4">
        <p className="text-slate-400">해당 조건의 문제가 없습니다.</p>
        <Link
          href="/topik2"
          className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 font-bold"
        >
          유형 목록으로 돌아가기
        </Link>
      </main>
    );
  }

  // 최종 결과 화면
  if (finished) {
    const total = quizList.length;
    const correctCount = quizList.filter((_, idx) => answers[idx]?.correct).length;
    const wrongCount = total - correctCount;
    const accuracy = Math.round((correctCount / total) * 100);
    const writtenCount = Object.values(writingDrafts).filter((v) => v.trim().length > 0).length;

    return (
      <main className="min-h-screen bg-slate-950 text-white p-6 md:p-8 flex items-center justify-center">
        <div className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-3xl p-8 text-center space-y-6 animate-quiz-pop shadow-2xl">
          <Trophy className="w-16 h-16 text-amber-400 mx-auto" />
          <div>
            <p className="text-xs font-bold text-amber-400 mb-1">
              TOPIK II · {sectionLabel} 유형 {patternNum}
              {!hasAccess && freeRound !== null && ` · 제${freeRound}회 무료 체험`}
            </p>
            <h1 className="text-3xl font-black">
              {!hasAccess ? "무료 체험 완료!" : "연습 완료!"}
            </h1>
            <p className="text-sm text-slate-400 mt-1">{patternMeta?.title}</p>
          </div>

          {section === "writing" ? (
            <div className="grid grid-cols-2 gap-3">
              <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800">
                <p className="text-xs text-slate-400 mb-1">전체 문항</p>
                <p className="text-2xl font-black text-indigo-300">{total}문항</p>
              </div>
              <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800">
                <p className="text-xs text-slate-400 mb-1">작성한 문항</p>
                <p className="text-2xl font-black text-emerald-400">{writtenCount}문항</p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-3">
              <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800">
                <p className="text-xs text-slate-400 mb-1">정답률</p>
                <p className="text-2xl font-black text-amber-300">{accuracy}%</p>
              </div>
              <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800">
                <p className="text-xs text-slate-400 mb-1">맞은 문제</p>
                <p className="text-2xl font-black text-emerald-400">{correctCount}</p>
              </div>
              <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800">
                <p className="text-xs text-slate-400 mb-1">틀린 문제</p>
                <p className="text-2xl font-black text-rose-400">{wrongCount}</p>
              </div>
            </div>
          )}

          {/* 미승인 체험자용 나머지 회차 잠금 해제 배너 */}
          {!hasAccess && lockedRounds.length > 0 && (
            <div className="p-5 rounded-2xl bg-indigo-600/15 border border-indigo-400/40 text-left space-y-3">
              <div className="flex items-center gap-2 text-indigo-200 font-extrabold text-sm">
                <Lock className="w-4 h-4 text-amber-300 shrink-0" />
                나머지 {lockedRounds.length}회분 ({lockedQuestionCount}문제) 더 풀기
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                제{lockedRounds.join("·")}회 기출 문제와 음원·대본·해설·모범답안은 승인 후 바로 이어서 풀 수 있습니다.
              </p>
              <button
                type="button"
                onClick={openAuthModal}
                className="w-full py-3 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white font-bold text-sm cursor-pointer"
              >
                전체 회차 잠금 해제 (로그인 · 승인 요청)
              </button>
            </div>
          )}

          <div className="space-y-3 pt-1">
            {section !== "writing" && wrongCount > 0 && (
              <button
                onClick={handleRetryWrongOnly}
                className="w-full py-3.5 rounded-xl bg-rose-600 hover:bg-rose-500 font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" /> 틀린 {wrongCount}문제만 다시 풀기
              </button>
            )}
            <button
              onClick={handleRetryAll}
              className="w-full py-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" /> 처음부터 다시 풀기
            </button>
            <Link
              href="/topik2"
              className="block w-full py-3 rounded-xl bg-slate-800 hover:bg-slate-700 font-semibold text-sm"
            >
              다른 유형 선택하기
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const isAnswered = selectedChoice !== null;
  const isCorrect = isAnswered && selectedChoice === currentQ.answerIndex;
  const solvedCount = Object.keys(answers).length;
  const correctSoFar = Object.values(answers).filter((a) => a.correct).length;
  const progressPct = Math.round(((currentIdx + 1) / quizList.length) * 100);

  const currentDraft = writingDrafts[currentIdx] || "";
  const charCountWithSpaces = currentDraft.length;
  const charCountNoSpaces = currentDraft.replace(/\s/g, "").length;
  const targetCharsLabel =
    currentQ.number === 53
      ? "권장 200~300자"
      : currentQ.number === 54
      ? "권장 600~700자"
      : "㉠·㉡ 각각 한 문장";

  return (
    <main className="min-h-screen bg-slate-950 text-white p-5 md:p-8">
      <div className="max-w-3xl mx-auto space-y-5">
        {/* 상단 바 */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/topik2"
            className="text-slate-400 hover:text-white flex items-center gap-1.5 text-sm font-semibold"
          >
            <ArrowLeft className="w-4 h-4" /> 유형 선택
          </Link>

          <div className="flex items-center gap-2.5 text-xs font-bold">
            <span className="px-3 py-1 rounded-full bg-slate-800 text-slate-200">
              {currentIdx + 1} / {quizList.length}
            </span>
            {section !== "writing" && (
              <span className="px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300">
                정답 {correctSoFar} / {solvedCount}
              </span>
            )}
            <button
              onClick={() => setSfxMuted((m) => !m)}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
              title={sfxMuted ? "효과음 켜기" : "효과음 끄기"}
            >
              {sfxMuted ? (
                <VolumeX className="w-4 h-4 text-rose-400" />
              ) : (
                <Volume2 className="w-4 h-4 text-emerald-400" />
              )}
            </button>
          </div>
        </div>

        {/* 진행률 바 */}
        <div className="w-full h-2 rounded-full bg-slate-900 overflow-hidden">
          <div
            style={{ width: `${progressPct}%` }}
            className="h-full bg-indigo-500 transition-all duration-300"
          />
        </div>

        {/* 미승인 체험 모드 회차 안내 바 (1회차 무료 + 나머지 7회분 잠금 표시) */}
        {!hasAccess && lockedRounds.length > 0 && (
          <div className="p-3.5 rounded-2xl bg-slate-900/90 border border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-xs font-extrabold flex items-center gap-1">
                <Sparkles className="w-3 h-3" /> 제{freeRound}회 무료 체험
              </span>
              {lockedRounds.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={openAuthModal}
                  title={`제${r}회 잠금 해제`}
                  className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 hover:border-indigo-400/60 text-slate-500 hover:text-indigo-300 text-xs font-bold flex items-center gap-1 transition cursor-pointer"
                >
                  <Lock className="w-3 h-3" /> {r}회
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={openAuthModal}
              className="text-xs font-bold text-indigo-300 hover:text-indigo-200 underline underline-offset-4 cursor-pointer"
            >
              나머지 {lockedRounds.length}회분 열기
            </button>
          </div>
        )}

        {/* 문제 본문 카드 */}
        <section className="bg-slate-900 border border-slate-800 rounded-3xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-1 rounded-lg bg-indigo-500/20 text-indigo-300 text-xs font-extrabold">
                제{currentQ.round}회 · {currentQ.number}번
              </span>
              <span className="text-xs text-slate-400 font-semibold">
                TOPIK II {sectionLabel} 유형 {currentQ.pattern}
              </span>
            </div>
          </div>

          {/* 유형 공통 지시문 */}
          <p className="text-sm font-bold text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-xl px-4 py-2.5">
            {currentQ.style}
          </p>

          {/* 듣기 오디오 플레이어 */}
          {section === "listening" && (
            <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-3">
              <audio
                ref={audioRef}
                src={currentAudioSrc || undefined}
                onEnded={() => setIsPlaying(false)}
                onError={handleAudioError}
                preload="auto"
              />

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <button
                    onClick={togglePlayAudio}
                    className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 font-bold text-sm flex items-center gap-2 cursor-pointer"
                  >
                    {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                    {isPlaying ? "일시정지" : "음원 듣기"}
                  </button>
                  <button
                    onClick={replayAudio}
                    className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> 처음부터
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  {[0.8, 1, 1.2].map((rate) => (
                    <button
                      key={rate}
                      onClick={() => setPlaybackRate(rate)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                        playbackRate === rate
                          ? "bg-indigo-500 text-white"
                          : "bg-slate-800 text-slate-400 hover:text-white"
                      }`}
                    >
                      {rate}x
                    </button>
                  ))}
                  <button
                    onClick={() => setShowScript((s) => !s)}
                    className={`ml-1 px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer ${
                      showScript
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                    }`}
                  >
                    <FileText className="w-3.5 h-3.5" /> {showScript ? "대본 숨기기" : "대본 보기"}
                  </button>
                </div>
              </div>

              {audioError && (
                <p className="text-xs text-rose-400">
                  음원 파일을 불러오지 못했습니다. (public{currentQ.mp3} 위치를 확인해 주세요.)
                </p>
              )}

              {showScript && currentQ.dialogue.length > 0 && (
                <div className="mt-3 pt-3 border-t border-slate-800 space-y-2 text-sm">
                  {currentQ.dialogue.map((line, i) => (
                    <div key={i} className="flex gap-2 leading-relaxed">
                      {line.speaker && (
                        <span className="font-extrabold text-indigo-300 shrink-0">
                          {line.speaker}:
                        </span>
                      )}
                      <span className="text-slate-200 whitespace-pre-line">{line.text}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 읽기 지문 박스 (밑줄 강조 지원) */}
          {currentQ.passageParts && currentQ.passageParts.length > 0 && (
            <div className="bg-slate-950 border border-slate-700 rounded-2xl p-5 text-base md:text-lg leading-relaxed whitespace-pre-line text-slate-100">
              {currentQ.passageParts.map((part, i) =>
                part.underline ? (
                  <span
                    key={i}
                    className="underline decoration-2 decoration-amber-400 underline-offset-4 font-bold text-amber-200"
                  >
                    {part.text}
                  </span>
                ) : (
                  <span key={i}>{part.text}</span>
                )
              )}
            </div>
          )}

          {/* 그림·도표·쓰기 제시문 이미지 */}
          {currentQ.image && (
            <div className="bg-white rounded-2xl p-3 flex justify-center overflow-hidden">
              <img
                src={currentQ.image}
                alt={`TOPIK II 제${currentQ.round}회 ${currentQ.number}번 그림`}
                className="max-h-[480px] w-auto object-contain"
              />
            </div>
          )}

          {/* 실제 질문 */}
          <h2 className="text-lg md:text-xl font-extrabold text-white pt-1 leading-relaxed">
            {currentQ.question}
          </h2>

          {/* 문장 삽입용 보기 박스 */}
          {currentQ.exam && (
            <div className="border-2 border-indigo-400/50 bg-indigo-500/10 rounded-2xl p-4">
              <p className="text-xs font-extrabold text-indigo-300 mb-1.5">{"<보기>"}</p>
              <p className="text-base font-bold text-white leading-relaxed">{currentQ.exam}</p>
            </div>
          )}

          {/* 쓰기 영역: 답안 입력창 + 글자 수 카운터 + 모범답안 토글 */}
          {section === "writing" ? (
            <div className="space-y-4 pt-2">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-amber-300">{targetCharsLabel}</span>
                  <span className="text-slate-400">
                    공백 포함 <b className="text-white">{charCountWithSpaces}자</b> · 공백 제외{" "}
                    <b className="text-white">{charCountNoSpaces}자</b>
                  </span>
                </div>
                <textarea
                  rows={currentQ.number === 54 ? 10 : currentQ.number === 53 ? 7 : 4}
                  value={currentDraft}
                  onChange={(e) =>
                    setWritingDrafts((prev) => ({ ...prev, [currentIdx]: e.target.value }))
                  }
                  placeholder="여기에 직접 답안을 작성해 본 뒤 아래 버튼으로 모범답안과 비교해 보세요."
                  className="w-full p-4 rounded-2xl bg-slate-950 border border-slate-700 focus:border-amber-400 focus:outline-none text-base leading-relaxed text-white"
                />
              </div>

              <button
                type="button"
                onClick={() => setShowSampleAnswer((s) => !s)}
                className="w-full py-3.5 rounded-xl bg-amber-600 hover:bg-amber-500 font-bold text-sm flex items-center justify-center gap-2 transition cursor-pointer"
              >
                {showSampleAnswer ? (
                  <>
                    <EyeOff className="w-4 h-4" /> 모범답안 숨기기
                  </>
                ) : (
                  <>
                    <Eye className="w-4 h-4" /> 모범답안 확인하기
                  </>
                )}
              </button>

              {showSampleAnswer && (
                <div className="p-5 rounded-2xl bg-emerald-950/40 border border-emerald-500/40 space-y-2 animate-quiz-pop">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-emerald-300">모범답안 예시</span>
                    <span className="text-xs text-slate-400">
                      {currentQ.sampleAnswer.length}자 (공백 포함)
                    </span>
                  </div>
                  <p className="text-sm md:text-base leading-relaxed text-slate-100 whitespace-pre-line">
                    {currentQ.sampleAnswer}
                  </p>
                </div>
              )}
            </div>
          ) : (
            /* 듣기·읽기 4지선다 보기 */
            <div
              className={`grid gap-3 pt-1 ${
                currentQ.image && section === "listening"
                  ? "grid-cols-2 sm:grid-cols-4"
                  : "grid-cols-1"
              }`}
            >
              {currentQ.options.map((opt, idx) => {
                const isSelected = selectedChoice === idx;
                const isCorrectOption = idx === currentQ.answerIndex;

                let styleClass =
                  "bg-slate-950 border-slate-700 hover:border-indigo-400 hover:bg-slate-800/80";
                if (isAnswered) {
                  if (isCorrectOption) {
                    styleClass =
                      "bg-emerald-600/25 border-emerald-400 text-emerald-100 animate-quiz-pop ring-2 ring-emerald-400/60";
                  } else if (isSelected && !isCorrectOption) {
                    styleClass =
                      "bg-rose-600/25 border-rose-400 text-rose-100 animate-quiz-shake";
                  } else {
                    styleClass = "bg-slate-950/60 border-slate-800 text-slate-500 opacity-55";
                  }
                }

                return (
                  <button
                    key={idx}
                    onClick={() => handleSelectChoice(idx)}
                    disabled={isAnswered}
                    className={`p-4 rounded-2xl border text-left transition flex items-center justify-between gap-3 cursor-pointer disabled:cursor-default ${styleClass}`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="text-lg font-black text-indigo-300 shrink-0">
                        {CIRCLE_NUMS[idx]}
                      </span>
                      {opt !== CIRCLE_NUMS[idx] && (
                        <span className="text-base font-semibold leading-snug break-words">
                          {opt}
                        </span>
                      )}
                    </div>

                    {isAnswered && isCorrectOption && (
                      <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0" />
                    )}
                    {isAnswered && isSelected && !isCorrectOption && (
                      <XCircle className="w-6 h-6 text-rose-400 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* 듣기·읽기 채점 결과 & 한국어 해설 박스 */}
        {section !== "writing" && isAnswered && (
          <section
            key={`exp-${currentIdx}`}
            className={`rounded-3xl border p-6 space-y-4 animate-quiz-pop ${
              isCorrect
                ? "bg-emerald-950/50 border-emerald-500/50"
                : "bg-rose-950/40 border-rose-500/50"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                {isCorrect ? (
                  <CheckCircle2 className="w-7 h-7 text-emerald-400" />
                ) : (
                  <XCircle className="w-7 h-7 text-rose-400" />
                )}
                <h3
                  className={`text-xl font-black ${
                    isCorrect ? "text-emerald-300" : "text-rose-300"
                  }`}
                >
                  {isCorrect
                    ? "정답입니다!"
                    : `오답입니다. 정답은 ${CIRCLE_NUMS[currentQ.answerIndex]}번입니다.`}
                </h3>
              </div>

              {section === "listening" && !showScript && (
                <button
                  onClick={() => setShowScript(true)}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-indigo-300 cursor-pointer"
                >
                  듣기 대본 펼치기
                </button>
              )}
            </div>

            <div className="p-4 rounded-2xl bg-slate-950/90 border border-slate-800 text-sm md:text-base leading-relaxed text-slate-200 whitespace-pre-line">
              {currentQ.explanation || "이 문항의 해설이 아직 등록되지 않았습니다."}
            </div>
          </section>
        )}

        {/* 하단 이전 / 다음 이동 버튼 */}
        <div className="flex items-center justify-between gap-3 pt-2 pb-10">
          <button
            onClick={handlePrev}
            disabled={currentIdx === 0}
            className="px-5 py-3 rounded-xl bg-slate-900 border border-slate-800 hover:bg-slate-800 disabled:opacity-35 font-bold text-sm flex items-center gap-2 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" /> 이전 문제
          </button>

          <button
            onClick={handleNext}
            className={`px-6 py-3 rounded-xl font-bold text-sm flex items-center gap-2 shadow-lg transition cursor-pointer ${
              isAnswered || section === "writing"
                ? "bg-indigo-600 hover:bg-indigo-500 text-white"
                : "bg-slate-800 hover:bg-slate-700 text-slate-200"
            }`}
          >
            {currentIdx + 1 < quizList.length
              ? "다음 문제"
              : !hasAccess && lockedRounds.length > 0
              ? "무료 체험 결과 보기"
              : "결과 보기"}
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </main>
  );
}

export default function Topik2PracticePage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-slate-950 text-white flex items-center justify-center">
          TOPIK II 문제를 불러오는 중...
        </main>
      }
    >
      <Topik2PracticeContent />
    </Suspense>
  );
}