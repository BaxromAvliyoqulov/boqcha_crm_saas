"use client";

import Image from "next/image";
import { verifyPinFallback } from "@/app/recovery-actions";
import { PasswordInput } from "./password-input";
import { useEffect, useState } from "react";

const pinKey = (userId: string) => `boqcha_pin_v1:${userId}`;
const unlockKey = (userId: string) => `boqcha_pin_unlocked:${userId}`;

type StoredPin = { salt: string; hash: string };

async function sha256(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function readStoredPin(userId: string): StoredPin | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(pinKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredPin>;
    return typeof parsed.salt === "string" && typeof parsed.hash === "string"
      ? { salt: parsed.salt, hash: parsed.hash }
      : null;
  } catch {
    return null;
  }
}

export async function saveStoredPin(userId: string, pin: string): Promise<void> {
  const saltBytes = crypto.getRandomValues(new Uint8Array(12));
  const salt = Array.from(saltBytes).map((b) => b.toString(16).padStart(2, "0")).join("");
  const hash = await sha256(`${salt}:${pin}`);
  window.localStorage.setItem(pinKey(userId), JSON.stringify({ salt, hash }));
  window.sessionStorage.setItem(unlockKey(userId), "1");
}

export async function verifyStoredPin(userId: string, pin: string): Promise<boolean> {
  const stored = readStoredPin(userId);
  if (!stored) return false;
  const hash = await sha256(`${stored.salt}:${pin}`);
  return hash === stored.hash;
}

export function clearStoredPin(userId: string): void {
  window.localStorage.removeItem(pinKey(userId));
  window.sessionStorage.removeItem(unlockKey(userId));
}

export function markPinUnlocked(userId: string, unlocked: boolean): void {
  if (unlocked) window.sessionStorage.setItem(unlockKey(userId), "1");
  else window.sessionStorage.removeItem(unlockKey(userId));
}

export function isPinUnlocked(userId: string): boolean {
  if (typeof window === "undefined") return true;
  return window.sessionStorage.getItem(unlockKey(userId)) === "1";
}

function PinPad({
  value,
  onChange,
  error,
  shake,
}: {
  value: string;
  onChange: (next: string) => void;
  error?: string;
  shake?: boolean;
}) {
  const press = (digit: string) => {
    if (value.length < 4) onChange(value + digit);
  };
  const back = () => onChange(value.slice(0, -1));
  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];

  return (
    <div className="mx-auto grid w-full max-w-[320px] justify-items-center gap-0">
      <div className={`flex gap-3.5 ${shake ? "animate-[pin-shake_0.35s_ease-in-out]" : ""}`} aria-label={`${value.length} / 4 raqam`}>
        {[0, 1, 2, 3].map((i) => (
          <span
            key={i}
            className={`h-3.5 w-3.5 rounded-full transition-all ${
              i < value.length
                ? error
                  ? "scale-110 bg-red-500"
                  : "scale-110 bg-indigo-600"
                : "border-2 border-slate-300 bg-transparent"
            }`}
          />
        ))}
      </div>
      <p role="alert" className="min-h-7 pt-1 text-center text-xs font-medium text-red-600">{error}</p>
      <div className="grid w-full touch-manipulation grid-cols-3 gap-3">
        {keys.map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => press(k)}
            className="flex h-[clamp(48px,8dvh,68px)] items-center justify-center rounded-2xl border border-slate-200/80 bg-white text-2xl font-semibold text-slate-900 shadow-xs transition active:scale-95 active:bg-indigo-50"
          >
            {k}
          </button>
        ))}
        <button
          type="button"
          onClick={() => onChange("")}
          className="flex h-[clamp(48px,8dvh,68px)] items-center justify-center rounded-2xl text-xs font-medium text-slate-500 transition active:bg-slate-100"
        >
          Tozalash
        </button>
        <button
          type="button"
          onClick={() => press("0")}
          className="flex h-[clamp(48px,8dvh,68px)] items-center justify-center rounded-2xl border border-slate-200/80 bg-white text-2xl font-semibold text-slate-900 shadow-xs transition active:scale-95 active:bg-indigo-50"
        >
          0
        </button>
        <button
          type="button"
          onClick={back}
          aria-label="O'chirish"
          className="flex h-[clamp(48px,8dvh,68px)] items-center justify-center rounded-2xl text-slate-600 transition active:bg-slate-100"
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 4H8l-7 8 7 8h13a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2Z" />
            <path d="m18 9-6 6M12 9l6 6" />
          </svg>
        </button>
      </div>
    </div>
  );
}

