"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { collection, doc, getDocs, orderBy, query, setDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { Lesson, Question } from "@/types/quiz";
import { ArrowLeft, Loader2, Plus } from "lucide-react";

export default function KahootSelectPage() {
  const router = useRouter();
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [selectedLevel, setSelectedLevel] = useState<string>("전체");
  const [categoryFilter, setCategoryFilter] = useState<"all" | "vocab" | "grammar">("all");
  const [creatingId, setCreatingId] = useState<string | null>(null);

  useEffect(() => {
    const fetchLessons = async () => {
      const q = query(collection(db, "lessons"), orderBy("createdAt", "desc"));
      const snap = await getDocs(q);
      setLessons(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Lesson)));
    };
    fetchLessons();
  }, []);

  const levels = ["전체", ...Array.from(new Set(lessons.map((l) => l.level)))];

  const filteredLessons = lessons.filter((l) =>
    selectedLevel === "전체" ? true : l.level === selectedLevel
  );

  const handleCreateRoom = async (lesson: Lesson) => {
    setCreatingId(lesson.id);
    try {
      const qSnap = await getDocs(collection(db, "lessons", lesson.id, "questions"));
      let questions = qSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Question));

      if (categoryFilter !== "all") {
        questions = questions.filter((q) => q.category === categoryFilter);
      }

      if (questions.length === 0) {
        alert("선택한 조건에 등록된 문제가 없습니다. 교사용 DB 관리에서 문제를 먼저 추가해 주세요.");
        return;
      }

      const pin = Math.floor(100000 + Math.random() * 900000).toString();

      await setDoc(doc(db, "rooms", pin), {
        pin,
        lessonId: lesson.id,
        lessonTitle: `${lesson.level} ${lesson.unit} - ${lesson.title}`,
        status: "waiting",
        currentIndex: 0,
        questionStartedAt: 0,
        questions,
        createdAt: Date.now(),
      });

      router.push(`/kahoot/host/${pin}`);
    } catch (err) {
      console.error("방 생성 에러:", err);
      alert(`방 생성 오류: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setCreatingId(null);
    }
  };

  return (
    <main className="min-h-screen bg-slate-950 text-white p-8">
      <div className="max-w-5xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <Link
            href="/"
            className="text-slate-400 hover:text-white flex items-center gap-2 text-sm"
          >
            <ArrowLeft className="w-4 h-4" /> 메인으로
          </Link>
          <Link
            href="/admin"
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm font-semibold flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> 단원·문제 추가하기
          </Link>
        </div>

        <h1 className="text-3xl font-extrabold mb-2">카훗 스피드 퀴즈 · 단원 선택</h1>
        <p className="text-slate-400 mb-6">
          수업할 과를 클릭하면 학생 접속용 QR 코드가 생성됩니다.
        </p>

        {/* 급수 필터 & 유형 필터 */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-6 mb-8 border-b border-slate-800">
          <div className="flex flex-wrap gap-2">
            {levels.map((lv) => (
              <button
                key={lv}
                onClick={() => setSelectedLevel(lv)}
                className={`px-4 py-1.5 rounded-full text-sm font-semibold transition ${
                  selectedLevel === lv
                    ? "bg-indigo-600 text-white"
                    : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                }`}
              >
                {lv}
              </button>
            ))}
          </div>

          <div className="flex gap-2">
            {[
              { key: "all", label: "전체" },
              { key: "vocab", label: "단어만" },
              { key: "grammar", label: "문법만" },
            ].map((item) => (
              <button
                key={item.key}
                onClick={() => setCategoryFilter(item.key as "all" | "vocab" | "grammar")}
                className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold transition ${
                  categoryFilter === item.key
                    ? "bg-emerald-600 text-white"
                    : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {/* 단원 카드 목록 */}
        {filteredLessons.length === 0 ? (
          <div className="text-center py-20 text-slate-500">
            등록된 단원이 없습니다. 우측 상단의 <b>+ 단원·문제 추가하기</b>에서 먼저 등록해 주세요.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredLessons.map((lesson) => {
              const isCreating = creatingId === lesson.id;
              return (
                <button
                  key={lesson.id}
                  onClick={() => handleCreateRoom(lesson)}
                  disabled={creatingId !== null}
                  className="text-left p-6 rounded-2xl bg-slate-900 border border-slate-800 hover:border-indigo-500 hover:bg-slate-800/80 transition disabled:opacity-60 flex items-start justify-between gap-4"
                >
                  <div>
                    <span className="inline-block px-2.5 py-1 rounded-md bg-indigo-500/20 text-indigo-300 text-xs font-bold mb-3">
                      {lesson.level} · {lesson.unit}
                    </span>
                    <h2 className="text-xl font-bold text-white">{lesson.title}</h2>
                  </div>
                  {isCreating && (
                    <Loader2 className="w-5 h-5 text-indigo-400 animate-spin shrink-0 mt-1" />
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}