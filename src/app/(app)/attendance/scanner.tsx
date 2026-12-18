"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/avatar";
import { Camera } from "@/components/camera";
import { describeFace, loadFaceApi } from "@/lib/face/api";
import { isLiveSequence, type LivenessMetrics } from "@/lib/face/liveness";
import { findMatch, type KnownFace } from "@/lib/face/match";
import { today } from "@/lib/format";
import { mark, unmark } from "./actions";

export type ScanChild = { id: string; name: string; groupId: string; photo?: string; method: "face" | "manual" | null };

/** Noto'g'ri tanishni kamaytirish uchun ketma-ket shuncha kadr mos kelishi kerak. */
const CONFIRM_FRAMES = 3;

export function Scanner({ date, kids, groups, faces }: {
  date: string;
  kids: ScanChild[];
  groups: { id: string; name: string }[];
  faces: KnownFace[];
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [group, setGroup] = useState("");
  const [camera, setCamera] = useState(false);
  const [facing, setFacing] = useState<"user" | "environment">("environment");
  const [status, setStatus] = useState("");
  const [present, setPresent] = useState(() => new Map(kids.filter((c) => c.method).map((c) => [c.id, c.method!])));
  const presentRef = useRef(present);
  useEffect(() => { presentRef.current = present; }, [present]);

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
      setStatus("Saqlanmadi. Internetni tekshiring.");
    }
    return ok;
  }, [setMethod]);

  useEffect(() => {
    if (!camera) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    let last = "";
    let streak = 0;
    let livenessSamples: LivenessMetrics[] = [];
    const visible = new Set(kids.filter((c) => !group || c.groupId === group).map((c) => c.id));
    const known = faces.filter((f) => visible.has(f.childId));
    const names = new Map(kids.map((c) => [c.id, c.name]));

    async function tick() {
      try {
        // Sahifa tundan qolib ketgan bo'lsa, yangi kun uchun yangilaymiz.
        if (today() !== date) return window.location.reload();
        const el = video.current;
        if (el && el.readyState >= 2) {
          const result = await describeFace(el);
          if (stopped) return;
          const id = "embedding" in result ? findMatch(result.embedding, known) : null;
          if ("faces" in result) {
            setStatus(result.faces > 1 ? "Kadrda bitta bola tursin" : "Kameraga qarang...");
          } else if (!id) {
            setStatus("Tanilmadi. Ro'yxatdan qo'lda belgilang.");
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
              setStatus(`${names.get(id)}: allaqachon belgilangan`);
            } else if (!isLiveSequence(livenessSamples)) {
              setStatus(`${names.get(id)}: jonlilik uchun ko'zingizni pirpirating yoki boshingizni sal buring`);
            } else if (await toggle(id, "face")) {
              setStatus(`✓ ${names.get(id)} keldi`);
            }
          }
        }
      } catch {
        setStatus("Yuz tanish ishga tushmadi. Qo'lda belgilang.");
      }
      if (!stopped) timer = setTimeout(tick, 300);
    }

    loadFaceApi().then(() => { if (!stopped) tick(); })
      .catch(() => setStatus("Yuz tanish modeli yuklanmadi. Qo'lda belgilang."));
    return () => { stopped = true; clearTimeout(timer); };
  }, [camera, group, kids, faces, date, toggle]);

  const list = kids.filter((c) => !group || c.groupId === group);
  const count = list.filter((c) => present.has(c.id)).length;

  return (
    <>
      {groups.length > 1 && (
        <select className="input" value={group} onChange={(e) => setGroup(e.target.value)} aria-label="Guruh">
          <option value="">Barcha guruhlar</option>
          {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
        </select>
      )}
      <div className="flex gap-2">
        <button className="btn" onClick={() => { setCamera(!camera); setStatus(camera ? "" : "Model yuklanmoqda..."); }}>
          {camera ? "Kamerani yopish" : "Yuz orqali davomat"}
        </button>
        {camera && (
          <button className="btn-light" onClick={() => setFacing((f) => (f === "user" ? "environment" : "user"))}>
            Kamerani almashtirish
          </button>
        )}
      </div>
      {camera && (
        <div className="grid gap-2">
          <Camera videoRef={video} facing={facing} />
          <p className="text-lg font-semibold" aria-live="polite">{status}</p>
        </div>
      )}
      {!camera && status && <p className="error">{status}</p>}
      <h2>Keldi: {count} / {list.length}</h2>
      <ul className="grid gap-2">
        {list.map((c) => {
          const method = present.get(c.id);
          return (
            <li key={c.id} className={`card flex items-center gap-3 ${method ? "border-green-300 bg-green-50" : ""}`}>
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
