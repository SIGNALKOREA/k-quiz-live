export type VocabGrade = 1 | 2 | 3 | 4 | 5 | 6;
export type VocabGroup = "TOPIK1" | "TOPIK2";
export type VocabPromptType = "blank" | "hint" | "none";
export type VocabQuizMode = "auto" | "blank" | "pairs";
export type GeneratedQuestionType = "blank" | "hint" | "pairs";

export interface VocabEntry {
  id: string;
  no: number;
  u: number;
  w: string;
  p: string;
  pr: string;
  g: string;
  m: string;
  t: VocabPromptType;
}

export interface VocabUnitMeta {
  u: number;
  count: number;
  first: string;
  last: string;
  preview?: string;
}

export interface VocabLevelMeta {
  grade: VocabGrade;
  group: VocabGroup;
  total: number;
  unitSize: number;
  unitCount: number;
  units: VocabUnitMeta[];
}

export interface VocabMeta {
  unitSize: number;
  totalWords: number;
  levels: VocabLevelMeta[];
}

export interface GeneratedVocabQuestion {
  uid: string;
  entry: VocabEntry;
  type: GeneratedQuestionType;
  prompt: string;
  options: string[];
  answerIndex: number;
  correctText: string;
}