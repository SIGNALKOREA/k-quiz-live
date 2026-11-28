"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { addDoc, collection, doc, getDoc, onSnapshot, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { sound } from "@/lib/sound";
import { Question } from "@/types/quiz";
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  XCircle,
  Clock,
  Trophy,
  Volume2,
  VolumeX,
} from "lucide-react";

interface RoomData {
  pin: string;
  lessonTitle: string;
  status: "waiting" | "question" | "result" | "leaderboard" | "finished";
  currentIndex: number;
  questionStartedAt: number;
  questions: Question[];
}

interface PlayerData {
  nickname: string;
  score: number;
  lastAnsweredIndex?: number;
  lastChoice?: number;
  lastCorrect?: boolean;
  lastEarned?: number;
}

const OPTION_COLORS = [
  "bg-rose-600 active:bg-rose-700",
  "bg-blue-600 active:bg-blue-700",
  "bg-amber-500 active:bg-amber-600",
  "bg-emerald-600 active:bg-emerald-700",
];

const CONFETTI_COLORS = ["#f43f5e", "#f59e0b", "#10b981", "#3b82f6", "#fde047"];

function MiniConfetti() {
  const pieces = Array.from({ length: 24 }, (_, i) => ({
    id: i,
    left: `${(i * 4.2) % 100}%`,
    color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
    delay: `${(i % 6) * 0.12}s`,
    duration: `${1.8 + (i % 4) * 0.35}s`,
  }));

  return (
    <>
      {pieces.map((p) => (
        <span
          key={p.id}
          className="confetti-piece"
          style={{
            left: p.left,
            backgroundColor: p.color,
            animationDelay: p.delay,
            animationDuration: p.duration,
          }}
        />
      ))}
    </>
  );
}

