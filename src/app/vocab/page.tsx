"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { generateUnitQuiz } from "@/lib/vocabQuizEngine";
import { sound } from "@/lib/sound";
import {
  GeneratedQuestionType,
  GeneratedVocabQuestion,
  VocabEntry,
  VocabGrade,
  VocabMeta,
  VocabQuizMode,
} from "@/types/vocab";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Play,
  Printer,
  QrCode,
  RotateCcw,
  Shuffle,
  SlidersHorizontal,
  Trophy,
  Volume2,
  VolumeX,
  X,
  XCircle,
} from "lucide-react";

const CIRCLE_NUMS = ["①", "②", "③", "④"];
const GRADES: VocabGrade[] = [1, 2, 3, 4, 5, 6];

type UiLang = "ko" | "en" | "zh" | "vi" | "ja" | "mn" | "th" | "id" | "ru" | "my" | "uz";
type QuizCountOption = 10 | "all";

interface PendingAutoStart {
  grade: VocabGrade;
  unit: number;
  mode: VocabQuizMode;
  count: QuizCountOption;
}

interface ModeOption {
  value: VocabQuizMode;
  emoji: string;
  badgeClass: string;
  en: string;
  labels: Record<UiLang, string>;
}

const MODE_OPTIONS: ModeOption[] = [
  {
    value: "auto",
    emoji: "🎲",
    badgeClass: "bg-indigo-500/20 border-indigo-400/30",
    en: "Auto",
    labels: {
      ko: "자동",
      en: "Auto",
      zh: "自动",
      vi: "Tự động",
      ja: "自動",
      mn: "Автомат",
      th: "อัตโนมัติ",
      id: "Otomatis",
      ru: "Авто",
      my: "အလိုအလျောက်",
      uz: "Avto",
    },
  },
  {
    value: "blank",
    emoji: "🧩",
    badgeClass: "bg-teal-500/20 border-teal-400/30",
    en: "Blank",
    labels: {
      ko: "빈칸",
      en: "Blank",
      zh: "填空",
      vi: "Điền từ",
      ja: "空欄",
      mn: "Хоосон зай",
      th: "เติมคำ",
      id: "Isi Kosong",
      ru: "Пропуск",
      my: "ကွက်လပ်ဖြည့်",
      uz: "Boʻsh joy",
    },
  },
  {
    value: "pairs",
    emoji: "🔗",
    badgeClass: "bg-sky-500/20 border-sky-400/30",
    en: "Pairs",
    labels: {
      ko: "짝꿍",
      en: "Pairs",
      zh: "搭配",
      vi: "Cụm từ",
      ja: "組み合わせ",
      mn: "Холбоо үг",
      th: "คำคู่",
      id: "Pasangan",
      ru: "Сочетания",
      my: "တွဲဖက်",
      uz: "Birikma",
    },
  },
];

const QTYPE_EMOJI: Record<GeneratedQuestionType, string> = {
  blank: "🧩",
  hint: "🏷️",
  pairs: "🔗",
};

const QTYPE_EN: Record<GeneratedQuestionType, string> = {
  blank: "Blank",
  hint: "Hint",
  pairs: "Pairs",
};

function detectDeviceLang(): UiLang {
  if (typeof navigator === "undefined") return "en";
  const raw = (navigator.languages?.[0] || navigator.language || "en").toLowerCase();
  if (raw.startsWith("ko")) return "ko";
  if (raw.startsWith("zh")) return "zh";
  if (raw.startsWith("vi")) return "vi";
  if (raw.startsWith("ja")) return "ja";
  if (raw.startsWith("mn")) return "mn";
  if (raw.startsWith("th")) return "th";
  if (raw.startsWith("id")) return "id";
  if (raw.startsWith("ru")) return "ru";
  if (raw.startsWith("my")) return "my";
  if (raw.startsWith("uz")) return "uz";
  return "en";
}

