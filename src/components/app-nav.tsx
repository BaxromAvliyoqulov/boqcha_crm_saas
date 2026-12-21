"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { hasPlanFeature } from "@/lib/plan-features";
import { hasPermission, PERMISSION_SECTIONS, type AccessContext } from "@/lib/permissions";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  isPinUnlocked,
  markPinUnlocked,
  PinLockOverlay,
  readStoredPin,
} from "./pin-lock";

const PinSettingsModal = dynamic(() => import("./pin-lock").then((m) => m.PinSettingsModal), {
  ssr: false,
});

type IconName = "home" | "scan" | "kids" | "reports" | "groups" | "staff" | "expenses" | "more" | "lock";

function NavIcon({ name, active }: { name: IconName; active?: boolean }) {
  const cls = `h-5 w-5 shrink-0 transition ${active ? "stroke-indigo-600" : "stroke-current"}`;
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
    case "lock":
      return <svg {...props}><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>;
    case "more":
      return <svg {...props}><circle cx="5" cy="12" r="1.6" fill="currentColor" /><circle cx="12" cy="12" r="1.6" fill="currentColor" /><circle cx="19" cy="12" r="1.6" fill="currentColor" /></svg>;
  }
}

const OWNER_LINKS: { href: string; label: string; short: string; icon: IconName }[] = [
  { href: "/", label: "Bosh sahifa", short: "Asosiy", icon: "home" },
  { href: "/attendance", label: "Davomat", short: "Davomat", icon: "scan" },
  { href: "/children", label: "Bolalar", short: "Bolalar", icon: "kids" },
  { href: "/groups", label: "Guruhlar", short: "Guruhlar", icon: "groups" },
  { href: "/staff", label: "Xodimlar", short: "Xodimlar", icon: "staff" },
  { href: "/expenses", label: "Xarajatlar", short: "Xarajat", icon: "expenses" },
  { href: "/reports", label: "Hisobotlar", short: "Hisobot", icon: "reports" },
];

