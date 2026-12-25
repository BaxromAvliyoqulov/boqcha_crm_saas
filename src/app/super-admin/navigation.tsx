"use client";


import { usePathname, useSearchParams } from "next/navigation";

const links = [
  ["", "Dashboard", "Asosiy", "M3 3h7v8H3z M14 3h7v5h-7z M3 15h7v6H3z M14 12h7v9h-7z"],
  ["?tab=orgs", "Bog‘chalar", "Bog‘chalar", "M3 21h18M5 21V9l7-6 7 6v12M10 21v-6h4v6M10 10h4"],
  ["/payments", "To‘lovlar", "To‘lovlar", "M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM2 10h20M6 15h4"],
  ["?tab=plans", "Tariflar", "Tariflar", "M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5"],
  ["/bot", "Bot adminlari", "Bot", "M3 8h18v12H3zM12 8V3M10 3h4M8 13v2M16 13v2"],
] as const;

export function Navigation() {
  const path = usePathname();
  const query = useSearchParams();
  const active = path === "/super-admin" ? query.get("tab")==="plans" ? 3 :
    query.has("tab") || query.get("q") || query.get("status") ? 1 : 0 :
    path.startsWith("/super-admin/payments") ? 2 : path.endsWith("/bot") ? 4 : 1;
  return <nav aria-label="Platforma" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-slate-200 bg-white px-1 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_18px_#0f172a08] md:static md:mt-8 md:grid-cols-1 md:gap-1 md:border-0 md:bg-transparent md:p-0 md:shadow-none">
    {links.map(([url,title,short,d],i)=><a key={title} href={"/super-admin"+url} aria-current={active===i?"page":undefined}
      className={"my-1 flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl text-[11px] font-semibold md:my-0 md:min-h-12 md:flex-row md:justify-start md:gap-3 md:px-4 md:text-sm "+(active===i?"bg-indigo-50 text-indigo-700 md:bg-indigo-600 md:text-white":"text-slate-600 md:text-slate-300 md:hover:bg-slate-800")}>
      <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round"><path d={d}/></svg>
      <span className="md:hidden">{short}</span><span className="hidden md:inline">{title}</span>
    </a>)}
  </nav>;
}