export function PinLockOverlay({
  userId,
  name,
  locked,
  onUnlock,
  signOutAction,
}: {
  userId: string;
  name: string;
  locked: boolean;
  onUnlock: () => void;
  signOutAction: () => Promise<void>;
}) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [shake, setShake] = useState(false);

  useEffect(() => {
    if (!locked || pin.length !== 4) return;
    let cancelled = false;
    verifyStoredPin(userId, pin).then((ok) => {
      if (cancelled) return;
      if (ok) {
        markPinUnlocked(userId, true);
        setPin("");
        setError("");
        onUnlock();
      } else {
        setError("PIN-kod noto'g'ri. Qayta urinib ko'ring.");
        setShake(true);
        setTimeout(() => {
          setPin("");
          setShake(false);
        }, 380);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [locked, pin, userId, onUnlock]);

  const [fallback,setFallback] = useState(false);
  const [pending,setPending] = useState(false);
  if (!locked) return null;

  return (
    <dialog ref={el=>{ if (el && !el.open) el.showModal(); }} onCancel={e=>e.preventDefault()}
      aria-label="Ilova qulflangan" className="auth-screen fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto overscroll-contain">
      <div className="mx-auto my-auto grid w-full max-w-[320px] gap-[clamp(16px,3.5dvh,32px)]">
        <header className="grid justify-items-center gap-1.5 text-center">
          <Image src="/icons/icon-192.png" width={56} height={56} alt="Bog‘cha CRM" className="mb-2 rounded-2xl" />
          <h1 className="max-w-full break-words text-2xl font-bold text-slate-950">{name}</h1>
          <p className="text-sm text-slate-600">{fallback ? "PIN-kodni olib tashlash uchun hisob parolini kiriting" : "4 xonali PIN-kodni kiriting"}</p>
        </header>
        {fallback ? <form className="grid gap-4" action={async data=>{
          setPending(true);
          try {
            if (await verifyPinFallback(String(data.get("password"))) !== userId) {
              setError("Parolni tekshiring yoki qayta kiring.");
              return;
            }
            clearStoredPin(userId);
            setFallback(false);
            setError("");
            onUnlock();
          } catch { setError("Ulanishni tekshirib, qayta urining."); }
          finally { setPending(false); }
        }}>
          <label className="label">Parol<PasswordInput name="password" autoComplete="current-password" required /></label>
          {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
          <button disabled={pending} className="btn">Parol bilan kirish</button>
        </form> : <PinPad value={pin} onChange={v=>{setError(""); setPin(v);}} error={error} shake={shake} />}
        <div className="grid text-center text-sm font-semibold">
          <button disabled={pending} type="button" className="min-h-12 text-indigo-700" onClick={()=>{
            setFallback(!fallback);
            setError("");
            setPin("");
          }}>{fallback ? "PIN-kodga qaytish" : "PIN-kodni unutdingizmi?"}</button>
          {fallback && <form action={signOutAction}><button disabled={pending} className="min-h-11 text-slate-600">Parolni ham unutdim · Hisobdan chiqish</button></form>}
        </div>
      </div>
    </dialog>
  );
}

type ModalMode = "menu" | "set-new" | "set-confirm" | "change-old" | "disable-old";

export function PinSettingsModal({
  userId,
  hasPin,
  onClose,
  onChanged,
}: {
  userId: string;
  hasPin: boolean;
  onClose: () => void;
  onChanged: (nextHasPin: boolean) => void;
}) {
  const [mode, setMode] = useState<ModalMode>(hasPin ? "menu" : "set-new");
  const [pin, setPin] = useState("");
  const [firstPin, setFirstPin] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [shake, setShake] = useState(false);

  const fail = (msg: string) => {
    setError(msg);
    setShake(true);
    setTimeout(() => {
      setPin("");
      setShake(false);
    }, 360);
  };

  useEffect(() => {
    if (pin.length !== 4) return;
    let cancelled = false;
    (async () => {
      if (mode === "set-new") {
        setFirstPin(pin);
        setPin("");
        setError("");
        setMode("set-confirm");
      } else if (mode === "set-confirm") {
        if (pin !== firstPin) {
          fail("PIN-kodlar mos kelmadi. Qayta urining.");
          return;
        }
        await saveStoredPin(userId, pin);
        if (cancelled) return;
        onChanged(true);
        setSuccess("PIN-kod saqlandi!");
        setPin("");
        setTimeout(onClose, 700);
      } else if (mode === "change-old") {
        const ok = await verifyStoredPin(userId, pin);
        if (cancelled) return;
        if (!ok) {
          fail("Eski PIN-kod noto'g'ri.");
          return;
        }
        setPin("");
        setError("");
        setMode("set-new");
      } else if (mode === "disable-old") {
        const ok = await verifyStoredPin(userId, pin);
        if (cancelled) return;
        if (!ok) {
          fail("PIN-kod noto'g'ri.");
          return;
        }
        clearStoredPin(userId);
        onChanged(false);
        setSuccess("PIN-kod o'chirildi.");
        setPin("");
        setTimeout(onClose, 700);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [pin, mode, firstPin, userId, onChanged, onClose]);

  const title =
    mode === "menu"
      ? "PIN-kod sozlamalari"
      : mode === "set-new"
        ? "Yangi 4 xonali PIN kiriting"
        : mode === "set-confirm"
          ? "PIN-kodni tasdiqlang"
          : mode === "change-old"
            ? "Eski PIN-kodni kiriting"
            : "O'chirish uchun PIN kiriting";

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-3 backdrop-blur-[2px] md:hidden" onClick={onClose}>
      <div className="grid max-h-[94dvh] w-full max-w-sm gap-4 overflow-y-auto rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">{title}</h2>
          <button type="button" onClick={onClose} className="rounded-lg px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100">
            Yopish
          </button>
        </div>

        {success ? (
          <p className="rounded-xl bg-emerald-50 py-6 text-center text-sm font-semibold text-emerald-700">{success}</p>
        ) : mode === "menu" ? (
          <div className="grid gap-2">
            <p className="text-xs text-slate-500">Telefon ilovasiga kirishda 4 xonali PIN-kod so&apos;raladi.</p>
            <button type="button" className="btn" onClick={() => { setError(""); setPin(""); setMode("change-old"); }}>
              PIN-kodni almashtirish
            </button>
            <button type="button" className="btn-danger" onClick={() => { setError(""); setPin(""); setMode("disable-old"); }}>
              PIN-kodni o&apos;chirish
            </button>
          </div>
        ) : (
          <PinPad
            value={pin}
            onChange={(v) => {
              setError("");
              setPin(v);
            }}
            error={error}
            shake={shake}
          />
        )}
      </div>
    </div>
  );
}