export function AppNav({
  userId,
  role,
  access,
  name,
  signOutAction,
}: {
  userId: string;
  role: "owner" | "teacher";
  access: AccessContext;
  name: string;
  signOutAction: () => Promise<void>;
}) {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [hasPin, setHasPin] = useState(false);
  const [locked, setLocked] = useState(false);
  const [pending, setPending] = useState<{ from: string; to: string } | null>(null);

  useEffect(() => {
    const exists = Boolean(readStoredPin(userId));
    queueMicrotask(() => {
      setHasPin(exists);
      setLocked(exists && !isPinUnlocked(userId));
    });
  }, [userId]);

  const activePending = pending && pending.from === pathname && pending.to !== pathname ? pending.to : null;
  const activePath = activePending ?? pathname;
  const isNavigating = activePending !== null;
  const isActive = (href: string) => (href === "/" ? activePath === "/" : activePath === href || activePath.startsWith(`${href}/`));
  const startNav = (href: string) => {
    setMoreOpen(false);
    if (href !== pathname) setPending({ from: pathname, to: href });
  };

  const lockNow = () => {
    if (!hasPin) {
      setPinModalOpen(true);
      return;
    }
    markPinUnlocked(userId, false);
    setMoreOpen(false);
    setLocked(true);
  };

  const handleUnlock = useCallback(() => setLocked(false), []);

  const desktopLinks = OWNER_LINKS.filter((link) => {
    const permission = PERMISSION_SECTIONS.find((section) => section.path === link.href)?.page;
    return permission && hasPermission(access, permission);
  });
  if (role === "owner") {
    if (hasPlanFeature(access, "roles.manage")) desktopLinks.push({ href: "/roles", label: "Rollar", short: "Rollar", icon: "lock" });
    desktopLinks.push({ href: "/plan", label: "Mening tarifim", short: "Tarif", icon: "reports" });
  }
  const priority = ["/", "/attendance", "/children", "/reports"];
  const mobilePrimary = [...desktopLinks].sort((a, b) => (priority.includes(a.href) ? priority.indexOf(a.href) : 4) - (priority.includes(b.href) ? priority.indexOf(b.href) : 4)).slice(0,4);
  const mobileSecondary = desktopLinks.filter((link) => !mobilePrimary.includes(link));
  const secondaryActive = mobileSecondary.some((l) => isActive(l.href));

  return (
    <>
      <PinLockOverlay userId={userId} name={name} locked={locked} onUnlock={handleUnlock} signOutAction={signOutAction} />
      {pinModalOpen && (
        <PinSettingsModal
          userId={userId}
          hasPin={hasPin}
          onClose={() => setPinModalOpen(false)}
          onChanged={(next) => setHasPin(next)}
        />
      )}

      {/* DESKTOP SIDEBAR (>= 768px) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-slate-200/80 bg-white/95 p-4 backdrop-blur-xl md:flex print:hidden">
        <div className="mb-6 flex items-center gap-3 px-1">
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-indigo-600 text-base font-bold text-white shadow-md shadow-indigo-600/25">
            B
          </span>
          <div className="leading-tight">
            <p className="text-sm font-bold text-slate-900">Bog&apos;cha CRM</p>
            <p className="text-xs text-slate-500">Boshqaruv paneli</p>
          </div>
        </div>

        <nav className="grid flex-1 content-start gap-1">
          {desktopLinks.map((l) => {
            const active = isActive(l.href);
            return (
              <Link
                key={l.href}
                href={l.href}
                onClick={() => startNav(l.href)}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  active ? "bg-indigo-50 text-indigo-700" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <NavIcon name={l.icon} active={active} />
                <span>{l.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="grid gap-2 border-t border-slate-100 pt-4">
          <div className="flex items-center gap-2.5 px-1">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-sm font-bold text-slate-700">
              {name.slice(0, 1).toUpperCase()}
            </span>
            <div className="min-w-0 flex-1 leading-tight">
              <p className="truncate text-sm font-semibold text-slate-900">{name}</p>
              <p className="text-xs text-slate-500">{access.role_name}</p>
            </div>
          </div>
          <form action={signOutAction}>
            <button className="btn-light w-full">Chiqish</button>
          </form>
        </div>
      </aside>

      {/* MOBILE TOP BAR (< 768px) */}
      <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/85 backdrop-blur-xl md:hidden print:hidden">
        {isNavigating && (
          <div className="h-0.5 w-full overflow-hidden bg-indigo-100">
            <div className="h-full w-1/2 animate-[nav-slide_0.9s_ease-in-out_infinite] rounded-full bg-indigo-600" />
          </div>
        )}
        <div className="flex items-center justify-between gap-2 px-4 py-2.5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-600 text-sm font-bold text-white shadow-sm shadow-indigo-600/25">B</span>
            <div className="leading-tight">
              <p className="text-sm font-bold text-slate-900">Bog&apos;cha CRM</p>
              <p className="text-[11px] text-slate-500">{name} · {access.role_name}</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={lockNow}
              aria-label={hasPin ? "Ilovani qulflash" : "PIN-kod qo'yish"}
              className={`flex h-9 w-9 items-center justify-center rounded-xl border transition ${
                hasPin
                  ? "border-indigo-200 bg-indigo-50 text-indigo-700"
                  : "border-slate-200 bg-white text-slate-500"
              }`}
            >
              <NavIcon name="lock" active={hasPin} />
            </button>
            <form action={signOutAction}>
              <button className="btn-light px-3 py-1.5 text-xs">Chiqish</button>
            </form>
          </div>
        </div>
      </header>

      {/* DESKTOP TOP PROGRESS BAR */}
      {isNavigating && (
        <div className="fixed inset-x-0 top-0 z-40 hidden h-0.5 overflow-hidden bg-indigo-100 md:block md:left-60">
          <div className="h-full w-1/2 animate-[nav-slide_0.9s_ease-in-out_infinite] rounded-full bg-indigo-600" />
        </div>
      )}

      {/* MOBILE MORE SHEET */}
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
            <button
              type="button"
              onClick={() => {
                setMoreOpen(false);
                setPinModalOpen(true);
              }}
              className="flex items-center gap-3 rounded-xl border-t border-slate-100 px-3.5 py-3 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
            >
              <NavIcon name="lock" active={hasPin} />
              <span className="flex-1 text-left">PIN-kod sozlamalari</span>
              <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${hasPin ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>
                {hasPin ? "Yoqilgan" : "O'chiq"}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* MOBILE FLOATING BOTTOM DOCK (< 768px) */}
      <nav
        aria-label="Mobil menyu"
        className="fixed inset-x-3 bottom-3 z-40 rounded-2xl border border-slate-200/90 bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_8px_30px_rgba(15,23,42,0.12)] backdrop-blur-xl md:hidden print:hidden"
      >
        <div className="mx-auto grid max-w-md" style={{ gridTemplateColumns: `repeat(${mobilePrimary.length + 1}, minmax(0,1fr))` }}>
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
          {mobileSecondary.length > 0 ? (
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
          ) : (
            <button
              type="button"
              onClick={() => setPinModalOpen(true)}
              className={`flex min-h-[58px] flex-col items-center justify-center gap-1 text-[11px] font-medium transition ${
                hasPin ? "text-indigo-600" : "text-slate-500"
              }`}
            >
              <span className={`rounded-full px-3 py-1 transition ${hasPin ? "bg-indigo-50" : ""}`}>
                <NavIcon name="lock" active={hasPin} />
              </span>
              <span>PIN-kod</span>
            </button>
          )}
        </div>
      </nav>
    </>
  );
}
