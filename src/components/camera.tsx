"use client";

import { useEffect, useState, type RefObject } from "react";

export function Camera({ videoRef, facing = "user" }: { videoRef: RefObject<HTMLVideoElement | null>; facing?: "user" | "environment" }) {
  const [error, setError] = useState("");

  useEffect(() => {
    let stream: MediaStream | undefined;
    let cancelled = false;
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: facing, width: { ideal: 640 } }, audio: false })
      .then((s) => {
        if (cancelled) return s.getTracks().forEach((t) => t.stop());
        stream = s;
        if (videoRef.current) videoRef.current.srcObject = s;
      })
      .catch(() => setError("Kameraga ruxsat berilmadi yoki kamera topilmadi."));
    if (!navigator.mediaDevices) queueMicrotask(() => setError("Kamera faqat https yoki localhost'da ishlaydi."));
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [videoRef, facing]);

  if (error) return <p className="error">{error}</p>;
  return <video ref={videoRef} autoPlay playsInline muted className="w-full max-w-md rounded-xl bg-black" />;
}
