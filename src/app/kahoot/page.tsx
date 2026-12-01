"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { collection, doc, getDocs, orderBy, query, setDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { generateUnitQuiz } from "@/lib/vocabQuizEngine";
import { Lesson, Question } from "@/types/quiz";
import { VocabEntry, VocabGrade, VocabMeta } from "@/types/vocab";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  Clock,
  Database,
  Loader2,
  Play,
  Plus,
  Shuffle,
  Zap,
} from "lucide-react";

const GRADES: VocabGrade[] = [1, 2, 3, 4, 5, 6];
const COUNT_OPTIONS: (10 | 15 | 20 | "all")[] = [10, 15, 20, "all"];
const TIME_OPTIONS = [10, 15, 20, 30] as const;

export default function KahootSelectPage() {
  const router = useRouter();
  const [sourceTab, setSourceTab] = useState<"vocab" | "custom">("vocab");

  // --- TOPIK Vocab 상태 ---
  const [meta, setMeta] = useState<VocabMeta | null>(null);
  const [metaError, setMetaError] = useState(false);
  const [grade, setGrade] = useState<VocabGrade>(1);
  const [selectedUnit, setSelectedUnit] = useState<number>(1);
  const [loadedData, setLoadedData] = useState<{
    grade: VocabGrade;
    entries: VocabEntry[];
  } | null>(null);
  const [loadingLevel, setLoadingLevel] = useState(false);
  const cacheRef = useRef<Partial<Record<VocabGrade, VocabEntry[]>>>({});

  const [quizCount, setQuizCount] = useState<10 | 15 | 20 | "all">(10);
  const [timeLimit, setTimeLimit] = useState<number>(15);
  const [unitDropdownOpen, setUnitDropdownOpen] = useState(false);
  const unitDropdownRef = useRef<HTMLDivElement | null>(null);

  // --- 기존 Custom DB (Firestore lessons) 상태 ---
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [selectedLevel, setSelectedLevel] = useState<string>("전체");
  const [categoryFilter, setCategoryFilter] = useState<"all" | "vocab" | "grammar">("all");
  const [creatingId, setCreatingId] = useState<string | null>(null);

  // TOPIK Vocab meta.json 로드
  useEffect(() => {
    fetch("/vocab/meta.json")
      .then((res) => {
        if (!res.ok) throw new Error("meta fetch failed");
        return res.json();
      })
      .then((data: VocabMeta) => setMeta(data))
      .catch(() => setMetaError(true));
  }, []);

  // 선택한 급수 JSON 지연 로드 + 캐시
  useEffect(() => {
    const cached = cacheRef.current[grade];
    if (cached) {
      setLoadedData({ grade, entries: cached });
      setLoadingLevel(false);
      return;
    }

    let cancelled = false;
    setLoadingLevel(true);
    fetch(`/vocab/level${grade}.json`)
      .then((res) => {
        if (!res.ok) throw new Error("level fetch failed");
        return res.json();
      })
      .then((data: VocabEntry[]) => {
        cacheRef.current[grade] = data;
        if (!cancelled) setLoadedData({ grade, entries: data });
      })
      .catch(() => {
        if (!cancelled) setLoadedData({ grade, entries: [] });
      })
      .finally(() => {
        if (!cancelled) setLoadingLevel(false);
      });

    return () => {
      cancelled = true;
    };
  }, [grade]);

  // 기존 Firestore lessons 로드
  useEffect(() => {
    const fetchLessons = async () => {
      try {
        const q = query(collection(db, "lessons"), orderBy("createdAt", "desc"));
        const snap = await getDocs(q);
        setLessons(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Lesson)));
      } catch (err) {
        console.error("단원 로드 에러:", err);
      }
    };
    fetchLessons();
  }, []);

  // Unit 드롭박스 외부 클릭 / ESC 닫기
  useEffect(() => {
    if (!unitDropdownOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (unitDropdownRef.current && !unitDropdownRef.current.contains(e.target as Node)) {
        setUnitDropdownOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setUnitDropdownOpen(false);
    };
    document.addEventListener("mousedown", onOutside);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      window.removeEventListener("keydown", onKey);
    };
  }, [unitDropdownOpen]);

  const levelEntries = useMemo(
    () => (loadedData?.grade === grade ? loadedData.entries : []),
    [loadedData, grade]
  );

  const currentLevelMeta = useMemo(
    () => meta?.levels.find((l) => l.grade === grade) || null,
    [meta, grade]
  );

  const currentUnitMeta = useMemo(
    () => currentLevelMeta?.units.find((u) => Number(u.u) === Number(selectedUnit)) || null,
    [currentLevelMeta, selectedUnit]
  );

  const unitEntries = useMemo(
    () => levelEntries.filter((e) => Number(e.u) === Number(selectedUnit)),
    [levelEntries, selectedUnit]
  );

  const isTopik1 = grade <= 2;
  const unitCount = currentLevelMeta?.unitCount ?? 1;

  const levels = ["전체", ...Array.from(new Set(lessons.map((l) => l.level)))];
  const filteredLessons = lessons.filter((l) =>
    selectedLevel === "전체" ? true : l.level === selectedLevel
  );

  // TOPIK Vocab 기반 카훗 방 생성
  const handleCreateVocabRoom = async (scope: "unit" | "level") => {
    const targets = scope === "level" ? levelEntries : unitEntries;
    if (targets.length === 0) return;

    const actionKey = scope === "level" ? "vocab-random" : "vocab-unit";
    setCreatingId(actionKey);

    try {
      const requestedCount =
        scope === "level"
          ? quizCount === "all"
            ? 20
            : quizCount
          : quizCount === "all"
          ? targets.length
          : Math.min(quizCount, targets.length);

      const generated = generateUnitQuiz({
        levelPool: levelEntries,
        targetEntries: targets,
        mode: "auto",
        count: requestedCount,
      });

      if (generated.length === 0) {
        alert("문제를 생성할 수 없습니다.");
        return;
      }

      const questions: Question[] = generated.map((q) => ({
        id: q.uid,
        category: "vocab",
        question: q.prompt,
        options: [
          q.options[0] ?? "",
          q.options[1] ?? "",
          q.options[2] ?? "",
          q.options[3] ?? "",
        ] as Question["options"],
        answerIndex: q.answerIndex as Question["answerIndex"],
        timeLimit,
      }));

      const pin = Math.floor(100000 + Math.random() * 900000).toString();
      const lessonId =
        scope === "level"
          ? `topik-vocab-l${grade}-random`
          : `topik-vocab-l${grade}-u${selectedUnit}`;
      const lessonTitle =
        scope === "level"
          ? `TOPIK Level ${grade} · Random (${questions.length}Q)`
          : `TOPIK Level ${grade} · Unit ${selectedUnit}`;

      await setDoc(doc(db, "rooms", pin), {
        pin,
        lessonId,
        lessonTitle,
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

  // 기존 Firestore 단원 기반 카훗 방 생성
  const handleCreateCustomRoom = async (lesson: Lesson) => {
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
    <main className="min-h-screen bg-[#070B14] text-white px-5 py-7 md:px-8 md:py-10">
      <div className="max-w-3xl mx-auto space-y-6">
        {/* 상단 바 */}
        <div className="flex items-center justify-between gap-3">
          <Link
            href="/"
            className="px-3 py-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.1] border border-white/10 text-slate-300 hover:text-white inline-flex items-center gap-1.5 text-xs font-bold transition"
          >
            <ArrowLeft className="w-4 h-4" /> Main
          </Link>
          <Link
            href="/admin"
            className="px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold inline-flex items-center gap-1.5 transition"
          >
            <Plus className="w-3.5 h-3.5" /> Admin DB
          </Link>
        </div>

        {/* 타이틀 */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-indigo-500/20 border border-indigo-400/40 text-indigo-300 flex items-center justify-center">
              <Zap className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight">K-Quiz Live</h1>
              <p className="text-xs text-slate-400">Create a live PIN & QR room</p>
            </div>
          </div>

          {/* 소스 전환 탭: TOPIK Vocab vs Custom DB */}
          <div className="inline-grid grid-cols-2 p-1 rounded-2xl bg-slate-900 border border-white/10">
            <button
              type="button"
              onClick={() => setSourceTab("vocab")}
              className={`px-4 py-2 rounded-xl text-xs font-black inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                sourceTab === "vocab"
                  ? "bg-emerald-600 text-white shadow-md"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" /> TOPIK Vocab
            </button>
            <button
              type="button"
              onClick={() => setSourceTab("custom")}
              className={`px-4 py-2 rounded-xl text-xs font-black inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                sourceTab === "custom"
                  ? "bg-indigo-600 text-white shadow-md"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <Database className="w-3.5 h-3.5" /> Custom DB ({lessons.length})
            </button>
          </div>
        </div>

        {/* ======================================================
            TAB 1: TOPIK Vocab 라이브 퀴즈 방 생성
        ====================================================== */}
        {sourceTab === "vocab" ? (
          metaError ? (
            <div className="rounded-3xl bg-slate-900/90 border border-rose-500/30 p-8 text-center text-sm text-rose-300 font-bold">
              public/vocab/meta.json not found
            </div>
          ) : (
            <section className="bg-slate-900/90 border border-white/10 rounded-3xl p-5 sm:p-6 space-y-5 shadow-2xl">
              {/* Step 1: Level 1 ~ 6 */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-slate-400">
                  <span>Level</span>
                  <span className={isTopik1 ? "text-teal-300" : "text-amber-300"}>
                    {isTopik1 ? "TOPIK I" : "TOPIK II"}
                    {currentLevelMeta ? ` · ${currentLevelMeta.unitCount} Units` : ""}
                  </span>
                </div>
                <div className="grid grid-cols-6 gap-2">
                  {GRADES.map((g) => {
                    const active = grade === g;
                    const t1 = g <= 2;
                    return (
                      <button
                        key={g}
                        type="button"
                        disabled={creatingId !== null}
                        onClick={() => {
                          setGrade(g);
                          setSelectedUnit(1);
                          setUnitDropdownOpen(false);
                        }}
                        className={`py-2.5 rounded-2xl border text-center transition cursor-pointer disabled:opacity-50 ${
                          active
                            ? t1
                              ? "bg-teal-500/20 border-teal-400 text-white shadow-md shadow-teal-500/10"
                              : "bg-amber-500/20 border-amber-400 text-white shadow-md shadow-amber-500/10"
                            : "bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-600 hover:text-slate-200"
                        }`}
                      >
                        <span className="text-sm font-black">L{g}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 2: Unit 드롭박스 + 이전/다음 */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-slate-400">
                  <span>Unit</span>
                  <span>
                    {unitEntries.length > 0 ? `${unitEntries.length} Words` : "Loading..."}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <div ref={unitDropdownRef} className="relative flex-1 min-w-0">
                    <button
                      type="button"
                      disabled={!currentLevelMeta || creatingId !== null}
                      onClick={() => setUnitDropdownOpen((o) => !o)}
                      className="w-full px-4 py-3 rounded-2xl bg-slate-950 border border-slate-700 hover:border-slate-500 flex items-center justify-between gap-2 transition cursor-pointer disabled:opacity-50"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`px-2 py-0.5 rounded-lg text-xs font-black shrink-0 ${
                            isTopik1
                              ? "bg-teal-500/20 text-teal-300"
                              : "bg-amber-500/20 text-amber-300"
                          }`}
                        >
                          Unit {selectedUnit}
                        </span>
                        <span className="text-sm text-slate-300 font-semibold truncate">
                          {currentUnitMeta
                            ? currentUnitMeta.preview ||
                              `${currentUnitMeta.first} · ${currentUnitMeta.last}`
                            : "Select Unit"}
                        </span>
                      </div>
                      <ChevronDown
                        className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
                          unitDropdownOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>

                    {unitDropdownOpen && currentLevelMeta && (
                      <div className="absolute left-0 right-0 mt-2 z-30 p-1.5 rounded-2xl bg-[#0D1324] border border-white/15 shadow-2xl max-h-72 overflow-y-auto space-y-1">
                        {currentLevelMeta.units.map((unit) => {
                          const active = Number(unit.u) === Number(selectedUnit);
                          return (
                            <button
                              key={unit.u}
                              type="button"
                              onClick={() => {
                                setSelectedUnit(unit.u);
                                setUnitDropdownOpen(false);
                              }}
                              className={`w-full px-3 py-2.5 rounded-xl flex items-center justify-between gap-2 text-left cursor-pointer transition ${
                                active
                                  ? isTopik1
                                    ? "bg-teal-500/20 border border-teal-400/50 text-white"
                                    : "bg-amber-500/20 border border-amber-400/50 text-white"
                                  : "border border-transparent hover:bg-white/[0.06] text-slate-300"
                              }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span
                                  className={`text-xs font-black w-14 shrink-0 ${
                                    isTopik1 ? "text-teal-300" : "text-amber-300"
                                  }`}
                                >
                                  Unit {unit.u}
                                </span>
                                <span className="text-xs text-slate-300 truncate">
                                  {unit.preview || `${unit.first} · ${unit.last}`}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <span className="text-[11px] font-bold text-slate-500">
                                  {unit.count}
                                </span>
                                {active && <Check className="w-4 h-4 text-white" />}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={selectedUnit <= 1 || creatingId !== null}
                    onClick={() => setSelectedUnit(selectedUnit - 1)}
                    className="p-3 rounded-2xl bg-slate-950 border border-slate-800 hover:bg-slate-800 disabled:opacity-30 cursor-pointer shrink-0"
                    aria-label="Prev Unit"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={selectedUnit >= unitCount || creatingId !== null}
                    onClick={() => setSelectedUnit(selectedUnit + 1)}
                    className="p-3 rounded-2xl bg-slate-950 border border-slate-800 hover:bg-slate-800 disabled:opacity-30 cursor-pointer shrink-0"
                    aria-label="Next Unit"
                  >
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Step 3: 문제 수 & 제한 시간 */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <span className="text-xs font-bold text-slate-400">Questions</span>
                  <div className="grid grid-cols-4 p-1 rounded-2xl bg-slate-950 border border-slate-800">
                    {COUNT_OPTIONS.map((cnt) => (
                      <button
                        key={String(cnt)}
                        type="button"
                        disabled={creatingId !== null}
                        onClick={() => setQuizCount(cnt)}
                        className={`py-2 rounded-xl text-xs font-extrabold cursor-pointer transition ${
                          quizCount === cnt
                            ? "bg-slate-800 text-white"
                            : "text-slate-400 hover:text-white"
                        }`}
                      >
                        {cnt === "all" ? "All" : `${cnt} Q`}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <span className="text-xs font-bold text-slate-400 inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" /> Time Limit
                  </span>
                  <div className="grid grid-cols-4 p-1 rounded-2xl bg-slate-950 border border-slate-800">
                    {TIME_OPTIONS.map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        disabled={creatingId !== null}
                        onClick={() => setTimeLimit(sec)}
                        className={`py-2 rounded-xl text-xs font-extrabold cursor-pointer transition ${
                          timeLimit === sec
                            ? "bg-slate-800 text-white"
                            : "text-slate-400 hover:text-white"
                        }`}
                      >
                        {sec}s
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* 방 생성 액션 버튼 */}
              <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={loadingLevel || unitEntries.length === 0 || creatingId !== null}
                  onClick={() => handleCreateVocabRoom("unit")}
                  className="py-3.5 px-6 rounded-2xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 font-black text-sm inline-flex items-center justify-center gap-2 shadow-lg shadow-indigo-500/25 transition cursor-pointer"
                >
                  {creatingId === "vocab-unit" ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Play className="w-4 h-4 fill-current" />
                  )}
                  <span>
                    Create Room · L{grade} U{selectedUnit}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={loadingLevel || levelEntries.length === 0 || creatingId !== null}
                  onClick={() => handleCreateVocabRoom("level")}
                  className="py-3.5 px-5 rounded-2xl bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-400/45 disabled:opacity-40 text-emerald-200 font-black text-sm inline-flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  {creatingId === "vocab-random" ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Shuffle className="w-4 h-4" />
                  )}
                  <span>L{grade} Random</span>
                </button>
              </div>
            </section>
          )
        ) : (
          /* ======================================================
             TAB 2: 기존 Firestore Custom DB 단원 선택
          ====================================================== */
          <section className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-800">
              <div className="flex flex-wrap gap-2">
                {levels.map((lv) => (
                  <button
                    key={lv}
                    type="button"
                    onClick={() => setSelectedLevel(lv)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
                      selectedLevel === lv
                        ? "bg-indigo-600 text-white"
                        : "bg-slate-900 border border-slate-800 text-slate-300 hover:bg-slate-800"
                    }`}
                  >
                    {lv}
                  </button>
                ))}
              </div>

              <div className="flex gap-1.5">
                {[
                  { key: "all", label: "All" },
                  { key: "vocab", label: "Vocab" },
                  { key: "grammar", label: "Grammar" },
                ].map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setCategoryFilter(item.key as "all" | "vocab" | "grammar")}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                      categoryFilter === item.key
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-900 border border-slate-800 text-slate-300 hover:bg-slate-800"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredLessons.length === 0 ? (
              <div className="rounded-3xl bg-slate-900/70 border border-slate-800 text-center py-16 px-6 text-sm text-slate-400">
                No custom lessons yet. Add one in{" "}
                <Link href="/admin" className="text-indigo-300 font-bold hover:underline">
                  Admin DB
                </Link>
                .
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {filteredLessons.map((lesson) => {
                  const isCreating = creatingId === lesson.id;
                  return (
                    <button
                      key={lesson.id}
                      type="button"
                      onClick={() => handleCreateCustomRoom(lesson)}
                      disabled={creatingId !== null}
                      className="text-left p-5 rounded-2xl bg-slate-900 border border-slate-800 hover:border-indigo-400 hover:bg-slate-800/80 transition disabled:opacity-60 flex items-start justify-between gap-4 cursor-pointer"
                    >
                      <div>
                        <span className="inline-block px-2.5 py-0.5 rounded-lg bg-indigo-500/20 text-indigo-300 text-xs font-bold mb-2">
                          {lesson.level} · {lesson.unit}
                        </span>
                        <h2 className="text-lg font-black text-white">{lesson.title}</h2>
                      </div>
                      {isCreating && (
                        <Loader2 className="w-5 h-5 text-indigo-400 animate-spin shrink-0 mt-1" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>
    </main>
  );
}