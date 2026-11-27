export type AccessStatus = "pending" | "approved" | "rejected";
export type AccessPlan = "week" | "month" | "year" | "lifetime";
export type AccessScope = "kahoot" | "topik1" | "topik2";

export interface AccessUser {
  id: string;                      // Firestore 문서 ID (소문자 정규화)
  loginId: string;                 // 사용자가 입력한 이메일 또는 ID
  name: string;                    // 신청자 이름
  note?: string;                   // 반/소속 메모 (선택)
  passwordHash: string;            // 본인 확인용 해시 비밀번호
  status: AccessStatus;
  plan: AccessPlan;                // 기본값 "week"
  scopes?: AccessScope[];          // 승인된 이용 영역 (예: ["topik1"])
  requestedScopes?: AccessScope[]; // 사용자가 요청한 영역
  requestedAt: number;
  approvedAt: number | null;
  expiresAt: number | null;        // null이면 평생 이용
  updatedAt?: number;
}

export const ACCESS_SCOPES: { key: AccessScope; label: string; href: string }[] = [
  { key: "kahoot", label: "카훗 퀴즈", href: "/kahoot" },
  { key: "topik1", label: "TOPIK I", href: "/topik1" },
  { key: "topik2", label: "TOPIK II", href: "/topik2" },
];

export const ACCESS_SCOPE_LABELS: Record<AccessScope, string> = {
  kahoot: "카훗 퀴즈",
  topik1: "TOPIK I",
  topik2: "TOPIK II",
};

export const ACCESS_PLAN_LIST: { key: AccessPlan; label: string; short: string }[] = [
  { key: "week", label: "일주일 (기본)", short: "일주일" },
  { key: "month", label: "한달 (1개월)", short: "한달" },
  { key: "year", label: "1년 (12개월)", short: "1년" },
  { key: "lifetime", label: "평생 이용", short: "평생" },
];

export const ACCESS_PLAN_LABELS: Record<AccessPlan, string> = {
  week: "일주일",
  month: "한달",
  year: "1년",
  lifetime: "평생",
};

/** 이메일/ID를 Firestore 문서 ID로 안전하게 변환 */
export function normalizeAccessId(raw: string): string {
  return raw.trim().toLowerCase().replace(/\//g, "_");
}

/** HTTP/HTTPS 환경 모두 동일하게 동작하는 경량 해시 */
export function hashAccessPassword(password: string): string {
  const salted = `kquiz_v1::${password.trim()}`;
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < salted.length; i++) {
    const ch = salted.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(16).padStart(8, "0")}${(h1 >>> 0).toString(16).padStart(8, "0")}`;
}

/** 플랜별 만료 시각 계산 (만료일 밤 23:59:59까지 이용 가능) */
export function calculateExpiresAt(plan: AccessPlan, baseTime = Date.now()): number | null {
  if (plan === "lifetime") return null;
  const d = new Date(baseTime);
  if (plan === "week") {
    d.setDate(d.getDate() + 7);
  } else if (plan === "month") {
    d.setMonth(d.getMonth() + 1);
  } else if (plan === "year") {
    d.setFullYear(d.getFullYear() + 1);
  }
  d.setHours(23, 59, 59, 999);
  return d.getTime();
}

/** 만료 여부 체크 */
export function isAccessExpired(user: Pick<AccessUser, "plan" | "expiresAt">): boolean {
  if (user.plan === "lifetime" || user.expiresAt === null) return false;
  return Date.now() > user.expiresAt;
}

/** 실제 승인된 영역 목록 (구버전 문서는 전체 허용으로 호환) */
export function getEffectiveScopes(user: Pick<AccessUser, "scopes">): AccessScope[] {
  if (!Array.isArray(user.scopes)) {
    return ["kahoot", "topik1", "topik2"];
  }
  return user.scopes;
}

/** 승인된 회원이 추가로 요청해 둔 미승인 영역 목록 */
export function getExtraRequestedScopes(user: AccessUser): AccessScope[] {
  if (user.status !== "approved" || isAccessExpired(user)) return [];
  const current = getEffectiveScopes(user);
  return (user.requestedScopes || []).filter((s) => !current.includes(s));
}

/** 특정 영역 접근 가능 여부 */
export function hasScopeAccess(user: AccessUser, scope: AccessScope): boolean {
  if (user.status !== "approved" || isAccessExpired(user)) return false;
  return getEffectiveScopes(user).includes(scope);
}

/** YYYY.MM.DD 형식 표시 */
export function formatDateKr(ts: number | null): string {
  if (ts === null) return "평생 (무제한)";
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}.${m}.${day}`;
}

/** <input type="date" />용 YYYY-MM-DD 형식 변환 */
export function toDateInputValue(ts: number | null): string {
  const d = ts ? new Date(ts) : new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** 남은 일수 텍스트 */
export function getRemainingText(user: Pick<AccessUser, "plan" | "expiresAt">): string {
  if (user.plan === "lifetime" || user.expiresAt === null) return "평생 이용";
  const diff = user.expiresAt - Date.now();
  if (diff <= 0) return "기간 만료";
  const days = Math.ceil(diff / (1000 * 60 * 60 * 24));
  return days <= 1 ? "오늘 만료" : `${days}일 남음`;
}