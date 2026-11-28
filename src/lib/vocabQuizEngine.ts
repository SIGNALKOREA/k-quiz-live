import {
  GeneratedQuestionType,
  GeneratedVocabQuestion,
  VocabEntry,
  VocabQuizMode,
} from "@/types/vocab";

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** 현재 Unit + 같은 품사 최우선으로 오답 3개 추출 (동일 단어·동일 제시문 제외) */
function pickDistractorWords(
  unitPool: VocabEntry[],
  levelPool: VocabEntry[],
  target: VocabEntry
): string[] {
  const picked: string[] = [];
  const usedWords = new Set<string>([target.w]);

  const tryFrom = (candidates: VocabEntry[]) => {
    for (const c of shuffle(candidates)) {
      if (picked.length >= 3) break;
      if (c.id === target.id || usedWords.has(c.w)) continue;
      if (target.m && c.m === target.m) continue;
      if (target.g && c.g === target.g) continue;
      usedWords.add(c.w);
      picked.push(c.w);
    }
  };

  // 1순위: 현재 Unit + 같은 품사
  tryFrom(unitPool.filter((x) => x.p === target.p));
  // 2순위: 같은 급수 + 같은 품사 (품사 힌트 노출 방지)
  if (picked.length < 3) tryFrom(levelPool.filter((x) => x.p === target.p));
  // 3순위: 현재 Unit 전체
  if (picked.length < 3) tryFrom(unitPool);
  // 4순위: 같은 급수 전체
  if (picked.length < 3) tryFrom(levelPool);

  return picked;
}

/** 짝꿍 역출제(단어 -> 길잡이말)도 현재 Unit + 같은 품사 최우선 */
function pickDistractorPrompts(
  unitPool: VocabEntry[],
  levelPool: VocabEntry[],
  target: VocabEntry
): string[] {
  const picked: string[] = [];
  const usedPrompts = new Set<string>([target.m]);

  const tryFrom = (candidates: VocabEntry[]) => {
    for (const c of shuffle(candidates)) {
      if (picked.length >= 3) break;
      if (c.id === target.id || c.t !== "blank" || !c.m) continue;
      if (c.w === target.w || usedPrompts.has(c.m)) continue;
      usedPrompts.add(c.m);
      picked.push(c.m);
    }
  };

  // 1순위: 현재 Unit + 같은 품사
  tryFrom(unitPool.filter((x) => x.p === target.p && x.t === "blank"));
  // 2순위: 같은 급수 + 같은 품사
  if (picked.length < 3) tryFrom(levelPool.filter((x) => x.p === target.p && x.t === "blank"));
  // 3순위: 현재 Unit 전체
  if (picked.length < 3) tryFrom(unitPool.filter((x) => x.t === "blank"));
  // 4순위: 같은 급수 전체
  if (picked.length < 3) tryFrom(levelPool.filter((x) => x.t === "blank"));

  return picked;
}

function buildQuestion(
  entry: VocabEntry,
  mode: VocabQuizMode,
  unitPool: VocabEntry[],
  levelPool: VocabEntry[],
  seq: number
): GeneratedVocabQuestion | null {
  if (entry.t === "none" || !entry.m) return null;

  let chosenType: GeneratedQuestionType;
  if (mode === "pairs") {
    if (entry.t !== "blank") return null;
    chosenType = "pairs";
  } else if (mode === "blank") {
    chosenType = entry.t === "blank" ? "blank" : "hint";
  } else {
    if (entry.t === "blank") {
      chosenType = Math.random() < 0.65 ? "blank" : "pairs";
    } else {
      chosenType = "hint";
    }
  }

  if (chosenType === "pairs") {
    const distractors = pickDistractorPrompts(unitPool, levelPool, entry);
    if (distractors.length < 3) return null;
    const options = shuffle([entry.m, ...distractors.slice(0, 3)]);
    return {
      uid: `${entry.id}_pairs_${seq}_${Math.random().toString(36).slice(2, 6)}`,
      entry,
      type: "pairs",
      prompt: entry.w,
      options,
      answerIndex: options.indexOf(entry.m),
      correctText: entry.m,
    };
  }

  const distractors = pickDistractorWords(unitPool, levelPool, entry);
  if (distractors.length < 3) return null;
  const options = shuffle([entry.w, ...distractors.slice(0, 3)]);
  return {
    uid: `${entry.id}_${chosenType}_${seq}_${Math.random().toString(36).slice(2, 6)}`,
    entry,
    type: chosenType,
    prompt: entry.m,
    options,
    answerIndex: options.indexOf(entry.w),
    correctText: entry.w,
  };
}

export function generateUnitQuiz(params: {
  levelPool: VocabEntry[];
  targetEntries: VocabEntry[];
  mode: VocabQuizMode;
  count: number;
}): GeneratedVocabQuestion[] {
  const { levelPool, targetEntries, mode, count } = params;

  const eligible = targetEntries.filter((e) => {
    if (e.t === "none" || !e.m) return false;
    if (mode === "pairs") return e.t === "blank";
    return true;
  });

  const picked = shuffle(eligible).slice(0, count);
  const questions: GeneratedVocabQuestion[] = [];

  picked.forEach((entry, idx) => {
    // 각 문제의 소속 Unit 단어들을 1순위 오답 풀로 전달 (오답 재도전 시에도 해당 Unit 전체 단어 활용)
    const entryUnitPool = levelPool.filter((x) => x.u === entry.u);
    const q = buildQuestion(entry, mode, entryUnitPool, levelPool, idx);
    if (q) questions.push(q);
  });

  return questions;
}