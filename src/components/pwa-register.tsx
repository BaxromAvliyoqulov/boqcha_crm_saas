"use client";

import { useEffect } from "react";

export function PwaRegister() {
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // PWA qo'llab-quvvatlanmasa ilova oddiy rejimda ishlayveradi.
      });
    }
  }, []);
  return null;
}

