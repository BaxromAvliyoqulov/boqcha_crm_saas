"use client";

import { useRef, useState } from "react";
import { describeFace } from "@/lib/face/api";
import { Camera } from "./camera";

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
  const [message, setMessage] = useState("");
  const [photo, setPhoto] = useState("");
  const [samples, setSamples] = useState<number[][]>([]);

  async function add(source: () => Promise<HTMLCanvasElement>) {
    setBusy(true);
    setMessage("Yuz aniqlanmoqda...");
    try {
      const canvas = await source();
      const result = await describeFace(canvas);
      if ("faces" in result) {
        setMessage(result.faces ? "Kadrda faqat bitta bola bo'lsin." : "Yuz topilmadi. Yorug'roq joyda qayta urining.");
        return;
      }
      setPhoto((p) => p || canvas.toDataURL("image/jpeg", 0.8));
      setSamples((s) => [...s, result.embedding].slice(-MAX_SAMPLES));
      setMessage("");
    } catch {
      setMessage("Suratni qayta ishlab bo'lmadi.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <fieldset className="grid gap-2 rounded-lg border border-slate-200 p-3">
      <legend className="text-sm font-medium">Rasm (yuz tanish uchun)</legend>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="consent" className="mt-1" />
        Ota-ona bolaning rasmi va yuz ma&apos;lumotini davomat uchun saqlashga rozi
      </label>
      {camera && <Camera videoRef={video} />}
      <div className="flex flex-wrap items-center gap-2">
        {camera ? (
          <button type="button" className="btn-light" disabled={busy}
            onClick={() => add(async () => shrink(video.current!))}>
            Suratga olish ({samples.length}/{MAX_SAMPLES})
          </button>
        ) : (
          <button type="button" className="btn-light" onClick={() => setCamera(true)}>Kamerani ochish</button>
        )}
        <label className="btn-light cursor-pointer">
          Fayldan yuklash
          <input type="file" accept="image/*" hidden disabled={busy}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) add(async () => shrink(await createImageBitmap(file)));
            }} />
        </label>
        {photo && (
          <button type="button" className="btn-danger" onClick={() => { setPhoto(""); setSamples([]); }}>
            Qaytadan
          </button>
        )}
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {photo && <img src={photo} alt="Olingan rasm" className="size-24 rounded-lg object-cover" />}
      {samples.length > 0 && samples.length < MAX_SAMPLES && (
        <p className="text-sm text-slate-500">Aniqlik uchun 3 marta, biroz boshqa holatda suratga oling.</p>
      )}
      {message && <p className="text-sm text-amber-700">{message}</p>}
      <input type="hidden" name="photo" value={photo} />
      <input type="hidden" name="embeddings" value={samples.length ? JSON.stringify(samples) : ""} />
    </fieldset>
  );
}
