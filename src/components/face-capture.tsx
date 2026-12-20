"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { describeFace } from "@/lib/face/api";
import { Camera, type CameraTone } from "./camera";

const MAX_SAMPLES = 3;

function shrink(source: HTMLVideoElement | ImageBitmap): HTMLCanvasElement {
  const w = "videoWidth" in source ? source.videoWidth : source.width;
  const h = "videoHeight" in source ? source.videoHeight : source.height;
  const scale = Math.min(1, 640 / Math.max(w, h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  canvas.getContext("2d")!.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** Forma ichiga "photo" va "embeddings" yashirin maydonlarini qo'shadi. */
export function FaceCapture() {
  const video = useRef<HTMLVideoElement>(null);
  const [camera, setCamera] = useState(false);
  const [busy, setBusy] = useState(false);
  const [camError, setCamError] = useState(false);
  const [tone, setTone] = useState<CameraTone>("info");
  const [message, setMessage] = useState("Yuzingizni oval ichiga joylashtiring");
  const [photo, setPhoto] = useState("");
  const [samples, setSamples] = useState<number[][]>([]);
  const samplesRef = useRef<number[][]>([]);
  const busyRef = useRef(false);

  useEffect(() => {
    samplesRef.current = samples;
  }, [samples]);

  const setNotice = useCallback((msg: string, nextTone: CameraTone) => {
    setMessage(msg);
    setTone(nextTone);
  }, []);

  const add = useCallback(async (source: () => Promise<HTMLCanvasElement>) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const canvas = await source();
      const result = await describeFace(canvas);
      if ("faces" in result) {
        if (result.faces > 1) setNotice(`Kadrda faqat bitta bola tursin (hozir: ${result.faces} ta yuz).`, "warn");
        else setNotice("Yuz topilmadi. Yuzingizni oval ichiga qarating.", "warn");
        return;
      }
      setPhoto((p) => p || canvas.toDataURL("image/jpeg", 0.8));
      const next = [...samplesRef.current, result.embedding].slice(-MAX_SAMPLES);
      samplesRef.current = next;
      setSamples(next);
      if (next.length >= MAX_SAMPLES) {
        setNotice("Tayyor! 3/3 surat olindi — endi Saqlash tugmasini bosing.", "success");
        setTimeout(() => setCamera(false), 700);
      } else {
        setNotice(`${next.length}/${MAX_SAMPLES} surat olindi — boshingizni sal burib turing...`, "success");
      }
    } catch {
      setNotice("Suratni qayta ishlab bo'lmadi. Qayta urinib ko'ring.", "error");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [setNotice]);

  // Kamera ochilganda 3 ta suratni avtomatik yig'adi va oynani o'zi yopadi.
  useEffect(() => {
    if (!camera || camError || samples.length >= MAX_SAMPLES) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    async function tick() {
      const el = video.current;
      if (!stopped && el && el.readyState >= 2 && samplesRef.current.length < MAX_SAMPLES && !busyRef.current) {
        await add(async () => shrink(el));
      }
      if (!stopped && samplesRef.current.length < MAX_SAMPLES) {
        timer = setTimeout(tick, 900);
      }
    }
    timer = setTimeout(tick, 900);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [camera, camError, samples.length, add]);

  const handleCamError = useCallback((msg: string) => {
    setCamError(true);
    setNotice(msg, "error");
  }, [setNotice]);

  return (
    <div className="grid gap-2.5 rounded-xl border border-slate-200 bg-slate-50/40 p-3.5">
      <p className="text-sm font-semibold text-slate-800">Rasm (yuz tanish uchun)</p>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="consent" className="mt-1" />
        Ota-ona bolaning rasmi va yuz ma&apos;lumotini davomat uchun saqlashga rozi
      </label>
      {camera && (
        <Camera
          videoRef={video}
          tone={tone}
          hint={message}
          onError={handleCamError}
        />
      )}
      <div className="flex flex-wrap items-center gap-2">
        {camera ? (
          <>
            <button
              type="button"
              className="btn-light"
              disabled={busy}
              onClick={() => add(async () => shrink(video.current!))}
            >
              Suratga olish ({samples.length}/{MAX_SAMPLES})
            </button>
            <button type="button" className="btn-light" onClick={() => setCamera(false)}>
              Yopish
            </button>
          </>
        ) : (
          <button
            type="button"
            className="btn-light"
            onClick={() => {
              setCamError(false);
              setSamples([]);
              samplesRef.current = [];
              setPhoto("");
              setNotice("Yuzingizni oval ichiga joylashtiring...", "info");
              setCamera(true);
            }}
          >
            {photo ? "Qaytadan kamerada olish" : "Kamerani ochish"}
          </button>
        )}
        <label className="btn-light cursor-pointer">
          Fayldan yuklash
          <input
            type="file"
            accept="image/*"
            hidden
            disabled={busy}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) add(async () => shrink(await createImageBitmap(file)));
            }}
          />
        </label>
        {photo && !camera && (
          <button
            type="button"
            className="btn-danger"
            onClick={() => {
              setPhoto("");
              setSamples([]);
              samplesRef.current = [];
              setNotice("Yuzingizni oval ichiga joylashtiring", "info");
            }}
          >
            O&apos;chirish
          </button>
        )}
      </div>
      {photo && (
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo} alt="Olingan rasm" className="size-20 rounded-xl object-cover ring-2 ring-emerald-400" />
          <p className="text-xs font-medium text-emerald-700">
            {samples.length}/{MAX_SAMPLES} surat tayyor. Endi saqlash tugmasini bosing.
          </p>
        </div>
      )}
      {!camera && message && samples.length > 0 && samples.length < MAX_SAMPLES && (
        <p className="text-xs text-slate-500">Aniqlik uchun 3 marta, biroz boshqa holatda suratga oling.</p>
      )}
      <input type="hidden" name="photo" value={photo} />
      <input type="hidden" name="embeddings" value={samples.length ? JSON.stringify(samples) : ""} />
    </div>
  );
}
