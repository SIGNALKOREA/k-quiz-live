"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { doc, getDoc, onSnapshot, setDoc, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import GlbCharacterPreview from "@/components/GlbCharacterPreview";
import {
  AvatarConfig,
  createRandomAvatar,
  DEFAULT_AVATAR,
  MODEL_OPTIONS,
  TrapdoorPlayer,
  TrapdoorRoom,
} from "@/components/TrapdoorAvatar";
import { ArrowLeft, Check, Shuffle, Sparkles, Trophy, Waves } from "lucide-react";

function getModelMeta(modelId?: string) {
  return MODEL_OPTIONS.find((m) => m.id === modelId) || MODEL_OPTIONS[0];
}

export default function TrapdoorPlayPage() {
  const [pin, setPin] = useState("");
  const [name, setName] = useState("");
  const [avatar, setAvatar] = useState<AvatarConfig>(DEFAULT_AVATAR);

  const [joinedPin, setJoinedPin] = useState<string | null>(null);
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const [room, setRoom] = useState<TrapdoorRoom | null>(null);
  const [me, setMe] = useState<TrapdoorPlayer | null>(null);

  // URL ?pin= 자동 채우기 + 세션 복구
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const pinParam = (params.get("pin") || "").trim();
    if (pinParam) {
      setPin(pinParam);
      const savedId = sessionStorage.getItem(`trapdoor_pid_${pinParam}`);
      if (savedId) {
        setJoinedPin(pinParam);
        setPlayerId(savedId);
      }
    }
    setAvatar(createRandomAvatar());
  }, []);

  // 입장 후 방 & 내 플레이어 상태 실시간 구독
  useEffect(() => {
    if (!joinedPin || !playerId) return;

    const unsubRoom = onSnapshot(doc(db, "rooms", joinedPin), (snap) => {
      if (snap.exists()) {
        setRoom(snap.data() as TrapdoorRoom);
      }
    });
    const unsubMe = onSnapshot(doc(db, "rooms", joinedPin, "players", playerId), (snap) => {
      if (snap.exists()) {
        setMe({ id: snap.id, ...snap.data() } as TrapdoorPlayer);
      }
    });

    return () => {
      unsubRoom();
      unsubMe();
    };
  }, [joinedPin, playerId]);

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPin = pin.trim();
    const cleanName = name.trim();
    if (!cleanPin || !cleanName) return;

    setErrorMsg("");
    setJoining(true);
    try {
      const roomSnap = await getDoc(doc(db, "rooms", cleanPin));
      if (!roomSnap.exists()) {
        setErrorMsg("Room PIN not found.");
        return;
      }

      const data = roomSnap.data() as TrapdoorRoom;
      if (data.gameType !== "trapdoor") {
        setErrorMsg("This PIN is for a different game.");
        return;
      }

      const newPid = `p_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const playerDoc: Omit<TrapdoorPlayer, "id"> = {
        name: cleanName.slice(0, 12),
        avatar,
        choice: null,
        score: 0,
        streak: 0,
        lastResult: null,
        lastGained: 0,
        joinedAt: Date.now(),
      };

      await setDoc(doc(db, "rooms", cleanPin, "players", newPid), playerDoc);
      sessionStorage.setItem(`trapdoor_pid_${cleanPin}`, newPid);
      setJoinedPin(cleanPin);
      setPlayerId(newPid);
    } catch (err) {
      console.error("Join error:", err);
      setErrorMsg("Failed to join. Please try again.");
    } finally {
      setJoining(false);
    }
  };

  const handleSelectChoice = async (choice: 0 | 1) => {
    if (!joinedPin || !playerId || !room || room.status !== "question") return;
    try {
      await updateDoc(doc(db, "rooms", joinedPin, "players", playerId), { choice });
    } catch (err) {
      console.error("Choice error:", err);
    }
  };

  // ======================================================
  // 1) 입장 & 3D 캐릭터 선택 화면
  // ======================================================
  if (!joinedPin || !playerId) {
    return (
      <main className="min-h-screen bg-[#070B14] text-white px-4 py-6 flex flex-col items-center justify-center">
        <form
          onSubmit={handleJoin}
          className="w-full max-w-md bg-slate-900/95 border border-white/15 rounded-3xl p-5 sm:p-6 space-y-4 shadow-2xl"
        >
          <div className="flex items-center justify-between">
            <Link
              href="/"
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300"
              aria-label="Main"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div className="flex items-center gap-1.5 text-cyan-300 font-black text-sm">
              <Waves className="w-4 h-4" /> Splash Quiz
            </div>
            <button
              type="button"
              onClick={() => setAvatar(createRandomAvatar())}
              className="px-2.5 py-1.5 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/35 border border-indigo-400/40 text-indigo-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <Shuffle className="w-3.5 h-3.5" /> Random
            </button>
          </div>

          {/* 3D 캐릭터 실시간 미리보기 */}
          <div className="relative">
            <span className="pointer-events-none absolute top-2.5 left-1/2 -translate-x-1/2 z-10 px-3 py-0.5 rounded-full bg-slate-950/85 border border-white/15 text-xs font-extrabold text-white">
              {name.trim() || "Player"}
            </span>
            <GlbCharacterPreview modelId={avatar.model}/>
          </div>

          {/* 캐릭터 & 색상 선택 컨트롤 */}
          <div className="space-y-3 bg-slate-950/80 border border-slate-800 rounded-2xl p-3.5">
            <div className="space-y-1.5">
              <span className="text-[11px] font-bold text-cyan-300">캐릭터 선택</span>
              <div className="grid grid-cols-3 gap-2">
                {MODEL_OPTIONS.map((m) => {
                  const selected = avatar.model === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setAvatar((a) => ({ ...a, model: m.id }))}
                      className={`py-2 rounded-xl text-xs font-extrabold border cursor-pointer transition ${
                        selected
                          ? "bg-cyan-500/25 border-cyan-400 text-white"
                          : "bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-600"
                      }`}
                    >
                       {m.label}
                    </button>
                  );
                })}
              </div>
            </div>

            
          </div>

          {/* PIN & 닉네임 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              required
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
              placeholder="PIN (6 digits)"
              className="w-full px-4 py-3 rounded-2xl bg-slate-950 border border-slate-700 focus:border-cyan-400 focus:outline-none text-center font-black tracking-widest text-base"
            />
            <input
              type="text"
              maxLength={12}
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nickname"
              className="w-full px-4 py-3 rounded-2xl bg-slate-950 border border-slate-700 focus:border-cyan-400 focus:outline-none text-center font-bold text-base"
            />
          </div>

          {errorMsg && (
            <p className="text-xs font-bold text-rose-400 text-center">{errorMsg}</p>
          )}

          <button
            type="submit"
            disabled={joining || !pin.trim() || !name.trim()}
            className="w-full py-3.5 rounded-2xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-slate-950 font-black text-base shadow-lg shadow-cyan-500/25 transition cursor-pointer"
          >
            {joining ? "Joining..." : "Join Game"}
          </button>
        </form>
      </main>
    );
  }

  // ======================================================
  // 2) 게임 진행 화면 (Waiting / Question / Reveal / Finished)
  // ======================================================
  const currentQ = room ? room.questions?.[room.currentIndex] : null;
  const myModelId = me?.avatar?.model || avatar.model || "char1";
  const myModelMeta = getModelMeta(myModelId);

  return (
    <main className="min-h-screen bg-[#070B14] text-white flex flex-col">
      {/* 상단 플레이어 바 */}
      <header className="px-4 py-3 bg-slate-900/90 border-b border-white/10 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="w-9 h-9 rounded-xl border border-white/20 flex items-center justify-center text-lg shrink-0"
            
          >
            
          </div>
          <div className="min-w-0">
            <p className="text-sm font-black text-white truncate">{me?.name || name}</p>
            <p className="text-[11px] font-bold text-slate-400">PIN {joinedPin}</p>
          </div>
        </div>
        <div className="px-3 py-1 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-300 text-xs font-black">
          {me?.score ?? 0} pts
        </div>
      </header>

      <div className="flex-1 flex flex-col items-center justify-center p-5">
        {!room || room.status === "waiting" ? (
          <div className="w-full max-w-xs text-center space-y-4">
            <GlbCharacterPreview modelId={myModelId}/>
            <h2 className="text-2xl font-black text-white">You're on Stage!</h2>
            <p className="text-sm text-slate-400">Look at the big screen 👀</p>
          </div>
        ) : room.status === "question" && currentQ ? (
          <div className="w-full max-w-md space-y-5">
            <div className="text-center space-y-1.5">
              <span className="px-3 py-1 rounded-full bg-indigo-500/20 text-indigo-200 text-xs font-black">
                Q {room.currentIndex + 1} / {room.questions.length}
              </span>
              <h2 className="text-xl sm:text-2xl font-black text-white leading-snug pt-1 break-keep">
                {currentQ.prompt}
              </h2>
            </div>

            {/* 빨강 A / 파랑 B 대형 버튼 (마감 전 변경 가능) */}
            <div className="grid grid-cols-1 gap-3.5">
              <button
                type="button"
                onClick={() => handleSelectChoice(0)}
                className={`relative p-6 rounded-3xl border-4 text-left flex items-center justify-between gap-3 transition active:scale-[0.98] cursor-pointer ${
                  me?.choice === 0
                    ? "bg-rose-500 border-white text-white shadow-xl shadow-rose-500/40 ring-4 ring-rose-400/50"
                    : "bg-rose-600/85 hover:bg-rose-500 border-rose-400/70 text-white"
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-10 h-10 rounded-2xl bg-black/25 flex items-center justify-center text-lg font-black shrink-0">
                    A
                  </span>
                  <span className="text-xl font-black break-words">{currentQ.options[0]}</span>
                </div>
                {me?.choice === 0 && (
                  <span className="w-8 h-8 rounded-full bg-white text-rose-600 flex items-center justify-center shrink-0">
                    <Check className="w-5 h-5 stroke-[3]" />
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => handleSelectChoice(1)}
                className={`relative p-6 rounded-3xl border-4 text-left flex items-center justify-between gap-3 transition active:scale-[0.98] cursor-pointer ${
                  me?.choice === 1
                    ? "bg-blue-500 border-white text-white shadow-xl shadow-blue-500/40 ring-4 ring-blue-400/50"
                    : "bg-blue-600/85 hover:bg-blue-500 border-blue-400/70 text-white"
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-10 h-10 rounded-2xl bg-black/25 flex items-center justify-center text-lg font-black shrink-0">
                    B
                  </span>
                  <span className="text-xl font-black break-words">{currentQ.options[1]}</span>
                </div>
                {me?.choice === 1 && (
                  <span className="w-8 h-8 rounded-full bg-white text-blue-600 flex items-center justify-center shrink-0">
                    <Check className="w-5 h-5 stroke-[3]" />
                  </span>
                )}
              </button>
            </div>

            <p className="text-center text-xs font-bold text-slate-400">
              {me?.choice === null || me?.choice === undefined
                ? "Tap A or B to step onto the pad!"
                : "You can switch before time runs out!"}
            </p>
          </div>
        ) : room.status === "reveal" ? (
          <div className="w-full max-w-xs text-center space-y-4">
            <GlbCharacterPreview modelId={myModelId}/>
            {me?.lastResult === "safe" ? (
              <>
                <div className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 text-sm font-black">
                  <Sparkles className="w-4 h-4" /> SAFE! +{me.lastGained}
                </div>
                <p className="text-xs font-bold text-slate-400">
                  Streak: 🔥 {me.streak} · Next round coming up!
                </p>
              </>
            ) : (
              <>
                <div className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-sky-500/20 border border-sky-400/50 text-sky-300 text-sm font-black">
                  💦 SPLASH!
                </div>
                <p className="text-xs font-bold text-slate-400">
                  Climb back up for the next question!
                </p>
              </>
            )}
          </div>
        ) : (
          <div className="w-full max-w-xs text-center space-y-5">
            <Trophy className="w-14 h-14 text-amber-400 mx-auto" />
            <GlbCharacterPreview modelId={myModelId}/>
            <div className="space-y-1">
              <p className="text-xs font-bold text-slate-400">Game Over</p>
              <p className="text-4xl font-black text-amber-300">{me?.score ?? 0} pts</p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (joinedPin) sessionStorage.removeItem(`trapdoor_pid_${joinedPin}`);
                setJoinedPin(null);
                setPlayerId(null);
                setRoom(null);
                setMe(null);
              }}
              className="px-6 py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 text-sm font-bold cursor-pointer"
            >
              Join Another Room
            </button>
          </div>
        )}
      </div>
    </main>
  );
}