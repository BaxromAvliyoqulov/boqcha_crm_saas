/** Brauzerdan kelgan rasm va yuz imzolarini tekshiradi. */
export function parseFaceInput(photo: string, embeddings: string) {
  if (!photo && !embeddings) return null;
  const match = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(photo);
  if (!match || match[1].length > 2_700_000) return "invalid" as const;
  let list: unknown;
  try {
    list = JSON.parse(embeddings);
  } catch {
    return "invalid" as const;
  }
  const ok =
    Array.isArray(list) && list.length >= 1 && list.length <= 3 &&
    list.every((e) => Array.isArray(e) && e.length === 128 && e.every((n) => Number.isFinite(n)));
  return ok ? { jpeg: match[1], embeddings: list as number[][] } : ("invalid" as const);
}
