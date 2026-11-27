"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import {
  ACCESS_PLAN_LABELS,
  ACCESS_PLAN_LIST,
  ACCESS_SCOPE_LABELS,
  ACCESS_SCOPES,
  AccessPlan,
  AccessScope,
  AccessUser,
  calculateExpiresAt,
  formatDateKr,
  getEffectiveScopes,
  getExtraRequestedScopes,
  getRemainingText,
  hashAccessPassword,
  isAccessExpired,
  normalizeAccessId,
  toDateInputValue,
} from "@/types/access";
import {
  ArrowLeft,
  Ban,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  KeyRound,
  Plus,
  RotateCcw,
  Save,
  Search,
  Trash2,
  UserCheck,
  Users,
  X,
} from "lucide-react";

type FilterTab = "all" | "pending" | "active" | "expired" | "rejected";

interface UserDraft {
  scopes: AccessScope[];
  plan: AccessPlan;
  expiresAt: number | null; // null이면 평생
  dateInput: string;        // YYYY-MM-DD (평생이면 빈 문자열)
}

interface SaveModalInfo {
  title: string;
  userName: string;
  loginId: string;
  scopesText?: string;
  expiryText?: string;
  description?: string;
}

export default function AdminUsersPage() {
  const [users, setUsers] = useState<AccessUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<FilterTab>("all");
  const [search, setSearch] = useState("");

  // 회원별 임시 수정 상태 (저장 버튼 누르기 전까지 보관)
  const [drafts, setDrafts] = useState<Record<string, UserDraft>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  // 저장 완료 알림 팝업
  const [saveModal, setSaveModal] = useState<SaveModalInfo | null>(null);

  // 관리자 직접 회원 등록 폼
  const [showAddForm, setShowAddForm] = useState(false);
  const [newId, setNewId] = useState("");
  const [newName, setNewName] = useState("");
  const [newPw, setNewPw] = useState("1234");
  const [newNote, setNewNote] = useState("");
  const [newPlan, setNewPlan] = useState<AccessPlan>("week");
  const [newScopes, setNewScopes] = useState<AccessScope[]>(["topik1"]);
  const [adding, setAdding] = useState(false);

  // 실시간 회원/요청 목록 구독
  useEffect(() => {
    const q = query(collection(db, "access_users"), orderBy("requestedAt", "desc"));
    const unsub = onSnapshot(q, (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() } as AccessUser));
      setUsers(list);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  // ESC 키로 저장 완료 팝업 닫기
  useEffect(() => {
    if (!saveModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSaveModal(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [saveModal]);

  // 회원의 기본 편집 상태 생성
  const getInitialDraft = (user: AccessUser): UserDraft => {
    if (user.status === "pending") {
      const initScopes =
        user.requestedScopes && user.requestedScopes.length > 0
          ? user.requestedScopes
          : (["topik1"] as AccessScope[]);
      const initPlan: AccessPlan = "week";
      const initExp = calculateExpiresAt(initPlan, Date.now());
      return {
        scopes: initScopes,
        plan: initPlan,
        expiresAt: initExp,
        dateInput: toDateInputValue(initExp),
      };
    }

    const effScopes = getEffectiveScopes(user);
    const plan = user.plan || "week";
    const isLifetime = plan === "lifetime" || user.expiresAt === null;
    return {
      scopes: effScopes,
      plan,
      expiresAt: isLifetime ? null : user.expiresAt,
      dateInput: isLifetime ? "" : toDateInputValue(user.expiresAt),
    };
  };

  const getDraft = (user: AccessUser): UserDraft => {
    return drafts[user.id] ?? getInitialDraft(user);
  };

  const updateDraft = (user: AccessUser, updater: (prev: UserDraft) => UserDraft) => {
    setDrafts((prev) => {
      const current = prev[user.id] ?? getInitialDraft(user);
      return { ...prev, [user.id]: updater(current) };
    });
  };

  const discardDraft = (userId: string) => {
    setDrafts((prev) => {
      const next = { ...prev };
      delete next[userId];
      return next;
    });
  };

  // 영역 토글 (임시 편집)
  const handleToggleDraftScope = (user: AccessUser, scope: AccessScope) => {
    updateDraft(user, (cur) => ({
      ...cur,
      scopes: cur.scopes.includes(scope)
        ? cur.scopes.filter((s) => s !== scope)
        : [...cur.scopes, scope],
    }));
  };

  // 전체 영역 선택 (임시 편집)
  const handleSelectAllScopes = (user: AccessUser) => {
    updateDraft(user, (cur) => ({
      ...cur,
      scopes: ["kahoot", "topik1", "topik2"],
    }));
  };

  // 기간 프리셋 클릭 (임시 편집 — 달력 날짜도 즉시 연동)
  const handleSelectDraftPlan = (user: AccessUser, plan: AccessPlan) => {
    const nextExp = calculateExpiresAt(plan, Date.now());
    updateDraft(user, (cur) => ({
      ...cur,
      plan,
      expiresAt: nextExp,
      dateInput: nextExp === null ? "" : toDateInputValue(nextExp),
    }));
  };

  // 달력으로 만료일 직접 지정 (임시 편집)
  const handleChangeDraftDate = (user: AccessUser, dateStr: string) => {
    if (!dateStr) return;
    const [y, m, d] = dateStr.split("-").map(Number);
    if (!y || !m || !d) return;
    const target = new Date(y, m - 1, d, 23, 59, 59, 999).getTime();

    updateDraft(user, (cur) => ({
      ...cur,
      // 평생 상태에서 날짜를 고르면 만료일이 적용되도록 평생 플래그 해제
      plan: cur.plan === "lifetime" ? "week" : cur.plan,
      expiresAt: target,
      dateInput: dateStr,
    }));
  };

  // 승인 대기 확정 또는 기존 회원 영역·기간 수정 저장
  const handleSaveUserChanges = async (user: AccessUser) => {
    const draft = getDraft(user);
    if (draft.scopes.length === 0) {
      alert("이용 가능 영역을 최소 1개 이상 선택해 주세요.");
      return;
    }

    setBusyId(user.id);
    try {
      const now = Date.now();
      const isPending = user.status === "pending";
      const nextReq = isPending
        ? []
        : (user.requestedScopes || []).filter((s) => !draft.scopes.includes(s));

      await updateDoc(doc(db, "access_users", user.id), {
        status: "approved",
        plan: draft.plan,
        scopes: draft.scopes,
        requestedScopes: nextReq,
        approvedAt: user.approvedAt ?? now,
        expiresAt: draft.expiresAt,
        updatedAt: now,
      });

      discardDraft(user.id);

      setSaveModal({
        title: isPending ? "이용 승인이 완료되었습니다" : "변경 내용이 저장되었습니다",
        userName: user.name,
        loginId: user.loginId,
        scopesText: draft.scopes.map((s) => ACCESS_SCOPE_LABELS[s]).join(" · "),
        expiryText:
          draft.expiresAt === null
            ? "평생 (무제한)"
            : `${formatDateKr(draft.expiresAt)} 까지`,
      });
    } catch (err) {
      alert(`저장 오류: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBusyId(null);
    }
  };

  // 거절 / 사용 중지
  const handleReject = async (user: AccessUser) => {
    if (!confirm(`"${user.name} (${user.loginId})" 계정의 사용을 중지(거절)할까요?`)) return;
    setBusyId(user.id);
    try {
      await updateDoc(doc(db, "access_users", user.id), {
        status: "rejected",
        updatedAt: Date.now(),
      });
      discardDraft(user.id);
      setSaveModal({
        title: "사용 중지 처리되었습니다",
        userName: user.name,
        loginId: user.loginId,
        description: "해당 계정의 모든 영역 접근이 차단되었습니다.",
      });
    } catch (err) {
      alert(`처리 오류: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBusyId(null);
    }
  };

  // 비밀번호 1234로 초기화
  const handleResetPassword = async (user: AccessUser) => {
    if (!confirm(`"${user.loginId}" 비밀번호를 '1234'로 초기화할까요?`)) return;
    setBusyId(user.id);
    try {
      await updateDoc(doc(db, "access_users", user.id), {
        passwordHash: hashAccessPassword("1234"),
        updatedAt: Date.now(),
      });
      setSaveModal({
        title: "비밀번호가 초기화되었습니다",
        userName: user.name,
        loginId: user.loginId,
        description: "임시 비밀번호 '1234'로 로그인할 수 있습니다.",
      });
    } catch (err) {
      alert(`초기화 오류: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBusyId(null);
    }
  };

  // 계정 삭제
  const handleDelete = async (user: AccessUser) => {
    if (!confirm(`"${user.name} (${user.loginId})" 계정을 완전히 삭제할까요?`)) return;
    setBusyId(user.id);
    try {
      await deleteDoc(doc(db, "access_users", user.id));
      discardDraft(user.id);
    } catch (err) {
      alert(`삭제 오류: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBusyId(null);
    }
  };

  // 교사 직접 등록 (즉시 승인)
  const handleDirectAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const docId = normalizeAccessId(newId);
    if (!docId || !newName.trim() || newPw.trim().length < 4) {
      alert("ID(이메일), 이름, 4자리 이상 비밀번호를 입력해 주세요.");
      return;
    }
    if (newScopes.length === 0) {
      alert("허용할 영역을 최소 1개 이상 선택해 주세요.");
      return;
    }

    setAdding(true);
    try {
      const ref = doc(db, "access_users", docId);
      const exists = await getDoc(ref);
      if (exists.exists()) {
        alert("이미 존재하는 ID입니다. 아래 목록에서 영역이나 기간을 수정해 주세요.");
        return;
      }
      const now = Date.now();
      const exp = calculateExpiresAt(newPlan, now);
      const addedLoginId = newId.trim();
      const addedName = newName.trim();
      const addedScopes = [...newScopes];

      await setDoc(ref, {
        loginId: addedLoginId,
        name: addedName,
        note: newNote.trim(),
        passwordHash: hashAccessPassword(newPw),
        status: "approved",
        plan: newPlan,
        scopes: addedScopes,
        requestedScopes: [],
        requestedAt: now,
        approvedAt: now,
        expiresAt: exp,
        updatedAt: now,
      });

      setNewId("");
      setNewName("");
      setNewPw("1234");
      setNewNote("");
      setNewPlan("week");
      setNewScopes(["topik1"]);
      setShowAddForm(false);

      setSaveModal({
        title: "새 이용자가 등록되었습니다",
        userName: addedName,
        loginId: addedLoginId,
        scopesText: addedScopes.map((s) => ACCESS_SCOPE_LABELS[s]).join(" · "),
        expiryText: exp === null ? "평생 (무제한)" : `${formatDateKr(exp)} 까지`,
      });
    } catch (err) {
      alert(`등록 오류: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setAdding(false);
    }
  };

  const toggleNewScope = (scope: AccessScope) => {
    setNewScopes((prev) =>
      prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope]
    );
  };

  // 통계 계산
  const counts = useMemo(() => {
    let pending = 0;
    let active = 0;
    let expired = 0;
    let rejected = 0;
    users.forEach((u) => {
      const hasExtra = getExtraRequestedScopes(u).length > 0;
      if (u.status === "pending" || hasExtra) pending++;
      if (u.status === "rejected") rejected++;
      else if (u.status === "approved") {
        if (isAccessExpired(u)) expired++;
        else active++;
      }
    });
    return { all: users.length, pending, active, expired, rejected };
  }, [users]);

  const filteredUsers = useMemo(() => {
    const kw = search.trim().toLowerCase();
    return users.filter((u) => {
      const hasExtra = getExtraRequestedScopes(u).length > 0;
      if (filter === "pending" && u.status !== "pending" && !hasExtra) return false;
      if (filter === "active" && !(u.status === "approved" && !isAccessExpired(u))) return false;
      if (filter === "expired" && !(u.status === "approved" && isAccessExpired(u))) return false;
      if (filter === "rejected" && u.status !== "rejected") return false;
      if (kw) {
        const hay = `${u.loginId} ${u.name} ${u.note || ""}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
  }, [users, filter, search]);

  return (
    <main className="min-h-screen bg-slate-950 text-white p-6 md:p-8">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* 상단 네비게이션 */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4">
            <Link
              href="/admin"
              className="text-slate-400 hover:text-white flex items-center gap-2 text-sm font-semibold"
            >
              <ArrowLeft className="w-4 h-4" /> 카훗 DB 관리로 돌아가기
            </Link>
            <Link
              href="/"
              className="text-slate-500 hover:text-slate-200 text-xs font-semibold"
            >
              메인으로 (자동 잠금)
            </Link>
          </div>

          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> ID 직접 등록 (즉시 승인)
          </button>
        </div>

        <div>
          <h1 className="text-3xl font-black flex items-center gap-2.5">
            <Users className="w-8 h-8 text-indigo-400" />
            이용자 승인 · 영역 · 기간 관리
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            영역이나 기간·만료일을 선택한 뒤 우측 하단의 <b className="text-emerald-300">변경 내용 저장</b> 버튼을 누르면 즉시 반영되고 확인 팝업이 뜹니다.
          </p>
        </div>

        {/* 교사 직접 회원 등록 폼 */}
        {showAddForm && (
          <form
            onSubmit={handleDirectAdd}
            className="p-5 rounded-2xl bg-slate-900 border border-indigo-500/40 space-y-4"
          >
            <h2 className="font-bold text-base text-indigo-300">새 이용자 바로 등록</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
              <input
                type="text"
                value={newId}
                onChange={(e) => setNewId(e.target.value)}
                placeholder="이메일 또는 ID *"
                className="px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm"
              />
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="이름 *"
                className="px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm"
              />
              <input
                type="text"
                value={newPw}
                onChange={(e) => setNewPw(e.target.value)}
                placeholder="초기 비밀번호 (4자 이상) *"
                className="px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm"
              />
              <input
                type="text"
                value={newNote}
                onChange={(e) => setNewNote(e.target.value)}
                placeholder="메모 (선택)"
                className="px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-slate-400 mr-1">허용 영역:</span>
              {ACCESS_SCOPES.map((s) => {
                const on = newScopes.includes(s.key);
                return (
                  <button
                    key={s.key}
                    type="button"
                    onClick={() => toggleNewScope(s.key)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold border flex items-center gap-1 cursor-pointer ${
                      on
                        ? "bg-emerald-600/25 border-emerald-400 text-emerald-200"
                        : "bg-slate-950 border-slate-700 text-slate-400"
                    }`}
                  >
                    {on && <Check className="w-3.5 h-3.5" />}
                    {s.label}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setNewScopes(["kahoot", "topik1", "topik2"])}
                className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-bold text-slate-300 cursor-pointer"
              >
                전체 선택
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-slate-400 mr-1">기간:</span>
                {ACCESS_PLAN_LIST.map((p) => (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => setNewPlan(p.key)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                      newPlan === p.key
                        ? "bg-indigo-600 text-white"
                        : "bg-slate-950 border border-slate-700 text-slate-400"
                    }`}
                  >
                    {p.short}
                  </button>
                ))}
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold cursor-pointer"
                >
                  취소
                </button>
                <button
                  type="submit"
                  disabled={adding}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-xs font-bold cursor-pointer"
                >
                  {adding ? "등록 중..." : "등록 및 즉시 승인"}
                </button>
              </div>
            </div>
          </form>
        )}

        {/* 필터 탭 & 검색 */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-900 border border-slate-800">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { key: "all", label: `전체 (${counts.all})` },
                { key: "pending", label: `승인/추가 대기 (${counts.pending})` },
                { key: "active", label: `이용 중 (${counts.active})` },
                { key: "expired", label: `만료됨 (${counts.expired})` },
                { key: "rejected", label: `중지/거절 (${counts.rejected})` },
              ] as { key: FilterTab; label: string }[]
            ).map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setFilter(t.key)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                  filter === t.key
                    ? t.key === "pending"
                      ? "bg-amber-500 text-slate-950"
                      : "bg-white text-slate-950"
                    : "text-slate-400 hover:bg-slate-800 hover:text-white"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="relative md:w-64">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="이메일, ID, 이름 검색"
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs focus:outline-none focus:border-indigo-500"
            />
          </div>
        </div>

        {/* 이용자 리스트 */}
        {loading ? (
          <p className="text-center text-slate-500 py-12 text-sm">불러오는 중...</p>
        ) : filteredUsers.length === 0 ? (
          <div className="p-12 rounded-2xl bg-slate-900 border border-slate-800 text-center text-slate-500 text-sm">
            해당하는 이용자가 없습니다.
          </div>
        ) : (
          <div className="space-y-4">
            {filteredUsers.map((u) => {
              const expired = u.status === "approved" && isAccessExpired(u);
              const active = u.status === "approved" && !expired;
              const pending = u.status === "pending";
              const extraReqs = getExtraRequestedScopes(u);
              const draft = getDraft(u);
              const hasChanges = Boolean(drafts[u.id]);
              const isBusy = busyId === u.id;

              return (
                <div
                  key={u.id}
                  className={`p-5 rounded-2xl border space-y-4 transition ${
                    hasChanges
                      ? "bg-emerald-500/[0.06] border-emerald-400/70"
                      : pending || extraReqs.length > 0
                      ? "bg-amber-500/[0.06] border-amber-400/50"
                      : "bg-slate-900 border-slate-800"
                  }`}
                >
                  {/* 상단 정보 줄 */}
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-extrabold text-base text-white">{u.name}</span>
                        <span className="font-mono text-xs text-slate-300 bg-slate-950 px-2.5 py-0.5 rounded-lg border border-slate-800">
                          {u.loginId}
                        </span>
                        {u.note && <span className="text-xs text-slate-400">· {u.note}</span>}

                        {pending && (
                          <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-xs font-bold flex items-center gap-1">
                            <Clock className="w-3 h-3" /> 승인 대기
                          </span>
                        )}
                        {active && (
                          <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-bold flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" /> {getRemainingText(u)}
                          </span>
                        )}
                        {extraReqs.length > 0 && (
                          <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-200 text-xs font-bold">
                            추가 요청: {extraReqs.map((s) => ACCESS_SCOPE_LABELS[s]).join(", ")}
                          </span>
                        )}
                        {expired && (
                          <span className="px-2.5 py-0.5 rounded-full bg-rose-500/20 text-rose-300 text-xs font-bold">
                            기간 만료
                          </span>
                        )}
                        {u.status === "rejected" && (
                          <span className="px-2.5 py-0.5 rounded-full bg-slate-700 text-slate-300 text-xs font-bold">
                            사용 중지
                          </span>
                        )}
                        {hasChanges && !pending && (
                          <span className="px-2.5 py-0.5 rounded-full bg-emerald-500 text-slate-950 text-xs font-extrabold">
                            수정 중 · 저장 필요
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-slate-500">
                        요청일: {formatDateKr(u.requestedAt)}
                        {u.status === "approved" && (
                          <>
                            {" "}
                            · 저장된 만료일:{" "}
                            <b className="text-slate-200">{formatDateKr(u.expiresAt)}</b>
                          </>
                        )}
                      </p>
                    </div>

                    {/* 보조 관리 버튼 */}
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleResetPassword(u)}
                        title="비밀번호를 1234로 초기화"
                        className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <KeyRound className="w-3.5 h-3.5" /> 비번 초기화
                      </button>
                      {u.status !== "rejected" && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleReject(u)}
                          title="사용 중지(거절)"
                          className="p-2 rounded-lg text-slate-400 hover:text-amber-300 hover:bg-amber-500/10 cursor-pointer"
                        >
                          <Ban className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDelete(u)}
                        title="계정 삭제"
                        className="p-2 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* 통합 편집 영역 (영역 + 기간 + 달력 + 명시적 저장 버튼) */}
                  <div className="pt-3 border-t border-slate-800 space-y-3">
                    {/* 1) 이용 가능 영역 선택 */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs text-slate-400 mr-1">
                        {pending ? "승인 영역:" : "이용 가능 영역:"}
                      </span>
                      {ACCESS_SCOPES.map((s) => {
                        const on = draft.scopes.includes(s.key);
                        const isRequested = extraReqs.includes(s.key);
                        return (
                          <button
                            key={s.key}
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleToggleDraftScope(u, s.key)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold border flex items-center gap-1 transition cursor-pointer ${
                              on
                                ? "bg-emerald-600/25 border-emerald-400 text-emerald-200"
                                : isRequested
                                ? "bg-amber-500/20 border-amber-400 text-amber-200"
                                : "bg-slate-950 border-slate-700 text-slate-400 hover:border-slate-500 hover:text-slate-200"
                            }`}
                          >
                            {on && <Check className="w-3.5 h-3.5" />}
                            {s.label}
                            {isRequested && !on && " (요청됨)"}
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleSelectAllScopes(u)}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-bold text-slate-300 cursor-pointer"
                      >
                        전체 선택
                      </button>
                    </div>

                    {/* 2) 기간 빠른 선택 + 달력 만료일 직접 지정 */}
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs text-slate-400 mr-1">
                          {pending ? "승인 기간:" : "기간 빠른 설정(오늘부터):"}
                        </span>
                        {ACCESS_PLAN_LIST.map((p) => {
                          const isSelected =
                            p.key === "lifetime"
                              ? draft.expiresAt === null
                              : draft.expiresAt !== null && draft.plan === p.key;
                          return (
                            <button
                              key={p.key}
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleSelectDraftPlan(u, p.key)}
                              className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
                                isSelected
                                  ? "bg-indigo-600 border-indigo-400 text-white"
                                  : "bg-slate-950 border-slate-700 text-slate-300 hover:border-indigo-400 hover:text-white"
                              }`}
                            >
                              {p.short}
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-slate-400" />
                        <span className="text-xs text-slate-400">만료일:</span>
                        <input
                          type="date"
                          value={draft.dateInput}
                          onChange={(e) => handleChangeDraftDate(u, e.target.value)}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 focus:border-emerald-400 text-xs text-slate-200 focus:outline-none"
                        />
                        {draft.expiresAt === null && (
                          <span className="text-xs font-bold text-indigo-300">
                            (평생 무제한)
                          </span>
                        )}
                      </div>
                    </div>

                    {/* 3) 적용 예정 요약 + 명시적 저장 버튼 */}
                    <div className="pt-2.5 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
                      <p className="text-xs text-slate-400">
                        적용 예정:{" "}
                        <b className="text-slate-200">
                          {draft.scopes.length > 0
                            ? draft.scopes.map((s) => ACCESS_SCOPE_LABELS[s]).join(" · ")
                            : "선택된 영역 없음"}
                        </b>
                        {" / "}
                        <b className="text-emerald-300">
                          {draft.expiresAt === null
                            ? "평생 (무제한)"
                            : `${formatDateKr(draft.expiresAt)} 까지`}
                        </b>
                      </p>

                      <div className="flex items-center gap-2">
                        {hasChanges && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => discardDraft(u.id)}
                            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" /> 되돌리기
                          </button>
                        )}

                        {pending ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleSaveUserChanges(u)}
                            className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 shadow-lg cursor-pointer"
                          >
                            <UserCheck className="w-4 h-4" />
                            {isBusy
                              ? "저장 중..."
                              : `${ACCESS_PLAN_LABELS[draft.plan]} 기간으로 승인 저장`}
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy || (!hasChanges && u.status === "approved" && !expired)}
                            onClick={() => handleSaveUserChanges(u)}
                            className={`px-5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
                              hasChanges || expired || u.status === "rejected"
                                ? "bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg cursor-pointer"
                                : "bg-slate-800 text-slate-500 cursor-not-allowed"
                            }`}
                          >
                            <Save className="w-4 h-4" />
                            {isBusy
                              ? "저장 중..."
                              : hasChanges
                              ? "변경 내용 저장"
                              : expired || u.status === "rejected"
                              ? "다시 승인 저장"
                              : "변경사항 없음"}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 저장 완료 확인 팝업 모달 */}
      {saveModal && (
        <div
          onClick={() => setSaveModal(null)}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-sm bg-slate-900 border border-emerald-500/50 rounded-3xl p-6 text-center space-y-5 shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setSaveModal(null)}
              aria-label="닫기"
              className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="w-14 h-14 rounded-2xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" />
            </div>

            <div className="space-y-1">
              <h2 className="text-xl font-black text-white">{saveModal.title}</h2>
              <p className="text-xs text-slate-400">
                학생 화면에도 실시간으로 즉시 반영됩니다.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 text-left text-xs space-y-2">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">회원</span>
                <span className="font-bold text-white">
                  {saveModal.userName} ({saveModal.loginId})
                </span>
              </div>
              {saveModal.scopesText && (
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">허용 영역</span>
                  <span className="font-bold text-emerald-300 text-right">
                    {saveModal.scopesText}
                  </span>
                </div>
              )}
              {saveModal.expiryText && (
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">이용 기간</span>
                  <span className="font-bold text-indigo-300">{saveModal.expiryText}</span>
                </div>
              )}
              {saveModal.description && (
                <p className="text-slate-300 pt-1">{saveModal.description}</p>
              )}
            </div>

            <button
              type="button"
              onClick={() => setSaveModal(null)}
              className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm cursor-pointer"
            >
              확인
            </button>
          </div>
        </div>
      )}
    </main>
  );
}