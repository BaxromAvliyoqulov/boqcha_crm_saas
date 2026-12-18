export type Point = { x: number; y: number };

export type LivenessMetrics = {
  ear: number;
  yaw: number;
  pitch: number;
  mouth: number;
};

function dist(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function mid(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

function eyeAspectRatio(p: Point[], offset: number): number {
  const horiz = dist(p[offset], p[offset + 3]);
  if (horiz <= 1e-6) return 0;
  return (dist(p[offset + 1], p[offset + 5]) + dist(p[offset + 2], p[offset + 4])) / (2 * horiz);
}

/** 68 nuqtali yuz belgilaridan ko'z ochiqligi va 3D burilish ko'rsatkichlarini oladi. */
export function extractLivenessMetrics(points: Point[]): LivenessMetrics | null {
  if (points.length < 68) return null;
  const leftEye = mid(points[36], points[39]);
  const rightEye = mid(points[42], points[45]);
  const eyeDist = dist(leftEye, rightEye);
  if (eyeDist <= 1e-6) return null;

  const eyeCenter = mid(leftEye, rightEye);
  const nose = points[30];
  return {
    ear: (eyeAspectRatio(points, 36) + eyeAspectRatio(points, 42)) / 2,
    yaw: (nose.x - eyeCenter.x) / eyeDist,
    pitch: (nose.y - eyeCenter.y) / eyeDist,
    mouth: dist(points[62], points[66]) / eyeDist,
  };
}

function range(values: number[]): number {
  return Math.max(...values) - Math.min(...values);
}

/** Ketma-ket kadrlarda tirik yuz harakati (ko'z pirpiratish yoki bosh burilishi) borligini tekshiradi. */
export function isLiveSequence(samples: LivenessMetrics[]): boolean {
  if (samples.length < 3) return false;
  return (
    range(samples.map((s) => s.ear)) >= 0.045 ||
    range(samples.map((s) => s.yaw)) >= 0.05 ||
    range(samples.map((s) => s.pitch)) >= 0.04 ||
    range(samples.map((s) => s.mouth)) >= 0.05
  );
}

