export type QuestionCategory = "vocab" | "grammar";

export interface Lesson {
  id: string;
  level: string;      // 예: "1급"
  unit: string;       // 예: "1과"
  title: string;      // 예: "인사와 소개"
  createdAt?: number;
}

export interface Question {
  id: string;
  category: QuestionCategory;
  question: string;
  options: [string, string, string, string];
  answerIndex: number; // 0 ~ 3
  timeLimit: number;   // 초 단위 (기본 20)
}