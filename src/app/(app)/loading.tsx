export default function Loading() {
  return (
    <div className="grid gap-5" aria-busy="true" aria-label="Yuklanmoqda">
      <div className="flex items-center justify-between gap-4">
        <div className="grid gap-2">
          <div className="skeleton h-8 w-48 rounded-xl" />
          <div className="skeleton h-4 w-32 rounded-lg" />
        </div>
        <div className="skeleton h-10 w-32 rounded-xl" />
      </div>
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <div className="skeleton h-28 rounded-2xl" />
        <div className="skeleton h-28 rounded-2xl" />
        <div className="skeleton h-28 rounded-2xl" />
        <div className="skeleton h-28 rounded-2xl" />
      </div>
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="skeleton h-64 rounded-2xl xl:col-span-8" />
        <div className="skeleton h-64 rounded-2xl xl:col-span-4" />
      </div>
    </div>
  );
}