function escapeCsv(val: string | number): string {
  const s = String(val ?? "");
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function escapeHtml(val: string): string {
  const amp = String.fromCharCode(38);
  return val
    .replace(/&/g, `${amp}amp;`)
    .replace(/</g, `${amp}lt;`)
    .replace(/>/g, `${amp}gt;`)
    .replace(/"/g, `${amp}quot;`);
}

function downloadUnitCsv(grade: VocabGrade, unitNo: number, entries: VocabEntry[]) {
  const header = ["No", "Level", "Unit", "Word", "POS", "Guide"];
  const rows = entries.map((e, idx) => [
    idx + 1,
    `Level ${grade}`,
    `Unit ${unitNo}`,
    e.w,
    e.pr || e.p,
    e.g,
  ]);

  const csvBody = [header, ...rows].map((r) => r.map(escapeCsv).join(",")).join("\r\n");
  const blob = new Blob(["\uFEFF" + csvBody], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `TOPIK_L${grade}_Unit${String(unitNo).padStart(2, "0")}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function printUnitPdf(grade: VocabGrade, unitNo: number, entries: VocabEntry[]) {
  const win = window.open("", "_blank", "width=900,height=1000");
  if (!win) {
    alert("Pop-up blocked. Please allow pop-ups to save PDF.");
    return;
  }

  const rowsHtml = entries
    .map(
      (e, idx) => `
      <tr>
        <td class="c-chk">☐</td>
        <td class="c-no">${idx + 1}</td>
        <td class="c-word">${escapeHtml(e.w)}</td>
        <td class="c-pos">${escapeHtml(e.pr || e.p)}</td>
        <td class="c-guide">${escapeHtml(e.g || "-")}</td>
        <td class="c-memo"></td>
      </tr>`
    )
    .join("");

  const title = `TOPIK Level ${grade} · Unit ${unitNo}`;
  win.document.write(`<!doctype html>
<html lang="ko">
<head>
  <meta charset="utf-8" />
  <title>${title}</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Malgun Gothic", "Apple SD Gothic Neo", sans-serif;
      color: #111827;
      margin: 0;
      padding: 16px;
    }
    .head {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      border-bottom: 2px solid #111827;
      padding-bottom: 8px;
      margin-bottom: 12px;
    }
    .head h1 { margin: 0; font-size: 20px; letter-spacing: -0.02em; }
    .head span { font-size: 12px; color: #4b5563; font-weight: 600; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { border: 1px solid #d1d5db; padding: 6px 8px; text-align: left; }
    th { background: #f3f4f6; font-weight: 700; font-size: 11px; color: #374151; }
    tr:nth-child(even) td { background: #fafafa; }
    .c-chk { width: 28px; text-align: center; font-size: 14px; color: #6b7280; }
    .c-no { width: 34px; text-align: center; color: #6b7280; }
    .c-word { width: 22%; font-weight: 800; font-size: 13px; }
    .c-pos { width: 13%; color: #4b5563; font-size: 11px; }
    .c-guide { width: 32%; color: #1f2937; }
    .c-memo { width: 25%; }
    .toolbar { margin-bottom: 14px; display: flex; gap: 8px; }
    .toolbar button {
      padding: 8px 14px; border: 0; border-radius: 8px;
      background: #4f46e5; color: #fff; font-weight: 700; cursor: pointer;
    }
    @media print {
      body { padding: 0; }
      .toolbar { display: none; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <button onclick="window.print()">Print / Save PDF</button>
  </div>
  <div class="head">
    <h1>${title}</h1>
    <span>SIGNAL KOREA · ${entries.length} Words</span>
  </div>
  <table>
    <thead>
      <tr>
        <th class="c-chk">✓</th>
        <th class="c-no">#</th>
        <th>Word</th>
        <th>POS</th>
        <th>Guide</th>
        <th>Note</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <script>window.onload = function(){ setTimeout(function(){ window.print(); }, 250); };</script>
</body>
</html>`);
  win.document.close();
}

export default function VocabPage() {
  const [meta, setMeta] = useState<VocabMeta | null>(null);
  const [metaError, setMetaError] = useState(false);
  const [grade, setGrade] = useState<VocabGrade>(1);
  const [loadedData, setLoadedData] = useState<{
    grade: VocabGrade;
    entries: VocabEntry[];
  } | null>(null);
  const [loadingLevel, setLoadingLevel] = useState(false);
  const cacheRef = useRef<Partial<Record<VocabGrade, VocabEntry[]>>>({});

  const [queryReady, setQueryReady] = useState(false);
  const [pendingAutoStart, setPendingAutoStart] = useState<PendingAutoStart | null>(null);
  const [fromQr, setFromQr] = useState(false);

  const [view, setView] = useState<"setup" | "playing" | "finished">("setup");
  const [selectedUnit, setSelectedUnit] = useState<number>(1);
  const [quizScope, setQuizScope] = useState<"unit" | "level">("unit");

  const [unitDropdownOpen, setUnitDropdownOpen] = useState(false);
  const [modeDropdownOpen, setModeDropdownOpen] = useState(false);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [copiedQr, setCopiedQr] = useState(false);
  const [showWordList, setShowWordList] = useState(false);
  const [hideMode, setHideMode] = useState<"none" | "word" | "guide">("none");
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});

  const unitDropdownRef = useRef<HTMLDivElement | null>(null);
  const modeDropdownRef = useRef<HTMLDivElement | null>(null);

  const [mode, setMode] = useState<VocabQuizMode>("auto");
  const [quizCount, setQuizCount] = useState<QuizCountOption>(10);
  const [uiLang, setUiLang] = useState<UiLang>("en");

  const [questions, setQuestions] = useState<GeneratedVocabQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedChoice, setSelectedChoice] = useState<number | null>(null);
  const [answers, setAnswers] = useState<Record<string, { choice: number; correct: boolean }>>({});
  const [sfxMuted, setSfxMuted] = useState(false);

  useEffect(() => {
    setUiLang(detectDeviceLang());

    const params = new URLSearchParams(window.location.search);
    const levelParam = Number(params.get("level"));
    const unitParam = Number(params.get("unit"));
    const modeParam = params.get("mode");
    const countParam = params.get("count");
    const autoStartParam = params.get("autostart");

    const validGrade: VocabGrade = GRADES.includes(levelParam as VocabGrade)
      ? (levelParam as VocabGrade)
      : 1;
    const validUnit = Number.isInteger(unitParam) && unitParam >= 1 ? unitParam : 1;
    const validMode: VocabQuizMode =
      modeParam === "auto" || modeParam === "blank" || modeParam === "pairs"
        ? modeParam
        : "auto";
    const validCount: QuizCountOption =
      countParam === "all" || countParam === "30" ? "all" : 10;

    setGrade(validGrade);
    setSelectedUnit(validUnit);
    setMode(validMode);
    setQuizCount(validCount);

    if (autoStartParam === "1" || autoStartParam === "true") {
      setFromQr(true);
      setPendingAutoStart({
        grade: validGrade,
        unit: validUnit,
        mode: validMode,
        count: validCount,
      });
    }

    setQueryReady(true);
  }, []);

  useEffect(() => {
    fetch("/vocab/meta.json")
      .then((res) => {
        if (!res.ok) throw new Error("meta fetch failed");
        return res.json();
      })
      .then((data: VocabMeta) => setMeta(data))
      .catch(() => setMetaError(true));
  }, []);

  useEffect(() => {
    if (!queryReady) return;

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
  }, [grade, queryReady]);

  const levelEntries = useMemo(
    () => (loadedData?.grade === grade ? loadedData.entries : []),
    [loadedData, grade]
  );

  useEffect(() => {
    if (!pendingAutoStart) return;
    if (!loadedData || loadedData.grade !== pendingAutoStart.grade) return;

    const targets = loadedData.entries.filter((e) => e.u === pendingAutoStart.unit);
    if (targets.length === 0) {
      setPendingAutoStart(null);
      setView("setup");
      return;
    }

    const count = pendingAutoStart.count === "all" ? targets.length : 10;
    const generated = generateUnitQuiz({
      levelPool: loadedData.entries,
      targetEntries: targets,
      mode: pendingAutoStart.mode,
      count,
    });

    setPendingAutoStart(null);
    if (generated.length === 0) {
      setView("setup");
      return;
    }

    setQuizScope("unit");
    setQuestions(generated);
    setCurrentIdx(0);
    setSelectedChoice(null);
    setAnswers({});
    setView("playing");
  }, [pendingAutoStart, loadedData]);

  useEffect(() => {
    if (!unitDropdownOpen && !modeDropdownOpen && !qrModalOpen) return;
    const onOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (unitDropdownOpen && unitDropdownRef.current && !unitDropdownRef.current.contains(target)) {
        setUnitDropdownOpen(false);
      }
      if (modeDropdownOpen && modeDropdownRef.current && !modeDropdownRef.current.contains(target)) {
        setModeDropdownOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setUnitDropdownOpen(false);
        setModeDropdownOpen(false);
        setQrModalOpen(false);
      }
    };
    document.addEventListener("mousedown", onOutside);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      window.removeEventListener("keydown", onKey);
    };
  }, [unitDropdownOpen, modeDropdownOpen, qrModalOpen]);

  const currentLevelMeta = useMemo(
    () => meta?.levels.find((l) => l.grade === grade) || null,
    [meta, grade]
  );

  const currentUnitMeta = useMemo(
    () => currentLevelMeta?.units.find((u) => u.u === selectedUnit) || null,
    [currentLevelMeta, selectedUnit]
  );

  const unitEntries = useMemo(
    () => levelEntries.filter((e) => e.u === selectedUnit),
    [levelEntries, selectedUnit]
  );

  const selectedModeMeta = MODE_OPTIONS.find((m) => m.value === mode) || MODE_OPTIONS[0];
  const isTopik1 = grade <= 2;

  const pathname = usePathname();
  const [origin, setOrigin] = useState("");

    useEffect(() => {
      setOrigin(window.location.origin);
    }, []);

  const shareQuizUrl = useMemo(() => {
  if (!origin) return "";
  const params = new URLSearchParams({
    level: String(grade),
    unit: String(selectedUnit),
    mode,
    count: String(quizCount),
    autostart: "1",
  });
  const safePath = pathname && pathname !== "/" ? pathname : "/vocab";
  return `${origin}${safePath}?${params.toString()}`;
}, [origin, pathname, grade, selectedUnit, mode, quizCount]);

  const qrImageUrl = useMemo(() => {
    if (!shareQuizUrl) return "";
    return `https://api.qrserver.com/v1/create-qr-code/?size=320x320&ecc=M&margin=10&data=${encodeURIComponent(
      shareQuizUrl
    )}`;
  }, [shareQuizUrl]);

  const handleSelectGrade = (g: VocabGrade) => {
    setGrade(g);
    setSelectedUnit(1);
    setUnitDropdownOpen(false);
    setRevealedIds({});
  };

  const handleSelectUnit = (u: number) => {
    setSelectedUnit(u);
    setUnitDropdownOpen(false);
    setRevealedIds({});
  };

  const handleCopyLink = async () => {
    if (!shareQuizUrl) return;
    try {
      await navigator.clipboard.writeText(shareQuizUrl);
      setCopiedQr(true);
      setTimeout(() => setCopiedQr(false), 1800);
    } catch {
      window.prompt("Copy URL:", shareQuizUrl);
    }
  };

  const startQuiz = (opts?: { scope?: "unit" | "level"; retryEntries?: VocabEntry[] }) => {
    const scope = opts?.scope ?? "unit";
    setQuizScope(scope);
    const targets = opts?.retryEntries ?? (scope === "level" ? levelEntries : unitEntries);
    const count = opts?.retryEntries
      ? opts.retryEntries.length
      : scope === "level"
      ? 10
      : quizCount === "all"
      ? targets.length
      : 10;

    const generated = generateUnitQuiz({
      levelPool: levelEntries,
      targetEntries: targets,
      mode: opts?.retryEntries ? "auto" : mode,
      count,
    });

    if (generated.length === 0) return;

    setUnitDropdownOpen(false);
    setModeDropdownOpen(false);
    setQrModalOpen(false);
    setQuestions(generated);
    setCurrentIdx(0);
    setSelectedChoice(null);
    setAnswers({});
    setView("playing");
  };

  const handleSelectChoice = async (choiceIdx: number) => {
    const q = questions[currentIdx];
    if (!q || selectedChoice !== null) return;

    const isCorrect = choiceIdx === q.answerIndex;
    setSelectedChoice(choiceIdx);
    setAnswers((prev) => ({
      ...prev,
      [q.uid]: { choice: choiceIdx, correct: isCorrect },
    }));

    if (!sfxMuted) {
      await sound.unlock();
      if (isCorrect) sound.playCorrect();
      else sound.playWrong();
    }
  };

  const handleNext = () => {
    if (currentIdx + 1 < questions.length) {
      const nextIdx = currentIdx + 1;
      setCurrentIdx(nextIdx);
      const saved = answers[questions[nextIdx].uid];
      setSelectedChoice(saved ? saved.choice : null);
    } else {
      setView("finished");
      if (!sfxMuted) sound.unlock().then(() => sound.playFanfare());
    }
  };

  const handlePrev = () => {
    if (currentIdx > 0) {
      const prevIdx = currentIdx - 1;
      setCurrentIdx(prevIdx);
      const saved = answers[questions[prevIdx].uid];
      setSelectedChoice(saved ? saved.choice : null);
    }
  };


  if (metaError) {
    return (
      <main className="min-h-screen bg-[#070B14] text-white flex flex-col items-center justify-center p-6 gap-4 text-center">
        <p className="text-sm text-rose-300 font-bold">
          public/vocab/meta.json not found
        </p>
        <Link
          href="/"
          className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold"
        >
          ← Main
        </Link>
      </main>
    );
  }

  if (pendingAutoStart) {
    return (
      <main className="min-h-screen bg-[#070B14] text-white flex flex-col items-center justify-center p-6 gap-3 text-center">
        <div className="w-10 h-10 rounded-full border-4 border-indigo-500/30 border-t-indigo-400 animate-spin" />
        <p className="text-lg font-black">
          Level {pendingAutoStart.grade} · Unit {pendingAutoStart.unit}
        </p>
        <p className="text-xs font-semibold text-slate-400">Loading...</p>
      </main>
    );
  }

  // ======================================================
  // 1) Setup Screen (Level + Unit Dropdown -> QR / Start Quiz)
  // ======================================================
  if (view === "setup") {
    const unitCount = currentLevelMeta?.unitCount ?? 1;

    return (
      <main className="min-h-screen bg-[#070B14] text-white px-5 py-7 md:px-8 md:py-10">
        <div className="max-w-xl mx-auto space-y-5">
          {/* Top Bar */}
          <div className="flex items-center justify-between gap-3">
            <Link
              href="/"
              className="px-3 py-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.1] border border-white/10 text-slate-300 hover:text-white inline-flex items-center gap-1.5 text-xs font-bold transition"
            >
              <ArrowLeft className="w-4 h-4" /> Main
            </Link>
            <span className="px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/25 text-emerald-300 text-xs font-bold">
              {meta ? `${meta.totalWords.toLocaleString()} Words` : "Loading..."}
            </span>
          </div>

          {/* Title */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <BookOpen className="w-7 h-7 text-emerald-300" />
              <h1 className="text-3xl font-black tracking-tight">TOPIK Vocab</h1>
            </div>
            <button
              type="button"
              disabled={loadingLevel || levelEntries.length === 0}
              onClick={() => startQuiz({ scope: "level" })}
              className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 disabled:opacity-40 text-xs font-bold text-slate-200 inline-flex items-center gap-1.5 transition cursor-pointer"
            >
              <Shuffle className="w-3.5 h-3.5 text-indigo-400" />
              L{grade} Random
            </button>
          </div>

          {/* Main Control Card */}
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
                      onClick={() => handleSelectGrade(g)}
                      className={`py-2.5 rounded-2xl border text-center transition cursor-pointer ${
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

            {/* Step 2: Unit Dropdown */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-slate-400">
                <span>Unit</span>
                <span>{unitEntries.length > 0 ? `${unitEntries.length} Words` : "Loading..."}</span>
              </div>

              <div className="flex items-center gap-2">
                <div ref={unitDropdownRef} className="relative flex-1 min-w-0">
                  <button
                    type="button"
                    disabled={!currentLevelMeta}
                    onClick={() => {
                      setModeDropdownOpen(false);
                      setUnitDropdownOpen((o) => !o);
                    }}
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
                        const active = unit.u === selectedUnit;
                        return (
                          <button
                            key={unit.u}
                            type="button"
                            onClick={() => handleSelectUnit(unit.u)}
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
                  disabled={selectedUnit <= 1}
                  onClick={() => handleSelectUnit(selectedUnit - 1)}
                  className="p-3 rounded-2xl bg-slate-950 border border-slate-800 hover:bg-slate-800 disabled:opacity-30 cursor-pointer shrink-0"
                  aria-label="Prev Unit"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={selectedUnit >= unitCount}
                  onClick={() => handleSelectUnit(selectedUnit + 1)}
                  className="p-3 rounded-2xl bg-slate-950 border border-slate-800 hover:bg-slate-800 disabled:opacity-30 cursor-pointer shrink-0"
                  aria-label="Next Unit"
                >
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Step 3: Mode Dropdown + Question Count */}
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-2.5 items-center">
              <div ref={modeDropdownRef} className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setUnitDropdownOpen(false);
                    setModeDropdownOpen((o) => !o);
                  }}
                  className="w-full px-3 py-2.5 rounded-2xl bg-slate-950 border border-slate-700 hover:border-slate-500 flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-8 h-8 rounded-lg border text-base flex items-center justify-center shrink-0 ${selectedModeMeta.badgeClass}`}
                    >
                      {selectedModeMeta.emoji}
                    </span>
                    <div className="text-left min-w-0">
                      <span className="text-sm font-black text-white">
                        {selectedModeMeta.en}
                      </span>
                      {uiLang !== "en" && (
                        <span className="text-xs text-indigo-300 font-semibold ml-1.5">
                          · {selectedModeMeta.labels[uiLang]}
                        </span>
                      )}
                    </div>
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 transition-transform ${
                      modeDropdownOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>

                {modeDropdownOpen && (
                  <div className="absolute left-0 right-0 mt-2 z-30 p-1.5 rounded-2xl bg-[#0D1324] border border-white/15 shadow-2xl space-y-1">
                    {MODE_OPTIONS.map((opt) => {
                      const active = opt.value === mode;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => {
                            setMode(opt.value);
                            setModeDropdownOpen(false);
                          }}
                          className={`w-full px-3 py-2 rounded-xl flex items-center justify-between gap-2 cursor-pointer ${
                            active
                              ? "bg-indigo-600/25 border border-indigo-400/50 text-white"
                              : "border border-transparent hover:bg-white/[0.06] text-slate-300"
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <span
                              className={`w-8 h-8 rounded-lg border text-base flex items-center justify-center ${opt.badgeClass}`}
                            >
                              {opt.emoji}
                            </span>
                            <span className="text-sm font-bold">{opt.en}</span>
                            {uiLang !== "en" && (
                              <span className="text-xs text-slate-400">
                                · {opt.labels[uiLang]}
                              </span>
                            )}
                          </div>
                          {active && <Check className="w-4 h-4 text-indigo-300" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="inline-grid grid-cols-2 p-1 rounded-2xl bg-slate-950 border border-slate-800">
                <button
                  type="button"
                  onClick={() => setQuizCount(10)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-extrabold cursor-pointer ${
                    quizCount === 10
                      ? "bg-slate-800 text-white"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  10 Q
                </button>
                <button
                  type="button"
                  onClick={() => setQuizCount("all")}
                  className={`px-3.5 py-2 rounded-xl text-xs font-extrabold cursor-pointer ${
                    quizCount === "all"
                      ? "bg-slate-800 text-white"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  All ({unitEntries.length || currentUnitMeta?.count || 0})
                </button>
              </div>
            </div>

            {/* Primary Actions: QR Code & Start Quiz */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                disabled={loadingLevel || unitEntries.length === 0}
                onClick={() => {
                  setUnitDropdownOpen(false);
                  setModeDropdownOpen(false);
                  setCopiedQr(false);
                  setQrModalOpen(true);
                }}
                className="py-3.5 px-5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 font-black text-sm inline-flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 transition cursor-pointer"
              >
                <QrCode className="w-4 h-4" />
                QR Code
              </button>

              <button
                type="button"
                disabled={loadingLevel || unitEntries.length === 0}
                onClick={() => startQuiz({ scope: "unit" })}
                className="py-3.5 px-5 rounded-2xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 font-black text-sm inline-flex items-center justify-center gap-2 shadow-lg shadow-indigo-500/25 transition cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                Start Quiz
              </button>
            </div>

            {/* Secondary Bar: Word List Toggle + CSV / PDF */}
            <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                disabled={unitEntries.length === 0}
                onClick={() => setShowWordList((s) => !s)}
                className="px-3 py-1.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
              >
                {showWordList ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                {showWordList ? "Hide List" : `Word List (${unitEntries.length})`}
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={unitEntries.length === 0}
                  onClick={() => downloadUnitCsv(grade, selectedUnit, unitEntries)}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600/15 hover:bg-emerald-600/30 border border-emerald-500/35 text-emerald-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                >
                  <Download className="w-3.5 h-3.5" /> CSV
                </button>
                <button
                  type="button"
                  disabled={unitEntries.length === 0}
                  onClick={() => printUnitPdf(grade, selectedUnit, unitEntries)}
                  className="px-3 py-1.5 rounded-xl bg-indigo-600/15 hover:bg-indigo-600/30 border border-indigo-500/35 text-indigo-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                >
                  <Printer className="w-3.5 h-3.5" /> PDF
                </button>
              </div>
            </div>
          </section>

          {/* Optional Word List (Collapsed by Default) */}
          {showWordList && unitEntries.length > 0 && (
            <section className="space-y-3 pb-10">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-400">
                  Level {grade} · Unit {selectedUnit}
                </span>
                <div className="flex items-center gap-1.5">
                  {(
                    [
                      { key: "none", label: "Show All" },
                      { key: "word", label: "Hide Word" },
                      { key: "guide", label: "Hide Guide" },
                    ] as const
                  ).map((item) => {
                    const active = hideMode === item.key;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => {
                          setHideMode(item.key);
                          setRevealedIds({});
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                          active
                            ? "bg-white text-slate-950 border-white"
                            : "bg-slate-900 border-slate-800 text-slate-400 hover:text-white"
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {unitEntries.map((entry, idx) => {
                  const revealed = Boolean(revealedIds[entry.id]);
                  const maskWord = hideMode === "word" && !revealed;
                  const maskGuide = hideMode === "guide" && !revealed;

                  return (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={() => {
                        if (hideMode !== "none") {
                          setRevealedIds((prev) => ({ ...prev, [entry.id]: !prev[entry.id] }));
                        }
                      }}
                      className={`p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800 text-left flex items-center gap-3 transition ${
                        hideMode !== "none"
                          ? "hover:border-indigo-400/50 cursor-pointer"
                          : "cursor-default"
                      }`}
                    >
                      <span className="w-5 text-xs font-bold text-slate-500 shrink-0">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={`font-black text-sm ${
                              maskWord
                                ? "px-2.5 py-0.5 rounded bg-slate-800 text-transparent select-none"
                                : "text-white"
                            }`}
                          >
                            {entry.w}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-slate-800/80 text-slate-400 text-[10px] font-bold shrink-0">
                            {entry.p}
                          </span>
                        </div>
                        <p
                          className={`text-xs mt-1 truncate ${
                            maskGuide
                              ? "inline-block px-2.5 py-0.5 rounded bg-slate-800 text-transparent select-none"
                              : "text-slate-400"
                          }`}
                        >
                          {entry.g || "-"}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}
        </div>

        {/* QR Code Modal */}
        {qrModalOpen && (
          <div
            onClick={() => setQrModalOpen(false)}
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-5"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm bg-slate-900 border border-white/15 rounded-3xl p-6 space-y-5 shadow-2xl text-center relative"
            >
              <button
                type="button"
                onClick={() => setQrModalOpen(false)}
                aria-label="Close"
                className="absolute top-4 right-4 p-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="space-y-1.5 pt-1">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-500/15 border border-indigo-400/30 text-indigo-200 text-xs font-bold">
                  <span>{selectedModeMeta.emoji}</span>
                  <span>{selectedModeMeta.en}</span>
                  <span>·</span>
                  <span>
                    {quizCount === "all" ? `All (${unitEntries.length})` : "10 Q"}
                  </span>
                </div>
                <h2 className="text-2xl font-black text-white">
                  Level {grade} · Unit {selectedUnit}
                </h2>
                <p className="text-xs font-semibold text-slate-400">
                  📱 Scan to Start
                </p>
              </div>

              <div className="bg-white p-4 rounded-2xl inline-block shadow-lg">
  {qrImageUrl && (
    <img
      src={qrImageUrl}
      alt={`TOPIK Level ${grade} Unit ${selectedUnit} Quiz QR`}
      width={240}
      height={240}
      className="w-60 h-60 block"
    />
  )}
</div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {copiedQr ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" /> Copy Link
                    </>
                  )}
                </button>
                <a
                  href={shareQuizUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="py-2.5 px-3 rounded-xl bg-indigo-600/25 hover:bg-indigo-600/40 border border-indigo-400/40 text-xs font-bold text-indigo-200 inline-flex items-center justify-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Open
                </a>
              </div>
            </div>
          </div>
        )}
      </main>
    );
  }

  // ======================================================
  // 2) Quiz Result Screen
  // ======================================================
  if (view === "finished") {
    const total = questions.length;
    const correctCount = questions.filter((q) => answers[q.uid]?.correct).length;
    const wrongQuestions = questions.filter((q) => !answers[q.uid]?.correct);
    const accuracy = total > 0 ? Math.round((correctCount / total) * 100) : 0;

    const wrongEntries = Array.from(
      new Map(wrongQuestions.map((q) => [q.entry.id, q.entry])).values()
    );

    return (
      <main className="min-h-screen bg-[#070B14] text-white p-6 flex items-center justify-center">
        <div className="w-full max-w-md bg-slate-900 border border-white/10 rounded-3xl p-7 space-y-6 shadow-2xl">
          <div className="text-center space-y-1.5">
            <Trophy className="w-14 h-14 text-amber-400 mx-auto" />
            <p className="text-xs font-bold text-slate-400">
              Level {grade} · {quizScope === "level" ? "Random" : `Unit ${selectedUnit}`}
            </p>
            <p className="text-4xl font-black text-amber-300">{accuracy}%</p>
          </div>

          <div className="grid grid-cols-2 gap-3 text-center">
            <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 flex items-center justify-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-400" />
              <span className="text-2xl font-black text-emerald-400">{correctCount}</span>
            </div>
            <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 flex items-center justify-center gap-2">
              <XCircle className="w-5 h-5 text-rose-400" />
              <span className="text-2xl font-black text-rose-400">{wrongQuestions.length}</span>
            </div>
          </div>

          {wrongEntries.length > 0 && (
            <div className="p-4 rounded-2xl bg-slate-950 border border-rose-500/30 space-y-2 max-h-52 overflow-y-auto">
              {wrongEntries.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 text-xs border-b border-slate-800/80 pb-2 last:border-b-0 last:pb-0"
                >
                  <span className="font-black text-white text-sm">{item.w}</span>
                  <span className="text-slate-400 truncate">{item.g}</span>
                </div>
              ))}
            </div>
          )}

          <div className="space-y-2.5">
            {wrongEntries.length > 0 && (
              <button
                type="button"
                onClick={() => startQuiz({ scope: quizScope, retryEntries: wrongEntries })}
                className="w-full py-3.5 rounded-2xl bg-rose-600 hover:bg-rose-500 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Shuffle className="w-4 h-4" /> Retry Wrong ({wrongEntries.length})
              </button>
            )}
            <button
              type="button"
              onClick={() => startQuiz({ scope: quizScope })}
              className="w-full py-3.5 rounded-2xl bg-indigo-600 hover:bg-indigo-500 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" /> Retry
            </button>
            {!fromQr && (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setView("setup")}
                  className="py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" /> Setup
                </button>
                <Link
                  href="/"
                  className="py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 font-bold text-xs flex items-center justify-center gap-1.5"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Main
                </Link>
              </div>
            )}
          </div>
        </div>
      </main>
    );
  }

  // ======================================================
  // 3) Quiz Playing Screen
  // ======================================================
  const currentQ = questions[currentIdx];
  if (!currentQ) return null;

  const isAnswered = selectedChoice !== null;
  const isCorrect = isAnswered && selectedChoice === currentQ.answerIndex;
  const correctSoFar = Object.values(answers).filter((a) => a.correct).length;
  const progressPct = Math.round(((currentIdx + 1) / questions.length) * 100);
  const { entry } = currentQ;

  return (
    <main className="min-h-screen bg-[#070B14] text-white p-5 md:p-8">
      <div className="max-w-2xl mx-auto space-y-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {!fromQr ? (
              <>
                <button
                  type="button"
                  onClick={() => setView("setup")}
                  className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 hover:bg-slate-800 text-slate-300 hover:text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Back
                </button>
                <Link
                  href="/"
                  className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 hover:bg-slate-800 text-slate-400 hover:text-white text-xs font-bold"
                >
                  Main
                </Link>
              </>
            ) : (
              <span className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-300 text-xs font-bold">
                Level {grade} · Unit {selectedUnit}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 text-xs font-extrabold">
            <span className="px-3 py-1 rounded-full bg-slate-900 border border-slate-800 text-slate-200">
              {currentIdx + 1} / {questions.length}
            </span>
            <span className="px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-300 flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" /> {correctSoFar}
            </span>
            <button
              type="button"
              onClick={() => setSfxMuted((m) => !m)}
              aria-label="Sound"
              className="p-2 rounded-xl bg-slate-900 border border-slate-800 hover:bg-slate-800 text-slate-300 cursor-pointer"
            >
              {sfxMuted ? (
                <VolumeX className="w-4 h-4 text-rose-400" />
              ) : (
                <Volume2 className="w-4 h-4 text-emerald-400" />
              )}
            </button>
          </div>
        </div>

        <div className="w-full h-1.5 rounded-full bg-slate-900 overflow-hidden">
          <div
            style={{ width: `${progressPct}%` }}
            className="h-full bg-indigo-500 transition-all duration-300"
          />
        </div>

        <section className="bg-slate-900 border border-slate-800 rounded-3xl p-6 space-y-5 shadow-xl">
          <div className="flex items-center justify-between gap-2">
            <span
              className={`px-2.5 py-1 rounded-lg text-xs font-extrabold ${
                isTopik1 ? "bg-teal-500/20 text-teal-300" : "bg-amber-500/20 text-amber-300"
              }`}
            >
              L{grade} · U{entry.u}
            </span>
            <span className="px-3 py-1 rounded-lg bg-indigo-500/20 text-indigo-200 text-xs font-extrabold inline-flex items-center gap-1.5">
              <span>{QTYPE_EMOJI[currentQ.type]}</span>
              <span>{QTYPE_EN[currentQ.type]}</span>
            </span>
          </div>

          <div className="bg-slate-950 border border-slate-800 rounded-2xl px-5 py-8 text-center">
            <p className="text-2xl md:text-3xl font-black text-white leading-relaxed break-keep">
              {currentQ.prompt}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {currentQ.options.map((opt, idx) => {
              const isSelected = selectedChoice === idx;
              const isCorrectOption = idx === currentQ.answerIndex;

              let styleClass =
                "bg-slate-950 border-slate-800 hover:border-indigo-400 hover:bg-slate-800/80";
              if (isAnswered) {
                if (isCorrectOption) {
                  styleClass =
                    "bg-emerald-600/25 border-emerald-400 text-emerald-100 ring-2 ring-emerald-400/50";
                } else if (isSelected && !isCorrectOption) {
                  styleClass = "bg-rose-600/25 border-rose-400 text-rose-100";
                } else {
                  styleClass = "bg-slate-950/60 border-slate-800 text-slate-500 opacity-50";
                }
              }

              return (
                <button
                  key={idx}
                  type="button"
                  disabled={isAnswered}
                  onClick={() => handleSelectChoice(idx)}
                  className={`p-4 rounded-2xl border text-left transition flex items-center justify-between gap-3 cursor-pointer disabled:cursor-default ${styleClass}`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="text-lg font-black text-indigo-300 shrink-0">
                      {CIRCLE_NUMS[idx]}
                    </span>
                    <span className="text-base font-bold break-words">{opt}</span>
                  </div>
                  {isAnswered && isCorrectOption && (
                    <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                  )}
                  {isAnswered && isSelected && !isCorrectOption && (
                    <XCircle className="w-5 h-5 text-rose-400 shrink-0" />
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {isAnswered && (
          <section
            className={`rounded-3xl border p-5 space-y-2 ${
              isCorrect
                ? "bg-emerald-950/40 border-emerald-500/40"
                : "bg-rose-950/35 border-rose-500/40"
            }`}
          >
            <div className="flex items-center gap-2">
              {isCorrect ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
              ) : (
                <XCircle className="w-5 h-5 text-rose-400 shrink-0" />
              )}
              <span className="text-lg font-black text-white">{entry.w}</span>
              <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 text-xs font-bold">
                {entry.pr || entry.p}
              </span>
            </div>
            <p className="text-sm text-slate-200 bg-slate-950/80 px-3.5 py-2.5 rounded-xl">
              {entry.g}
            </p>
          </section>
        )}

        <div className="flex items-center justify-between gap-3 pt-1 pb-8">
          <button
            type="button"
            onClick={handlePrev}
            disabled={currentIdx === 0}
            className="px-5 py-3 rounded-2xl bg-slate-900 border border-slate-800 hover:bg-slate-800 disabled:opacity-30 font-bold text-sm flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" /> Prev
          </button>

          <button
            type="button"
            onClick={handleNext}
            className={`px-7 py-3 rounded-2xl font-bold text-sm flex items-center gap-1.5 shadow-lg transition cursor-pointer ${
              isAnswered
                ? "bg-indigo-600 hover:bg-indigo-500 text-white"
                : "bg-slate-800 hover:bg-slate-700 text-slate-200"
            }`}
          >
            <span>{currentIdx + 1 < questions.length ? "Next" : "Result"}</span>
            {currentIdx + 1 < questions.length ? (
              <ArrowRight className="w-4 h-4" />
            ) : (
              <Trophy className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>
    </main>
  );
}