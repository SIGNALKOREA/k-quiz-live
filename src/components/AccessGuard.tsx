"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { doc, getDoc, onSnapshot, setDoc, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import {
  ACCESS_SCOPE_LABELS,
  ACCESS_SCOPES,
  AccessScope,
  AccessUser,
  formatDateKr,
  getEffectiveScopes,
  getRemainingText,
  hashAccessPassword,
  hasScopeAccess,
  isAccessExpired,
  normalizeAccessId,
} from "@/types/access";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  KeyRound,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserPlus,
  X,
  XCircle,
} from "lucide-react";

const ADMIN_PIN = process.env.NEXT_PUBLIC_ADMIN_PIN || "1234";
const STORAGE_ID_KEY = "kquiz_access_id";
const STORAGE_PW_KEY = "kquiz_access_pw";

interface AccessContextValue {
  hasAccess: boolean;
  checking: boolean;
  isAdmin: boolean;
  userRecord: AccessUser | null;
  requiredScope: AccessScope;
  openAuthModal: () => void;
}

const AccessContext = createContext<AccessContextValue>({
  hasAccess: false,
  checking: false,
  isAdmin: false,
  userRecord: null,
  requiredScope: "topik1",
  openAuthModal: () => {},
});

export function useAccess() {
  return useContext(AccessContext);
}

