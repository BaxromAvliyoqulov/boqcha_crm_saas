"use client";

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
    <div className="grid justify-items-center gap-5">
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
      {error && <p className="text-center text-xs font-medium text-red-600">{error}</p>}
      <div className="grid w-full max-w-[260px] grid-cols-3 gap-3">
        {keys.map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => press(k)}
            className="flex h-15 items-center justify-center rounded-2xl border border-slate-200/80 bg-white text-xl font-semibold text-slate-900 shadow-xs transition active:scale-95 active:bg-indigo-50"
          >
            {k}
          </button>
        ))}
        <button
          type="button"
          onClick={() => onChange("")}
          className="flex h-15 items-center justify-center rounded-2xl text-xs font-medium text-slate-500 transition active:bg-slate-100"
        >
          Toza
        </button>
        <button
          type="button"
          onClick={() => press("0")}
          className="flex h-15 items-center justify-center rounded-2xl border border-slate-200/80 bg-white text-xl font-semibold text-slate-900 shadow-xs transition active:scale-95 active:bg-indigo-50"
        >
          0
        </button>
        <button
          type="button"
          onClick={back}
          aria-label="O'chirish"
          className="flex h-15 items-center justify-center rounded-2xl text-slate-600 transition active:bg-slate-100"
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

  if (!locked) return null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-between bg-slate-50 px-6 py-10 md:hidden">
      <div className="grid justify-items-center gap-2 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-600 text-xl font-bold text-white shadow-lg shadow-indigo-600/25">
          B
        </span>
        <p className="text-lg font-bold text-slate-900">Bog&apos;cha CRM</p>
        <p className="text-sm text-slate-500">{name} · PIN-kodni kiriting</p>
      </div>

      <PinPad
        value={pin}
        onChange={(v) => {
          setError("");
          setPin(v);
        }}
        error={error}
        shake={shake}
      />

      <form action={signOutAction}>
        <button
          type="submit"
          onClick={() => clearStoredPin(userId)}
          className="text-xs font-medium text-slate-500 underline underline-offset-4"
        >
          PIN unutdingizmi? Parol bilan kirish
        </button>
      </form>
    </div>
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
      <div className="grid w-full max-w-sm gap-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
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

