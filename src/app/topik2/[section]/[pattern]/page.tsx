"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import rawQuestions from "@/data/topik2.json";
import { useAccess } from "@/components/AccessGuard";
import { sound } from "@/lib/sound";
import { Topik2Question, Topik2Section } from "@/types/topik2";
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
    section === "listening" ? "Listening" : section === "reading" ? "Reading" : "Writing";

  const patternQuestions = useMemo(() => {
    return allQuestions.filter((q) => q.section === section && q.pattern === patternNum);
  }, [section, patternNum]);

  const availableRounds = useMemo(() => {
    return Array.from(new Set(patternQuestions.map((q) => q.round))).sort((a, b) => a - b);
  }, [patternQuestions]);

  const freeRound = availableRounds[0] ?? null;
  const lockedRounds = useMemo(
    () => availableRounds.filter((r) => r !== freeRound),
    [availableRounds, freeRound]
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

  const [writingDrafts, setWritingDrafts] = useState<Record<number, string>>({});
  const [showSampleAnswer, setShowSampleAnswer] = useState(false);

  const [showScript, setShowScript] = useState(false);
  const [sfxMuted, setSfxMuted] = useState(false);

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
      if (isCorrect) sound.playCorrect();
      else sound.playWrong();
    }
  };

  const handleNext = () => {
    if (audioRef.current) audioRef.current.pause();
    if (currentIdx + 1 < quizList.length) {
      setCurrentIdx((i) => i + 1);
    } else {
      setFinished(true);
      if (!sfxMuted) sound.unlock().then(() => sound.playFanfare());
    }
  };

  const handlePrev = () => {
    if (audioRef.current) audioRef.current.pause();
    if (currentIdx > 0) setCurrentIdx((i) => i - 1);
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

  if (checking && requestedRoundNum !== null && requestedRoundNum !== freeRound) {
    return (
      <main className="min-h-screen bg-slate-950 text-slate-400 flex items-center justify-center text-sm">
        Loading...
      </main>
    );
  }

  if (isLockedDirectRound) {
    return (
      <main className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6">
        <div className="w-full max-w-sm bg-slate-900 border border-slate-800 rounded-3xl p-8 text-center space-y-6 shadow-2xl">
          <div className="w-14 h-14 rounded-2xl bg-amber-500/20 text-amber-300 flex items-center justify-center mx-auto">
            <Lock className="w-7 h-7" />
          </div>
          <div className="space-y-1">
            <p className="text-xs font-bold text-amber-400">
              TOPIK II · {sectionLabel} #{patternNum}
            </p>
            <h1 className="text-2xl font-black">Round {requestedRoundNum} Locked</h1>
          </div>
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={openAuthModal}
              className="w-full py-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 font-bold text-sm cursor-pointer"
            >
              Login / Unlock
            </button>
            {freeRound !== null && (
              <Link
                href={`/topik2/${section}/${patternNum}?round=${freeRound}`}
                className="block w-full py-3 rounded-xl bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 font-bold text-sm"
              >
                Free: Round {freeRound}
              </Link>
            )}
            <div className="flex justify-center gap-4 pt-2 text-xs text-slate-500">
              <Link href="/topik2" className="hover:text-slate-300">
                ← List
              </Link>
              <Link href="/" className="hover:text-slate-300">
                Main
              </Link>
            </div>
          </div>
        </div>
      </main>
    );
  }

  if (quizList.length === 0 || !currentQ) {
    return (
      <main className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-6 gap-4">
        <p className="text-slate-400 text-sm">No questions</p>
        <Link
          href="/topik2"
          className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 font-bold text-sm"
        >
          ← List
        </Link>
      </main>
    );
  }

  if (finished) {
    const total = quizList.length;
    const correctCount = quizList.filter((_, idx) => answers[idx]?.correct).length;
    const wrongCount = total - correctCount;
    const accuracy = Math.round((correctCount / total) * 100);
    const writtenCount = Object.values(writingDrafts).filter((v) => v.trim().length > 0).length;

    return (
      <main className="min-h-screen bg-slate-950 text-white p-6 flex items-center justify-center">
        <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-8 text-center space-y-6 shadow-2xl">
          <Trophy className="w-14 h-14 text-amber-400 mx-auto" />
          <div>
            <p className="text-xs font-bold text-amber-400 mb-1">
              TOPIK II · {sectionLabel} #{patternNum}
            </p>
            <p className="text-4xl font-black text-amber-300">
              {section === "writing" ? `${writtenCount} / ${total}` : `${accuracy}%`}
            </p>
          </div>

          {section !== "writing" && (
            <div className="grid grid-cols-2 gap-3">
              <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 flex items-center justify-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                <span className="text-2xl font-black text-emerald-400">{correctCount}</span>
              </div>
              <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 flex items-center justify-center gap-2">
                <XCircle className="w-5 h-5 text-rose-400" />
                <span className="text-2xl font-black text-rose-400">{wrongCount}</span>
              </div>
            </div>
          )}

          {!hasAccess && lockedRounds.length > 0 && (
            <button
              type="button"
              onClick={openAuthModal}
              className="w-full py-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <Lock className="w-4 h-4" /> Unlock +{lockedRounds.length} Rounds
            </button>
          )}

          <div className="space-y-2.5">
            {section !== "writing" && wrongCount > 0 && (
              <button
                onClick={handleRetryWrongOnly}
                className="w-full py-3.5 rounded-xl bg-rose-600 hover:bg-rose-500 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" /> Wrong Only ({wrongCount})
              </button>
            )}
            <button
              onClick={handleRetryAll}
              className="w-full py-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" /> Retry
            </button>
            <div className="grid grid-cols-2 gap-2">
              <Link
                href="/topik2"
                className="py-3 rounded-xl bg-slate-800 hover:bg-slate-700 font-bold text-xs"
              >
                ← List
              </Link>
              <Link
                href="/"
                className="py-3 rounded-xl bg-slate-800 hover:bg-slate-700 font-bold text-xs"
              >
                Main
              </Link>
            </div>
          </div>
        </div>
      </main>
    );
  }

  const isAnswered = selectedChoice !== null;
  const isCorrect = isAnswered && selectedChoice === currentQ.answerIndex;
  const correctSoFar = Object.values(answers).filter((a) => a.correct).length;
  const progressPct = Math.round(((currentIdx + 1) / quizList.length) * 100);

  const currentDraft = writingDrafts[currentIdx] || "";
  const charCountWithSpaces = currentDraft.length;
  const charCountNoSpaces = currentDraft.replace(/\s/g, "").length;
  const targetCharsLabel =
    currentQ.number === 53
      ? "200–300 chars"
      : currentQ.number === 54
      ? "600–700 chars"
      : "㉠ · ㉡";

  return (
    <main className="min-h-screen bg-slate-950 text-white p-5 md:p-8">
      <div className="max-w-3xl mx-auto space-y-5">
        {/* 상단 바 */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Link
              href="/topik2"
              className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 hover:bg-slate-800 text-slate-300 hover:text-white flex items-center gap-1 text-xs font-bold"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> List
            </Link>
            <Link
              href="/"
              className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 hover:bg-slate-800 text-slate-400 hover:text-white text-xs font-bold"
            >
              Main
            </Link>
          </div>

          <div className="flex items-center gap-2 text-xs font-bold">
            <span className="px-3 py-1 rounded-full bg-slate-800 text-slate-200">
              {currentIdx + 1} / {quizList.length}
            </span>
            {section !== "writing" && (
              <span className="px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> {correctSoFar}
              </span>
            )}
            <button
              onClick={() => setSfxMuted((m) => !m)}
              aria-label="Sound"
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
            >
              {sfxMuted ? (
                <VolumeX className="w-4 h-4 text-rose-400" />
              ) : (
                <Volume2 className="w-4 h-4 text-emerald-400" />
              )}
            </button>
          </div>
        </div>

        {/* 진행률 */}
        <div className="w-full h-1.5 rounded-full bg-slate-900 overflow-hidden">
          <div
            style={{ width: `${progressPct}%` }}
            className="h-full bg-indigo-500 transition-all duration-300"
          />
        </div>

        {/* 회차 바 (미승인 체험 시) */}
        {!hasAccess && lockedRounds.length > 0 && (
          <div className="p-3 rounded-2xl bg-slate-900/90 border border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-xs font-extrabold flex items-center gap-1">
                <Sparkles className="w-3 h-3" /> R{freeRound} Free
              </span>
              {lockedRounds.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={openAuthModal}
                  className="px-2 py-1 rounded-lg bg-slate-950 border border-slate-800 hover:border-indigo-400/60 text-slate-500 hover:text-indigo-300 text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Lock className="w-3 h-3" /> {r}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={openAuthModal}
              className="text-xs font-bold text-indigo-300 hover:text-indigo-200 cursor-pointer"
            >
              Unlock All
            </button>
          </div>
        )}

        {/* 문제 카드 */}
        <section className="bg-slate-900 border border-slate-800 rounded-3xl p-6 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <span className="px-2.5 py-1 rounded-lg bg-indigo-500/20 text-indigo-300 text-xs font-extrabold">
              R{currentQ.round} · Q{currentQ.number}
            </span>
            <span className="text-xs text-slate-400 font-bold">
              {sectionLabel} #{currentQ.pattern}
            </span>
          </div>

          <p className="text-sm font-bold text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-xl px-4 py-2.5">
            {currentQ.style}
          </p>

          {/* 오디오 */}
          {section === "listening" && (
            <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-3">
              <audio
                ref={audioRef}
                src={currentAudioSrc || undefined}
                onEnded={() => setIsPlaying(false)}
                onError={handleAudioError}
                preload="auto"
              />

              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2">
                  <button
                    onClick={togglePlayAudio}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 font-bold text-sm flex items-center gap-1.5 cursor-pointer"
                  >
                    {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                    {isPlaying ? "Pause" : "Play"}
                  </button>
                  <button
                    onClick={replayAudio}
                    aria-label="Replay"
                    className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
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
                    <FileText className="w-3.5 h-3.5" /> Script
                  </button>
                </div>
              </div>

              {audioError && <p className="text-xs text-rose-400">Audio error</p>}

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

          {/* 읽기 지문 (밑줄 강조) */}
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

          {currentQ.image && (
            <div className="bg-white rounded-2xl p-3 flex justify-center overflow-hidden">
              <img
                src={currentQ.image}
                alt={`R${currentQ.round} Q${currentQ.number}`}
                className="max-h-[480px] w-auto object-contain"
              />
            </div>
          )}

          <h2 className="text-lg md:text-xl font-extrabold text-white pt-1 leading-relaxed">
            {currentQ.question}
          </h2>

          {currentQ.exam && (
            <div className="border-2 border-indigo-400/50 bg-indigo-500/10 rounded-2xl p-4">
              <p className="text-xs font-extrabold text-indigo-300 mb-1.5">{"<보기>"}</p>
              <p className="text-base font-bold text-white leading-relaxed">{currentQ.exam}</p>
            </div>
          )}

          {/* 쓰기 */}
          {section === "writing" ? (
            <div className="space-y-4 pt-2">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-amber-300">{targetCharsLabel}</span>
                  <span className="text-slate-400">
                    <b className="text-white">{charCountWithSpaces}</b> chars ({charCountNoSpaces}{" "}
                    no space)
                  </span>
                </div>
                <textarea
                  rows={currentQ.number === 54 ? 10 : currentQ.number === 53 ? 7 : 4}
                  value={currentDraft}
                  onChange={(e) =>
                    setWritingDrafts((prev) => ({ ...prev, [currentIdx]: e.target.value }))
                  }
                  placeholder="Write here..."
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
                    <EyeOff className="w-4 h-4" /> Hide Answer
                  </>
                ) : (
                  <>
                    <Eye className="w-4 h-4" /> Sample Answer
                  </>
                )}
              </button>

              {showSampleAnswer && (
                <div className="p-5 rounded-2xl bg-emerald-950/40 border border-emerald-500/40 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-extrabold text-emerald-300">Sample Answer</span>
                    <span className="text-slate-400">{currentQ.sampleAnswer.length} chars</span>
                  </div>
                  <p className="text-sm md:text-base leading-relaxed text-slate-100 whitespace-pre-line">
                    {currentQ.sampleAnswer}
                  </p>
                </div>
              )}
            </div>
          ) : (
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
                      "bg-emerald-600/25 border-emerald-400 text-emerald-100 ring-2 ring-emerald-400/60";
                  } else if (isSelected && !isCorrectOption) {
                    styleClass = "bg-rose-600/25 border-rose-400 text-rose-100";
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

        {/* 해설 */}
        {section !== "writing" && isAnswered && (
          <section
            key={`exp-${currentIdx}`}
            className={`rounded-3xl border p-6 space-y-4 ${
              isCorrect
                ? "bg-emerald-950/50 border-emerald-500/50"
                : "bg-rose-950/40 border-rose-500/50"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {isCorrect ? (
                  <CheckCircle2 className="w-6 h-6 text-emerald-400" />
                ) : (
                  <XCircle className="w-6 h-6 text-rose-400" />
                )}
                <h3
                  className={`text-lg font-black ${
                    isCorrect ? "text-emerald-300" : "text-rose-300"
                  }`}
                >
                  {isCorrect ? "Correct!" : `Answer: ${CIRCLE_NUMS[currentQ.answerIndex]}`}
                </h3>
              </div>

              {section === "listening" && !showScript && (
                <button
                  onClick={() => setShowScript(true)}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-indigo-300 cursor-pointer"
                >
                  Script
                </button>
              )}
            </div>

            {currentQ.explanation && (
              <div className="p-4 rounded-2xl bg-slate-950/90 border border-slate-800 text-sm md:text-base leading-relaxed text-slate-200 whitespace-pre-line">
                {currentQ.explanation}
              </div>
            )}
          </section>
        )}

        {/* 하단 이전/다음 */}
        <div className="flex items-center justify-between gap-3 pt-2 pb-10">
          <button
            onClick={handlePrev}
            disabled={currentIdx === 0}
            className="px-5 py-3 rounded-xl bg-slate-900 border border-slate-800 hover:bg-slate-800 disabled:opacity-35 font-bold text-sm flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" /> Prev
          </button>

          <button
            onClick={handleNext}
            className={`px-6 py-3 rounded-xl font-bold text-sm flex items-center gap-1.5 shadow-lg transition cursor-pointer ${
              isAnswered || section === "writing"
                ? "bg-indigo-600 hover:bg-indigo-500 text-white"
                : "bg-slate-800 hover:bg-slate-700 text-slate-200"
            }`}
          >
            {currentIdx + 1 < quizList.length ? "Next" : "Result"}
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
        <main className="min-h-screen bg-slate-950 text-white flex items-center justify-center text-sm">
          Loading...
        </main>
      }
    >
      <Topik2PracticeContent />
    </Suspense>
  );
}