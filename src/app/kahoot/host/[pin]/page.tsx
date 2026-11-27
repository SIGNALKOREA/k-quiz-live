"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { collection, doc, onSnapshot, updateDoc } from "firebase/firestore";
import { QRCodeSVG } from "qrcode.react";
import { db } from "@/lib/firebase";
import { sound } from "@/lib/sound";
import { Question } from "@/types/quiz";
import {
  Users,
  Play,
  ArrowRight,
  Trophy,
  RotateCcw,
  Volume2,
  VolumeX,
  CheckCircle2,
  XCircle,
} from "lucide-react";

interface RoomData {
  pin: string;
  lessonTitle: string;
  status: "waiting" | "question" | "result" | "leaderboard" | "finished";
  currentIndex: number;
  questionStartedAt: number;
  questions: Question[];
}

interface Player {
  id: string;
  nickname: string;
  score: number;
  lastAnsweredIndex?: number;
  lastChoice?: number;
}

const OPTION_COLORS = [
  "bg-rose-600",
  "bg-blue-600",
  "bg-amber-500",
  "bg-emerald-600",
];

const CONFETTI_COLORS = ["#f43f5e", "#f59e0b", "#10b981", "#3b82f6", "#a855f7", "#fde047"];

function ConfettiBurst() {
  const pieces = Array.from({ length: 36 }, (_, i) => ({
    id: i,
    left: `${(i * 2.8) % 100}%`,
    color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
    delay: `${(i % 9) * 0.18}s`,
    duration: `${2.2 + (i % 5) * 0.4}s`,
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

function HostRoomContent() {
  const { pin } = useParams<{ pin: string }>();
  const router = useRouter();
  const [room, setRoom] = useState<RoomData | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [timeLeft, setTimeLeft] = useState<number>(20);
  const [joinUrl, setJoinUrl] = useState<string>("");
  const [muted, setMuted] = useState<boolean>(false);
  const [audioLocked, setAudioLocked] = useState<boolean>(true);

  const prevPlayerCountRef = useRef<number>(0);
  const lastTickRef = useRef<number>(-1);

  useEffect(() => {
    if (typeof window !== "undefined" && pin) {
      setJoinUrl(`${window.location.origin}/play?pin=${pin}`);
    }
  }, [pin]);

  // 브라우저 오디오 자동 해제 감지 + 페이지 이탈 시 BGM 정지
  useEffect(() => {
    setAudioLocked(sound.isLocked());
    sound.bindAutoUnlock(() => setAudioLocked(false));
    return () => {
      sound.stopBgm();
    };
  }, []);

  // 방 상태 실시간 구독
  useEffect(() => {
    if (!pin) return;
    return onSnapshot(doc(db, "rooms", pin), (snap) => {
      if (snap.exists()) {
        setRoom(snap.data() as RoomData);
      }
    });
  }, [pin]);

  // 접속 학생 실시간 구독
  useEffect(() => {
    if (!pin) return;
    return onSnapshot(collection(db, "rooms", pin, "players"), (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() } as Player));
      if (list.length > prevPlayerCountRef.current) {
        sound.playJoin();
      }
      prevPlayerCountRef.current = list.length;
      setPlayers(list.sort((a, b) => b.score - a.score));
    });
  }, [pin]);

  // 단계별 BGM 및 효과음 전환
  useEffect(() => {
    if (!room) return;
    if (room.status === "waiting") {
      sound.startBgm("lobby");
    } else if (room.status === "question") {
      lastTickRef.current = -1;
      sound.startBgm("question");
    } else if (room.status === "result") {
      sound.stopBgm();
      sound.playCorrect();
    } else if (room.status === "leaderboard") {
      sound.stopBgm();
      sound.playLeaderboard();
    } else if (room.status === "finished") {
      sound.stopBgm();
      sound.playFanfare();
    }
  }, [room?.status, room?.currentIndex]);

  // 문제 타이머 + 마지막 5초 카운트다운 효과음
  useEffect(() => {
    if (!room || room.status !== "question") return;
    const currentQ = room.questions[room.currentIndex];
    const limit = currentQ?.timeLimit || 20;

    const timer = setInterval(() => {
      const elapsed = Math.floor((Date.now() - room.questionStartedAt) / 1000);
      const remain = Math.max(0, limit - elapsed);
      setTimeLeft(remain);

      if (remain > 0 && remain <= 5 && remain !== lastTickRef.current) {
        lastTickRef.current = remain;
        sound.playTick(true);
      }

      if (remain === 0) {
        clearInterval(timer);
        updateDoc(doc(db, "rooms", pin), { status: "result" });
      }
    }, 250);

    return () => clearInterval(timer);
  }, [room, pin]);

  const handleSoundClick = async () => {
    if (audioLocked) {
      const ok = await sound.unlock();
      if (ok) {
        setAudioLocked(false);
        setMuted(false);
        sound.setMuted(false);
      }
      return;
    }
    const next = !muted;
    setMuted(next);
    sound.setMuted(next);
  };

  const SoundButton = () => (
    <button
      onClick={handleSoundClick}
      className={`px-3.5 py-2 rounded-xl text-sm font-semibold flex items-center gap-1.5 transition ${
        audioLocked
          ? "bg-amber-500 hover:bg-amber-400 text-slate-950 animate-pulse"
          : "bg-slate-800 hover:bg-slate-700 text-white"
      }`}
    >
      {audioLocked ? (
        <>
          <Volume2 className="w-4 h-4" /> 배경음악 켜기
        </>
      ) : muted ? (
        <>
          <VolumeX className="w-4 h-4 text-rose-400" /> 음소거
        </>
      ) : (
        <>
          <Volume2 className="w-4 h-4 text-emerald-400" /> 소리 켜짐
        </>
      )}
    </button>
  );

  if (!room) {
    return (
      <main className="min-h-screen bg-slate-950 text-white flex items-center justify-center">
        방 정보를 불러오는 중...
      </main>
    );
  }

  const currentQ = room.questions[room.currentIndex];
  const answeredCount = players.filter((p) => p.lastAnsweredIndex === room.currentIndex).length;
  const isLastQuestion = room.currentIndex + 1 >= room.questions.length;

  const startQuestion = async (index: number) => {
    const ok = await sound.unlock();
    if (ok) setAudioLocked(false);
    await updateDoc(doc(db, "rooms", pin), {
      status: "question",
      currentIndex: index,
      questionStartedAt: Date.now(),
    });
  };

  const showResult = async () => {
    await updateDoc(doc(db, "rooms", pin), { status: "result" });
  };

  const showLeaderboardOrFinish = async () => {
    await updateDoc(doc(db, "rooms", pin), {
      status: isLastQuestion ? "finished" : "leaderboard",
    });
  };

  // 1) 대기실 & QR 코드 화면
  if (room.status === "waiting") {
    return (
      <main className="min-h-screen bg-slate-950 text-white p-8 flex flex-col">
        <div className="max-w-5xl w-full mx-auto flex-1 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
            <div>
              <span className="text-sm text-indigo-400 font-semibold">대기실</span>
              <h1 className="text-2xl font-bold">{room.lessonTitle}</h1>
            </div>
            <div className="flex items-center gap-3">
              <SoundButton />
              <button
                onClick={() => startQuestion(0)}
                disabled={players.length === 0}
                className="px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 font-bold flex items-center gap-2 text-lg"
              >
                <Play className="w-5 h-5" /> 게임 시작 ({players.length}명)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 flex-1 items-center">
            <div className="md:col-span-5 bg-white text-slate-900 rounded-3xl p-8 flex flex-col items-center shadow-2xl">
              <p className="text-sm font-bold text-slate-500 mb-2">스마트폰 카메라로 스캔하세요</p>
              {joinUrl && <QRCodeSVG value={joinUrl} size={230} />}
              <div className="mt-6 text-center">
                <p className="text-xs text-slate-500">접속 PIN 번호</p>
                <p className="text-4xl font-black tracking-widest text-indigo-700">{room.pin}</p>
              </div>
              <p className="mt-3 text-xs text-slate-400 break-all text-center">{joinUrl}</p>
            </div>

            <div className="md:col-span-7 bg-slate-900 border border-slate-800 rounded-3xl p-6 min-h-[360px]">
              <div className="flex items-center gap-2 text-lg font-bold mb-4">
                <Users className="w-5 h-5 text-indigo-400" />
                접속한 학생 ({players.length}명)
              </div>
              {players.length === 0 ? (
                <p className="text-slate-500 mt-20 text-center">
                  학생들이 QR 코드를 스캔해 입장하기를 기다리고 있습니다...
                </p>
              ) : (
                <div className="flex flex-wrap gap-3">
                  {players.map((p) => (
                    <span
                      key={p.id}
                      className="animate-quiz-pop px-4 py-2 rounded-xl bg-indigo-600/30 border border-indigo-500/50 font-bold text-lg"
                    >
                      {p.nickname}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    );
  }

  // 2) 문제 출제 & 3) 같은 화면에서 정답/오답 공개(교사 설명용)
  if ((room.status === "question" || room.status === "result") && currentQ) {
    const isRevealed = room.status === "result";
    const isUrgent = !isRevealed && timeLeft <= 5;

    const choiceCounts = [0, 1, 2, 3].map(
      (idx) =>
        players.filter(
          (p) => p.lastAnsweredIndex === room.currentIndex && p.lastChoice === idx
        ).length
    );
    const totalAnswered = Math.max(1, choiceCounts.reduce((a, b) => a + b, 0));

    return (
      <main className="min-h-screen bg-slate-950 text-white p-8 flex flex-col justify-between">
        {/* 상단 바 */}
        <div className="max-w-5xl w-full mx-auto flex flex-wrap items-center justify-between gap-4">
          <span className="px-4 py-1.5 rounded-full bg-slate-800 font-bold">
            문제 {room.currentIndex + 1} / {room.questions.length}
          </span>

          {isRevealed ? (
            <div className="animate-quiz-pop flex items-center gap-2 px-5 py-2 rounded-2xl bg-emerald-500/20 border border-emerald-400/60 text-emerald-300 font-black text-xl">
              <CheckCircle2 className="w-6 h-6" />
              정답: {currentQ.answerIndex + 1}번
            </div>
          ) : (
            <div
              className={`text-4xl font-black px-5 py-1.5 rounded-2xl transition ${
                isUrgent
                  ? "bg-rose-600/30 text-rose-400 animate-pulse scale-110"
                  : "text-amber-400"
              }`}
            >
              {timeLeft}초
            </div>
          )}

          <div className="flex items-center gap-3">
            <span className="text-slate-300 font-semibold">
              제출: {answeredCount} / {players.length}명
            </span>
            <SoundButton />
            {isRevealed ? (
              <button
                onClick={showLeaderboardOrFinish}
                className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 font-bold flex items-center gap-2 shadow-lg"
              >
                {isLastQuestion ? "최종 순위 보기" : "중간 순위 보기"}
                <ArrowRight className="w-5 h-5" />
              </button>
            ) : (
              <button
                onClick={showResult}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm font-semibold"
              >
                마감하고 정답 보기
              </button>
            )}
          </div>
        </div>

        {/* 문제 본문 (단문은 중앙 크게 / 2줄 이상 대화문은 왼쪽 정렬 카드) */}
<div className="max-w-4xl w-full mx-auto text-center my-8">
  <h2
  className={`font-extrabold leading-snug whitespace-pre-wrap ${
    currentQ.question.includes("\n")
      ? "text-3xl md:text-4xl inline-block text-left bg-slate-900/80 border border-slate-800 rounded-3xl px-8 py-6 shadow-xl"
      : "text-4xl md:text-5xl"
  }`}
>
  {currentQ.question}
</h2>
  {isRevealed && (
    <p className="mt-4 text-sm text-slate-400">
      정답과 오답을 설명한 뒤 우측 상단의{" "}
      <b className="text-white">
        {isLastQuestion ? "최종 순위 보기" : "중간 순위 보기"}
      </b>{" "}
      버튼을 눌러주세요.
    </p>
  )}
</div>

        {/* 4개 보기 카드 (정답 공개 시 애니메이션 + 선택 인원 표시) */}
        <div className="max-w-5xl w-full mx-auto grid grid-cols-1 md:grid-cols-2 gap-4">
          {currentQ.options.map((opt, idx) => {
            const isAnswer = idx === currentQ.answerIndex;
            const count = choiceCounts[idx];
            const ratio = answeredCount > 0 ? Math.round((count / totalAnswered) * 100) : 0;

            return (
              <div
                key={`${room.currentIndex}-${idx}-${isRevealed}`}
                className={`${OPTION_COLORS[idx]} relative overflow-hidden rounded-2xl p-6 transition-all duration-500 shadow-lg ${
                  isRevealed
                    ? isAnswer
                      ? "animate-answer-glow scale-[1.03] z-10"
                      : "opacity-35 scale-[0.98] grayscale-[25%]"
                    : ""
                }`}
              >
                {/* 응답 비율 배경 게이지 (정답 공개 시 표시) */}
                {isRevealed && (
                  <div
                    style={{ width: `${ratio}%` }}
                    className="absolute inset-y-0 left-0 bg-white/15 transition-all duration-700 pointer-events-none"
                  />
                )}

                <div className="relative flex items-center justify-between gap-4">
                  <div className="flex items-center gap-4 text-2xl font-bold min-w-0">
                    <span className="w-10 h-10 rounded-xl bg-black/25 flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <span className="leading-snug break-words">{opt}</span>
                  </div>

                  {isRevealed && (
                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="px-3 py-1 rounded-full bg-black/35 text-sm font-extrabold">
                        {count}명 ({ratio}%)
                      </span>
                      {isAnswer ? (
                        <span className="w-10 h-10 rounded-full bg-white text-emerald-600 flex items-center justify-center shadow-md">
                          <CheckCircle2 className="w-7 h-7" />
                        </span>
                      ) : (
                        <span className="w-9 h-9 rounded-full bg-black/30 text-white/80 flex items-center justify-center">
                          <XCircle className="w-6 h-6" />
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </main>
    );
  }

  // 4) 중간 순위 화면 ('중간 순위 보기' 클릭 후 표시)
  if (room.status === "leaderboard") {
    return (
      <main className="min-h-screen bg-slate-950 text-white p-8 flex flex-col">
        <div className="max-w-4xl w-full mx-auto space-y-8 flex-1 flex flex-col justify-center">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <span className="text-sm font-bold text-indigo-400">
                문제 {room.currentIndex + 1} / {room.questions.length} 완료
              </span>
              <h2 className="text-3xl font-black mt-1">현재 중간 순위</h2>
            </div>

            <div className="flex items-center gap-3">
              <SoundButton />
              <button
                onClick={() => startQuestion(room.currentIndex + 1)}
                className="px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 font-bold flex items-center gap-2 text-lg shadow-lg"
              >
                다음 문제
                <ArrowRight className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 space-y-3">
            {players.slice(0, 5).map((p, i) => (
              <div
                key={p.id}
                style={{ animationDelay: `${i * 0.08}s` }}
                className={`animate-quiz-pop flex items-center justify-between px-6 py-4 rounded-2xl ${
                  i === 0
                    ? "bg-indigo-600/30 border border-indigo-400/60"
                    : "bg-slate-800/80"
                }`}
              >
                <div className="flex items-center gap-4">
                  <span className="text-2xl font-black text-indigo-400 w-12">{i + 1}위</span>
                  <span className="text-xl font-bold">{p.nickname}</span>
                </div>
                <span className="text-2xl font-extrabold text-amber-300">{p.score}점</span>
              </div>
            ))}
          </div>
        </div>
      </main>
    );
  }

  // 5) 최종 시상대 화면
  return (
    <main className="min-h-screen bg-slate-950 text-white p-8 flex flex-col items-center justify-center relative overflow-hidden">
      <ConfettiBurst />

      <div className="absolute top-6 right-6 z-10">
        <SoundButton />
      </div>

      <Trophy className="w-20 h-20 text-amber-400 mb-4 animate-quiz-pop" />
      <h1 className="text-4xl font-black mb-2 animate-quiz-pop">최종 순위 발표</h1>
      <p className="text-slate-400 mb-10">{room.lessonTitle}</p>

      <div className="w-full max-w-xl space-y-3 mb-10 z-10">
        {players.slice(0, 5).map((p, i) => (
          <div
            key={p.id}
            style={{ animationDelay: `${i * 0.12}s` }}
            className={`animate-quiz-pop flex items-center justify-between px-6 py-4 rounded-2xl ${
              i === 0
                ? "bg-gradient-to-r from-amber-400 to-yellow-500 text-slate-950 font-black scale-105 shadow-xl"
                : "bg-slate-900 border border-slate-800"
            }`}
          >
            <div className="flex items-center gap-4 text-xl">
              <span>{i + 1}등</span>
              <span>{p.nickname}</span>
            </div>
            <span className="text-xl font-extrabold">{p.score}점</span>
          </div>
        ))}
      </div>

      <button
        onClick={() => {
          sound.stopBgm();
          router.push("/kahoot");
        }}
        className="z-10 px-6 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 font-semibold flex items-center gap-2"
      >
        <RotateCcw className="w-4 h-4" /> 다른 단원 선택하기
      </button>
    </main>
  );
}

export default function HostRoomPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-slate-950 text-white flex items-center justify-center">
          방 정보를 불러오는 중...
        </main>
      }
    >
      <HostRoomContent />
    </Suspense>
  );
}