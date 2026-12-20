"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/avatar";
import { Camera, type CameraTone } from "@/components/camera";
import { describeFace, loadFaceApi } from "@/lib/face/api";
import { isLiveSequence, type LivenessMetrics } from "@/lib/face/liveness";
import { findMatch, type KnownFace } from "@/lib/face/match";
import { today } from "@/lib/format";
import { mark, unmark } from "./actions";

export type ScanChild = { id: string; name: string; groupId: string; photo?: string; method: "face" | "manual" | null };

/** Noto'g'ri tanishni kamaytirish uchun ketma-ket shuncha kadr mos kelishi kerak. */
const CONFIRM_FRAMES = 3;

const STATUS_STYLE: Record<CameraTone, string> = {
  idle: "border-slate-200 bg-white text-slate-600",
  info: "border-indigo-200 bg-indigo-50 text-indigo-800",
  warn: "border-amber-200 bg-amber-50 text-amber-800",
  error: "border-red-200 bg-red-50 text-red-700",
  success: "border-emerald-200 bg-emerald-50 text-emerald-800",
};

export function Scanner({ date, kids, groups, faces }: {
  date: string;
  kids: ScanChild[];
  groups: { id: string; name: string }[];
  faces: KnownFace[];
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [group, setGroup] = useState("");
  const [camera, setCamera] = useState(false);
  const [camError, setCamError] = useState(false);
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [status, setStatus] = useState("");
  const [tone, setTone] = useState<CameraTone>("idle");
  const [present, setPresent] = useState(() => new Map(kids.filter((c) => c.method).map((c) => [c.id, c.method!])));
  const presentRef = useRef(present);
  useEffect(() => { presentRef.current = present; }, [present]);

  const setNotice = useCallback((msg: string, nextTone: CameraTone) => {
    setStatus(msg);
    setTone(nextTone);
  }, []);

  const handleCamError = useCallback((msg: string) => {
    setCamError(true);
    setNotice(msg, "error");
  }, [setNotice]);

  const setMethod = useCallback((id: string, method: "face" | "manual" | null) => {
    setPresent((old) => {
      const next = new Map(old);
      if (method) next.set(id, method);
      else next.delete(id);
      presentRef.current = next;
      return next;
    });
  }, []);

  const toggle = useCallback(async (id: string, method: "face" | "manual" | null) => {
    const before = presentRef.current.get(id) ?? null;
    setMethod(id, method);
    const ok = await (method ? mark(id, method) : unmark(id)).catch(() => false);
    if (!ok) {
      setMethod(id, before);
      setNotice("Saqlanmadi. Internetni tekshiring.", "error");
    }
    return ok;
  }, [setMethod, setNotice]);

  const list = kids.filter((c) => !group || c.groupId === group);
  const visibleIds = new Set(list.map((c) => c.id));
  const savedFaceCount = faces.filter((f) => visibleIds.has(f.childId)).length;

  useEffect(() => {
    if (!camera || camError) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    let closeTimer: ReturnType<typeof setTimeout>;
    let last = "";
    let streak = 0;
    let livenessSamples: LivenessMetrics[] = [];
    const visible = new Set(kids.filter((c) => !group || c.groupId === group).map((c) => c.id));
    const known = faces.filter((f) => visible.has(f.childId));
    const names = new Map(kids.map((c) => [c.id, c.name]));

    async function tick() {
      try {
        if (today() !== date) return window.location.reload();
        if (known.length === 0) {
          setNotice("Bu guruhda hali hech bir bolada yuz surati saqlanmagan. Avval Bolalar bo'limidan rasm qo'shing.", "warn");
          return;
        }
        const el = video.current;
        if (el && el.readyState >= 2) {
          const result = await describeFace(el);
          if (stopped) return;
          const id = "embedding" in result ? findMatch(result.embedding, known) : null;
          if ("faces" in result) {
            if (result.faces > 1) setNotice(`Kadrda faqat bitta bola tursin (hozir: ${result.faces} ta yuz).`, "warn");
            else setNotice("Yuzingizni oval ichiga joylashtiring...", "info");
          } else if (!id) {
            setNotice("Yuz mos kelmadi. Yorug'roq joyga o'ting yoki qo'lda belgilang.", "warn");
          }
          if (id && id === last) {
            streak += 1;
            if ("liveness" in result && result.liveness) {
              livenessSamples = [...livenessSamples.slice(-9), result.liveness];
            }
          } else if (id) {
            streak = 1;
            livenessSamples = "liveness" in result && result.liveness ? [result.liveness] : [];
          } else {
            streak = 0;
            livenessSamples = [];
          }
          last = id ?? "";
          if (id && streak >= CONFIRM_FRAMES) {
            if (presentRef.current.has(id)) {
              setNotice(`✓ ${names.get(id)}: bugun allaqachon belgilangan.`, "success");
              stopped = true;
              closeTimer = setTimeout(() => setCamera(false), 1200);
              return;
            }
            if (!isLiveSequence(livenessSamples)) {
              setNotice(`${names.get(id)}: ko'zingizni pirpirating yoki boshingizni sal buring.`, "info");
            } else if (await toggle(id, "face")) {
              setNotice(`✓ ${names.get(id)} keldi deb belgilandi!`, "success");
              stopped = true;
              closeTimer = setTimeout(() => setCamera(false), 1200);
              return;
            }
          }
        }
      } catch {
        setNotice("Yuz tanish ishga tushmadi. Ro'yxatdan qo'lda belgilang.", "error");
      }
      if (!stopped) timer = setTimeout(tick, 300);
    }

    loadFaceApi().then(() => { if (!stopped) tick(); })
      .catch(() => setNotice("Yuz tanish modeli yuklanmadi. Internetni tekshiring yoki qo'lda belgilang.", "error"));
    return () => {
      stopped = true;
      clearTimeout(timer);
      clearTimeout(closeTimer);
    };
  }, [camera, camError, group, kids, faces, date, toggle, setNotice]);

  const count = list.filter((c) => present.has(c.id)).length;

  return (
    <>
      {groups.length > 1 && (
        <select className="input" value={group} onChange={(e) => setGroup(e.target.value)} aria-label="Guruh">
          <option value="">Barcha guruhlar</option>
          {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
        </select>
      )}
      {savedFaceCount === 0 && list.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          Bu guruhda hali hech bir bolada yuz surati saqlanmagan.{" "}
          <Link href="/children" className="font-semibold underline">Bolalar</Link> bo&apos;limidan rasm qo&apos;shing.
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          className="btn"
          onClick={() => {
            const next = !camera;
            setCamError(false);
            setCamera(next);
            setNotice(next ? "Yuz tanish modeli yuklanmoqda..." : "", next ? "info" : "idle");
          }}
        >
          {camera ? "Kamerani yopish" : "Yuz orqali davomat"}
        </button>
        {camera && (
          <button className="btn-light" onClick={() => { setCamError(false); setFacing((f) => (f === "user" ? "environment" : "user")); }}>
            {facing === "user" ? "Orqa kamera" : "Old kamera"}
          </button>
        )}
      </div>
      {camera && (
        <div className="card grid gap-3">
          <Camera videoRef={video} facing={facing} tone={tone} hint={status} onError={handleCamError} />
        </div>
      )}
      {!camera && status && (
        <p className={`rounded-xl border px-3 py-2 text-sm font-medium ${STATUS_STYLE[tone]}`} aria-live="polite">
          {status}
        </p>
      )}
      <h2>Keldi: {count} / {list.length}</h2>
      <ul className="grid gap-2">
        {list.map((c) => {
          const method = present.get(c.id);
          return (
            <li key={c.id} className={`card flex items-center gap-3 ${method ? "border-emerald-300 bg-emerald-50/70" : ""}`}>
              <Avatar url={c.photo} name={c.name} />
              <span className="min-w-0 flex-1 truncate">
                {c.name}
                {method && <span className="block text-xs text-slate-500">{method === "face" ? "yuz orqali" : "qo'lda"}</span>}
              </span>
              <button className={method ? "btn-light" : "btn"} onClick={() => toggle(c.id, method ? null : "manual")}>
                {method ? "Bekor" : "Keldi"}
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}
