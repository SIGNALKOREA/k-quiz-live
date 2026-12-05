"use client";

export interface AvatarConfig {
  model: string; // "char1" ~ "char6"
  tint: string;  // "none" 또는 hex 컬러 (예: "#fda4af")
}

export interface TrapdoorQuestion {
  id?: string;
  prompt: string;
  options: [string, string];
  answerIndex: 0 | 1;
  timeLimit: number;
  guide?: string;
}

export interface TrapdoorPlayer {
  id: string;
  name: string;
  score: number;
  streak: number;
  choice: 0 | 1 | null;
  lastResult: "safe" | "drop" | null;
  lastGained: number;
  joinedAt: number;
  avatar?: AvatarConfig;
}

export interface TrapdoorRoom {
  pin?: string;
  gameType?: string;
  title?: string;
  status: "waiting" | "question" | "reveal" | "finished";
  currentIndex: number;
  questionStartedAt: number;
  questions: TrapdoorQuestion[];
  createdAt?: number;
}

// public/models/ 폴더에 넣을 .glb 파일과 이름 맞추기
export const MODEL_OPTIONS = [
  { id: "char1", label: "캐릭터 1",  file: "/models/char1.glb" },
  { id: "char2", label: "캐릭터 2",  file: "/models/char2.glb" },
  { id: "char3", label: "캐릭터 3",  file: "/models/char3.glb" },
  { id: "char4", label: "캐릭터 4",  file: "/models/char4.glb" },
  { id: "char5", label: "캐릭터 5",  file: "/models/char5.glb" },
  { id: "char6", label: "캐릭터 6",  file: "/models/char6.glb" },
] as const;

export const DEFAULT_AVATAR: AvatarConfig = {
  model: "char1",
  tint: "none",
};

export function createRandomAvatar(): AvatarConfig {
  const randomModel =
    MODEL_OPTIONS[Math.floor(Math.random() * MODEL_OPTIONS.length)].id;
  return {
    model: randomModel,
    tint: "none",
  };
}

export default function TrapdoorAvatar({
  avatar,
  size = 48,
}: {
  avatar?: AvatarConfig;
  size?: number;
  panicked?: boolean;
}) {
  const meta =
    MODEL_OPTIONS.find((m) => m.id === avatar?.model) || MODEL_OPTIONS[0];
  const tint = avatar?.tint && avatar.tint !== "none" ? avatar.tint : null;

  return (
    <div
      style={{
        width: size,
        height: size,
        fontSize: Math.round(size * 0.52),
        backgroundColor: tint ? `${tint}33` : "rgba(30, 41, 59, 0.9)",
      }}
      className="rounded-2xl border border-white/20 flex items-center justify-center shrink-0 shadow-md"
    >
      
    </div>
  );
}