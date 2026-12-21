"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/avatar";
import { Camera, type CameraTone } from "@/components/camera";
import { CustomSelect } from "@/components/custom-select";
import { useToast } from "@/components/toast";
import type { DayKind } from "@/lib/calendar";
import { describeFace, loadFaceApi } from "@/lib/face/api";
import { isLiveSequence, type LivenessMetrics } from "@/lib/face/liveness";
import { findMatch, type KnownFace } from "@/lib/face/match";
import { time, today } from "@/lib/format";
import { mark, unmark } from "./actions";

export type ScanChild = {
  id: string;
  name: string;
  groupId: string;
  groupName: string;
  photo?: string;
  method: "face" | "manual" | null;
  markedAt: string | null;
};

type StatusFilter = "all" | "absent" | "present";
type ViewMode = "grid" | "list";

function playChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1174.66, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.28);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.28);
  } catch {
    // Ovoz brauzerda bloklangan bo'lsa jim davom etamiz.
  }
}

const CONFIRM_FRAMES = 3;

export function Scanner({
  canManage,
  canFace,
  canViewChildren,
  canCreateChildren,
  date,
  dateLabel,
  dayKind,
  dayLabel,
  kids,
  groups,
  faces,
}: {
  canManage: boolean;
  canFace: boolean;
  canViewChildren: boolean;
  canCreateChildren: boolean;
  date: string;
  dateLabel: string;
  dayKind: DayKind;
  dayLabel?: string;
  kids: ScanChild[];
  groups: { id: string; name: string }[];
  faces: KnownFace[];
}) {
  const video = useRef<HTMLVideoElement>(null);
  const { toast } = useToast();
  const [group, setGroup] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [view, setView] = useState<ViewMode>("grid");
  const [bulkBusy, setBulkBusy] = useState(false);
  const [camera, setCamera] = useState(false);
  const [camError, setCamError] = useState(false);
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [status, setStatus] = useState("");
  const [tone, setTone] = useState<CameraTone>("idle");
  const [present, setPresent] = useState(
    () => new Map(kids.filter((c) => c.method).map((c) => [c.id, { method: c.method!, markedAt: c.markedAt ?? "" }])),
  );
  const presentRef = useRef(present);
  useEffect(() => {
    presentRef.current = present;
  }, [present]);

  const setNotice = useCallback((msg: string, nextTone: CameraTone) => {
    setStatus(msg);
    setTone(nextTone);
  }, []);

  const handleCamError = useCallback(
    (msg: string) => {
      setCamError(true);
      setNotice(msg, "error");
      toast(msg, "error");
    },
    [setNotice, toast],
  );

  const setMethod = useCallback((id: string, method: "face" | "manual" | null, at?: string) => {
    setPresent((old) => {
      const next = new Map(old);
      if (method) next.set(id, { method, markedAt: at ?? time(new Date().toISOString()) });
      else next.delete(id);
      presentRef.current = next;
      return next;
    });
  }, []);

  const toggle = useCallback(
    async (id: string, method: "face" | "manual" | null, childName?: string) => {
      if (!canManage) return false;
      const before = presentRef.current.get(id) ?? null;
      setMethod(id, method);
      const ok = await (method ? mark(id, method) : unmark(id)).catch(() => false);
      if (!ok) {
        setMethod(id, before?.method ?? null, before?.markedAt);
        setNotice("Saqlanmadi. Internetni tekshiring.", "error");
        toast("Saqlanmadi. Internetni tekshiring.", "error");
        return false;
      }
      if (childName) {
        toast(method ? `${childName}: keldi deb belgilandi` : `${childName}: bekor qilindi`, method ? "success" : "info");
      }
      return true;
    },
    [canManage, setMethod, setNotice, toast],
  );

  const markAllVisible = async () => {
    const targets = list.filter((c) => !present.has(c.id));
    if (!canManage || !targets.length || bulkBusy) return;
    setBulkBusy(true);
    let okCount = 0;
    for (const c of targets) {
      setMethod(c.id, "manual");
      const ok = await mark(c.id, "manual").catch(() => false);
      if (ok) okCount += 1;
      else setMethod(c.id, null);
    }
    setBulkBusy(false);
    toast(`${okCount} / ${targets.length} ta bola keldi deb belgilandi`, okCount === targets.length ? "success" : "info");
  };

  const inGroup = kids.filter((c) => !group || c.groupId === group);
  const visibleIds = new Set(inGroup.map((c) => c.id));
  const savedFaceCount = faces.filter((f) => visibleIds.has(f.childId)).length;
  const presentCount = inGroup.filter((c) => present.has(c.id)).length;
  const absentCount = inGroup.length - presentCount;
  const pct = inGroup.length > 0 ? Math.round((presentCount / inGroup.length) * 100) : 0;

  const q = query.trim().toLowerCase();
  const list = inGroup.filter((c) => {
    if (q && !c.name.toLowerCase().includes(q) && !c.groupName.toLowerCase().includes(q)) return false;
    if (filter === "present") return present.has(c.id);
    if (filter === "absent") return !present.has(c.id);
    return true;
  });

  useEffect(() => {
    if (!camera) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setCamera(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [camera]);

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
            const name = names.get(id) ?? "Bola";
            if (presentRef.current.has(id)) {
              setNotice(`✓ ${name}: bugun allaqachon belgilangan.`, "success");
              stopped = true;
              closeTimer = setTimeout(() => setCamera(false), 1200);
              return;
            }
            if (!isLiveSequence(livenessSamples)) {
              setNotice(`${name}: ko'zingizni pirpirating yoki boshingizni sal buring.`, "info");
            } else if (await toggle(id, "face", name)) {
              playChime();
              setNotice(`✓ ${name} keldi deb belgilandi!`, "success");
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

    loadFaceApi()
      .then(() => {
        if (!stopped) tick();
      })
      .catch(() => setNotice("Yuz tanish modeli yuklanmadi. Internetni tekshiring yoki qo'lda belgilang.", "error"));
    return () => {
      stopped = true;
      clearTimeout(timer);
      clearTimeout(closeTimer);
    };
  }, [camera, camError, group, kids, faces, date, toggle, setNotice]);

  return (
    <div className="grid gap-5">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/70 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <h1>Davomat</h1>
            {dayKind !== "work" && (
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${dayKind === "holiday" ? "bg-rose-50 text-rose-700" : "bg-slate-100 text-slate-600"}`}>
                {dayLabel ?? "Dam olish"}
              </span>
            )}
          </div>
          <p className="mt-0.5 text-sm text-slate-500">{dateLabel} · {inGroup.length} ta faol bola</p>
        </div>
        {canFace && <div className="flex flex-wrap gap-2">
          <button
            className="btn"
            onClick={() => {
              setCamError(false);
              setNotice("Yuz tanish modeli yuklanmoqda...", "info");
              setCamera(true);
            }}
          >
            Yuz orqali davomat
          </button>
        </div>}
      </header>

      {/* Summary KPI strip — interactive filter cards with test.me watermark */}
      <section className="grid grid-cols-3 gap-3">
        <button
          type="button"
          onClick={() => setFilter("all")}
          className={`relative flex flex-col justify-between overflow-hidden rounded-2xl border bg-white p-4 text-left shadow-[0_2px_10px_rgba(79,70,229,0.06)] transition hover:border-indigo-300 ${
            filter === "all" ? "border-indigo-400 ring-2 ring-indigo-500/20" : "border-indigo-200/70"
          }`}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="pointer-events-none absolute top-1/2 right-2 h-20 w-20 -translate-y-1/2 rotate-12 text-indigo-500/10 sm:h-24 sm:w-24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
            <circle cx="9" cy="7" r="4" />
            <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
            <path d="M16 3.13a4 4 0 0 1 0 7.75" />
          </svg>
          <div className="relative z-10 flex w-full items-center justify-between gap-2">
            <span className="flex h-9 w-9 shrink-0 -rotate-3 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-indigo-600 text-white shadow-md shadow-indigo-500/25">
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
                <path d="M16 3.13a4 4 0 0 1 0 7.75" />
              </svg>
            </span>
            <span className="hidden rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 sm:inline-flex">
              Barchasi
            </span>
          </div>
          <div className="relative z-10 mt-3 w-full">
            <p className="text-xs font-semibold text-indigo-600">Jami</p>
            <p className="text-xl font-bold text-slate-900 tabular-nums sm:text-2xl">{inGroup.length}</p>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-indigo-100">
              <div className="h-full w-full rounded-full bg-indigo-500" />
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setFilter("present")}
          className={`relative flex flex-col justify-between overflow-hidden rounded-2xl border bg-white p-4 text-left shadow-[0_2px_10px_rgba(16,185,129,0.07)] transition hover:border-emerald-300 ${
            filter === "present" ? "border-emerald-400 ring-2 ring-emerald-500/20" : "border-emerald-200/70"
          }`}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="pointer-events-none absolute top-1/2 right-2 h-20 w-20 -translate-y-1/2 rotate-6 text-emerald-500/10 sm:h-24 sm:w-24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <polyline points="22 7 13.5 15.5 8.5 10.5 2 17" />
            <polyline points="16 7 22 7 22 13" />
          </svg>
          <div className="relative z-10 flex w-full items-center justify-between gap-2">
            <span className="flex h-9 w-9 shrink-0 -rotate-3 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-emerald-600 text-white shadow-md shadow-emerald-500/25">
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="22 7 13.5 15.5 8.5 10.5 2 17" />
                <polyline points="16 7 22 7 22 13" />
              </svg>
            </span>
            <span className="hidden rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 tabular-nums sm:inline-flex">
              {pct}%
            </span>
          </div>
          <div className="relative z-10 mt-3 w-full">
            <p className="text-xs font-semibold text-emerald-600">Keldi</p>
            <p className="text-xl font-bold text-emerald-700 tabular-nums sm:text-2xl">{presentCount}</p>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-emerald-100">
              <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${pct}%` }} />
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setFilter("absent")}
          className={`relative flex flex-col justify-between overflow-hidden rounded-2xl border bg-white p-4 text-left shadow-[0_2px_10px_rgba(239,68,68,0.06)] transition hover:border-red-300 ${
            filter === "absent" ? "border-red-400 ring-2 ring-red-500/20" : "border-red-200/70"
          }`}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="pointer-events-none absolute top-1/2 right-2 h-20 w-20 -translate-y-1/2 rotate-6 text-red-500/10 sm:h-24 sm:w-24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <polyline points="22 17 13.5 8.5 8.5 13.5 2 7" />
            <polyline points="16 17 22 17 22 11" />
          </svg>
          <div className="relative z-10 flex w-full items-center justify-between gap-2">
            <span className="flex h-9 w-9 shrink-0 -rotate-3 items-center justify-center rounded-xl bg-gradient-to-br from-red-500 to-red-600 text-white shadow-md shadow-red-500/25">
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="22 17 13.5 8.5 8.5 13.5 2 7" />
                <polyline points="16 17 22 17 22 11" />
              </svg>
            </span>
            <span className="hidden rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-semibold text-red-700 tabular-nums sm:inline-flex">
              {inGroup.length > 0 ? 100 - pct : 0}%
            </span>
          </div>
          <div className="relative z-10 mt-3 w-full">
            <p className="text-xs font-semibold text-red-600">Kelmadi</p>
            <p className="text-xl font-bold text-red-700 tabular-nums sm:text-2xl">{absentCount}</p>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-red-100">
              <div className="h-full rounded-full bg-red-500 transition-all" style={{ width: `${inGroup.length > 0 ? 100 - pct : 0}%` }} />
            </div>
          </div>
        </button>
      </section>

      {canFace && savedFaceCount === 0 && inGroup.length > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-3.5 text-sm text-amber-800">
          Bu guruhda hali hech bir bolada yuz surati saqlanmagan.{" "}
          <Link href="/children" className="font-semibold underline">Bolalar</Link> bo&apos;limidan rasm qo&apos;shing.
        </div>
      )}

      {camera && canFace && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Yuz orqali davomat"
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
          onClick={() => setCamera(false)}
        >
          <div
            className="grid w-full max-w-sm animate-[pop-in_0.2s_ease-out] gap-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900">Yuz orqali davomat</h2>
                <p className="text-xs text-slate-500">Tanilganda oyna o&apos;zi yopiladi</p>
              </div>
              <button
                type="button"
                aria-label="Yopish"
                onClick={() => setCamera(false)}
                className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
              >
                ✕
              </button>
            </div>
            <Camera videoRef={video} facing={facing} tone={tone} hint={status} onError={handleCamError} />
            <div className="flex gap-2">
              <button
                type="button"
                className="btn-light flex-1"
                onClick={() => {
                  setCamError(false);
                  setFacing((f) => (f === "user" ? "environment" : "user"));
                }}
              >
                {facing === "user" ? "Orqa kamera" : "Old kamera"}
              </button>
              <button type="button" className="btn-light" onClick={() => setCamera(false)}>
                Yopish
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Camera opens in modal; status/errors surface via toast so layout never shifts */}

      {/* Filters & Search */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-1 flex-col gap-2 sm:flex-row">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Bola ismini qidirish..."
            className="input sm:max-w-xs"
            aria-label="Qidirish"
          />
          {groups.length > 1 && (
            <CustomSelect
              value={group}
              onChange={setGroup}
              ariaLabel="Guruh"
              className="sm:max-w-[220px]"
              options={[
                { value: "", label: "Barcha guruhlar" },
                ...groups.map((g) => ({ value: g.id, label: g.name })),
              ]}
            />
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200/80 bg-white p-1 text-xs font-semibold">
            {([
              ["all", `Barchasi (${inGroup.length})`],
              ["absent", `Kelmadi (${absentCount})`],
              ["present", `Keldi (${presentCount})`],
            ] as [StatusFilter, string][]).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`rounded-lg px-3 py-1.5 transition ${
                  filter === key ? "bg-indigo-600 text-white shadow-xs" : "text-slate-600 hover:bg-slate-50"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="inline-flex rounded-xl border border-slate-200/80 bg-white p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setView("grid")}
              className={`rounded-lg px-2.5 py-1.5 transition ${view === "grid" ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-50"}`}
            >
              Kartalar
            </button>
            <button
              type="button"
              onClick={() => setView("list")}
              className={`rounded-lg px-2.5 py-1.5 transition ${view === "list" ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-50"}`}
            >
              Ro&apos;yxat
            </button>
          </div>
          {canManage && absentCount > 0 && filter !== "present" && (
            <button
              type="button"
              disabled={bulkBusy}
              onClick={markAllVisible}
              className="btn-light border-emerald-200 bg-emerald-50/70 text-xs text-emerald-700 hover:bg-emerald-100"
            >
              {bulkBusy ? "Belgilanmoqda..." : "Hammasini keldi"}
            </button>
          )}
        </div>
      </div>

      {/* Scalable fluid card grid or compact list */}
      {list.length > 0 ? (
        view === "grid" ? (
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-3">
            {list.map((c) => {
              const info = present.get(c.id);
              const method = info?.method;
              return (
                <li
                  key={c.id}
                  className={`flex items-center gap-3 rounded-2xl border p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition ${
                    method ? "border-emerald-200 bg-emerald-50/40" : "border-slate-200/80 bg-white hover:border-slate-300"
                  }`}
                >
                  <Avatar url={c.photo} name={c.name} />
                  <div className="min-w-0 flex-1">
                    {canViewChildren ? <Link href={`/children/${c.id}`} className="block truncate text-sm font-semibold text-slate-900 hover:text-indigo-600">
                      {c.name}
                    </Link> : <span className="font-medium">{c.name}</span>}
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                      {c.groupName && <span className="text-slate-500">{c.groupName}</span>}
                      {method ? (
                        <>
                          <span className="rounded-full bg-emerald-100/80 px-2 py-0.5 font-semibold text-emerald-700">
                            {method === "face" ? "yuz orqali" : "qo'lda"}
                          </span>
                          {info?.markedAt && (
                            <span className="rounded-full bg-white px-2 py-0.5 font-semibold text-slate-600 ring-1 ring-slate-200/70 tabular-nums">
                              {info.markedAt}
                            </span>
                          )}
                        </>
                      ) : (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-500">kutilmoqda</span>
                      )}
                    </div>
                  </div>
                  {canManage && <button
                    type="button"
                    className={method ? "btn-light px-3 py-1.5 text-xs" : "btn min-h-[38px] bg-emerald-600 px-3.5 py-1.5 text-xs shadow-emerald-600/20 hover:bg-emerald-700"}
                    onClick={() => toggle(c.id, method ? null : "manual", c.name)}
                  >
                    {method ? "Bekor" : "Keldi"}
                  </button>}
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="card overflow-x-auto p-2">
            <table className="table">
              <thead>
                <tr>
                  <th>Bola</th>
                  <th>Guruh</th>
                  <th>Kelgan vaqti</th>
                  <th>Holat</th>
                  {canManage && <th className="text-right">Amal</th>}
                </tr>
              </thead>
              <tbody>
                {list.map((c) => {
                  const info = present.get(c.id);
                  const method = info?.method;
                  return (
                    <tr key={c.id} className={method ? "bg-emerald-50/40" : ""}>
                      <td>
                        {canViewChildren ? <Link href={`/children/${c.id}`} className="font-medium text-slate-900 hover:text-indigo-600 hover:underline">
                          {c.name}
                        </Link> : <span className="font-medium">{c.name}</span>}
                      </td>
                      <td className="text-slate-500">{c.groupName}</td>
                      <td className="font-medium tabular-nums text-slate-700">
                        {info?.markedAt ? info.markedAt : <span className="text-slate-300">—</span>}
                      </td>
                      <td>
                        {method ? (
                          <span className="rounded-full bg-emerald-100/80 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                            {method === "face" ? "yuz orqali" : "qo'lda"}
                          </span>
                        ) : (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500">kutilmoqda</span>
                        )}
                      </td>
                      {canManage && <td className="text-right">
                        <button
                          type="button"
                          className={method ? "btn-light px-3 py-1 text-xs" : "btn min-h-[34px] bg-emerald-600 px-3 py-1 text-xs hover:bg-emerald-700"}
                          onClick={() => toggle(c.id, method ? null : "manual", c.name)}
                        >
                          {method ? "Bekor" : "Keldi"}
                        </button>
                      </td>}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )
      ) : (
        <div className="card grid justify-items-center gap-2 py-10 text-center">
          <p className="text-sm font-medium text-slate-600">
            {inGroup.length === 0 ? "Hali faol bola qo'shilmagan." : "Qidiruv bo'yicha hech kim topilmadi."}
          </p>
          {inGroup.length === 0 ? (
            canCreateChildren && <Link href="/children/new" className="btn">+ Yangi bola qo&apos;shish</Link>
          ) : (
            <button type="button" className="btn-light" onClick={() => { setQuery(""); setGroup(""); setFilter("all"); }}>
              Filtrni tozalash
            </button>
          )}
        </div>
      )}
    </div>
  );
}