export default function AccessGuard({
  requiredScope,
  allowPreview = false,
  children,
}: {
  requiredScope: AccessScope;
  allowPreview?: boolean;
  children: React.ReactNode;
}) {
  const [checking, setChecking] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);

  // 로컬 저장 로그인 정보
  const [savedDocId, setSavedDocId] = useState<string | null>(null);
  const savedPwHashRef = useRef<string | null>(null);
  const pendingPwHashRef = useRef<string | null>(null);
  const [userRecord, setUserRecord] = useState<AccessUser | null>(null);
  const [authError, setAuthError] = useState("");

  // 무료 체험 모드에서 띄우는 로그인/승인요청 팝업 상태
  const [authModalOpen, setAuthModalOpen] = useState(false);

  // 로그인 / 사용요청 / 관리자 탭 상태
  const [mode, setMode] = useState<"login" | "request" | "admin">("login");
  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [requestScopes, setRequestScopes] = useState<AccessScope[]>([requiredScope]);
  const [adminPinInput, setAdminPinInput] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // 학생 본인 비밀번호 변경 모달 상태
  const [showPwModal, setShowPwModal] = useState(false);
  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [pwError, setPwError] = useState("");
  const [pwDone, setPwDone] = useState(false);
  const [changingPw, setChangingPw] = useState(false);

  const hasAccess =
    isAdmin || Boolean(userRecord && hasScopeAccess(userRecord, requiredScope));

  useEffect(() => {
    setRequestScopes([requiredScope]);
  }, [requiredScope]);

  // 승인되면 열려있던 로그인/요청 팝업 자동 닫기
  useEffect(() => {
    if (hasAccess && authModalOpen) {
      setAuthModalOpen(false);
    }
  }, [hasAccess, authModalOpen]);

  // ESC 키로 팝업 닫기
  useEffect(() => {
    if (!showPwModal && !authModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (showPwModal) closePwModal();
        else if (authModalOpen) setAuthModalOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showPwModal, authModalOpen]);

  // 초기 세션/로컬스토리지 확인
  useEffect(() => {
    if (typeof window === "undefined") return;

    if (sessionStorage.getItem("admin_unlocked") === "true") {
      setIsAdmin(true);
      setChecking(false);
      return;
    }

    const storedId = localStorage.getItem(STORAGE_ID_KEY);
    const storedPw = localStorage.getItem(STORAGE_PW_KEY);
    if (storedId && storedPw) {
      savedPwHashRef.current = storedPw;
      setSavedDocId(storedId);
    } else {
      setChecking(false);
    }
  }, []);

  // Firestore 실시간 구독
  useEffect(() => {
    if (isAdmin || !savedDocId || !savedPwHashRef.current) return;

    setChecking(true);
    const ref = doc(db, "access_users", savedDocId);
    const unsub = onSnapshot(
      ref,
      (snap) => {
        if (!snap.exists()) {
          localStorage.removeItem(STORAGE_ID_KEY);
          localStorage.removeItem(STORAGE_PW_KEY);
          savedPwHashRef.current = null;
          pendingPwHashRef.current = null;
          setSavedDocId(null);
          setUserRecord(null);
          setAuthError("등록되지 않았거나 삭제된 계정입니다.");
          setChecking(false);
          return;
        }

        const data = { id: snap.id, ...snap.data() } as AccessUser;
        const currentValidHash = savedPwHashRef.current;
        const pendingHash = pendingPwHashRef.current;

        if (data.passwordHash !== currentValidHash && data.passwordHash !== pendingHash) {
          localStorage.removeItem(STORAGE_ID_KEY);
          localStorage.removeItem(STORAGE_PW_KEY);
          savedPwHashRef.current = null;
          pendingPwHashRef.current = null;
          setSavedDocId(null);
          setUserRecord(null);
          setShowPwModal(false);
          setAuthError("비밀번호가 변경되었습니다. 새 비밀번호로 다시 로그인해 주세요.");
          setChecking(false);
          return;
        }

        setUserRecord(data);
        setAuthError("");
        setChecking(false);
      },
      () => {
        setAuthError("권한 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.");
        setChecking(false);
      }
    );

    return () => unsub();
  }, [isAdmin, savedDocId]);

  const toggleRequestScope = (scope: AccessScope) => {
    setRequestScopes((prev) =>
      prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope]
    );
  };

  const openPwModal = () => {
    setCurrentPw("");
    setNewPw("");
    setConfirmPw("");
    setPwError("");
    setPwDone(false);
    setShowPwModal(true);
  };

  const closePwModal = () => {
    setShowPwModal(false);
    setCurrentPw("");
    setNewPw("");
    setConfirmPw("");
    setPwError("");
    setPwDone(false);
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userRecord) return;

    if (!currentPw.trim()) {
      setPwError("현재 비밀번호를 입력해 주세요.");
      return;
    }
    if (hashAccessPassword(currentPw) !== userRecord.passwordHash) {
      setPwError("현재 비밀번호가 일치하지 않습니다.");
      return;
    }
    if (newPw.trim().length < 4) {
      setPwError("새 비밀번호는 4자리 이상으로 입력해 주세요.");
      return;
    }
    if (newPw !== confirmPw) {
      setPwError("새 비밀번호 확인이 일치하지 않습니다.");
      return;
    }
    if (currentPw.trim() === newPw.trim()) {
      setPwError("현재 비밀번호와 다른 비밀번호를 입력해 주세요.");
      return;
    }

    const nextHash = hashAccessPassword(newPw);
    setChangingPw(true);
    setPwError("");
    pendingPwHashRef.current = nextHash;

    try {
      await updateDoc(doc(db, "access_users", userRecord.id), {
        passwordHash: nextHash,
        updatedAt: Date.now(),
      });
      localStorage.setItem(STORAGE_PW_KEY, nextHash);
      savedPwHashRef.current = nextHash;
      pendingPwHashRef.current = null;
      setPwDone(true);
    } catch (err) {
      pendingPwHashRef.current = null;
      setPwError(`비밀번호 변경 오류: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setChangingPw(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem(STORAGE_ID_KEY);
    localStorage.removeItem(STORAGE_PW_KEY);
    savedPwHashRef.current = null;
    pendingPwHashRef.current = null;
    setSavedDocId(null);
    setUserRecord(null);
    setShowPwModal(false);
    setAuthError("");
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const docId = normalizeAccessId(loginId);
    if (!docId || !password.trim()) {
      setAuthError("이메일(또는 ID)과 비밀번호를 입력해 주세요.");
      return;
    }

    setSubmitting(true);
    setAuthError("");
    try {
      const snap = await getDoc(doc(db, "access_users", docId));
      if (!snap.exists()) {
        setAuthError("등록된 ID가 없습니다. 먼저 '사용 요청 신청' 탭에서 신청해 주세요.");
        return;
      }
      const data = { id: snap.id, ...snap.data() } as AccessUser;
      const pwHash = hashAccessPassword(password);
      if (data.passwordHash !== pwHash) {
        setAuthError("비밀번호가 올바르지 않습니다.");
        return;
      }

      localStorage.setItem(STORAGE_ID_KEY, docId);
      localStorage.setItem(STORAGE_PW_KEY, pwHash);
      savedPwHashRef.current = pwHash;
      setSavedDocId(docId);
    } catch (err) {
      setAuthError(`로그인 오류: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestAccess = async (e: React.FormEvent) => {
    e.preventDefault();
    const docId = normalizeAccessId(loginId);
    if (!docId || !name.trim() || password.trim().length < 4) {
      setAuthError("이메일(또는 ID), 이름, 4자리 이상 비밀번호를 모두 입력해 주세요.");
      return;
    }
    if (requestScopes.length === 0) {
      setAuthError("사용을 요청할 영역을 최소 1개 이상 선택해 주세요.");
      return;
    }

    setSubmitting(true);
    setAuthError("");
    try {
      const ref = doc(db, "access_users", docId);
      const existing = await getDoc(ref);
      if (existing.exists()) {
        setAuthError("이미 등록되거나 요청된 ID입니다. '로그인' 탭에서 상태를 확인해 주세요.");
        return;
      }

      const pwHash = hashAccessPassword(password);
      const newUser: Omit<AccessUser, "id"> = {
        loginId: loginId.trim(),
        name: name.trim(),
        note: note.trim(),
        passwordHash: pwHash,
        status: "pending",
        plan: "week",
        scopes: [],
        requestedScopes: requestScopes,
        requestedAt: Date.now(),
        approvedAt: null,
        expiresAt: null,
        updatedAt: Date.now(),
      };

      await setDoc(ref, newUser);
      localStorage.setItem(STORAGE_ID_KEY, docId);
      localStorage.setItem(STORAGE_PW_KEY, pwHash);
      savedPwHashRef.current = pwHash;
      setSavedDocId(docId);
    } catch (err) {
      setAuthError(`요청 저장 오류: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleReRequest = async () => {
    if (!userRecord) return;
    setSubmitting(true);
    try {
      const mergedReq = Array.from(
        new Set([...(userRecord.requestedScopes || []), requiredScope])
      );
      await updateDoc(doc(db, "access_users", userRecord.id), {
        status: "pending",
        requestedScopes: mergedReq,
        requestedAt: Date.now(),
        updatedAt: Date.now(),
      });
    } catch (err) {
      alert(`재요청 오류: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestExtraScope = async () => {
    if (!userRecord) return;
    setSubmitting(true);
    try {
      const mergedReq = Array.from(
        new Set([...(userRecord.requestedScopes || []), requiredScope])
      );
      await updateDoc(doc(db, "access_users", userRecord.id), {
        requestedScopes: mergedReq,
        requestedAt: Date.now(),
        updatedAt: Date.now(),
      });
    } catch (err) {
      alert(`추가 요청 오류: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdminPass = (e: React.FormEvent) => {
    e.preventDefault();
    if (adminPinInput === ADMIN_PIN) {
      sessionStorage.setItem("admin_unlocked", "true");
      setIsAdmin(true);
      setAuthError("");
      setAuthModalOpen(false);
    } else {
      setAuthError("관리자 PIN 번호가 올바르지 않습니다.");
    }
  };

  // 비밀번호 변경 팝업 모달
  const passwordModal = showPwModal && userRecord && (
    <div
      onClick={closePwModal}
      className="fixed inset-0 z-[60] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-sm bg-slate-900 border border-slate-700 rounded-3xl p-6 space-y-5 shadow-2xl text-white"
      >
        <button
          type="button"
          onClick={closePwModal}
          aria-label="닫기"
          className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        {pwDone ? (
          <div className="text-center space-y-4 py-2">
            <div className="w-14 h-14 rounded-2xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div className="space-y-1">
              <h2 className="text-xl font-black">비밀번호가 변경되었습니다</h2>
              <p className="text-xs text-slate-400">
                다음 로그인부터 새 비밀번호를 사용해 주세요.
              </p>
            </div>
            <button
              type="button"
              onClick={closePwModal}
              className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 font-bold text-sm cursor-pointer"
            >
              확인
            </button>
          </div>
        ) : (
          <form onSubmit={handleChangePassword} className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-indigo-500/20 text-indigo-300 flex items-center justify-center shrink-0">
                <KeyRound className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-black">비밀번호 변경</h2>
                <p className="text-xs text-slate-400 font-mono">{userRecord.loginId}</p>
              </div>
            </div>

            {pwError && (
              <p className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs font-semibold text-center">
                {pwError}
              </p>
            )}

            <div className="space-y-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">현재 비밀번호</label>
                <input
                  type="password"
                  value={currentPw}
                  onChange={(e) => setCurrentPw(e.target.value)}
                  placeholder="현재 비밀번호 입력"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm focus:outline-none focus:border-indigo-500"
                  autoFocus
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  새 비밀번호 (4자리 이상)
                </label>
                <input
                  type="password"
                  value={newPw}
                  onChange={(e) => setNewPw(e.target.value)}
                  placeholder="새 비밀번호 입력"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">새 비밀번호 확인</label>
                <input
                  type="password"
                  value={confirmPw}
                  onChange={(e) => setConfirmPw(e.target.value)}
                  placeholder="새 비밀번호 다시 입력"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={closePwModal}
                disabled={changingPw}
                className="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-sm cursor-pointer"
              >
                취소
              </button>
              <button
                type="submit"
                disabled={changingPw}
                className="flex-1 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-bold text-sm cursor-pointer"
              >
                {changingPw ? "변경 중..." : "변경 저장"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );

  // 인증/요청/대기 카드 (전체 차단 모드 & 무료 체험 팝업 모드 공용)
  const renderGateCard = (isModal: boolean) => {
    // A) 승인된 회원이지만 "이 영역" 권한이 없는 경우
    if (userRecord && userRecord.status === "approved" && !isAccessExpired(userRecord)) {
      const allowedScopes = getEffectiveScopes(userRecord);
      const alreadyRequestedThis = (userRecord.requestedScopes || []).includes(requiredScope);

      return (
        <div className="relative w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-8 text-center space-y-6 shadow-2xl text-white">
          {isModal && (
            <button
              type="button"
              onClick={() => setAuthModalOpen(false)}
              aria-label="닫기"
              className="absolute top-4 right-4 p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}

          <div className="w-14 h-14 rounded-2xl mx-auto flex items-center justify-center bg-amber-500/20 text-amber-300">
            <ShieldAlert className="w-7 h-7" />
          </div>

          <div className="space-y-2">
            <h1 className="text-2xl font-black">
              {ACCESS_SCOPE_LABELS[requiredScope]} 권한이 없습니다
            </h1>
            <p className="text-sm text-slate-400 leading-relaxed">
              현재 계정은 아래 승인된 영역만 이용할 수 있습니다.{" "}
              <b className="text-white">{ACCESS_SCOPE_LABELS[requiredScope]}</b> 전체 회차 이용이
              필요하면 추가 승인을 요청해 주세요.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-2.5 text-left">
            <p className="text-xs font-bold text-slate-400">
              현재 이용 가능한 영역 ({getRemainingText(userRecord)})
            </p>
            {allowedScopes.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {ACCESS_SCOPES.filter((s) => allowedScopes.includes(s.key)).map((s) => (
                  <Link
                    key={s.key}
                    href={s.href}
                    onClick={() => setAuthModalOpen(false)}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 hover:bg-emerald-600/30 text-xs font-bold transition"
                  >
                    {s.label} 바로가기 →
                  </Link>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500">승인된 영역이 없습니다.</p>
            )}
          </div>

          <div className="space-y-2.5">
            {alreadyRequestedThis ? (
              <div className="w-full py-3 px-4 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-200 font-bold text-sm flex items-center justify-center gap-2">
                <Clock className="w-4 h-4" />
                {ACCESS_SCOPE_LABELS[requiredScope]} 추가 승인 대기 중
              </div>
            ) : (
              <button
                type="button"
                onClick={handleRequestExtraScope}
                disabled={submitting}
                className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                {submitting
                  ? "요청 중..."
                  : `${ACCESS_SCOPE_LABELS[requiredScope]} 추가 사용 요청하기`}
              </button>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={openPwModal}
                className="py-3 rounded-xl bg-slate-800 hover:bg-slate-700 font-bold text-xs text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5" /> 비밀번호 변경
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="py-3 rounded-xl bg-slate-800 hover:bg-slate-700 font-bold text-xs text-slate-200 cursor-pointer"
              >
                다른 ID로 로그인
              </button>
            </div>

            {isModal ? (
              <button
                type="button"
                onClick={() => setAuthModalOpen(false)}
                className="block w-full pt-2 text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                닫고 1회차 무료 체험 계속하기
              </button>
            ) : (
              <Link href="/" className="block pt-2 text-xs text-slate-500 hover:text-slate-300">
                ← 메인 허브로 돌아가기
              </Link>
            )}
          </div>
        </div>
      );
    }

    // B) 승인 대기 / 기간 만료 / 사용 중지 상태
    if (userRecord) {
      const expired = userRecord.status === "approved" && isAccessExpired(userRecord);
      const pending = userRecord.status === "pending";
      const rejected = userRecord.status === "rejected";
      const reqList = userRecord.requestedScopes || [];

      return (
        <div className="relative w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-8 text-center space-y-6 shadow-2xl text-white">
          {isModal && (
            <button
              type="button"
              onClick={() => setAuthModalOpen(false)}
              aria-label="닫기"
              className="absolute top-4 right-4 p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}

          <div
            className={`w-14 h-14 rounded-2xl mx-auto flex items-center justify-center ${
              pending ? "bg-amber-500/20 text-amber-300" : "bg-rose-500/20 text-rose-400"
            }`}
          >
            {pending ? <Clock className="w-7 h-7" /> : <XCircle className="w-7 h-7" />}
          </div>

          <div className="space-y-2">
            <h1 className="text-2xl font-black">
              {pending
                ? "승인 대기 중입니다"
                : expired
                ? "이용 기간이 만료되었습니다"
                : "사용이 중지된 계정입니다"}
            </h1>
            <p className="text-sm text-slate-400 leading-relaxed">
              {pending && (
                <>
                  선생님이 <b className="text-white">{userRecord.loginId}</b> 요청을 승인하면
                  잠긴 회차가 자동으로 열립니다.
                </>
              )}
              {expired && (
                <>
                  만료일({formatDateKr(userRecord.expiresAt)})이 지났습니다. 아래 버튼으로
                  기간 연장을 요청해 주세요.
                </>
              )}
              {rejected && <>관리자에 의해 이용이 보류 또는 중지되었습니다.</>}
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 text-left text-xs space-y-1.5 text-slate-400">
            <div className="flex justify-between">
              <span>신청자</span>
              <span className="font-bold text-white">{userRecord.name}</span>
            </div>
            <div className="flex justify-between">
              <span>ID / 이메일</span>
              <span className="font-mono text-slate-200">{userRecord.loginId}</span>
            </div>
            {reqList.length > 0 && (
              <div className="flex justify-between items-center pt-1">
                <span>요청 영역</span>
                <span className="font-bold text-amber-300">
                  {reqList.map((s) => ACCESS_SCOPE_LABELS[s]).join(" · ")}
                </span>
              </div>
            )}
          </div>

          <div className="space-y-2.5">
            {(expired || rejected) && (
              <button
                type="button"
                onClick={handleReRequest}
                disabled={submitting}
                className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                {submitting ? "요청 중..." : "기간 연장 / 재승인 요청하기"}
              </button>
            )}

            <button
              type="button"
              onClick={handleLogout}
              className="w-full py-3 rounded-xl bg-slate-800 hover:bg-slate-700 font-bold text-sm text-slate-200 cursor-pointer"
            >
              다른 ID로 로그인
            </button>

            {isModal ? (
              <button
                type="button"
                onClick={() => setAuthModalOpen(false)}
                className="block w-full pt-2 text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                닫고 1회차 무료 체험 계속하기
              </button>
            ) : (
              <Link href="/" className="block pt-2 text-xs text-slate-500 hover:text-slate-300">
                ← 메인 허브로 돌아가기
              </Link>
            )}
          </div>
        </div>
      );
    }

    // C) 비로그인 상태 → 로그인 / 사용 요청 / 관리자 PIN
    return (
      <div className="relative w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-7 md:p-8 space-y-6 shadow-2xl text-white max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          {isModal ? (
            <button
              type="button"
              onClick={() => setAuthModalOpen(false)}
              className="text-slate-400 hover:text-white flex items-center gap-1.5 text-xs font-semibold cursor-pointer"
            >
              <X className="w-4 h-4" /> 닫기 (1회차 체험)
            </button>
          ) : (
            <Link
              href="/"
              className="text-slate-400 hover:text-white flex items-center gap-1.5 text-xs font-semibold"
            >
              <ArrowLeft className="w-4 h-4" /> 메인으로
            </Link>
          )}
          <span className="px-2.5 py-1 rounded-full bg-indigo-500/15 text-indigo-300 text-[11px] font-bold">
            {ACCESS_SCOPE_LABELS[requiredScope]} 전체 열기
          </span>
        </div>

        <div className="text-center space-y-1.5">
          <div className="w-12 h-12 rounded-2xl bg-indigo-500/20 text-indigo-300 flex items-center justify-center mx-auto mb-3">
            {mode === "request" ? (
              <UserPlus className="w-6 h-6" />
            ) : mode === "admin" ? (
              <KeyRound className="w-6 h-6" />
            ) : (
              <Lock className="w-6 h-6" />
            )}
          </div>
          <h1 className="text-2xl font-black">
            {mode === "login"
              ? "회원 로그인"
              : mode === "request"
              ? "사용 권한 요청"
              : "교사(관리자) 입장"}
          </h1>
          <p className="text-xs text-slate-400">
            {mode === "login"
              ? "승인된 이메일(또는 ID)로 로그인하면 모든 회차가 열립니다."
              : mode === "request"
              ? "원하는 영역을 선택해 요청하면 관리자 승인 후 전체 회차를 이용할 수 있습니다."
              : "관리자 PIN을 입력하면 승인 절차 없이 바로 입장합니다."}
          </p>
        </div>

        {mode !== "admin" && (
          <div className="grid grid-cols-2 p-1 rounded-2xl bg-slate-950 border border-slate-800">
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setAuthError("");
              }}
              className={`py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                mode === "login" ? "bg-indigo-600 text-white" : "text-slate-400 hover:text-white"
              }`}
            >
              로그인
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("request");
                setAuthError("");
              }}
              className={`py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                mode === "request" ? "bg-emerald-600 text-white" : "text-slate-400 hover:text-white"
              }`}
            >
              사용 요청 신청
            </button>
          </div>
        )}

        {authError && (
          <p className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs font-semibold text-center">
            {authError}
          </p>
        )}

        {mode === "login" && (
          <form onSubmit={handleLogin} className="space-y-3.5">
            <div>
              <label className="block text-xs text-slate-400 mb-1">이메일 또는 ID</label>
              <input
                type="text"
                value={loginId}
                onChange={(e) => setLoginId(e.target.value)}
                placeholder="예: student@gmail.com"
                className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 text-sm focus:outline-none focus:border-indigo-500"
                autoFocus
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">비밀번호</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="신청 시 설정한 비밀번호"
                className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 text-sm focus:outline-none focus:border-indigo-500"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 font-bold text-sm cursor-pointer"
            >
              {submitting ? "확인 중..." : "로그인 / 승인 상태 확인"}
            </button>
          </form>
        )}

        {mode === "request" && (
          <form onSubmit={handleRequestAccess} className="space-y-3.5">
            <div>
              <label className="block text-xs text-slate-400 mb-1.5">
                신청할 영역 선택 (복수 선택 가능) *
              </label>
              <div className="grid grid-cols-3 gap-2">
                {ACCESS_SCOPES.map((s) => {
                  const selected = requestScopes.includes(s.key);
                  return (
                    <button
                      key={s.key}
                      type="button"
                      onClick={() => toggleRequestScope(s.key)}
                      className={`py-2.5 px-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1 transition cursor-pointer ${
                        selected
                          ? "bg-emerald-600/25 border-emerald-400 text-emerald-200"
                          : "bg-slate-950 border-slate-700 text-slate-400 hover:border-slate-500"
                      }`}
                    >
                      {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
                      {s.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">이메일 또는 ID *</label>
              <input
                type="text"
                value={loginId}
                onChange={(e) => setLoginId(e.target.value)}
                placeholder="예: student@gmail.com"
                className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 text-sm focus:outline-none focus:border-emerald-500"
                autoFocus
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">이름 *</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="예: 홍길동"
                className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 text-sm focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">
                사용할 비밀번호 (4자리 이상) *
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="본인 확인용 비밀번호 설정"
                className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 text-sm focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">반 / 소속 메모 (선택)</label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="예: 초급 2반"
                className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 text-sm focus:outline-none focus:border-emerald-500"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 font-bold text-sm cursor-pointer"
            >
              {submitting ? "요청 전송 중..." : "사용 승인 요청 보내기"}
            </button>
          </form>
        )}

        {mode === "admin" && (
          <form onSubmit={handleAdminPass} className="space-y-3.5">
            <input
              type="password"
              value={adminPinInput}
              onChange={(e) => setAdminPinInput(e.target.value)}
              placeholder="관리자 PIN 입력"
              className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 text-center text-lg tracking-widest focus:outline-none focus:border-amber-400"
              autoFocus
            />
            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm cursor-pointer"
            >
              교사로 바로 입장
            </button>
          </form>
        )}

        <div className="pt-2 border-t border-slate-800 text-center">
          <button
            type="button"
            onClick={() => {
              setMode(mode === "admin" ? "login" : "admin");
              setAuthError("");
            }}
            className="text-xs text-slate-500 hover:text-amber-300 font-semibold transition cursor-pointer"
          >
            {mode === "admin" ? "← 일반 회원 로그인으로 돌아가기" : "교사(관리자) PIN으로 바로 입장"}
          </button>
        </div>
      </div>
    );
  };

  const contextValue: AccessContextValue = {
    hasAccess,
    checking,
    isAdmin,
    userRecord,
    requiredScope,
    openAuthModal: () => setAuthModalOpen(true),
  };

  // 승인된 학생 상단 상태 바
  const approvedTopBar = userRecord && hasAccess && !isAdmin && (
    <div className="bg-slate-900/95 border-b border-slate-800 px-4 py-2 text-xs text-slate-300">
      <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="font-bold text-white truncate">{userRecord.name}</span>
          <div className="flex items-center gap-1">
            {getEffectiveScopes(userRecord).map((sc) => (
              <span
                key={sc}
                className="px-2 py-0.5 rounded-md bg-indigo-500/20 text-indigo-200 font-bold text-[11px]"
              >
                {ACCESS_SCOPE_LABELS[sc]}
              </span>
            ))}
          </div>
          <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 font-bold">
            {getRemainingText(userRecord)}
          </span>
          {userRecord.expiresAt && (
            <span className="text-slate-500 hidden md:inline">
              ~ {formatDateKr(userRecord.expiresAt)}
            </span>
          )}
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={openPwModal}
            className="text-slate-400 hover:text-indigo-300 flex items-center gap-1 font-semibold transition cursor-pointer"
          >
            <KeyRound className="w-3.5 h-3.5" /> 비밀번호 변경
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="text-slate-400 hover:text-white flex items-center gap-1 font-semibold transition cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" /> 로그아웃
          </button>
        </div>
      </div>
    </div>
  );

  // 무료 체험 모드 (allowPreview = true): 항상 본문을 열고, 미승인 시 상단 안내 바 + 팝업 제공
  if (allowPreview) {
    const isPending = userRecord?.status === "pending";
    const missingThisScope =
      Boolean(userRecord && userRecord.status === "approved" && !isAccessExpired(userRecord)) &&
      !hasAccess;

    return (
      <AccessContext.Provider value={contextValue}>
        {approvedTopBar}

        {!hasAccess && !checking && (
          <div className="bg-indigo-950/90 border-b border-indigo-500/30 px-4 py-2 text-xs text-indigo-100">
            <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                {isPending ? (
                  <>
                    <Clock className="w-4 h-4 text-amber-300 shrink-0" />
                    <span className="truncate">
                      <b className="text-amber-200">승인 대기 중</b> ({userRecord?.loginId}) · 대기하는 동안{" "}
                      <b>최초 1회차 무료 체험</b>이 가능합니다.
                    </span>
                  </>
                ) : missingThisScope ? (
                  <>
                    <ShieldAlert className="w-4 h-4 text-amber-300 shrink-0" />
                    <span className="truncate">
                      <b className="text-amber-200">{ACCESS_SCOPE_LABELS[requiredScope]} 미승인</b> · 최초 1회차 체험 중 (전체 8회분은 추가 승인 필요)
                    </span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
                    <span className="truncate">
                      <b className="text-amber-200">무료 체험 중</b> · 각 유형 최초 1회차 공개 (나머지 7회분은 승인 후 이용)
                    </span>
                  </>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setAuthModalOpen(true)}
                  className="px-3 py-1 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-white font-bold text-xs transition cursor-pointer"
                >
                  {isPending
                    ? "승인 상태 확인"
                    : missingThisScope
                    ? `${ACCESS_SCOPE_LABELS[requiredScope]} 추가 요청`
                    : "전체 회차 열기 (로그인 · 요청)"}
                </button>
                {userRecord && (
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="text-slate-300 hover:text-white font-semibold cursor-pointer"
                  >
                    로그아웃
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {children}

        {authModalOpen && !hasAccess && (
          <div
            onClick={() => setAuthModalOpen(false)}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <div onClick={(e) => e.stopPropagation()} className="w-full max-w-md">
              {renderGateCard(true)}
            </div>
          </div>
        )}

        {passwordModal}
      </AccessContext.Provider>
    );
  }

  // 전체 차단 모드 (카훗 전용)
  if (checking) {
    return (
      <main className="min-h-screen bg-slate-950 text-slate-400 flex items-center justify-center text-sm">
        이용 권한을 확인하는 중...
      </main>
    );
  }

  if (hasAccess) {
    return (
      <AccessContext.Provider value={contextValue}>
        {approvedTopBar}
        {children}
        {passwordModal}
      </AccessContext.Provider>
    );
  }

  return (
    <AccessContext.Provider value={contextValue}>
      <main className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6">
        {renderGateCard(false)}
        {passwordModal}
      </main>
    </AccessContext.Provider>
  );
}