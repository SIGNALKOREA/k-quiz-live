"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  orderBy,
  query,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { Lesson, Question } from "@/types/quiz";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  FileSpreadsheet,
  Lock,
  Pencil,
  Play,
  Plus,
  Trash2,
  Users,
  X,
} from "lucide-react";

const ADMIN_PIN = process.env.NEXT_PUBLIC_ADMIN_PIN || "1234";

type DeleteTarget =
  | { type: "lesson"; lesson: Lesson }
  | { type: "question"; question: Question };

export default function AdminPage() {
  // 페이지 진입 PIN 인증 상태
  const [unlocked, setUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState("");

  // 단원(과) 상태 (추가 & 수정 공용)
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [selectedLessonId, setSelectedLessonId] = useState<string | null>(null);
  const [editingLessonId, setEditingLessonId] = useState<string | null>(null);
  const [level, setLevel] = useState("1급");
  const [unit, setUnit] = useState("");
  const [title, setTitle] = useState("");
  const [savingLesson, setSavingLesson] = useState(false);

  // 문제 상태 (등록 & 수정 공용)
  const [questions, setQuestions] = useState<Question[]>([]);
  const [tab, setTab] = useState<"single" | "bulk">("single");
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);
  const [category, setCategory] = useState<"vocab" | "grammar">("vocab");
  const [questionText, setQuestionText] = useState("");
  const [options, setOptions] = useState(["", "", "", ""]);
  const [answerIndex, setAnswerIndex] = useState(0);
  const [timeLimit, setTimeLimit] = useState(20);
  const [savingQuestion, setSavingQuestion] = useState(false);

  // 수정 클릭 시 입력 폼으로 스크롤 이동용 ref
  const lessonFormRef = useRef<HTMLFormElement | null>(null);
  const questionFormRef = useRef<HTMLDivElement | null>(null);

  // 엑셀 붙여넣기 일괄 등록 상태
  const [bulkText, setBulkText] = useState("");
  const [savingBulk, setSavingBulk] = useState(false);

  // 삭제 확인 및 PIN 재인증 모달 상태
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [deletePinInput, setDeletePinInput] = useState("");
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined" && sessionStorage.getItem("admin_unlocked") === "true") {
      setUnlocked(true);
    }
  }, []);

  // 단원 폼 초기화 (수정 모드 해제 포함)
  const resetLessonForm = () => {
    setEditingLessonId(null);
    setLevel("1급");
    setUnit("");
    setTitle("");
  };

  // 문제 폼 초기화 (수정 모드 해제 포함)
  const resetQuestionForm = () => {
    setEditingQuestionId(null);
    setQuestionText("");
    setOptions(["", "", "", ""]);
    setAnswerIndex(0);
    setTimeLimit(20);
  };

  // 단원 목록 불러오기
  const fetchLessons = async () => {
    const q = query(collection(db, "lessons"), orderBy("createdAt", "desc"));
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => ({ id: d.id, ...d.data() } as Lesson));
    setLessons(list);
    if (list.length > 0 && !selectedLessonId) {
      setSelectedLessonId(list[0].id);
    }
  };

  // 선택된 단원의 문제 목록 불러오기
  const fetchQuestions = async (lessonId: string) => {
    const snap = await getDocs(collection(db, "lessons", lessonId, "questions"));
    const list = snap.docs.map((d) => ({ id: d.id, ...d.data() } as Question));
    setQuestions(list);
  };

  useEffect(() => {
    if (unlocked) {
      fetchLessons();
    }
  }, [unlocked]);

  useEffect(() => {
    resetQuestionForm();
    if (unlocked && selectedLessonId) {
      fetchQuestions(selectedLessonId);
    } else {
      setQuestions([]);
    }
  }, [unlocked, selectedLessonId]);

  const handleUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (pinInput === ADMIN_PIN) {
      setUnlocked(true);
      sessionStorage.setItem("admin_unlocked", "true");
    } else {
      alert("관리자 PIN 번호가 올바르지 않습니다.");
    }
  };

  // 단원 수정 시작 (기존 급수·과·제목을 폼으로 불러오기)
  const handleStartEditLesson = (e: React.MouseEvent, lesson: Lesson) => {
    e.stopPropagation();
    setEditingLessonId(lesson.id);
    setLevel(lesson.level || "1급");
    setUnit(lesson.unit || "");
    setTitle(lesson.title || "");
    setTimeout(() => {
      lessonFormRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 50);
  };

  // 단원 추가 또는 수정 저장
  const handleSaveLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unit.trim() || !title.trim()) {
      alert("과 번호와 단원 제목을 모두 입력해 주세요.");
      return;
    }

    setSavingLesson(true);
    try {
      if (editingLessonId) {
        await updateDoc(doc(db, "lessons", editingLessonId), {
          level,
          unit: unit.trim(),
          title: title.trim(),
          updatedAt: Date.now(),
        });
        resetLessonForm();
        await fetchLessons();
      } else {
        const docRef = await addDoc(collection(db, "lessons"), {
          level,
          unit: unit.trim(),
          title: title.trim(),
          createdAt: Date.now(),
        });
        resetLessonForm();
        await fetchLessons();
        setSelectedLessonId(docRef.id);
      }
    } catch (err) {
      alert(`단원 저장 오류: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setSavingLesson(false);
    }
  };

  // 문제 수정 시작 (기존 내용을 폼으로 불러오기)
  const handleStartEditQuestion = (q: Question) => {
    setTab("single");
    setEditingQuestionId(q.id);
    setCategory(q.category === "grammar" ? "grammar" : "vocab");
    setQuestionText(q.question);
    setOptions([0, 1, 2, 3].map((i) => q.options[i] ?? ""));
    setAnswerIndex(q.answerIndex ?? 0);
    setTimeLimit(q.timeLimit || 20);
    setTimeout(() => {
      questionFormRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 50);
  };

  // 삭제 모달 열기 (단원)
  const openDeleteLessonModal = (e: React.MouseEvent, lesson: Lesson) => {
    e.stopPropagation();
    setDeletePinInput("");
    setDeleteTarget({ type: "lesson", lesson });
  };

  // 삭제 모달 열기 (문제)
  const openDeleteQuestionModal = (question: Question) => {
    setDeletePinInput("");
    setDeleteTarget({ type: "question", question });
  };

  // PIN 확인 후 실제 삭제 실행
  const handleConfirmDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deleteTarget) return;

    if (deletePinInput !== ADMIN_PIN) {
      alert("관리자 PIN 번호가 일치하지 않습니다.");
      return;
    }

    setDeleting(true);
    try {
      if (deleteTarget.type === "lesson") {
        const targetLesson = deleteTarget.lesson;
        const qSnap = await getDocs(collection(db, "lessons", targetLesson.id, "questions"));
        const batch = writeBatch(db);
        qSnap.docs.forEach((qDoc) => {
          batch.delete(qDoc.ref);
        });
        batch.delete(doc(db, "lessons", targetLesson.id));
        await batch.commit();

        const remaining = lessons.filter((l) => l.id !== targetLesson.id);
        setLessons(remaining);
        if (selectedLessonId === targetLesson.id) {
          setSelectedLessonId(remaining.length > 0 ? remaining[0].id : null);
        }
        if (editingLessonId === targetLesson.id) {
          resetLessonForm();
        }
      } else {
        if (!selectedLessonId) return;
        const targetQuestion = deleteTarget.question;
        await deleteDoc(doc(db, "lessons", selectedLessonId, "questions", targetQuestion.id));
        setQuestions((prev) => prev.filter((q) => q.id !== targetQuestion.id));
        if (editingQuestionId === targetQuestion.id) {
          resetQuestionForm();
        }
      }

      setDeleteTarget(null);
      setDeletePinInput("");
    } catch (err) {
      alert(`삭제 오류: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setDeleting(false);
    }
  };

  // 개별 문제 등록 또는 수정 저장
  const handleSaveQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLessonId) return;
    if (!questionText.trim() || options.some((opt) => !opt.trim())) {
      alert("문제 내용과 보기 4개를 모두 입력해 주세요.");
      return;
    }

    // 문장 안의 연속 공백과 줄바꿈은 그대로 보존하고, 맨 앞/뒤 빈 줄만 정리
    const cleanedQuestion = questionText.replace(/^\n+|\n+$/g, "");

    setSavingQuestion(true);
    try {
      if (editingQuestionId) {
        await updateDoc(
          doc(db, "lessons", selectedLessonId, "questions", editingQuestionId),
          {
            category,
            question: cleanedQuestion,
            options: options.map((o) => o.trim()),
            answerIndex,
            timeLimit,
            updatedAt: Date.now(),
          }
        );
      } else {
        await addDoc(collection(db, "lessons", selectedLessonId, "questions"), {
          category,
          question: cleanedQuestion,
          options: options.map((o) => o.trim()),
          answerIndex,
          timeLimit,
          createdAt: Date.now(),
        });
      }
      resetQuestionForm();
      await fetchQuestions(selectedLessonId);
    } catch (err) {
      alert(`문제 저장 오류: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setSavingQuestion(false);
    }
  };

  // 엑셀 복사-붙여넣기 일괄 등록
  const handleBulkImport = async () => {
    if (!selectedLessonId || !bulkText.trim()) return;

    const lines = bulkText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

    const parsed: Omit<Question, "id">[] = [];
    for (let i = 0; i < lines.length; i++) {
      const cols = lines[i].split("\t").map((c) => c.trim());
      if (cols.length < 7) {
        alert(`${i + 1}번째 줄의 열 개수가 부족합니다. (유형 / 문제 / 보기1~4 / 정답번호 7열 필요)`);
        return;
      }
      const [rawCat, qText, o1, o2, o3, o4, rawAns] = cols;
      const ansNum = Number(rawAns);
      if (ansNum < 1 || ansNum > 4 || Number.isNaN(ansNum)) {
        alert(`${i + 1}번째 줄의 정답 번호("${rawAns}")는 1~4 사이의 숫자여야 합니다.`);
        return;
      }
      parsed.push({
        category: rawCat.includes("문법") || rawCat.toLowerCase() === "grammar" ? "grammar" : "vocab",
        question: qText.replace(/\\n/g, "\n"),
        options: [o1, o2, o3, o4],
        answerIndex: ansNum - 1,
        timeLimit: 20,
      });
    }

    setSavingBulk(true);
    try {
      const batch = writeBatch(db);
      const colRef = collection(db, "lessons", selectedLessonId, "questions");
      parsed.forEach((item) => {
        const newDoc = doc(colRef);
        batch.set(newDoc, { ...item, createdAt: Date.now() });
      });
      await batch.commit();
      setBulkText("");
      setTab("single");
      await fetchQuestions(selectedLessonId);
      alert(`${parsed.length}개의 문제가 일괄 등록되었습니다.`);
    } catch (err) {
      alert(`일괄 등록 오류: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setSavingBulk(false);
    }
  };

  // PIN 잠금 화면
  if (!unlocked) {
    return (
      <main className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6">
        <form
          onSubmit={handleUnlock}
          className="w-full max-w-sm bg-slate-900 border border-slate-800 rounded-3xl p-8 space-y-5"
        >
          <div className="w-12 h-12 rounded-2xl bg-indigo-500/20 text-indigo-400 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <div className="text-center">
            <h1 className="text-xl font-bold">교사용 DB 관리 잠금</h1>
            <p className="text-sm text-slate-400 mt-1">관리자 PIN 번호를 입력하세요</p>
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
            className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 font-bold"
          >
            잠금 해제
          </button>
          <Link href="/" className="block text-center text-xs text-slate-500 hover:text-slate-300">
            ← 메인으로 돌아가기
          </Link>
        </form>
      </main>
    );
  }

  const selectedLesson = lessons.find((l) => l.id === selectedLessonId) || null;

  return (
    <main className="min-h-screen bg-slate-950 text-white p-6 md:p-8">
      <div className="max-w-6xl mx-auto">
        {/* 상단 네비게이션 */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <Link
            href="/"
            className="text-slate-400 hover:text-white flex items-center gap-2 text-sm"
          >
            <ArrowLeft className="w-4 h-4" /> 메인으로
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/admin/users"
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-sm font-bold flex items-center gap-1.5"
            >
              <Users className="w-4 h-4" /> 이용자 승인·기간 관리
            </Link>
            <Link
              href="/kahoot"
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-sm font-bold flex items-center gap-1.5"
            >
              <Play className="w-4 h-4" /> 퀴즈 시작하러 가기
            </Link>
          </div>
        </div>

        <h1 className="text-3xl font-extrabold mb-2">교사용 DB 관리 (단원 · 문제)</h1>
        <p className="text-slate-400 mb-8">
          왼쪽에서 급수와 과를 추가·수정·삭제하고, 오른쪽에서 해당 과의 문제를 관리하세요.
        </p>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* 왼쪽: 단원(과) 생성·수정 및 목록 */}
          <section className="lg:col-span-4 space-y-6">
            <form
              ref={lessonFormRef}
              onSubmit={handleSaveLesson}
              className={`bg-slate-900 border rounded-2xl p-5 space-y-4 transition ${
                editingLessonId ? "border-amber-400/70" : "border-slate-800"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-bold text-lg flex items-center gap-2">
                  {editingLessonId ? (
                    <>
                      <Pencil className="w-4 h-4 text-amber-300" />
                      <span className="text-amber-200">단원(과) 수정</span>
                    </>
                  ) : (
                    "새 단원(과) 추가"
                  )}
                </h2>
                {editingLessonId && (
                  <button
                    type="button"
                    onClick={resetLessonForm}
                    className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold flex items-center gap-1"
                  >
                    <X className="w-3.5 h-3.5" /> 취소
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">급수</label>
                  <select
                    value={level}
                    onChange={(e) => setLevel(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm"
                  >
                    {["1급", "2급", "3급", "4급", "5급", "6급"].map((lv) => (
                      <option key={lv} value={lv}>
                        {lv}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">과 번호</label>
                  <input
                    type="text"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    placeholder="예: 1과"
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">단원 제목</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="예: 자기소개"
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm"
                />
              </div>

              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={savingLesson}
                  className={`flex-1 py-2.5 rounded-xl disabled:opacity-50 font-bold text-sm flex items-center justify-center gap-1.5 transition ${
                    editingLessonId
                      ? "bg-amber-500 hover:bg-amber-400 text-slate-950"
                      : "bg-indigo-600 hover:bg-indigo-500 text-white"
                  }`}
                >
                  {editingLessonId ? (
                    savingLesson ? "수정 중..." : "단원 수정 완료"
                  ) : (
                    <>
                      <Plus className="w-4 h-4" /> {savingLesson ? "추가 중..." : "단원 추가"}
                    </>
                  )}
                </button>
                {editingLessonId && (
                  <button
                    type="button"
                    onClick={resetLessonForm}
                    className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-sm"
                  >
                    취소
                  </button>
                )}
              </div>
            </form>

            {/* 단원 목록 */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
              <h2 className="font-bold text-sm text-slate-400">
                등록된 단원 ({lessons.length}개)
              </h2>
              {lessons.length === 0 ? (
                <p className="text-sm text-slate-500 py-6 text-center">
                  등록된 단원이 없습니다.
                </p>
              ) : (
                <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
                  {lessons.map((lesson) => {
                    const active = lesson.id === selectedLessonId;
                    const isEditing = lesson.id === editingLessonId;
                    return (
                      <div
                        key={lesson.id}
                        onClick={() => setSelectedLessonId(lesson.id)}
                        className={`p-3.5 rounded-xl border cursor-pointer transition flex items-center justify-between gap-2 ${
                          isEditing
                            ? "bg-amber-500/10 border-amber-400/70"
                            : active
                            ? "bg-indigo-600/20 border-indigo-500"
                            : "bg-slate-950 border-slate-800 hover:border-slate-700"
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-bold text-indigo-400">
                              {lesson.level} · {lesson.unit}
                            </span>
                            {isEditing && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-400/20 text-amber-300 text-[10px] font-bold">
                                수정 중
                              </span>
                            )}
                          </div>
                          <p className="font-bold truncate">{lesson.title}</p>
                        </div>

                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => handleStartEditLesson(e, lesson)}
                            title="단원 수정"
                            className="p-2 rounded-lg text-slate-400 hover:text-amber-300 hover:bg-amber-500/10 transition"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => openDeleteLessonModal(e, lesson)}
                            title="단원 삭제"
                            className="p-2 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* 오른쪽: 선택된 단원의 문제 추가/수정 및 목록 */}
          <section className="lg:col-span-8 space-y-6">
            {!selectedLesson ? (
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-12 text-center text-slate-500">
                왼쪽에서 단원을 먼저 추가하거나 선택해 주세요.
              </div>
            ) : (
              <>
                <div
                  ref={questionFormRef}
                  className={`bg-slate-900 border rounded-2xl p-6 space-y-5 transition ${
                    editingQuestionId ? "border-amber-400/70" : "border-slate-800"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
                    <div>
                      <span className="text-xs font-bold text-indigo-400">
                        {selectedLesson.level} · {selectedLesson.unit}
                      </span>
                      <h2 className="text-xl font-extrabold">{selectedLesson.title}</h2>
                    </div>

                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setTab("single")}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition ${
                          tab === "single"
                            ? "bg-indigo-600 text-white"
                            : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                        }`}
                      >
                        {editingQuestionId ? "문제 수정 중" : "개별 문제 추가"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          resetQuestionForm();
                          setTab("bulk");
                        }}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 transition ${
                          tab === "bulk"
                            ? "bg-emerald-600 text-white"
                            : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                        }`}
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5" /> 엑셀 붙여넣기
                      </button>
                    </div>
                  </div>

                  {tab === "single" ? (
                    <form onSubmit={handleSaveQuestion} className="space-y-4">
                      {/* 수정 모드 안내 배너 */}
                      {editingQuestionId && (
                        <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-200 text-xs font-bold">
                          <span className="flex items-center gap-1.5">
                            <Pencil className="w-3.5 h-3.5" />
                            선택한 문제를 수정하고 있습니다. 변경 후 아래 &apos;문제 수정 완료&apos;를 눌러주세요.
                          </span>
                          <button
                            type="button"
                            onClick={resetQuestionForm}
                            className="px-2 py-1 rounded-lg bg-slate-900/80 hover:bg-slate-800 text-slate-300 flex items-center gap-1 shrink-0"
                          >
                            <X className="w-3.5 h-3.5" /> 취소
                          </button>
                        </div>
                      )}

                      <div className="flex flex-wrap gap-4">
                        <div>
                          <label className="block text-xs text-slate-400 mb-1">유형</label>
                          <div className="flex gap-2">
                            {[
                              { key: "vocab", label: "단어" },
                              { key: "grammar", label: "문법" },
                            ].map((item) => (
                              <button
                                key={item.key}
                                type="button"
                                onClick={() => setCategory(item.key as "vocab" | "grammar")}
                                className={`px-4 py-2 rounded-xl text-sm font-bold ${
                                  category === item.key
                                    ? "bg-indigo-600 text-white"
                                    : "bg-slate-950 border border-slate-700 text-slate-400"
                                }`}
                              >
                                {item.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs text-slate-400 mb-1">제한 시간</label>
                          <select
                            value={timeLimit}
                            onChange={(e) => setTimeLimit(Number(e.target.value))}
                            className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm"
                          >
                            <option value={10}>10초</option>
                            <option value={15}>15초</option>
                            <option value={20}>20초</option>
                            <option value={30}>30초</option>
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs text-slate-400 mb-1">
                          문제 내용 (Enter 줄바꿈 · 스페이스바 여러 칸 그대로 반영)
                        </label>
                        <textarea
                          rows={3}
                          value={questionText}
                          onChange={(e) => setQuestionText(e.target.value)}
                          placeholder={"문제를 입력하세요.\n대화문은 Enter로 줄을 바꿀 수 있습니다.\n예) 가: 주말에 뭐 해요?\n나: 친구를 (     )."}
                          className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 focus:outline-none focus:border-indigo-500 leading-relaxed"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {options.map((opt, idx) => {
                          const isAns = answerIndex === idx;
                          return (
                            <div
                              key={idx}
                              className={`flex items-center gap-2 p-2 rounded-xl border ${
                                isAns
                                  ? "border-emerald-500 bg-emerald-500/10"
                                  : "border-slate-800 bg-slate-950"
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => setAnswerIndex(idx)}
                                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold shrink-0 ${
                                  isAns
                                    ? "bg-emerald-600 text-white"
                                    : "bg-slate-800 text-slate-400"
                                }`}
                              >
                                {idx + 1}번 {isAns && "✓"}
                              </button>
                              <input
                                type="text"
                                value={opt}
                                onChange={(e) => {
                                  const next = [...options];
                                  next[idx] = e.target.value;
                                  setOptions(next);
                                }}
                                placeholder={`보기 ${idx + 1}`}
                                className="w-full bg-transparent text-sm focus:outline-none"
                              />
                            </div>
                          );
                        })}
                      </div>

                      <div className="flex gap-2">
                        <button
                          type="submit"
                          disabled={savingQuestion}
                          className={`flex-1 py-3 rounded-xl disabled:opacity-50 font-bold text-sm transition ${
                            editingQuestionId
                              ? "bg-amber-500 hover:bg-amber-400 text-slate-950"
                              : "bg-indigo-600 hover:bg-indigo-500 text-white"
                          }`}
                        >
                          {savingQuestion
                            ? "저장 중..."
                            : editingQuestionId
                            ? "문제 수정 완료"
                            : "+ 문제 저장하기"}
                        </button>

                        {editingQuestionId && (
                          <button
                            type="button"
                            onClick={resetQuestionForm}
                            className="px-5 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-sm"
                          >
                            취소
                          </button>
                        )}
                      </div>
                    </form>
                  ) : (
                    <div className="space-y-3">
                      <p className="text-xs text-slate-400 leading-relaxed">
                        엑셀에서 <b>[유형(단어/문법) | 문제 | 보기1 | 보기2 | 보기3 | 보기4 | 정답번호(1~4)]</b>{" "}
                        7개 열을 드래그해서 복사(`Ctrl+C`)한 뒤 아래 칸에 붙여넣기(`Ctrl+V`)하세요.
                        (대화문 줄바꿈은 <code>\n</code>으로 넣을 수 있습니다.)
                      </p>
                      <textarea
                        rows={6}
                        value={bulkText}
                        onChange={(e) => setBulkText(e.target.value)}
                        placeholder={`단어\t사과를 (     ).\t먹어요\t가요\t봐요\t자요\t1\n문법\t가: 주말에 뭐 해요?\\n나: 친구를 (     ).\t만나기로 했어요\t만난 적이 있어요\t만나도 돼요\t만나지 마세요\t1`}
                        className="w-full p-3.5 rounded-xl bg-slate-950 border border-slate-700 text-xs font-mono"
                      />
                      <button
                        type="button"
                        onClick={handleBulkImport}
                        disabled={savingBulk}
                        className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 font-bold text-sm"
                      >
                        {savingBulk ? "등록 중..." : "엑셀 데이터 일괄 등록하기"}
                      </button>
                    </div>
                  )}
                </div>

                {/* 등록된 문제 목록 */}
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
                  <h3 className="font-bold text-lg">
                    등록된 문제 ({questions.length}문제)
                  </h3>

                  {questions.length === 0 ? (
                    <p className="text-sm text-slate-500 py-8 text-center">
                      아직 등록된 문제가 없습니다. 위에서 문제를 추가해 주세요.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {questions.map((q, idx) => {
                        const isEditing = editingQuestionId === q.id;
                        return (
                          <div
                            key={q.id}
                            className={`p-4 rounded-xl border space-y-3 transition ${
                              isEditing
                                ? "bg-amber-500/10 border-amber-400/70"
                                : "bg-slate-950 border-slate-800"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="space-y-1.5 min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="text-xs font-bold text-slate-400">
                                    Q{idx + 1}.
                                  </span>
                                  <span
                                    className={`px-2 py-0.5 rounded text-xs font-bold ${
                                      q.category === "grammar"
                                        ? "bg-amber-500/20 text-amber-300"
                                        : "bg-sky-500/20 text-sky-300"
                                    }`}
                                  >
                                    {q.category === "grammar" ? "문법" : "단어"}
                                  </span>
                                  <span className="text-xs text-slate-500">
                                    {q.timeLimit || 20}초
                                  </span>
                                  {isEditing && (
                                    <span className="px-2 py-0.5 rounded bg-amber-400/20 text-amber-300 text-xs font-bold">
                                      수정 중
                                    </span>
                                  )}
                                </div>
                                <p className="font-bold text-base leading-relaxed whitespace-pre-wrap break-words">
                                  {q.question}
                                </p>
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleStartEditQuestion(q)}
                                  title="문제 수정"
                                  className="p-2 rounded-lg text-slate-400 hover:text-amber-300 hover:bg-amber-500/10 transition"
                                >
                                  <Pencil className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openDeleteQuestionModal(q)}
                                  title="문제 삭제"
                                  className="p-2 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                              {q.options.map((opt, oIdx) => {
                                const correct = oIdx === q.answerIndex;
                                return (
                                  <div
                                    key={oIdx}
                                    className={`px-3 py-2 rounded-lg flex items-center gap-1.5 ${
                                      correct
                                        ? "bg-emerald-500/20 border border-emerald-500/50 text-emerald-300 font-bold"
                                        : "bg-slate-900 text-slate-400"
                                    }`}
                                  >
                                    {correct && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                                    <span className="whitespace-pre-wrap break-words">
                                      {oIdx + 1}. {opt}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            )}
          </section>
        </div>
      </div>

      {/* 삭제 확인 + 관리자 PIN 입력 모달 */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmDelete}
            className="w-full max-w-md bg-slate-900 border border-rose-500/40 rounded-3xl p-6 space-y-5 shadow-2xl"
          >
            <div className="flex items-center gap-3 text-rose-400">
              <div className="w-11 h-11 rounded-2xl bg-rose-500/15 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-extrabold text-white">
                  {deleteTarget.type === "lesson" ? "단원(과) 영구 삭제" : "문제 영구 삭제"}
                </h3>
                <p className="text-xs text-rose-300">삭제된 데이터는 복구할 수 없습니다.</p>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 text-sm">
              {deleteTarget.type === "lesson" ? (
                <p className="text-slate-300">
                  <span className="font-bold text-white">
                    [{deleteTarget.lesson.level} · {deleteTarget.lesson.unit}]{" "}
                    {deleteTarget.lesson.title}
                  </span>{" "}
                  단원과 포함된 모든 문제가 함께 삭제됩니다.
                </p>
              ) : (
                <p className="text-slate-300 line-clamp-3 whitespace-pre-wrap">
                  <span className="font-bold text-white">&quot;{deleteTarget.question.question}&quot;</span>{" "}
                  문제를 삭제합니다.
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1.5">
                삭제를 진행하려면 관리자 PIN 번호를 입력하세요
              </label>
              <input
                type="password"
                value={deletePinInput}
                onChange={(e) => setDeletePinInput(e.target.value)}
                placeholder="PIN 번호 입력"
                className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 text-center text-lg tracking-widest focus:outline-none focus:border-rose-500"
                autoFocus
              />
            </div>

            <div className="flex gap-3">
              <button
                type="button"
                disabled={deleting}
                onClick={() => {
                  setDeleteTarget(null);
                  setDeletePinInput("");
                }}
                className="flex-1 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 font-bold text-sm"
              >
                취소
              </button>
              <button
                type="submit"
                disabled={deleting || !deletePinInput}
                className="flex-1 py-3 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-40 font-bold text-sm"
              >
                {deleting ? "삭제 중..." : "확인 후 삭제"}
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}