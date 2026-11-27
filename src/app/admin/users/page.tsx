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
  Lock,
  Plus,
  Search,
  Trash2,
  UserCheck,
  Users,
} from "lucide-react";

const ADMIN_PIN = process.env.NEXT_PUBLIC_ADMIN_PIN || "1234";

type FilterTab = "all" | "pending" | "active" | "expired" | "rejected";

export default function AdminUsersPage() {
  const [unlocked, setUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState("");

  const [users, setUsers] = useState<AccessUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<FilterTab>("all");
  const [search, setSearch] = useState("");

  // 승인 대기 항목별 선택된 기간(기본 week) & 영역
  const [pendingPlans, setPendingPlans] = useState<Record<string, AccessPlan>>({});
  const [pendingScopes, setPendingScopes] = useState<Record<string, AccessScope[]>>({});
  // 만료일 직접 수정 입력값 (id -> YYYY-MM-DD)
  const [customDates, setCustomDates] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  // 관리자 직접 회원 등록 폼
  const [showAddForm, setShowAddForm] = useState(false);
  const [newId, setNewId] = useState("");
  const [newName, setNewName] = useState("");
  const [newPw, setNewPw] = useState("1234");
  const [newNote, setNewNote] = useState("");
  const [newPlan, setNewPlan] = useState<AccessPlan>("week");
  const [newScopes, setNewScopes] = useState<AccessScope[]>(["topik1"]);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined" && sessionStorage.getItem("admin_unlocked") === "true") {
      setUnlocked(true);
    }
  }, []);

  useEffect(() => {
    if (!unlocked) return;
    const q = query(collection(db, "access_users"), orderBy("requestedAt", "desc"));
    const unsub = onSnapshot(q, (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() } as AccessUser));
      setUsers(list);
      setLoading(false);
    });
    return () => unsub();
  }, [unlocked]);

  const handleUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (pinInput === ADMIN_PIN) {
      sessionStorage.setItem("admin_unlocked", "true");
      setUnlocked(true);
    } else {
      alert("관리자 PIN 번호가 올바르지 않습니다.");
    }
  };

  // 승인 대기 회원의 선택 영역 가져오기 (기본: 신청자가 요청한 영역)
  const getChosenPendingScopes = (user: AccessUser): AccessScope[] => {
    if (pendingScopes[user.id]) return pendingScopes[user.id];
    if (user.requestedScopes && user.requestedScopes.length > 0) return user.requestedScopes;
    return ["topik1"];
  };

  const togglePendingScope = (user: AccessUser, scope: AccessScope) => {
    const current = getChosenPendingScopes(user);
    const next = current.includes(scope)
      ? current.filter((s) => s !== scope)
      : [...current, scope];
    setPendingScopes((prev) => ({ ...prev, [user.id]: next }));
  };

  // 승인 대기 → 선택한 영역 + 기간으로 승인
  const handleApprovePending = async (user: AccessUser) => {
    const chosenPlan = pendingPlans[user.id] || "week";
    const chosenScopes = getChosenPendingScopes(user);
    if (chosenScopes.length === 0) {
      alert("승인할 영역을 최소 1개 이상 선택해 주세요.");
      return;
    }

    setBusyId(user.id);
    try {
      const now = Date.now();
      await updateDoc(doc(db, "access_users", user.id), {
        status: "approved",
        plan: chosenPlan,
        scopes: chosenScopes,
        requestedScopes: [],
        approvedAt: user.approvedAt ?? now,
        expiresAt: calculateExpiresAt(chosenPlan, now),
        updatedAt: now,
      });
    } catch (err) {
      alert(`승인 오류: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBusyId(null);
    }
  };

  // 이미 승인된 회원의 영역 즉시 켜기/끄기
  const handleToggleUserScope = async (user: AccessUser, scope: AccessScope) => {
    const current = getEffectiveScopes(user);
    const has = current.includes(scope);
    const nextScopes = has ? current.filter((s) => s !== scope) : [...current, scope];

    if (nextScopes.length === 0) {
      alert("최소 1개 영역은 선택되어 있어야 합니다. 전체 차단은 '사용 중지' 버튼을 이용해 주세요.");
      return;
    }

    // 해당 영역을 켜주면 추가 요청 목록에서는 자동 제거
    const nextReq = (user.requestedScopes || []).filter((s) => s !== scope);

    setBusyId(user.id);
    try {
      await updateDoc(doc(db, "access_users", user.id), {
        scopes: nextScopes,
        requestedScopes: nextReq,
        updatedAt: Date.now(),
      });
    } catch (err) {
      alert(`영역 수정 오류: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBusyId(null);
    }
  };

  // 승인된/만료된 회원의 기간 변경 (일주일 / 한달 / 1년 / 평생)
  const handleSetPlan = async (user: AccessUser, plan: AccessPlan) => {
    setBusyId(user.id);
    try {
      const now = Date.now();
      const currentScopes = getEffectiveScopes(user);
      const safeScopes: AccessScope[] =
        currentScopes.length > 0
          ? currentScopes
          : user.requestedScopes && user.requestedScopes.length > 0
          ? user.requestedScopes
          : ["topik1"];

      await updateDoc(doc(db, "access_users", user.id), {
        status: "approved",
        plan,
        scopes: safeScopes,
        approvedAt: user.approvedAt ?? now,
        expiresAt: calculateExpiresAt(plan, now),
        updatedAt: now,
      });
    } catch (err) {
      alert(`기간 변경 오류: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBusyId(null);
    }
  };

  // 만료 날짜 직접 지정
  const handleApplyCustomDate = async (user: AccessUser) => {
    const dateStr = customDates[user.id];
    if (!dateStr) return;
    const [y, m, d] = dateStr.split("-").map(Number);
    const target = new Date(y, m - 1, d, 23, 59, 59, 999).getTime();

    setBusyId(user.id);
    try {
      const currentScopes = getEffectiveScopes(user);
      await updateDoc(doc(db, "access_users", user.id), {
        status: "approved",
        plan: "week",
        scopes: currentScopes.length > 0 ? currentScopes : ["topik1"],
        approvedAt: user.approvedAt ?? Date.now(),
        expiresAt: target,
        updatedAt: Date.now(),
      });
    } catch (err) {
      alert(`날짜 저장 오류: ${err instanceof Error ? err.message : String(err)}`);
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
      alert("비밀번호가 1234로 초기화되었습니다.");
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
      await setDoc(ref, {
        loginId: newId.trim(),
        name: newName.trim(),
        note: newNote.trim(),
        passwordHash: hashAccessPassword(newPw),
        status: "approved",
        plan: newPlan,
        scopes: newScopes,
        requestedScopes: [],
        requestedAt: now,
        approvedAt: now,
        expiresAt: calculateExpiresAt(newPlan, now),
        updatedAt: now,
      });
      setNewId("");
      setNewName("");
      setNewPw("1234");
      setNewNote("");
      setNewPlan("week");
      setNewScopes(["topik1"]);
      setShowAddForm(false);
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

  // 통계 계산 (추가 영역 요청도 승인 대기 건수에 포함)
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
            <h1 className="text-xl font-bold">회원 승인 관리 잠금</h1>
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

  return (
    <main className="min-h-screen bg-slate-950 text-white p-6 md:p-8">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* 상단 네비게이션 */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/admin"
            className="text-slate-400 hover:text-white flex items-center gap-2 text-sm font-semibold"
          >
            <ArrowLeft className="w-4 h-4" /> 카훗 DB 관리로 돌아가기
          </Link>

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
            카훗 · TOPIK I · TOPIK II를 개별 선택해 승인하고, 이후에도 영역과 이용 기간을 언제든 수정할 수 있습니다.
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

            {/* 허용 영역 선택 */}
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

            {/* 기간 선택 & 저장 */}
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
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold"
                >
                  취소
                </button>
                <button
                  type="submit"
                  disabled={adding}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-xs font-bold"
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
          <div className="space-y-3">
            {filteredUsers.map((u) => {
              const expired = u.status === "approved" && isAccessExpired(u);
              const active = u.status === "approved" && !expired;
              const pending = u.status === "pending";
              const extraReqs = getExtraRequestedScopes(u);
              const effectiveScopes = getEffectiveScopes(u);
              const chosenPendingPlan = pendingPlans[u.id] || "week";
              const chosenPendingScopes = getChosenPendingScopes(u);
              const isBusy = busyId === u.id;

              return (
                <div
                  key={u.id}
                  className={`p-5 rounded-2xl border space-y-4 transition ${
                    pending || extraReqs.length > 0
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
                      </div>

                      <p className="text-xs text-slate-500">
                        요청일: {formatDateKr(u.requestedAt)}
                        {u.status === "approved" && (
                          <>
                            {" "}
                            · 현재 플랜: <b className="text-slate-300">{ACCESS_PLAN_LABELS[u.plan]}</b> ·
                            만료일: <b className="text-slate-200">{formatDateKr(u.expiresAt)}</b>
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

                  {/* 하단 영역 & 기간 컨트롤 */}
                  {pending ? (
                    <div className="pt-3 border-t border-slate-800 space-y-3">
                      {/* 승인할 영역 체크 */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs text-slate-400 mr-1">승인 영역:</span>
                        {ACCESS_SCOPES.map((s) => {
                          const on = chosenPendingScopes.includes(s.key);
                          return (
                            <button
                              key={s.key}
                              type="button"
                              onClick={() => togglePendingScope(u, s.key)}
                              className={`px-3 py-1.5 rounded-lg text-xs font-bold border flex items-center gap-1 transition cursor-pointer ${
                                on
                                  ? "bg-emerald-600/25 border-emerald-400 text-emerald-200"
                                  : "bg-slate-950 border-slate-700 text-slate-400 hover:border-slate-500"
                              }`}
                            >
                              {on && <Check className="w-3.5 h-3.5" />}
                              {s.label}
                            </button>
                          );
                        })}
                        <button
                          type="button"
                          onClick={() =>
                            setPendingScopes((prev) => ({
                              ...prev,
                              [u.id]: ["kahoot", "topik1", "topik2"],
                            }))
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-bold text-slate-300 cursor-pointer"
                        >
                          전체
                        </button>
                      </div>

                      {/* 기간 선택 & 승인 확정 */}
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs text-slate-400 mr-1">승인 기간:</span>
                          {ACCESS_PLAN_LIST.map((p) => (
                            <button
                              key={p.key}
                              type="button"
                              onClick={() =>
                                setPendingPlans((prev) => ({ ...prev, [u.id]: p.key }))
                              }
                              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                                chosenPendingPlan === p.key
                                  ? "bg-amber-400 text-slate-950"
                                  : "bg-slate-950 border border-slate-700 text-slate-300 hover:border-slate-500"
                              }`}
                            >
                              {p.short}
                            </button>
                          ))}
                        </div>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleApprovePending(u)}
                          className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          <UserCheck className="w-4 h-4" />
                          {ACCESS_PLAN_LABELS[chosenPendingPlan]} 기간으로 승인
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="pt-3 border-t border-slate-800 space-y-3">
                      {/* 이용 가능 영역 원클릭 토글 (승인 후 언제든 변경) */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs text-slate-400 mr-1">이용 가능 영역(클릭 변경):</span>
                        {ACCESS_SCOPES.map((s) => {
                          const on = effectiveScopes.includes(s.key);
                          const isRequested = extraReqs.includes(s.key);
                          return (
                            <button
                              key={s.key}
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleToggleUserScope(u, s.key)}
                              className={`px-3 py-1.5 rounded-lg text-xs font-bold border flex items-center gap-1 transition cursor-pointer ${
                                on
                                  ? "bg-emerald-600/25 border-emerald-400 text-emerald-200"
                                  : isRequested
                                  ? "bg-amber-500/20 border-amber-400 text-amber-200"
                                  : "bg-slate-950 border-slate-800 text-slate-500 hover:border-slate-600 hover:text-slate-300"
                              }`}
                            >
                              {on && <Check className="w-3.5 h-3.5" />}
                              {s.label}
                              {isRequested && !on && " (요청됨)"}
                            </button>
                          );
                        })}
                      </div>

                      {/* 기간 변경 & 만료일 지정 */}
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs text-slate-400 mr-1">기간 변경(오늘부터):</span>
                          {ACCESS_PLAN_LIST.map((p) => (
                            <button
                              key={p.key}
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleSetPlan(u, p.key)}
                              className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
                                active && u.plan === p.key
                                  ? "bg-indigo-600/30 border-indigo-400 text-indigo-200"
                                  : "bg-slate-950 border-slate-700 text-slate-300 hover:border-indigo-400 hover:text-white"
                              }`}
                            >
                              {p.short}
                            </button>
                          ))}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-slate-400" />
                          <input
                            type="date"
                            value={customDates[u.id] ?? toDateInputValue(u.expiresAt)}
                            onChange={(e) =>
                              setCustomDates((prev) => ({ ...prev, [u.id]: e.target.value }))
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-200"
                          />
                          <button
                            type="button"
                            disabled={isBusy || !customDates[u.id]}
                            onClick={() => handleApplyCustomDate(u)}
                            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-indigo-600 disabled:opacity-40 text-xs font-bold transition cursor-pointer"
                          >
                            만료일 지정
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}