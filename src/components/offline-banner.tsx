"use client";

import { useEffect, useState } from "react";
import { useToast } from "./toast";

export function OfflineBanner() {
  const [offline, setOffline] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    const sync = () => setOffline(!navigator.onLine);
    const onOffline = () => setOffline(true);
    const onOnline = () => {
      setOffline(false);
      toast("Internet aloqasi tiklandi!", "success");
    };
    sync();
    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);
    return () => {
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
    };
  }, [toast]);

  if (!offline) return null;

  return (
    <div
      role="status"
      className="sticky top-0 z-[55] flex items-center justify-center gap-2 bg-amber-500 px-4 py-2 text-xs font-semibold text-white shadow-sm print:hidden"
    >
      <span className="h-2 w-2 animate-pulse rounded-full bg-white" />
      Internet aloqasi yo&apos;q — o&apos;zgarishlar saqlanmasligi mumkin
    </div>
  );
}