function PlayContent() {
  const searchParams = useSearchParams();
  const initialPin = searchParams.get("pin") || "";

  const [pin, setPin] = useState(initialPin);
  const [nickname, setNickname] = useState("");
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);

  const [room, setRoom] = useState<RoomData | null>(null);
  const [player, setPlayer] = useState<PlayerData | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [muted, setMuted] = useState(false);

  const lastPlayedResultRef = useRef<string>("");

  useEffect(() => {
    sound.bindAutoUnlock();
  }, []);

  useEffect(() => {
    if (!initialPin || typeof window === "undefined") return;
    const savedId = sessionStorage.getItem(`quiz_player_${initialPin}`);
    if (savedId) {
      setPlayerId(savedId);
    }
  }, [initialPin]);

  useEffect(() => {
    if (!playerId || !pin) return;
    return onSnapshot(doc(db, "rooms", pin), (snap) => {
      if (snap.exists()) {
        setRoom(snap.data() as RoomData);
      }
    });
  }, [playerId, pin]);

  useEffect(() => {
    if (!playerId || !pin) return;
    return onSnapshot(doc(db, "rooms", pin, "players", playerId), (snap) => {
      if (snap.exists()) {
        setPlayer(snap.data() as PlayerData);
      }
    });
  }, [playerId, pin]);

  useEffect(() => {
    if (!room || !player) return;
    const key = `${room.status}-${room.currentIndex}`;
    if (lastPlayedResultRef.current === key) return;

    if (room.status === "result") {
      lastPlayedResultRef.current = key;
      const answeredThis = player.lastAnsweredIndex === room.currentIndex;
      if (answeredThis && player.lastCorrect) {
        sound.playCorrect();
      } else {
        sound.playWrong();
      }
    } else if (room.status === "finished") {
      lastPlayedResultRef.current = key;
      sound.playFanfare();
    }
  }, [room?.status, room?.currentIndex, player]);

  const toggleMute = () => {
    sound.unlock();
    const next = !muted;
    setMuted(next);
    sound.setMuted(next);
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    await sound.unlock();

    const cleanPin = pin.trim();
    const cleanName = nickname.trim();
    if (!cleanPin || !cleanName) {
      alert("Enter PIN & Name.");
      return;
    }

    setJoining(true);
    try {
      const roomSnap = await getDoc(doc(db, "rooms", cleanPin));
      if (!roomSnap.exists()) {
        alert("Invalid PIN.");
        return;
      }

      const ref = await addDoc(collection(db, "rooms", cleanPin, "players"), {
        nickname: cleanName,
        score: 0,
        joinedAt: Date.now(),
      });

      sessionStorage.setItem(`quiz_player_${cleanPin}`, ref.id);
      setPlayerId(ref.id);
      sound.playJoin();
    } catch (err) {
      alert(`Error: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setJoining(false);
    }
  };

  const handleAnswer = async (choiceIndex: number) => {
    if (!room || !player || !playerId || submitting) return;
    if (player.lastAnsweredIndex === room.currentIndex) return;

    await sound.unlock();
    sound.playClick();
    setSubmitting(true);

    try {
      const currentQ = room.questions[room.currentIndex];
      const isCorrect = choiceIndex === currentQ.answerIndex;
      const limit = currentQ.timeLimit || 20;
      const elapsed = Math.max(0, (Date.now() - room.questionStartedAt) / 1000);
      const speedRatio = Math.max(0, Math.min(1, 1 - elapsed / limit));
      const earned = isCorrect ? Math.round(500 + 500 * speedRatio) : 0;

      await updateDoc(doc(db, "rooms", pin, "players", playerId), {
        score: (player.score || 0) + earned,
        lastAnsweredIndex: room.currentIndex,
        lastChoice: choiceIndex,
        lastCorrect: isCorrect,
        lastEarned: earned,
      });
    } catch (err) {
      alert(`Error: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setSubmitting(false);
    }
  };

  // 1) 입장 전 화면
  if (!playerId) {
    return (
      <main className="min-h-screen bg-[#070B14] text-white flex items-center justify-center p-6">
        <div className="w-full max-w-sm space-y-4">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.1] border border-white/10 text-slate-300 hover:text-white text-xs font-bold transition"
          >
            <ArrowLeft className="w-4 h-4" /> Main
          </Link>

          <form
            onSubmit={handleJoin}
            className="w-full bg-slate-900 border border-slate-800 rounded-3xl p-7 space-y-5 shadow-2xl"
          >
            <div className="text-center">
              <p className="text-xs font-bold text-indigo-400 tracking-widest uppercase mb-1">
                K-Quiz
              </p>
              <h1 className="text-2xl font-black">Join Quiz</h1>
            </div>

            <div className="space-y-3">
              <input
                type="text"
                inputMode="numeric"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="PIN"
                className="w-full px-4 py-3.5 rounded-xl bg-slate-950 border border-slate-700 text-center text-xl font-bold tracking-widest focus:outline-none focus:border-indigo-500"
              />

              <input
                type="text"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="Name"
                maxLength={12}
                className="w-full px-4 py-3.5 rounded-xl bg-slate-950 border border-slate-700 text-center text-lg font-bold focus:outline-none focus:border-indigo-500"
                autoFocus
              />
            </div>

            <button
              type="submit"
              disabled={joining}
              className="w-full py-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 font-extrabold text-base cursor-pointer"
            >
              {joining ? "..." : "Join"}
            </button>
          </form>
        </div>
      </main>
    );
  }

  if (!room || !player) {
    return (
      <main className="min-h-screen bg-[#070B14] text-slate-400 flex items-center justify-center text-sm">
        Connecting...
      </main>
    );
  }

  const currentQ = room.questions[room.currentIndex];
  const answeredThis = player.lastAnsweredIndex === room.currentIndex;

  const HeaderBar = () => (
    <header className="w-full max-w-md mx-auto flex items-center justify-between mb-4">
      <div className="flex items-center gap-2">
        <span className="px-3 py-1 rounded-full bg-slate-800 font-bold text-sm">
          {player.nickname}
        </span>
        <span className="text-amber-300 font-extrabold text-sm">{player.score} pts</span>
      </div>
      <button
        onClick={toggleMute}
        className="p-2 rounded-xl bg-slate-800 text-slate-300 cursor-pointer"
        aria-label="Sound"
      >
        {muted ? (
          <VolumeX className="w-4 h-4 text-rose-400" />
        ) : (
          <Volume2 className="w-4 h-4 text-emerald-400" />
        )}
      </button>
    </header>
  );

  // 2) 대기실
  if (room.status === "waiting") {
    return (
      <main className="min-h-screen bg-[#070B14] text-white p-6 flex flex-col">
        <HeaderBar />
        <div className="flex-1 flex flex-col items-center justify-center text-center animate-quiz-pop">
          <div className="w-16 h-16 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center mb-4">
            <CheckCircle2 className="w-9 h-9" />
          </div>
          <h2 className="text-2xl font-black mb-1">Ready!</h2>
          <p className="text-slate-400 text-sm">Waiting...</p>
        </div>
      </main>
    );
  }

  // 3) 문제 풀이 리모컨
  if (room.status === "question" && currentQ) {
    return (
      <main className="min-h-screen bg-[#070B14] text-white p-5 flex flex-col">
        <HeaderBar />

        <div className="w-full max-w-md mx-auto flex-1 flex flex-col justify-center">
          <p className="text-center text-xs font-bold text-indigo-400 mb-2">
            Q {room.currentIndex + 1} / {room.questions.length}
          </p>

          {answeredThis ? (
            <div className="animate-quiz-pop text-center py-16 space-y-3">
              <Clock className="w-14 h-14 text-indigo-400 mx-auto animate-pulse" />
              <h2 className="text-2xl font-extrabold">Submitted</h2>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3.5 mt-2">
              {currentQ.options.map((opt, idx) => (
                <button
                  key={idx}
                  onClick={() => handleAnswer(idx)}
                  disabled={submitting}
                  className={`${OPTION_COLORS[idx]} rounded-2xl p-5 text-left text-lg font-extrabold flex items-center gap-4 shadow-lg active:scale-95 transition cursor-pointer`}
                >
                  <span className="w-10 h-10 rounded-xl bg-black/25 flex items-center justify-center text-xl shrink-0">
                    {idx + 1}
                  </span>
                  <span className="leading-snug">{opt}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </main>
    );
  }

  // 4) 정답 / 오답 결과
  if (room.status === "result" && currentQ) {
    const isCorrect = answeredThis && player.lastCorrect;
    const isTimeout = !answeredThis;

    return (
      <main
        className={`min-h-screen text-white p-6 flex flex-col relative overflow-hidden ${
          isCorrect
            ? "bg-gradient-to-b from-emerald-900 via-emerald-950 to-[#070B14]"
            : "bg-gradient-to-b from-rose-950 via-slate-950 to-[#070B14]"
        }`}
      >
        {isCorrect && <MiniConfetti />}
        <HeaderBar />

        <div
          key={`res-${room.currentIndex}`}
          className={`flex-1 flex flex-col items-center justify-center text-center max-w-md mx-auto w-full ${
            isCorrect ? "animate-quiz-pop" : "animate-quiz-shake"
          }`}
        >
          {isCorrect ? (
            <>
              <div className="w-24 h-24 rounded-full bg-emerald-500/25 border-2 border-emerald-400 flex items-center justify-center mb-5 shadow-lg">
                <CheckCircle2 className="w-14 h-14 text-emerald-300" />
              </div>
              <h2 className="text-4xl font-black text-emerald-300 mb-3">Correct!</h2>
              <div className="px-5 py-2 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-amber-300 font-black text-2xl mb-3">
                +{player.lastEarned || 0}
              </div>
              <p className="text-slate-300 text-sm">Total: {player.score} pts</p>
            </>
          ) : (
            <>
              <div className="w-24 h-24 rounded-full bg-rose-500/25 border-2 border-rose-400 flex items-center justify-center mb-5 shadow-lg">
                <XCircle className="w-14 h-14 text-rose-400" />
              </div>
              <h2 className="text-4xl font-black text-rose-400 mb-4">
                {isTimeout ? "Time Up!" : "Wrong!"}
              </h2>
              <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-700 w-full mb-4">
                <p className="text-xs text-slate-400 mb-1">Answer</p>
                <p className="text-lg font-extrabold text-emerald-300">
                  {currentQ.answerIndex + 1} · {currentQ.options[currentQ.answerIndex]}
                </p>
              </div>
              <p className="text-slate-400 text-sm">Total: {player.score} pts</p>
            </>
          )}
        </div>
      </main>
    );
  }

  // 5) 중간 순위
  if (room.status === "leaderboard") {
    return (
      <main className="min-h-screen bg-[#070B14] text-white p-6 flex flex-col">
        <HeaderBar />
        <div className="flex-1 flex flex-col items-center justify-center text-center animate-quiz-pop">
          <div className="w-20 h-20 rounded-full bg-indigo-500/20 text-indigo-400 flex items-center justify-center mb-4">
            <Award className="w-11 h-11" />
          </div>
          <h2 className="text-2xl font-black mb-5">Ranking</h2>
          <div className="px-7 py-3.5 rounded-2xl bg-slate-900 border border-slate-800">
            <p className="text-xs text-slate-400 mb-1">Score</p>
            <p className="text-3xl font-black text-amber-300">{player.score} pts</p>
          </div>
        </div>
      </main>
    );
  }

  // 6) 최종 종료
  return (
    <main className="min-h-screen bg-[#070B14] text-white p-6 flex flex-col relative overflow-hidden">
      <MiniConfetti />
      <HeaderBar />
      <div className="flex-1 flex flex-col items-center justify-center text-center animate-quiz-pop">
        <Trophy className="w-20 h-20 text-amber-400 mb-4" />
        <h2 className="text-3xl font-black mb-1">Finish!</h2>
        <p className="text-slate-400 text-sm mb-6">{player.nickname}</p>
        <div className="px-8 py-4 rounded-3xl bg-amber-500/20 border border-amber-400/50 text-4xl font-black text-amber-300">
          {player.score} pts
        </div>
        <Link
          href="/"
          className="mt-8 px-6 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm font-bold inline-flex items-center gap-1.5"
        >
          <ArrowLeft className="w-4 h-4" /> Main
        </Link>
      </div>
    </main>
  );
}

export default function PlayPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#070B14] text-slate-400 flex items-center justify-center text-sm">
          Loading...
        </main>
      }
    >
      <PlayContent />
    </Suspense>
  );
}