"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Lock } from "lucide-react";

const ADMIN_PIN = process.env.NEXT_PUBLIC_ADMIN_PIN || "1234";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const [unlocked, setUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState("");

  // 이전 세션에 남아 있을 수 있는 관리자 자동 통과 플래그 제거
  useEffect(() => {
    if (typeof window !== "undefined") {
      sessionStorage.removeItem("admin_unlocked");
    }
  }, []);

  const handleUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (pinInput === ADMIN_PIN) {
      setUnlocked(true);
      setPinInput("");
    } else {
      alert("관리자 PIN 번호가 올바르지 않습니다.");
      setPinInput("");
    }
  };

  if (!unlocked) {
    return (
      <main className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6">
        <form
          onSubmit={handleUnlock}
          className="w-full max-w-sm bg-slate-900 border border-slate-800 rounded-3xl p-8 space-y-5 shadow-2xl"
        >
          <div className="w-12 h-12 rounded-2xl bg-indigo-500/20 text-indigo-400 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <div className="text-center">
            <h1 className="text-xl font-bold">교사용 관리 잠금</h1>
            <p className="text-sm text-slate-400 mt-1">
              관리자 PIN 번호를 입력하세요
            </p>
          </div>
          <input
            type="password"
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value)}
            placeholder="PIN 번호 입력"
            className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 text-center text-xl tracking-widest focus:outline-none focus:border-indigo-500"
            autoFocus
          />
          <button
            type="submit"
            className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 font-bold cursor-pointer"
          >
            잠금 해제
          </button>
          <Link
            href="/"
            className="block text-center text-xs text-slate-500 hover:text-slate-300"
          >
            ← 메인으로 돌아가기
          </Link>
        </form>
      </main>
    );
  }

  return <>{children}</>;
}