"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import TrapdoorArena3D from "@/components/TrapdoorArena3D";
import Link from "next/link";
import GlbCharacterPreview from "@/components/GlbCharacterPreview";
import { useParams } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import {
  collection,
  doc,
  onSnapshot,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import {
  TrapdoorPlayer,
  TrapdoorRoom,
} from "@/components/TrapdoorAvatar";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Eye,
  Play,
  RotateCcw,
  Trophy,
  Users,
  Volume2,
  VolumeX,
} from "lucide-react";

class SplashSfx {
  private ctx: AudioContext | null = null;

  private ensureCtx(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  unlock() {
    this.ensureCtx();
  }

  playTick(muted: boolean, urgent = false) {
    if (muted) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(urgent ? 880 : 520, now);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  playSplash(muted: boolean) {
    if (muted) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 1) 트랩도어 열리는 소리
    const dropOsc = ctx.createOscillator();
    const dropGain = ctx.createGain();
    dropOsc.type = "triangle";
    dropOsc.frequency.setValueAtTime(340, now);
    dropOsc.frequency.exponentialRampToValueAtTime(90, now + 0.28);
    dropGain.gain.setValueAtTime(0.14, now);
    dropGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    dropOsc.connect(dropGain);
    dropGain.connect(ctx.destination);
    dropOsc.start(now);
    dropOsc.stop(now + 0.31);

    // 2) 물 첨벙 화이트노이즈 버스트
    const bufferSize = Math.floor(ctx.sampleRate * 0.42);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.14));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(950, now + 0.12);
    filter.Q.setValueAtTime(1.1, now + 0.12);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, now);
    nGain.gain.linearRampToValueAtTime(0.24, now + 0.16);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now + 0.1);
  }

  playFanfare(muted: boolean) {
    if (muted) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      const t = now + i * 0.09;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }
}


