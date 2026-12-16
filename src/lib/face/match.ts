export type KnownFace = { childId: string; embedding: ArrayLike<number> };

/** Qancha kichik bo'lsa, shuncha qat'iy. */
export const MAX_DISTANCE = 0.5;
/** Eng yaqin ikki bola orasidagi minimal farq; kichik bo'lsa "noaniq" hisoblanadi. */
export const MIN_MARGIN = 0.05;

export function distance(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += (a[i] - b[i]) ** 2;
  return Math.sqrt(sum);
}

export function findMatch(face: ArrayLike<number>, known: KnownFace[]): string | null {
  const best = new Map<string, number>();
  for (const k of known) {
    const d = distance(face, k.embedding);
    if (d < (best.get(k.childId) ?? Infinity)) best.set(k.childId, d);
  }
  const [first, second] = [...best].sort((a, b) => a[1] - b[1]);
  if (!first || first[1] > MAX_DISTANCE) return null;
  if (second && second[1] - first[1] < MIN_MARGIN) return null;
  return first[0];
}
