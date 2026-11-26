export type Topik2Section = "listening" | "reading" | "writing";

export interface DialogueLine {
  speaker: string;
  text: string;
}

export interface PassagePart {
  text: string;
  underline: boolean;
}

export interface Topik2Question {
  id: string;
  round: number;
  section: Topik2Section;
  pattern: number;
  number: number;
  style: string;
  question: string;
  passage: string;
  passageParts: PassagePart[];
  exam: string;
  image: string;
  mp3: string;
  mp3Subdir: string;
  mp3Fallback: string;
  dialogue: DialogueLine[];
  options: string[];
  answerIndex: number;
  sampleAnswer: string;
  explanation: string;
}

export interface Topik2PatternMeta {
  pattern: number;
  badge: string;
  title: string;
  desc: string;
  icons: string[];
}

export const TOPIK2_LISTENING_PATTERNS: Topik2PatternMeta[] = [
  { pattern: 1, badge: "1~3번", title: "알맞은 그림·그래프", desc: "대화·담화를 듣고 알맞은 그림 선택", icons: ["/topik2/icons/tlp21.png", "/topik2/icons/lp1.png"] },
  { pattern: 2, badge: "4~8·39번", title: "이어질 말·앞 내용", desc: "대화 뒤 이어질 말 및 담화 앞 내용 찾기", icons: ["/topik2/icons/tlp22.png", "/topik2/icons/lp2.png"] },
  { pattern: 3, badge: "9~12번", title: "이어서 할 행동", desc: "대화 후 여자가 이어서 할 행동 파악", icons: ["/topik2/icons/tlp23.png", "/topik2/icons/lp3.png"] },
  { pattern: 4, badge: "13~16·세부", title: "들은 내용 일치", desc: "대화·뉴스·강연의 세부 사실 확인", icons: ["/topik2/icons/tlp24.png", "/topik2/icons/lp4.png"] },
  { pattern: 5, badge: "17~21·중심", title: "중심 생각 고르기", desc: "화자의 핵심 주장과 중심 생각 파악", icons: ["/topik2/icons/tlp25.png", "/topik2/icons/lp5.png"] },
  { pattern: 6, badge: "23·27·태도", title: "화자의 의도·태도", desc: "말하는 목적·의도·태도 추론", icons: ["/topik2/icons/tlp26.png", "/topik2/icons/lp6.png"] },
  { pattern: 7, badge: "29·43·이유", title: "인물·이유 추론", desc: "화자의 직업, 원인·이유 등 심화 이해", icons: ["/topik2/icons/tlp27.png", "/topik2/icons/lp7.png"] },
];

export const TOPIK2_READING_PATTERNS: Topik2PatternMeta[] = [
  { pattern: 1, badge: "1~4번", title: "문법 빈칸·유의 표현", desc: "괄호 채우기 및 밑줄 친 표현과 비슷한 말", icons: ["/topik2/icons/trp21.png", "/topik2/icons/rp1.png"] },
  { pattern: 2, badge: "5~8번", title: "광고·안내문 주제", desc: "짧은 광고·표어가 무엇에 대한 글인지 찾기", icons: ["/topik2/icons/trp22.png", "/topik2/icons/rp2.png"] },
  { pattern: 3, badge: "9~12·세부", title: "도표·글 내용 일치", desc: "안내문·그래프·지문의 세부 내용 확인", icons: ["/topik2/icons/trp23.png", "/topik2/icons/rp3.png"] },
  { pattern: 4, badge: "13~15번", title: "문장 순서 배열", desc: "(가)~(라) 문장을 논리 순서대로 나열", icons: ["/topik2/icons/trp24.png", "/topik2/icons/rp4.png"] },
  { pattern: 5, badge: "16~19·빈칸", title: "글의 빈칸 추론", desc: "문맥에 맞는 핵심 어구·문장 넣기", icons: ["/topik2/icons/trp25.png", "/topik2/icons/rp5.png"] },
  { pattern: 6, badge: "22·35~38", title: "주제·중심 생각", desc: "지문의 핵심 주제와 필자의 주장 파악", icons: ["/topik2/icons/trp26.png", "/topik2/icons/rp6.png"] },
  { pattern: 7, badge: "23·42·50", title: "밑줄 친 심정·태도", desc: "인물의 감정이나 필자의 태도 추론", icons: ["/topik2/icons/trp27.png", "/topik2/icons/rp7.png"] },
  { pattern: 8, badge: "25~27번", title: "신문 기사 제목", desc: "기사 제목의 핵심 의미를 정확히 해석", icons: ["/topik2/icons/trp28.png", "/topik2/icons/rp8.png"] },
  { pattern: 9, badge: "39~41·46", title: "문장 삽입 위치", desc: "보기 문장이 들어갈 알맞은 자리 선택", icons: ["/topik2/icons/trp29.png", "/topik2/icons/rp9.png"] },
];

export const TOPIK2_WRITING_PATTERNS: Topik2PatternMeta[] = [
  { pattern: 1, badge: "51~52번", title: "빈칸 문장 완성 (10점)", desc: "실용문·설명문의 ㉠, ㉡ 문장 쓰기", icons: ["/topik2/icons/twp21.png", "/topik2/icons/wp1.png"] },
  { pattern: 2, badge: "53번", title: "도표 요약 (200~300자)", desc: "그래프·조사 결과를 30점 배점으로 정리", icons: ["/topik2/icons/twp22.png", "/topik2/icons/wp2.png"] },
  { pattern: 3, badge: "54번", title: "논술 장문 (600~700자)", desc: "주제에 대한 자신의 생각을 50점 배점으로 서술", icons: ["/topik2/icons/twp23.png", "/topik2/icons/wp3.png"] },
];