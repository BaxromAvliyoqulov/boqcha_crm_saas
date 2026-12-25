export default function Loading() {
  return <div role="status" className="grid gap-4">
    <p className="text-sm font-medium text-slate-600">Ma’lumotlar yuklanmoqda…</p>
    <div className="h-32 rounded-2xl bg-slate-200 motion-safe:animate-pulse"/>
    <div className="h-44 rounded-2xl bg-slate-100 motion-safe:animate-pulse"/>
  </div>;
}
