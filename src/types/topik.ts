export type TopikSection = "listening" | "reading";

export type ExplanationLang = "kor" | "eng" | "chn" | "chn2" | "jpn" | "mls" | "arb";

export interface DialogueLine {
  speaker: string;
  text: string;
}

export interface TopikQuestion {
  id: string;
  round: number;
  section: TopikSection;
  pattern: number;
  number: number;
  style: string;
  question: string;
  passage: string;
  exam: string;
  image: string;
  mp3: string;
  mp3Fallback: string;
  dialogue: DialogueLine[];
  options: string[];
  answerIndex: number;
  explanations: Record<ExplanationLang, string>;
}

export interface PatternMeta {
  pattern: number;
  range: string;
  title: string;
  desc: string;
  icons: string[];
  hasImage?: boolean;
}

export const LISTENING_PATTERNS: PatternMeta[] = [
  { pattern: 1, range: "1~4번", title: "물음에 맞는 대답", desc: "짧은 질문에 자연스러운 응답 찾기", icons: ["/topik1/icons/tlp11.png", "/topik1/icons/lp1.png"] },
  { pattern: 2, range: "5~6번", title: "이어지는 말 고르기", desc: "일상 인사·상황에 이어질 대답 고르기", icons: ["/topik1/icons/tlp12.png", "/topik1/icons/lp2.png"] },
  { pattern: 3, range: "7~10번", title: "장소 추론하기", desc: "대화가 이루어지는 곳 찾기", icons: ["/topik1/icons/tlp13.png", "/topik1/icons/lp3.png"] },
  { pattern: 4, range: "11~14번", title: "화제 파악하기", desc: "무엇에 대해 이야기하는지 고르기", icons: ["/topik1/icons/tlp14.png", "/topik1/icons/lp4.png"] },
  { pattern: 5, range: "15~16번", title: "알맞은 그림 고르기", desc: "대화 내용과 일치하는 그림 선택", icons: ["/topik1/icons/tlp15.png", "/topik1/icons/lp5.png"], hasImage: true },
  { pattern: 6, range: "17~21번", title: "대화 내용 일치", desc: "남녀 대화와 같은 내용 고르기", icons: ["/topik1/icons/tlp16.png", "/topik1/icons/lp6.png"] },
  { pattern: 7, range: "22~24번", title: "중심 생각 · 긴 대화", desc: "화자의 중심 생각 및 세부 내용 파악", icons: ["/topik1/icons/tlp17.png", "/topik1/icons/lp7.png"] },
  { pattern: 8, range: "25~30번", title: "담화 듣고 2문항", desc: "안내문·긴 대화 듣고 중심/세부 파악", icons: ["/topik1/icons/tlp18.png", "/topik1/icons/lp8.png"] },
];

export const READING_PATTERNS: PatternMeta[] = [
  { pattern: 1, range: "31~33번", title: "주제·화제 파악", desc: "짧은 문장이 무엇에 대한 글인지 찾기", icons: ["/topik1/icons/trp11.png", "/topik1/icons/rp1.png"] },
  { pattern: 2, range: "34~39번", title: "빈칸 어휘·문법", desc: "( )에 들어갈 알맞은 조사·어휘 고르기", icons: ["/topik1/icons/trp12.png", "/topik1/icons/rp2.png"] },
  { pattern: 3, range: "40~42번", title: "안내문 내용 불일치", desc: "표·안내문을 읽고 맞지 않는 것 고르기", icons: ["/topik1/icons/trp13.png", "/topik1/icons/rp3.png"], hasImage: true },
  { pattern: 4, range: "43~45번", title: "짧은 글 내용 일치", desc: "글의 세부 내용과 같은 것 고르기", icons: ["/topik1/icons/trp14.png", "/topik1/icons/rp4.png"] },
  { pattern: 5, range: "46~48번", title: "중심 생각 고르기", desc: "글쓴이의 핵심 의도·생각 파악", icons: ["/topik1/icons/trp15.png", "/topik1/icons/rp5.png"] },
  { pattern: 6, range: "49~56번", title: "중문 읽고 2문항", desc: "빈칸 추론 및 내용 일치 종합", icons: ["/topik1/icons/trp16.png", "/topik1/icons/rp6.png"] },
  { pattern: 7, range: "57~58번", title: "문장 순서 배열", desc: "(가)~(라) 문장을 논리 순서대로 나열", icons: ["/topik1/icons/trp17.png", "/topik1/icons/rp7.png"] },
  { pattern: 8, range: "59~70번", title: "문장 삽입·장문 2문항", desc: "문장 넣기·이메일·긴 지문 독해", icons: ["/topik1/icons/trp18.png", "/topik1/icons/rp8.png"], hasImage: true },
];

export const EXPLANATION_LANGS: { key: ExplanationLang; label: string }[] = [
  { key: "kor", label: "한국어" },
  { key: "eng", label: "English" },
  { key: "chn", label: "中文(简)" },
  { key: "chn2", label: "中文(繁)" },
  { key: "jpn", label: "日本語" },
  { key: "mls", label: "Melayu" },
  { key: "arb", label: "العربية" },
];