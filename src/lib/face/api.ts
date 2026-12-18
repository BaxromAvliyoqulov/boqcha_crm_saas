"use client";

import { extractLivenessMetrics, type LivenessMetrics } from "./liveness";

type FaceApi = typeof import("@vladmandic/face-api");
let loading: Promise<FaceApi> | null = null;

export function loadFaceApi(): Promise<FaceApi> {
  loading ??= (async () => {
    const faceapi = await import("@vladmandic/face-api");
    await Promise.all([
      faceapi.nets.tinyFaceDetector.loadFromUri("/models"),
      faceapi.nets.faceLandmark68Net.loadFromUri("/models"),
      faceapi.nets.faceRecognitionNet.loadFromUri("/models"),
    ]);
    return faceapi;
  })().catch((e) => {
    loading = null;
    throw e;
  });
  return loading;
}

/** Kadrda aynan bitta yuz bo'lsa uning imzosini qaytaradi, aks holda yuzlar sonini. */
export async function describeFace(
  input: HTMLVideoElement | HTMLCanvasElement,
): Promise<{ embedding: number[]; liveness: LivenessMetrics | null } | { faces: number }> {
  const faceapi = await loadFaceApi();
  const found = await faceapi
    .detectAllFaces(input, new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.5 }))
    .withFaceLandmarks()
    .withFaceDescriptors();
  return found.length === 1
    ? { embedding: Array.from(found[0].descriptor), liveness: extractLivenessMetrics(found[0].landmarks.positions) }
    : { faces: found.length };
}
