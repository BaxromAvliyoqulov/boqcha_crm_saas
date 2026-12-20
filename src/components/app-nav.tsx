"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

type IconName = "home" | "scan" | "kids" | "reports" | "groups" | "staff" | "expenses" | "more";

function NavIcon({ name, active }: { name: IconName; active?: boolean }) {
  const cls = `h-5 w-5 transition ${active ? "stroke-indigo-600" : "stroke-current"}`;
  const props = { viewBox: "0 0 24 24", className: cls, fill: "none", strokeWidth: 1.9, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  switch (name) {
    case "home":
      return <svg {...props}><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1Z" /></svg>;
    case "scan":
      return <svg {...props}><path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2" /><circle cx="12" cy="10" r="3" /><path d="M7 18a5 5 0 0 1 10 0" /></svg>;
    case "kids":
      return <svg {...props}><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg>;
    case "reports":
      return <svg {...props}><path d="M3 3v18h18" /><path d="m19 9-5 5-4-4-3 3" /></svg>;
    case "groups":
      return <svg {...props}><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></svg>;
    case "staff":
      return <svg {...props}><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="m17 11 2 2 4-4" /></svg>;
    case "expenses":
      return <svg {...props}><rect x="2" y="5" width="20" height="14" rx="2" /><path d="M2 10h20" /></svg>;
    case "more":
      return <svg {...props}><circle cx="5" cy="12" r="1.6" fill="currentColor" /><circle cx="12" cy="12" r="1.6" fill="currentColor" /><circle cx="19" cy="12" r="1.6" fill="currentColor" /></svg>;
  }
}

const OWNER_LINKS: { href: string; label: string; short: string; icon: IconName }[] = [
  { href: "/", label: "Bosh sahifa", short: "Asosiy", icon: "home" },
  { href: "/attendance", label: "Davomat", short: "Davomat", icon: "scan" },
  { href: "/children", label: "Bolalar", short: "Bolalar", icon: "kids" },
  { href: "/groups", label: "Guruhlar", short: "Guruhlar", icon: "groups" },
  { href: "/staff", label: "Tarbiyachilar", short: "Xodimlar", icon: "staff" },
  { href: "/expenses", label: "Xarajatlar", short: "Xarajat", icon: "expenses" },
  { href: "/reports", label: "Hisobotlar", short: "Hisobot", icon: "reports" },
];

const TEACHER_LINKS: { href: string; label: string; short: string; icon: IconName }[] = [
  { href: "/attendance", label: "Davomat", short: "Davomat", icon: "scan" },
  { href: "/children", label: "Bolalar", short: "Bolalar", icon: "kids" },
];

export function AppNav({ role, name, signOutAction }: { role: "owner" | "teacher"; name: string; signOutAction: () => Promise<void> }) {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);
  const [pending, setPending] = useState<{ from: string; to: string } | null>(null);

  const activePending = pending && pending.from === pathname && pending.to !== pathname ? pending.to : null;
  const activePath = activePending ?? pathname;
  const isNavigating = activePending !== null;
  const isActive = (href: string) => (href === "/" ? activePath === "/" : activePath === href || activePath.startsWith(`${href}/`));
  const startNav = (href: string) => {
    setMoreOpen(false);
    if (href !== pathname) setPending({ from: pathname, to: href });
  };
  const desktopLinks = role === "owner" ? OWNER_LINKS : TEACHER_LINKS;
  const mobilePrimary = role === "owner" ? [OWNER_LINKS[0], OWNER_LINKS[1], OWNER_LINKS[2], OWNER_LINKS[6]] : TEACHER_LINKS;
  const mobileSecondary = role === "owner" ? [OWNER_LINKS[3], OWNER_LINKS[4], OWNER_LINKS[5]] : [];
  const secondaryActive = mobileSecondary.some((l) => isActive(l.href));

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/85 backdrop-blur-xl print:hidden">
        {isNavigating && (
          <div className="h-0.5 w-full overflow-hidden bg-indigo-100">
            <div className="h-full w-1/2 animate-[nav-slide_0.9s_ease-in-out_infinite] rounded-full bg-indigo-600" />
          </div>
        )}
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-2 px-4 py-2.5 md:hidden">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-600 text-sm font-bold text-white shadow-sm shadow-indigo-600/25">B</span>
            <div className="leading-tight">
              <p className="text-sm font-bold text-slate-900">Bog&apos;cha CRM</p>
              <p className="text-[11px] text-slate-500">{name} · {role === "owner" ? "Egasi" : "Tarbiyachi"}</p>
            </div>
          </div>
          <form action={signOutAction}>
            <button className="btn-light px-3 py-1.5 text-xs">Chiqish</button>
          </form>
        </div>

        <nav className="mx-auto hidden max-w-4xl items-center gap-1 px-4 py-2.5 text-sm md:flex">
          <span className="mr-2 flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-600 text-sm font-bold text-white shadow-sm shadow-indigo-600/25">B</span>
          {desktopLinks.map((l) => {
            const active = isActive(l.href);
            return (
              <Link
                key={l.href}
                href={l.href}
                onClick={() => startNav(l.href)}
                className={`rounded-xl px-3 py-2 font-medium transition whitespace-nowrap ${
                  active ? "bg-indigo-50 text-indigo-700" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                {l.label}
              </Link>
            );
          })}
          <form action={signOutAction} className="ml-auto">
            <button className="btn-light">Chiqish</button>
          </form>
        </nav>
      </header>

      {moreOpen && (
        <div className="fixed inset-0 z-40 bg-slate-900/25 backdrop-blur-[2px] md:hidden" onClick={() => setMoreOpen(false)}>
          <div
            className="fixed inset-x-3 bottom-24 grid gap-1.5 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            {mobileSecondary.map((l) => {
              const active = isActive(l.href);
              return (
                <Link
                  key={l.href}
                  href={l.href}
                  onClick={() => startNav(l.href)}
                  className={`flex items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-medium transition ${
                    active ? "bg-indigo-50 text-indigo-700" : "text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <NavIcon name={l.icon} active={active} />
                  <span>{l.label}</span>
                </Link>
              );
            })}
          </div>
        </div>
      )}

      <nav
        aria-label="Mobil menyu"
        className="fixed inset-x-3 bottom-3 z-40 rounded-2xl border border-slate-200/90 bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_8px_30px_rgba(15,23,42,0.12)] backdrop-blur-xl md:hidden print:hidden"
      >
        <div className={`mx-auto grid max-w-md ${role === "owner" ? "grid-cols-5" : "grid-cols-2"}`}>
          {mobilePrimary.map((l) => {
            const active = isActive(l.href);
            return (
              <Link
                key={l.href}
                href={l.href}
                onClick={() => startNav(l.href)}
                className={`flex min-h-[58px] flex-col items-center justify-center gap-1 text-[11px] font-medium transition ${
                  active ? "text-indigo-600" : "text-slate-500 active:text-slate-900"
                }`}
              >
                <span className={`rounded-full px-3 py-1 transition ${active ? "bg-indigo-50" : ""}`}>
                  <NavIcon name={l.icon} active={active} />
                </span>
                <span>{l.short}</span>
              </Link>
            );
          })}
          {role === "owner" && (
            <button
              type="button"
              onClick={() => setMoreOpen((v) => !v)}
              className={`flex min-h-[58px] flex-col items-center justify-center gap-1 text-[11px] font-medium transition ${
                moreOpen || secondaryActive ? "text-indigo-600" : "text-slate-500"
              }`}
            >
              <span className={`rounded-full px-3 py-1 transition ${moreOpen || secondaryActive ? "bg-indigo-50" : ""}`}>
                <NavIcon name="more" active={moreOpen || secondaryActive} />
              </span>
              <span>Bo&apos;limlar</span>
            </button>
          )}
        </div>
      </nav>
    </>
  );
}

