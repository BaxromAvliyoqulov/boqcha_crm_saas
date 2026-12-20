"use client";

import { useEffect, useState, type RefObject } from "react";

export type CameraTone = "idle" | "info" | "warn" | "error" | "success";

const RING: Record<CameraTone, string> = {
  idle: "ring-slate-300",
  info: "ring-indigo-500",
  warn: "ring-amber-400",
  error: "ring-red-500",
  success: "ring-emerald-500",
};

const DASH: Record<CameraTone, string> = {
  idle: "border-white/50",
  info: "border-indigo-200/80",
  warn: "border-amber-300/90",
  error: "border-red-400/90",
  success: "border-emerald-300",
};

const HINT_STYLE: Record<CameraTone, string> = {
  idle: "text-slate-500",
  info: "text-indigo-700",
  warn: "text-amber-700",
  error: "text-red-700",
  success: "text-emerald-700",
};

function cameraErrorMessage(err: unknown): string {
  const name = err instanceof Error ? err.name : "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError") {
    return "Kameraga ruxsat berilmagan. Brauzer manzil satridagi qulf/kamera belgisidan ruxsat bering.";
  }
  if (name === "NotReadableError" || name === "TrackStartError") {
    return "Kamera boshqa tab yoki dasturda band. Boshqa tabni/kamerani yopib, qayta urinib ko'ring.";
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return "Kamera topilmadi. Qurilmaga kamera ulanganligini tekshiring.";
  }
  return "Kamerani ochib bo'lmadi. Qayta urinib ko'ring.";
}

export function Camera({
  videoRef,
  facing = "user",
  mirror,
  tone = "info",
  hint,
  onError,
}: {
  videoRef: RefObject<HTMLVideoElement | null>;
  facing?: "user" | "environment";
  /** Standart: old kamerada (user) oyna rejimi yoqiladi. */
  mirror?: boolean;
  tone?: CameraTone;
  hint?: string;
  onError?: (msg: string) => void;
}) {
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const isMirrored = mirror ?? facing === "user";

  useEffect(() => {
    let stream: MediaStream | undefined;
    let cancelled = false;
    const stop = () => {
      stream?.getTracks().forEach((t) => t.stop());
      stream = undefined;
    };

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        const msg = "Kamera faqat https yoki localhost'da ishlaydi.";
        setError(msg);
        onError?.(msg);
        return;
      }
      setError("");
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facing }, width: { ideal: 640 } },
          audio: false,
        });
      } catch (firstErr) {
        // Noutbuk yoki ba'zi brauzerlarda facingMode cheklovisiz qayta urinamiz.
        try {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        } catch {
          if (cancelled) return;
          const msg = cameraErrorMessage(firstErr);
          setError(msg);
          onError?.(msg);
          return;
        }
      }
      if (cancelled) {
        stop();
        return;
      }
      if (videoRef.current) videoRef.current.srcObject = stream;
    }

    start();
    const onPageHide = () => stop();
    window.addEventListener("pagehide", onPageHide);
    return () => {
      cancelled = true;
      window.removeEventListener("pagehide", onPageHide);
      stop();
    };
  }, [videoRef, facing, attempt, onError]);

  if (error) {
    return (
      <div className="grid justify-items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-center">
        <p className="text-sm font-medium text-red-700">{error}</p>
        <button type="button" className="btn-light" onClick={() => setAttempt((a) => a + 1)}>
          Qayta urinish
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto grid justify-items-center gap-2 py-1">
      <div
        className={`relative aspect-[3/4] w-full max-w-[260px] overflow-hidden rounded-[50%] bg-slate-900 shadow-lg ring-4 ring-offset-2 ring-offset-slate-50 transition-all duration-300 ${RING[tone]}`}
      >
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`h-full w-full object-cover ${isMirrored ? "-scale-x-100" : ""}`}
        />
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-3 rounded-[50%] border-2 border-dashed transition-colors duration-300 ${DASH[tone]}`}
        />
      </div>
      <p className={`text-center text-xs font-medium transition-colors duration-200 ${HINT_STYLE[tone]}`} aria-live="polite">
        {hint ?? "Yuzingizni oval ichiga joylashtiring"}
      </p>
    </div>
  );
}
