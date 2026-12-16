export function Avatar({ url, name }: { url?: string; name: string }) {
  return url ? (
    // Vaqtinchalik imzolangan havola: next/image optimizatsiyasi kerak emas.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt={name} className="size-12 shrink-0 rounded-full object-cover" />
  ) : (
    <span className="grid size-12 shrink-0 place-items-center rounded-full bg-slate-200 font-semibold">{name[0]}</span>
  );
}
