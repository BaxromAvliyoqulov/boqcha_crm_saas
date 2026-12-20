export default function Loading() {
  return (
    <div className="grid animate-pulse gap-4" aria-busy="true" aria-label="Yuklanmoqda">
      <div className="flex items-center justify-between gap-2">
        <div className="h-8 w-40 rounded-xl bg-slate-200/80" />
        <div className="h-10 w-28 rounded-xl bg-slate-200/70" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="h-24 rounded-2xl border border-slate-200/60 bg-white/80" />
        <div className="h-24 rounded-2xl border border-slate-200/60 bg-white/80" />
        <div className="h-24 rounded-2xl border border-slate-200/60 bg-white/80" />
        <div className="h-24 rounded-2xl border border-slate-200/60 bg-white/80" />
      </div>
      <div className="grid gap-3 rounded-2xl border border-slate-200/60 bg-white/80 p-4">
        <div className="h-5 w-32 rounded-lg bg-slate-200/80" />
        <div className="h-12 rounded-xl bg-slate-100" />
        <div className="h-12 rounded-xl bg-slate-100" />
        <div className="h-12 rounded-xl bg-slate-100" />
      </div>
    </div>
  );
}