function TrapdoorHostContent() {
  const params = useParams<{ pin: string }>();
  const pin = String(params?.pin || "");
  const sfxRef = useRef<SplashSfx | null>(null);

  const [origin, setOrigin] = useState("");
  const [room, setRoom] = useState<TrapdoorRoom | null>(null);
  const [players, setPlayers] = useState<TrapdoorPlayer[]>([]);
  const [timeLeft, setTimeLeft] = useState<number>(0);
  const [muted, setMuted] = useState(false);
  const [copied, setCopied] = useState(false);

  const mutedRef = useRef(muted);
  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  const playersRef = useRef<TrapdoorPlayer[]>([]);
  useEffect(() => {
    playersRef.current = players;
  }, [players]);

  const revealingKeyRef = useRef<string>("");
  const lastTickRef = useRef<number>(-1);

  useEffect(() => {
    setOrigin(window.location.origin);
    sfxRef.current = new SplashSfx();
  }, []);

  // 방 & 플레이어 실시간 구독
  useEffect(() => {
    if (!pin) return;
    const unsubRoom = onSnapshot(doc(db, "rooms", pin), (snap) => {
      if (snap.exists()) {
        setRoom(snap.data() as TrapdoorRoom);
      }
    });
    const unsubPlayers = onSnapshot(collection(db, "rooms", pin, "players"), (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() } as TrapdoorPlayer));
      // 기존
    list.sort((a, b) => (a.joinedAt ?? 0) - (b.joinedAt ?? 0));
      setPlayers(list);
    });
    return () => {
      unsubRoom();
      unsubPlayers();
    };
  }, [pin]);

  const currentQ = room ? room.questions[room.currentIndex] : null;
  const joinUrl = origin ? `${origin}/trapdoor/play?pin=${pin}` : "";

  // 정답 공개 & 점수 반영 (트랩도어 오픈!)
  const handleReveal = useCallback(async () => {
    if (!room || !currentQ || room.status !== "question") return;
    const key = `${room.currentIndex}-${room.questionStartedAt}`;
    if (revealingKeyRef.current === key) return;
    revealingKeyRef.current = key;

    try {
      const batch = writeBatch(db);
      batch.update(doc(db, "rooms", pin), { status: "reveal" });

      for (const p of playersRef.current) {
        const pRef = doc(db, "rooms", pin, "players", p.id);
        if (p.choice === currentQ.answerIndex) {
          const nextStreak = (p.streak || 0) + 1;
          const gained = 100 + Math.min(nextStreak - 1, 5) * 20;
          batch.update(pRef, {
            score: (p.score || 0) + gained,
            streak: nextStreak,
            lastResult: "safe",
            lastGained: gained,
          });
        } else {
          batch.update(pRef, {
            streak: 0,
            lastResult: "drop",
            lastGained: 0,
          });
        }
      }

      await batch.commit();
      sfxRef.current?.playSplash(mutedRef.current);
    } catch (err) {
      revealingKeyRef.current = "";
      console.error("Reveal error:", err);
    }
  }, [room, currentQ, pin]);

  // 카운트다운 타이머
  useEffect(() => {
    if (!room || !currentQ || room.status !== "question") {
      lastTickRef.current = -1;
      return;
    }

    const tick = () => {
      const elapsedSec = (Date.now() - room.questionStartedAt) / 1000;
      const remain = Math.max(0, Math.ceil(currentQ.timeLimit - elapsedSec));
      setTimeLeft(remain);

      if (remain <= 3 && remain > 0 && lastTickRef.current !== remain) {
        lastTickRef.current = remain;
        sfxRef.current?.playTick(mutedRef.current, remain === 1);
      }

      if (elapsedSec >= currentQ.timeLimit) {
        handleReveal();
      }
    };

    tick();
    const timer = setInterval(tick, 200);
    return () => clearInterval(timer);
  }, [room, currentQ, handleReveal]);

  const handleStartGame = async () => {
    if (!room) return;
    sfxRef.current?.unlock();
    const batch = writeBatch(db);
    batch.update(doc(db, "rooms", pin), {
      status: "question",
      currentIndex: 0,
      questionStartedAt: Date.now(),
    });
    for (const p of players) {
      batch.update(doc(db, "rooms", pin, "players", p.id), {
        choice: null,
        score: 0,
        streak: 0,
        lastResult: null,
        lastGained: 0,
      });
    }
    await batch.commit();
  };

  const handleNextQuestion = async () => {
    if (!room) return;
    sfxRef.current?.unlock();

    if (room.currentIndex + 1 < room.questions.length) {
      const batch = writeBatch(db);
      batch.update(doc(db, "rooms", pin), {
        status: "question",
        currentIndex: room.currentIndex + 1,
        questionStartedAt: Date.now(),
      });
      // 매 문제 전원 다시 무대로 복귀!
      for (const p of players) {
        batch.update(doc(db, "rooms", pin, "players", p.id), {
          choice: null,
          lastResult: null,
          lastGained: 0,
        });
      }
      await batch.commit();
    } else {
      await updateDoc(doc(db, "rooms", pin), { status: "finished" });
      sfxRef.current?.playFanfare(mutedRef.current);
    }
  };

  const handleCopyJoinUrl = async () => {
    if (!joinUrl) return;
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      window.prompt("Join URL:", joinUrl);
    }
  };

 

  const rankedPlayers = useMemo(
    () => [...players].sort((a, b) => (b.score || 0) - (a.score || 0)),
    [players]
  );

  const answeredCount = players.filter((p) => p.choice === 0 || p.choice === 1).length;
  const redCount = players.filter((p) => p.choice === 0).length;
  const blueCount = players.filter((p) => p.choice === 1).length;

  if (!room) {
    return (
      <main className="min-h-screen bg-[#070B14] text-white flex items-center justify-center p-6">
        <p className="text-sm font-bold text-slate-400">Loading Room {pin}...</p>
      </main>
    );
  }

  const isReveal = room.status === "reveal";
  const redOpen = isReveal && currentQ?.answerIndex === 1;
  const blueOpen = isReveal && currentQ?.answerIndex === 0;
  const safeCount = players.filter((p) => p.lastResult === "safe").length;
  const dropCount = players.filter((p) => p.lastResult === "drop").length;

  return (
    <main className="min-h-screen bg-[#07182B] text-white flex flex-col overflow-hidden">
      <style>{`
        @keyframes poolFlow {
          0% { background-position: 0 0, 0 0; }
          100% { background-position: 64px 64px, -64px 32px; }
        }
        @keyframes splashRing {
          0% { transform: translate(-50%, -50%) scale(0.3); opacity: 0.95; }
          100% { transform: translate(-50%, -50%) scale(2.1); opacity: 0; }
        }
        @keyframes floatScore {
          0% { transform: translate(-50%, 0); opacity: 1; }
          100% { transform: translate(-50%, -26px); opacity: 0; }
        }
        .pool-bg {
          background-color: #14B8D4;
          background-image:
            radial-gradient(circle at 20% 25%, rgba(255,255,255,0.28) 0 18px, transparent 19px),
            radial-gradient(circle at 80% 75%, rgba(255,255,255,0.22) 0 22px, transparent 23px),
            repeating-linear-gradient(45deg, rgba(255,255,255,0.09) 0 16px, transparent 16px 32px),
            repeating-linear-gradient(-45deg, rgba(6,182,212,0.35) 0 16px, transparent 16px 32px);
          background-size: 160px 160px, 180px 180px, 64px 64px, 64px 64px;
          animation: poolFlow 8s linear infinite;
        }
        .splash-ring {
          animation: splashRing 0.85s ease-out forwards;
        }
        .float-score {
          animation: floatScore 1.2s ease-out forwards;
        }
      `}</style>

      {/* Top HUD */}
      <header className="relative z-20 px-4 sm:px-6 py-3 bg-slate-950/85 border-b border-white/10 backdrop-blur-md flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/trapdoor"
            className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 hover:bg-slate-800 text-xs font-bold inline-flex items-center gap-1 shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Exit
          </Link>
          <div className="min-w-0">
            <p className="text-sm sm:text-base font-black text-white truncate">{room.title}</p>
            <p className="text-[11px] font-bold text-cyan-300">PIN: {pin}</p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {room.status !== "waiting" && room.status !== "finished" && (
            <span className="px-3 py-1 rounded-full bg-indigo-500/20 border border-indigo-400/40 text-indigo-100 text-xs font-black">
              Q {room.currentIndex + 1} / {room.questions.length}
            </span>
          )}
          <span className="px-3 py-1 rounded-full bg-slate-900 border border-slate-700 text-slate-200 text-xs font-extrabold inline-flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-cyan-400" />
            {players.length}
          </span>
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            aria-label="Sound"
            className="p-2 rounded-xl bg-slate-900 border border-slate-700 hover:bg-slate-800 cursor-pointer"
          >
            {muted ? (
              <VolumeX className="w-4 h-4 text-rose-400" />
            ) : (
              <Volume2 className="w-4 h-4 text-emerald-400" />
            )}
          </button>
        </div>
      </header>

      {/* ======================================================
          1) FINISHED PODIUM VIEW
      ====================================================== */}
      {room.status === "finished" ? (
        <div className="flex-1 pool-bg flex items-center justify-center p-5">
          <div className="w-full max-w-2xl bg-slate-950/92 border border-white/15 rounded-3xl p-6 sm:p-8 space-y-6 shadow-2xl backdrop-blur-md">
            <div className="text-center space-y-1">
              <Trophy className="w-12 h-12 text-amber-400 mx-auto" />
              <h2 className="text-3xl font-black text-white">Final Podium</h2>
              <p className="text-xs font-bold text-slate-400">{room.title}</p>
            </div>

            {/* Top 3 Podium */}
            {rankedPlayers.length > 0 && (
              <div className="grid grid-cols-3 gap-3 items-end pt-4">
                {[1, 0, 2].map((rankIdx) => {
                  const p = rankedPlayers[rankIdx];
                  if (!p) return <div key={rankIdx} />;
                  const heightClass =
                    rankIdx === 0 ? "h-32 bg-amber-500/25 border-amber-400" : rankIdx === 1 ? "h-24 bg-slate-400/20 border-slate-300/60" : "h-20 bg-orange-500/20 border-orange-400/60";
                  const medal = rankIdx === 0 ? "🥇" : rankIdx === 1 ? "🥈" : "🥉";
                  return (
                    <div key={p.id} className="flex flex-col items-center">
                      <GlbCharacterPreview
                        modelId={p.avatar?.model || "char1"}
                        transparent
                        celebrate
                        className={
                          rankIdx === 0
                            ? "w-32 h-32 sm:w-36 sm:h-36"
                            : "w-24 h-24 sm:w-28 sm:h-28"
                        }
                      />
                      <p className="text-sm font-black text-white truncate max-w-full mt-1">
                        {p.name}
                      </p>
                      <div
                        className={`w-full mt-2 rounded-t-2xl border-t-2 border-x flex flex-col items-center justify-center ${heightClass}`}
                      >
                        <span className="text-2xl">{medal}</span>
                        <span className="text-sm font-black text-white">{p.score} pts</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* 4위 이하 순위 (이름 & 점수만) */}
            {rankedPlayers.length > 3 && (
              <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
                {rankedPlayers.slice(3).map((p, idx) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-2xl bg-slate-900 border border-slate-800"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-7 text-xs font-black text-slate-400 text-center shrink-0">
                        #{idx + 4}
                      </span>
                      <span className="font-bold text-sm text-white truncate">
                        {p.name}
                      </span>
                    </div>
                    <span className="font-black text-sm text-amber-300 shrink-0">
                      {p.score} pts
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={handleStartGame}
                className="py-3 rounded-2xl bg-cyan-600 hover:bg-cyan-500 font-black text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" /> Play Again
              </button>
              <Link
                href="/trapdoor"
                className="py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 font-bold text-sm inline-flex items-center justify-center gap-2"
              >
                <ArrowLeft className="w-4 h-4" /> New Unit
              </Link>
            </div>
          </div>
        </div>
      ) : (
        /* ======================================================
           2) POOL ARENA (WAITING / QUESTION / REVEAL)
        ====================================================== */
        <div className="flex-1 pool-bg relative flex flex-col items-center justify-between p-4 sm:p-6 gap-4">
          {/* 장식용 수영장 튜브 */}
          <div className="pointer-events-none absolute top-10 left-8 w-20 h-20 rounded-full border-[14px] border-rose-400/75 shadow-lg hidden md:block" />
          <div className="pointer-events-none absolute bottom-12 right-10 w-24 h-24 rounded-full border-[16px] border-amber-300/75 shadow-lg hidden md:block" />

          {/* 상단 카드: 로비 QR OR 문제 & A/B 선택지 */}
          {room.status === "waiting" ? (
            <div className="relative z-10 w-full max-w-3xl bg-slate-950/90 border border-white/15 rounded-3xl p-5 sm:p-6 shadow-2xl backdrop-blur-md flex flex-col sm:flex-row items-center justify-between gap-5">
              <div className="flex items-center gap-5">
                <div className="bg-white p-3 rounded-2xl shadow-lg shrink-0">
                  {joinUrl && <QRCodeSVG value={joinUrl} size={132} level="M" />}
                </div>
                <div className="space-y-1.5">
                  <span className="px-2.5 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 text-xs font-extrabold">
                    📱 Scan & Build Avatar
                  </span>
                  <p className="text-3xl sm:text-4xl font-black tracking-widest text-white">
                    {pin}
                  </p>
                  <button
                    type="button"
                    onClick={handleCopyJoinUrl}
                    className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {copied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" /> Copy Link
                      </>
                    )}
                  </button>
                </div>
              </div>

              <button
                type="button"
                disabled={players.length === 0}
                onClick={handleStartGame}
                className="w-full sm:w-auto px-8 py-4 rounded-2xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-black text-lg inline-flex items-center justify-center gap-2 shadow-xl shadow-emerald-500/30 transition cursor-pointer"
              >
                <Play className="w-5 h-5 fill-current" />
                Start ({players.length})
              </button>
            </div>
          ) : (
            currentQ && (
              <div className="relative z-10 w-full max-w-4xl space-y-3">
                {/* 문제 박스 + 타이머 */}
                <div className="bg-white text-slate-900 rounded-3xl px-6 py-4 shadow-xl border-4 border-slate-900/10 flex items-center justify-between gap-4">
                  <div className="flex-1 text-center">
                    <p className="text-xl sm:text-3xl font-black tracking-tight break-keep whitespace-pre-line">
  {currentQ.prompt}
</p>
                    {isReveal && currentQ.guide && (
                      <p className="text-xs sm:text-sm font-bold text-indigo-600 mt-1">
                        💡 {currentQ.guide}
                      </p>
                    )}
                  </div>

                  {/* 타이머 / 결과 배지 */}
                  <div className="shrink-0">
                    {room.status === "question" ? (
                      <div
                        className={`w-16 h-16 rounded-2xl flex flex-col items-center justify-center font-black border-2 transition ${
                          timeLeft <= 3
                            ? "bg-rose-500 text-white border-rose-300 animate-pulse"
                            : "bg-slate-900 text-white border-slate-700"
                        }`}
                      >
                        <span className="text-2xl leading-none">{timeLeft}</span>
                        <span className="text-[10px] opacity-75">
                          {answeredCount}/{players.length}
                        </span>
                      </div>
                    ) : (
                      <div className="px-3.5 py-2 rounded-2xl bg-slate-900 text-white text-center">
                        <p className="text-xs font-black text-emerald-400">
                          SAFE {safeCount}
                        </p>
                        <p className="text-xs font-black text-sky-300">
                          SPLASH {dropCount}
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {/* 빨강(A) / 파랑(B) 보기 카드 */}
                <div className="grid grid-cols-2 gap-3 sm:gap-4">
                  <div
                    className={`rounded-2xl px-4 py-3.5 border-4 text-center shadow-lg transition-all ${
                      isReveal && currentQ.answerIndex === 0
                        ? "bg-rose-500 border-amber-300 text-white scale-[1.02] ring-4 ring-amber-300/60"
                        : redOpen
                        ? "bg-slate-900/60 border-slate-700 text-slate-400 opacity-55 line-through"
                        : "bg-white border-rose-500 text-rose-600"
                    }`}
                  >
                    <div className="flex items-center justify-center gap-2">
                      <span className="px-2 py-0.5 rounded-md bg-rose-500 text-white text-xs font-black">
                        A
                      </span>
                      <span className="text-lg sm:text-2xl font-black break-words">
                        {currentQ.options[0]}
                      </span>
                      <span className="text-xs font-extrabold opacity-75">({redCount})</span>
                    </div>
                  </div>

                  <div
                    className={`rounded-2xl px-4 py-3.5 border-4 text-center shadow-lg transition-all ${
                      isReveal && currentQ.answerIndex === 1
                        ? "bg-blue-500 border-amber-300 text-white scale-[1.02] ring-4 ring-amber-300/60"
                        : blueOpen
                        ? "bg-slate-900/60 border-slate-700 text-slate-400 opacity-55 line-through"
                        : "bg-white border-blue-500 text-blue-600"
                    }`}
                  >
                    <div className="flex items-center justify-center gap-2">
                      <span className="px-2 py-0.5 rounded-md bg-blue-500 text-white text-xs font-black">
                        B
                      </span>
                      <span className="text-lg sm:text-2xl font-black break-words">
                        {currentQ.options[1]}
                      </span>
                      <span className="text-xs font-extrabold opacity-75">({blueCount})</span>
                    </div>
                  </div>
                </div>
              </div>
            )
          )}

      
          {/* 중앙: 3D 수영장 무대 & 양문형 트랩도어 */}
<div className="relative z-10 w-full max-w-5xl flex-1 min-h-[380px] sm:min-h-[460px]">
  <TrapdoorArena3D
    players={players}
    status={room.status}
    answerIndex={currentQ ? currentQ.answerIndex : null}
  />
</div>

          {/* 하단 교사 컨트롤 바 */}
          <div className="relative z-10 w-full max-w-4xl flex items-center justify-between gap-3">
            {/* 실시간 TOP 3 미니 점수 */}
            <div className="flex items-center gap-2 overflow-x-auto">
              {rankedPlayers.slice(0, 3).map((p, idx) => (
                <div
                  key={p.id}
                  className="px-3 py-1.5 rounded-xl bg-slate-950/80 border border-white/15 backdrop-blur-md text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
                >
                  <span>{idx === 0 ? "🥇" : idx === 1 ? "🥈" : "🥉"}</span>
                  <span className="text-white max-w-[80px] truncate">{p.name}</span>
                  <span className="text-amber-300 font-black">{p.score}</span>
                </div>
              ))}
            </div>

            {room.status === "question" && (
              <button
                type="button"
                onClick={handleReveal}
                className="px-5 py-2.5 rounded-2xl bg-slate-950/90 hover:bg-slate-900 border border-white/20 text-white text-sm font-black inline-flex items-center gap-2 shadow-lg cursor-pointer shrink-0"
              >
                <Eye className="w-4 h-4 text-amber-300" /> Open Trapdoor
              </button>
            )}

            {room.status === "reveal" && (
              <button
                type="button"
                onClick={handleNextQuestion}
                className="px-6 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-black inline-flex items-center gap-2 shadow-xl shadow-indigo-900/50 cursor-pointer shrink-0"
              >
                <span>
                  {room.currentIndex + 1 < room.questions.length
                    ? "Next Question"
                    : "Final Podium"}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      )}
    </main>
  );
}

export default function TrapdoorHostPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#070B14] text-white flex items-center justify-center p-6">
          <p className="text-sm font-bold text-slate-400">Loading Room...</p>
        </main>
      }
    >
      <TrapdoorHostContent />
    </Suspense>
  );
}