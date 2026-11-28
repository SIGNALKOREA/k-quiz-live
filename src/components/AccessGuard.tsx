"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { doc, getDoc, onSnapshot, setDoc, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import {
  ACCESS_SCOPES,
  AccessScope,
  AccessUser,
  getEffectiveScopes,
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

const SCOPE_EN: Record<AccessScope, string> = {
  kahoot: "K-Quiz",
  topik1: "TOPIK I",
  topik2: "TOPIK II",
};

function getRemainingEn(user: AccessUser): string {
  if (user.plan === "lifetime" || user.expiresAt === null) return "Lifetime";
  const diff = user.expiresAt - Date.now();
  if (diff <= 0) return "Expired";
  const days = Math.max(1, Math.ceil(diff / (1000 * 60 * 60 * 24)));
  return `${days}d left`;
}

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

  const [savedDocId, setSavedDocId] = useState<string | null>(null);
  const savedPwHashRef = useRef<string | null>(null);
  const pendingPwHashRef = useRef<string | null>(null);
  const [userRecord, setUserRecord] = useState<AccessUser | null>(null);
  const [authError, setAuthError] = useState("");

  const [authModalOpen, setAuthModalOpen] = useState(false);

  const [mode, setMode] = useState<"login" | "request" | "admin">("login");
  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [requestScopes, setRequestScopes] = useState<AccessScope[]>([requiredScope]);
  const [adminPinInput, setAdminPinInput] = useState("");
  const [submitting, setSubmitting] = useState(false);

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

  useEffect(() => {
    if (hasAccess && authModalOpen) setAuthModalOpen(false);
  }, [hasAccess, authModalOpen]);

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
          setAuthError("Account not found.");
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
          setAuthError("Password changed. Please login again.");
          setChecking(false);
          return;
        }

        setUserRecord(data);
        setAuthError("");
        setChecking(false);
      },
      () => {
        setAuthError("Connection error.");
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
      setPwError("Enter current password.");
      return;
    }
    if (hashAccessPassword(currentPw) !== userRecord.passwordHash) {
      setPwError("Wrong current password.");
      return;
    }
    if (newPw.trim().length < 4) {
      setPwError("Min 4 characters.");
      return;
    }
    if (newPw !== confirmPw) {
      setPwError("Passwords do not match.");
      return;
    }
    if (currentPw.trim() === newPw.trim()) {
      setPwError("Use a different password.");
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
      setPwError(`Error: ${err instanceof Error ? err.message : String(err)}`);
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
      setAuthError("Enter ID and password.");
      return;
    }

    setSubmitting(true);
    setAuthError("");
    try {
      const snap = await getDoc(doc(db, "access_users", docId));
      if (!snap.exists()) {
        setAuthError("ID not found. Try Sign Up.");
        return;
      }
      const data = { id: snap.id, ...snap.data() } as AccessUser;
      const pwHash = hashAccessPassword(password);
      if (data.passwordHash !== pwHash) {
        setAuthError("Wrong password.");
        return;
      }

      localStorage.setItem(STORAGE_ID_KEY, docId);
      localStorage.setItem(STORAGE_PW_KEY, pwHash);
      savedPwHashRef.current = pwHash;
      setSavedDocId(docId);
    } catch (err) {
      setAuthError(`Error: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestAccess = async (e: React.FormEvent) => {
    e.preventDefault();
    const docId = normalizeAccessId(loginId);
    if (!docId || !name.trim() || password.trim().length < 4) {
      setAuthError("Fill ID, Name, Password (4+).");
      return;
    }
    if (requestScopes.length === 0) {
      setAuthError("Select at least 1 course.");
      return;
    }

    setSubmitting(true);
    setAuthError("");
    try {
      const ref = doc(db, "access_users", docId);
      const existing = await getDoc(ref);
      if (existing.exists()) {
        setAuthError("ID already exists. Try Login.");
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
      setAuthError(`Error: ${err instanceof Error ? err.message : String(err)}`);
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
      alert(`Error: ${err instanceof Error ? err.message : String(err)}`);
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
      alert(`Error: ${err instanceof Error ? err.message : String(err)}`);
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
      setAuthError("Wrong PIN.");
    }
  };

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
          aria-label="Close"
          className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        {pwDone ? (
          <div className="text-center space-y-4 py-2">
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <h2 className="text-xl font-black">Saved</h2>
            <button
              type="button"
              onClick={closePwModal}
              className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 font-bold text-sm cursor-pointer"
            >
              OK
            </button>
          </div>
        ) : (
          <form onSubmit={handleChangePassword} className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-indigo-500/20 text-indigo-300 flex items-center justify-center shrink-0">
                <KeyRound className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-black">Password</h2>
                <p className="text-xs text-slate-400 font-mono">{userRecord.loginId}</p>
              </div>
            </div>

            {pwError && (
              <p className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs font-semibold text-center">
                {pwError}
              </p>
            )}

            <div className="space-y-2.5">
              <input
                type="password"
                value={currentPw}
                onChange={(e) => setCurrentPw(e.target.value)}
                placeholder="Current Password"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm focus:outline-none focus:border-indigo-500"
                autoFocus
              />
              <input
                type="password"
                value={newPw}
                onChange={(e) => setNewPw(e.target.value)}
                placeholder="New Password (4+)"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm focus:outline-none focus:border-indigo-500"
              />
              <input
                type="password"
                value={confirmPw}
                onChange={(e) => setConfirmPw(e.target.value)}
                placeholder="Confirm Password"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={closePwModal}
                disabled={changingPw}
                className="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-sm cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={changingPw}
                className="flex-1 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-bold text-sm cursor-pointer"
              >
                {changingPw ? "..." : "Save"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );

  const renderGateCard = (isModal: boolean) => {
    // A) 승인된 회원이지만 해당 영역 권한 없음
    if (userRecord && userRecord.status === "approved" && !isAccessExpired(userRecord)) {
      const allowedScopes = getEffectiveScopes(userRecord);
      const alreadyRequestedThis = (userRecord.requestedScopes || []).includes(requiredScope);

      return (
        <div className="relative w-full max-w-sm bg-slate-900 border border-slate-800 rounded-3xl p-7 text-center space-y-5 shadow-2xl text-white">
          {isModal && (
            <button
              type="button"
              onClick={() => setAuthModalOpen(false)}
              aria-label="Close"
              className="absolute top-4 right-4 p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}

          <div className="w-12 h-12 rounded-2xl mx-auto flex items-center justify-center bg-amber-500/20 text-amber-300">
            <ShieldAlert className="w-6 h-6" />
          </div>

          <h1 className="text-xl font-black">{SCOPE_EN[requiredScope]} Locked</h1>

          {allowedScopes.length > 0 && (
            <div className="flex flex-wrap justify-center gap-2">
              {ACCESS_SCOPES.filter((s) => allowedScopes.includes(s.key)).map((s) => (
                <Link
                  key={s.key}
                  href={s.href}
                  onClick={() => setAuthModalOpen(false)}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 text-xs font-bold"
                >
                  {SCOPE_EN[s.key]} →
                </Link>
              ))}
            </div>
          )}

          <div className="space-y-2.5">
            {alreadyRequestedThis ? (
              <div className="w-full py-3 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-200 font-bold text-sm flex items-center justify-center gap-2">
                <Clock className="w-4 h-4" /> Pending
              </div>
            ) : (
              <button
                type="button"
                onClick={handleRequestExtraScope}
                disabled={submitting}
                className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 font-bold text-sm flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                {submitting ? "..." : `Request ${SCOPE_EN[requiredScope]}`}
              </button>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={openPwModal}
                className="py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 font-bold text-xs text-slate-200 flex items-center justify-center gap-1 cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5" /> Password
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 font-bold text-xs text-slate-200 cursor-pointer"
              >
                Logout
              </button>
            </div>

            {isModal ? (
              <button
                type="button"
                onClick={() => setAuthModalOpen(false)}
                className="block w-full pt-1 text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                Close
              </button>
            ) : (
              <Link href="/" className="block pt-1 text-xs text-slate-500 hover:text-slate-300">
                ← Main
              </Link>
            )}
          </div>
        </div>
      );
    }

    // B) 승인 대기 / 만료 / 중지
    if (userRecord) {
      const expired = userRecord.status === "approved" && isAccessExpired(userRecord);
      const pending = userRecord.status === "pending";
      const rejected = userRecord.status === "rejected";
      const reqList = userRecord.requestedScopes || [];

      return (
        <div className="relative w-full max-w-sm bg-slate-900 border border-slate-800 rounded-3xl p-7 text-center space-y-5 shadow-2xl text-white">
          {isModal && (
            <button
              type="button"
              onClick={() => setAuthModalOpen(false)}
              aria-label="Close"
              className="absolute top-4 right-4 p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}

          <div
            className={`w-12 h-12 rounded-2xl mx-auto flex items-center justify-center ${
              pending ? "bg-amber-500/20 text-amber-300" : "bg-rose-500/20 text-rose-400"
            }`}
          >
            {pending ? <Clock className="w-6 h-6" /> : <XCircle className="w-6 h-6" />}
          </div>

          <div className="space-y-1">
            <h1 className="text-xl font-black">
              {pending ? "Pending Approval" : expired ? "Expired" : "Access Blocked"}
            </h1>
            <p className="text-xs text-slate-400 font-mono">{userRecord.loginId}</p>
          </div>

          {reqList.length > 0 && (
            <div className="flex flex-wrap justify-center gap-1.5">
              {reqList.map((s) => (
                <span
                  key={s}
                  className="px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-300 text-xs font-bold"
                >
                  {SCOPE_EN[s]}
                </span>
              ))}
            </div>
          )}

          <div className="space-y-2.5">
            {(expired || rejected) && (
              <button
                type="button"
                onClick={handleReRequest}
                disabled={submitting}
                className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                {submitting ? "..." : "Request Again"}
              </button>
            )}

            <button
              type="button"
              onClick={handleLogout}
              className="w-full py-3 rounded-xl bg-slate-800 hover:bg-slate-700 font-bold text-sm text-slate-200 cursor-pointer"
            >
              Switch Account
            </button>

            {isModal ? (
              <button
                type="button"
                onClick={() => setAuthModalOpen(false)}
                className="block w-full pt-1 text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                Close
              </button>
            ) : (
              <Link href="/" className="block pt-1 text-xs text-slate-500 hover:text-slate-300">
                ← Main
              </Link>
            )}
          </div>
        </div>
      );
    }

    // C) 비로그인 → Login / Sign Up / Admin PIN
    return (
      <div className="relative w-full max-w-sm bg-slate-900 border border-slate-800 rounded-3xl p-7 space-y-5 shadow-2xl text-white max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          {isModal ? (
            <button
              type="button"
              onClick={() => setAuthModalOpen(false)}
              className="text-slate-400 hover:text-white flex items-center gap-1 text-xs font-bold cursor-pointer"
            >
              <X className="w-4 h-4" /> Close
            </button>
          ) : (
            <Link
              href="/"
              className="text-slate-400 hover:text-white flex items-center gap-1 text-xs font-bold"
            >
              <ArrowLeft className="w-4 h-4" /> Main
            </Link>
          )}
          <span className="px-2.5 py-1 rounded-full bg-indigo-500/15 text-indigo-300 text-[11px] font-bold">
            {SCOPE_EN[requiredScope]}
          </span>
        </div>

        <div className="text-center space-y-2">
          <div className="w-11 h-11 rounded-2xl bg-indigo-500/20 text-indigo-300 flex items-center justify-center mx-auto">
            {mode === "request" ? (
              <UserPlus className="w-5 h-5" />
            ) : mode === "admin" ? (
              <KeyRound className="w-5 h-5" />
            ) : (
              <Lock className="w-5 h-5" />
            )}
          </div>
          <h1 className="text-2xl font-black">
            {mode === "login" ? "Login" : mode === "request" ? "Sign Up" : "Admin PIN"}
          </h1>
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
              Login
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
              Sign Up
            </button>
          </div>
        )}

        {authError && (
          <p className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs font-semibold text-center">
            {authError}
          </p>
        )}

        {mode === "login" && (
          <form onSubmit={handleLogin} className="space-y-3">
            <input
              type="text"
              value={loginId}
              onChange={(e) => setLoginId(e.target.value)}
              placeholder="ID or Email"
              className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 text-sm focus:outline-none focus:border-indigo-500"
              autoFocus
            />
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password"
              className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 text-sm focus:outline-none focus:border-indigo-500"
            />
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 font-bold text-sm cursor-pointer"
            >
              {submitting ? "..." : "Login"}
            </button>
          </form>
        )}

        {mode === "request" && (
          <form onSubmit={handleRequestAccess} className="space-y-3">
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
                    {SCOPE_EN[s.key]}
                  </button>
                );
              })}
            </div>

            <input
              type="text"
              value={loginId}
              onChange={(e) => setLoginId(e.target.value)}
              placeholder="ID or Email *"
              className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 text-sm focus:outline-none focus:border-emerald-500"
              autoFocus
            />
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Name *"
              className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 text-sm focus:outline-none focus:border-emerald-500"
            />
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password (4+) *"
              className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 text-sm focus:outline-none focus:border-emerald-500"
            />
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Class / Note (optional)"
              className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 text-sm focus:outline-none focus:border-emerald-500"
            />
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 font-bold text-sm cursor-pointer"
            >
              {submitting ? "..." : "Request Access"}
            </button>
          </form>
        )}

        {mode === "admin" && (
          <form onSubmit={handleAdminPass} className="space-y-3">
            <input
              type="password"
              value={adminPinInput}
              onChange={(e) => setAdminPinInput(e.target.value)}
              placeholder="PIN"
              className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 text-center text-lg tracking-widest focus:outline-none focus:border-amber-400"
              autoFocus
            />
            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm cursor-pointer"
            >
              Enter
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
            {mode === "admin" ? "← Login" : "Admin PIN"}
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
                {SCOPE_EN[sc]}
              </span>
            ))}
          </div>
          <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 font-bold">
            {getRemainingEn(userRecord)}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={openPwModal}
            className="text-slate-400 hover:text-indigo-300 flex items-center gap-1 font-semibold cursor-pointer"
          >
            <KeyRound className="w-3.5 h-3.5" /> Password
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="text-slate-400 hover:text-white flex items-center gap-1 font-semibold cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" /> Logout
          </button>
        </div>
      </div>
    </div>
  );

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
            <div className="max-w-5xl mx-auto flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0 font-bold">
                {isPending ? (
                  <>
                    <Clock className="w-4 h-4 text-amber-300 shrink-0" />
                    <span className="truncate text-amber-200">Pending · 1st Free</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
                    <span className="truncate text-amber-200">1st Round Free</span>
                  </>
                )}
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setAuthModalOpen(true)}
                  className="px-3 py-1 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-white font-bold text-xs cursor-pointer"
                >
                  {isPending ? "Status" : missingThisScope ? "Unlock" : "Login / Unlock"}
                </button>
                {userRecord && (
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="text-slate-300 hover:text-white font-semibold cursor-pointer"
                  >
                    Logout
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
            <div onClick={(e) => e.stopPropagation()} className="w-full max-w-sm">
              {renderGateCard(true)}
            </div>
          </div>
        )}

        {passwordModal}
      </AccessContext.Provider>
    );
  }

  if (checking) {
    return (
      <main className="min-h-screen bg-slate-950 text-slate-400 flex items-center justify-center text-sm">
        Loading...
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